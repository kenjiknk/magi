const { contextBridge, ipcRenderer } = require('electron')
const methods = [
  'load',
  'metrics',
  'save',
  'history',
  'stats',
  'remove',
  'start',
  'clarify',
  'cancel',
  'models',
  'test',
  'fullscreen',
  'importSound',
  'sound',
  'clearSound',
]
contextBridge.exposeInMainWorld('magi', {
  ...Object.fromEntries(
    methods.map((method) => [method, (...args) => ipcRenderer.invoke(method, ...args)]),
  ),
  listen(fn) {
    const relay = (_, data) => fn(data)
    ipcRenderer.on('update', relay)
    return () => ipcRenderer.removeListener('update', relay)
  },
})
