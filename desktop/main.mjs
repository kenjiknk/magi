import { app, BrowserWindow, dialog, safeStorage, ipcMain, Menu } from 'electron'
import { join } from 'node:path'
import {
  mkdirSync,
  existsSync,
  readFileSync,
  writeFileSync,
  statSync,
  rmSync,
  renameSync,
} from 'node:fs'
import {
  clarify,
  cleanContext,
  deliberate,
  models,
  onDevice,
  rules,
  validate,
  checkLocalModels,
} from './council.mjs'
import { openLog } from './log.mjs'
import { createMetrics } from './metrics.mjs'

app.setName('MAGI')
app
  .whenReady()
  .then(boot)
  .catch((error) => {
    dialog.showErrorBox('MAGI startup failed', error.message)
    app.quit()
  })
async function boot() {
  const dir = app.getPath('userData')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const prefs = join(dir, 'settings.json')
  const log = openLog(join(dir, 'decisions.sqlite'))
  const secure =
    safeStorage.isEncryptionAvailable() && safeStorage.getSelectedStorageBackend() !== 'basic_text'
  let settings,
    token = '',
    encrypted = '',
    active
  if (existsSync(prefs)) {
    const saved = JSON.parse(readFileSync(prefs, 'utf8'))
    settings = saved.settings
    encrypted = saved.encrypted
    if (secure && encrypted) {
      try {
        token = safeStorage.decryptString(Buffer.from(encrypted, 'base64'))
      } catch {
        console.warn('Key unavailable. Unlock your keyring or re-enter your key.')
      }
    }
  }
  const events = ['startup', 'submit', 'vote', 'approved', 'rejected', 'deadlock', 'pending', 'error']
  function clip(event) {
    if (!events.includes(event)) throw Error('Unknown sound event.')
    return join(dir, event + '.audio')
  }
  const load = () => ({
    settings,
    key: !!token,
    secure,
    sounds: events.filter((e) => existsSync(clip(e))),
  })
  Menu.setApplicationMenu(null)
  const win = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 880,
    minHeight: 600,
    fullscreen: true,
    backgroundColor: '#080909',
    icon: join(import.meta.dirname, '../public/magi.png'),
    webPreferences: {
      preload: join(import.meta.dirname, 'preload.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
    },
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  win.webContents.session.setPermissionRequestHandler((_, __, cb) => cb(false))
  async function withUnits(proposal, config, consent, action) {
    if (active) throw Error('A model request is already running.')
    if (!settings) throw Error('Configure all three units first.')
    const { limit } = settings
    validate(proposal, settings.config, limit, true)
    if (!consent && !config.every(onDevice))
      throw Error('Confirm sharing this proposal and its context with the hosted models.')
    if (!token && config.some((unit) => unit.provider === 'openrouter'))
      throw Error('Enter your OpenRouter key.')
    const control = new AbortController()
    active = control
    try {
      await checkLocalModels(config, control.signal)
      return await action({ token, limit, signal: control.signal })
    } catch (error) {
      if (control.signal.aborted) return null
      throw error
    } finally {
      control.abort()
      active = undefined
    }
  }

  const emit = (data) => {
    if (!win.isDestroyed()) win.webContents.send('update', data)
  }

  const handlers = {
    load,
    metrics: createMetrics(),
    save(value, newKey) {
      const { config, limit, rule, crt, motion, volume } = value
      const clean = {
        config: config.map(({ provider, model, effort }) => ({
          provider,
          model: model.trim(),
          ...(effort && { effort }),
        })),
        limit,
        rule: rules.includes(rule) ? rule : rules[0],
        crt,
        motion,
        volume,
      }
      validate('Check', clean.config, limit, true)
      const next = newKey === undefined ? token : newKey.trim()
      const secret =
        newKey === undefined
          ? encrypted
          : secure && next
            ? safeStorage.encryptString(next).toString('base64')
            : ''
      writeFileSync(prefs + '.tmp', JSON.stringify({ settings: clean, encrypted: secret }), {
        mode: 0o600,
      })
      renameSync(prefs + '.tmp', prefs)
      settings = clean
      token = next
      encrypted = secret
      return load()
    },
    models: (provider, key) => models(provider, key || token),
    history: (term) => log.search(term),
    stats: () => log.stats(),
    remove: (id) => log.remove(id),
    fullscreen: () => win.setFullScreen(!win.isFullScreen()),
    cancel: () => active?.abort(),
    async importSound(event) {
      const path = clip(event)
      const { filePaths } = await dialog.showOpenDialog(win, {
        properties: ['openFile'],
        filters: [{ name: 'Sound effects', extensions: ['wav', 'ogg', 'mp3'] }],
      })
      if (filePaths.length) {
        const file = filePaths[0]
        if (!statSync(file).isFile() || statSync(file).size > 5000000)
          throw Error('Select a clip under 5 MB.')
        const bytes = readFileSync(file)
        if (
          !['RIFF', 'OggS', 'ID3'].some((s) => bytes.toString('ascii', 0, s.length) === s) &&
          !(bytes[0] === 255 && (bytes[1] & 224) === 224)
        )
          throw Error('Expected WAV, OGG or MP3 audio.')
        writeFileSync(path, bytes, { mode: 0o600 })
      }
      return load()
    },
    sound: (event) => readFileSync(clip(event)),
    clearSound: (event) => {
      rmSync(clip(event), { force: true })
      return load()
    },
    async clarify(proposal, consent, extra) {
      if (!settings) throw Error('Configure all three units first.')
      const context = cleanContext(extra)
      const target = settings.config[0]
      return withUnits(proposal, [target], consent === true, (options) =>
        clarify({ target, proposal, context, ...options }),
      )
    },
    async start(proposal, consent, extra) {
      if (!settings) throw Error('Configure all three units first.')
      const { config, rule } = settings
      const context = cleanContext(extra?.context)
      let baseline
      if (extra?.baseId !== undefined) {
        const id = extra.baseId
        if (!Number.isSafeInteger(id) || id < 1) throw Error('Invalid comparison record.')
        const original = log.get(id)
        if (!original?.rounds) throw Error('The original decision is no longer available.')
        baseline = {
          id,
          proposal: original.proposal,
          outcome: original.outcome,
          reports: original.rounds.at(-1),
          config: original.config,
        }
      }
      return withUnits(proposal, config, consent === true, async (options) => {
        const record = await deliberate({
          proposal,
          config,
          rule,
          context,
          live: extra?.live === true,
          ...options,
          emit,
        })
        return log.save({ ...record, ...(baseline && { baseline }) })
      })
    },
  }
  for (const [channel, fn] of Object.entries(handlers)) {
    ipcMain.handle(channel, (event, ...args) => {
      if (event.senderFrame !== win.webContents.mainFrame) throw Error('Invalid window.')
      return fn(...args)
    })
  }
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', () => {
    active?.abort()
    log.close()
  })
  await win.loadFile(join(import.meta.dirname, '../dist/index.html'))
}
