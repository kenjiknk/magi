import { readFileSync, readdirSync, statfsSync } from 'node:fs'
import { readFile, readdir } from 'node:fs/promises'
import { cpus, freemem, homedir, totalmem, uptime } from 'node:os'
import { performance } from 'node:perf_hooks'

function read(path) {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return ''
  }
}

function cpuCounters() {
  return cpus().map(({ times }) => ({
    idle: times.idle,
    total: Object.values(times).reduce((sum, value) => sum + value, 0),
  }))
}

function networkCounters() {
  const result = { rx: 0, tx: 0 }
  for (const line of read('/proc/net/dev').split('\n')) {
    const colon = line.indexOf(':')
    if (colon < 0 || line.slice(0, colon).trim() === 'lo') continue
    const counters = line
      .slice(colon + 1)
      .trim()
      .split(/\s+/)
      .map(Number)
    if (counters.length < 9 || !Number.isFinite(counters[0]) || !Number.isFinite(counters[8])) continue
    result.rx += counters[0]
    result.tx += counters[8]
  }
  return result
}

function gpuCounters() {
  try {
    const devices = readdirSync('/sys/class/drm')
      .filter((name) => /^renderD\d+$/.test(name))
      .sort()
    for (const device of devices) {
      const path = '/sys/class/drm/' + device + '/device/'
      const busy = read(path + 'gpu_busy_percent').trim()
      if (!busy || !Number.isFinite(Number(busy))) continue
      return { busy: Number(busy), shared: Number(read(path + 'mem_info_gtt_used')) || null }
    }
  } catch {
    // Some graphics drivers do not expose a utilization counter.
  }
  return null
}

const clamp = (value) => Math.max(0, Math.min(100, value))

function processSample() {
  let previous = new Map()
  let previousTicks = 0
  let lastSample = -Infinity
  let scanning = false
  let pending

  async function scan(threads) {
    const pids = (await readdir('/proc').catch(() => [])).filter((name) => /^\d+$/.test(name))
    const ticks = read('/proc/stat')
      .split('\n', 1)[0]
      .trim()
      .split(/\s+/)
      .slice(1, 9)
      .reduce((sum, value) => sum + Number(value), 0)
    const cpuTicks = ticks - previousTicks
    const current = new Map()
    const processes = []
    for (let offset = 0; offset < pids.length; offset += 32) {
      await Promise.all(
        pids.slice(offset, offset + 32).map(async (id) => {
          const stat = await readFile(`/proc/${id}/stat`, 'utf8').catch(() => '')
          const end = stat.lastIndexOf(')')
          if (end < 0) return
          const fields = stat
            .slice(end + 2)
            .trim()
            .split(/\s+/)
          const start = fields[19]
          const usage = Number(fields[11]) + Number(fields[12])
          const rss = Number(fields[21])
          if (!start || !Number.isFinite(usage) || !Number.isFinite(rss)) return
          const last = previous.get(id)
          current.set(id, { start, usage })
          const cpu =
            last?.start === start && cpuTicks > 0
              ? Math.max(0, (100 * threads * (usage - last.usage)) / cpuTicks)
              : null
          processes.push({
            pid: Number(id),
            name: stat.slice(stat.indexOf('(') + 1, end),
            state: fields[0],
            cpu,
            rss,
          })
        }),
      )
    }
    previous = current
    previousTicks = ticks
    const byMemory = (a, b) => b.rss - a.rss || a.pid - b.pid
    const hottest = processes
      .toSorted((a, b) => (b.cpu ?? -1) - (a.cpu ?? -1) || byMemory(a, b))
      .slice(0, 8)
    const largest = processes.toSorted(byMemory).slice(0, 8)
    const selected = new Map([...hottest, ...largest].map((row) => [row.pid, row]))
    const rows = await Promise.all(
      [...selected.values()].map(async ({ pid, name, state, cpu }) => {
        const status = await readFile(`/proc/${pid}/status`, 'utf8').catch(() => '')
        const memory = status.match(/^VmRSS:\s+(\d+)\s+kB$/m)
        return { pid, name, state, cpu, memory: memory ? Number(memory[1]) * 1024 : null }
      }),
    )
    return pids.length ? { count: processes.length, rows } : null
  }

  return (threads) => {
    const now = performance.now()
    if (!scanning && now - lastSample >= 1900) {
      lastSample = now
      scanning = true
      pending = scan(threads).finally(() => {
        scanning = false
      })
    }
    return pending
  }
}

export function createMetrics() {
  let previousCpu = cpuCounters()
  let previousNet = networkCounters()
  let sampledAt = Date.now()
  const processes = processSample()
  return async () => {
    const now = Date.now()
    const current = cpuCounters()
    let busy = 0
    let total = 0
    const cores = current.map((counter, index) => {
      const previous = previousCpu[index]
      if (!previous) return null
      const elapsed = counter.total - previous.total
      if (elapsed <= 0) return null
      const active = elapsed - (counter.idle - previous.idle)
      total += elapsed
      busy += active
      return clamp((100 * active) / elapsed)
    })
    const network = networkCounters()
    const seconds = Math.max(0.001, (now - sampledAt) / 1000)
    const rx = Math.max(0, (network.rx - previousNet.rx) / seconds)
    const tx = Math.max(0, (network.tx - previousNet.tx) / seconds)
    previousCpu = current
    previousNet = network
    sampledAt = now

    const available = read('/proc/meminfo').match(/^MemAvailable:\s+(\d+)\s+kB$/m)
    const memory = totalmem()
    let disk = null
    try {
      const stats = statfsSync(homedir())
      disk = { available: stats.bavail * stats.bsize, capacity: stats.blocks * stats.bsize }
    } catch {
      // The filesystem may not be accessible while the session is resuming.
    }

    return {
      sampledAt: now,
      cpu: total ? clamp((100 * busy) / total) : null,
      threads: current.length,
      cores,
      memory: {
        total: memory,
        used: Math.max(0, memory - (available ? Number(available[1]) * 1024 : freemem())),
      },
      gpu: gpuCounters(),
      network: { rx, tx },
      disk,
      uptime: uptime(),
      processes: await processes(current.length),
    }
  }
}
