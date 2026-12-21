import { exitBelowFor } from './history.js'

function finite(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function round(value, digits) {
  const scale = 10 ** digits
  return Math.round(value * scale) / scale
}

function processKey(kind, process) {
  const pid = finite(process?.pid)
  const startedAt = finite(process?.startedAt)
  return `${kind}:${pid === null ? '?' : pid}:${startedAt === null ? 'na' : startedAt}`
}

function validProcess(process) {
  return process && typeof process.name === 'string' && process.name.length > 0
    && Number.isInteger(process.pid) && process.pid >= 0
}

/**
 * Track processes that stay in the Top CPU / Top memory lists without a gap.
 * A condition is only emitted after the configured duration, sample coverage,
 * and average threshold are all met.
 */
export class ProcessTracker {
  constructor() {
    this.tracks = new Map()
  }

  clear() {
    this.tracks.clear()
  }

  observe(snapshot, settings = {}) {
    const now = finite(snapshot?.ts)
    if (now === null) return []
    const rules = settings?.alerts?.process
    if (!rules || rules.enabled === false) {
      this.clear()
      return []
    }
    const durationSeconds = Number(rules.durationSeconds)
    if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return []
    const durationMs = durationSeconds * 1000
    const samplingIntervalMs = Math.max(1000, Number(settings?.samplingIntervalSeconds) * 1000 || 2000)
    const minSamples = Math.max(2, Math.ceil((durationMs / samplingIntervalMs) * 0.5))
    const maxGapMs = Math.max(15_000, samplingIntervalMs * 5)
    const cpuThreshold = Number(rules.cpuThresholdPercent)
    const memoryThreshold = Number(rules.memoryThresholdPercent)
    const totalMemory = finite(snapshot?.memory?.totalBytes)
    const seen = new Set()
    const conditions = []

    const update = (kind, process, value) => {
      if (!validProcess(process) || value === null) return
      const key = processKey(kind, process)
      if (seen.has(key)) return
      seen.add(key)
      let track = this.tracks.get(key)
      if (!track) {
        track = {
          kind,
          key,
          firstSeenAt: now,
          lastSeenAt: now,
          samples: 0,
          sumValue: 0,
          maxValue: 0,
          sumCpuPercent: 0,
          cpuSamples: 0,
          sumMemoryBytes: 0,
          memorySamples: 0,
        }
        this.tracks.set(key, track)
      } else if (track.lastSeenAt !== now && now - track.lastSeenAt > maxGapMs) {
        track.firstSeenAt = now
        track.samples = 0
        track.sumValue = 0
        track.maxValue = 0
        track.sumCpuPercent = 0
        track.cpuSamples = 0
        track.sumMemoryBytes = 0
        track.memorySamples = 0
      }
      track.processName = process.name
      track.pid = process.pid
      track.startedAt = finite(process.startedAt)
      if (track.lastSeenAt !== now || track.samples === 0) {
        track.lastSeenAt = now
        track.samples += 1
        track.sumValue += value
        track.maxValue = Math.max(track.maxValue, value)
        const cpu = finite(process.cpuPercent)
        if (cpu !== null) {
          track.sumCpuPercent += cpu
          track.cpuSamples += 1
        }
        const memory = finite(process.memoryBytes)
        if (memory !== null) {
          track.sumMemoryBytes += memory
          track.memorySamples += 1
        }
      }
    }

    for (const process of Array.isArray(snapshot?.processes?.topCpu) ? snapshot.processes.topCpu : []) {
      const value = finite(process?.cpuPercent)
      if (value !== null) update('cpu', process, value)
    }
    if (totalMemory !== null && totalMemory > 0) {
      for (const process of Array.isArray(snapshot?.processes?.topMemory) ? snapshot.processes.topMemory : []) {
        const memory = finite(process?.memoryBytes)
        if (memory !== null) update('memory', process, (memory / totalMemory) * 100)
      }
    }

    for (const key of [...this.tracks.keys()]) {
      if (!seen.has(key)) this.tracks.delete(key)
    }

    for (const track of this.tracks.values()) {
      const threshold = track.kind === 'cpu' ? cpuThreshold : memoryThreshold
      if (!Number.isFinite(threshold) || track.samples < minSamples) continue
      if (track.lastSeenAt - track.firstSeenAt < durationMs) continue
      const value = track.sumValue / track.samples
      if (value < threshold) continue
      const evidence = {
        processName: track.processName,
        processPid: track.pid,
        processCpuPercent: track.cpuSamples > 0 ? round(track.sumCpuPercent / track.cpuSamples, 1) : null,
        processMemoryBytes: track.memorySamples > 0
          ? Math.round(track.sumMemoryBytes / track.memorySamples)
          : null,
      }
      conditions.push({
        ruleId: track.kind === 'cpu' ? 'processCpu' : 'processMemory',
        scope: track.processName,
        conditionKey: track.key,
        value: round(value, 1),
        threshold,
        windowSeconds: durationSeconds,
        exitBelow: exitBelowFor(threshold),
        evidence,
      })
    }

    return conditions
  }
}
