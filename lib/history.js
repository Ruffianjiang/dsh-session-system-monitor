import { randomUUID } from 'node:crypto'
import { z } from 'zod'

export const HISTORY_WINDOWS = Object.freeze({
  '60s': 60_000,
  '5m': 5 * 60_000,
  '15m': 15 * 60_000,
  '1h': 60 * 60_000,
  '6h': 6 * 60 * 60_000,
  '24h': 24 * 60 * 60_000,
})

export const RAW_HISTORY_MS = 16 * 60_000
export const MINUTE_HISTORY_MS = 24 * 60 * 60_000
export const EVENT_RETENTION_MS = 7 * 24 * 60 * 60_000
export const ALERT_HYSTERESIS_PERCENT = 5
export const CRITICAL_OFFSET_PERCENT = 5

export const DEFAULT_ALERT_SETTINGS = Object.freeze({
  samplingIntervalSeconds: 2,
  alerts: Object.freeze({
    cpu: Object.freeze({ enabled: false, thresholdPercent: 85, durationSeconds: 300 }),
    memory: Object.freeze({ enabled: false, thresholdPercent: 85, durationSeconds: 300 }),
    disk: Object.freeze({ enabled: false, thresholdPercent: 90 }),
    gpu: Object.freeze({ enabled: false, thresholdPercent: 90, durationSeconds: 300 }),
    gpuTemp: Object.freeze({ enabled: false, thresholdPercent: 85 }),
    gpuPower: Object.freeze({ enabled: false, thresholdPercent: 95 }),
    process: Object.freeze({
      enabled: false,
      cpuThresholdPercent: 25,
      memoryThresholdPercent: 20,
      durationSeconds: 300,
    }),
    diskSaturation: Object.freeze({
      enabled: false,
      latencyThresholdMs: 50,
      queueThreshold: 2,
    }),
  }),
})

const nullableNumber = z.number().nullable()

const alertEvidenceSchema = z.object({
  processName: z.string().optional(),
  processPid: z.number().optional(),
  processCpuPercent: nullableNumber.optional(),
  processMemoryBytes: nullableNumber.optional(),
  freeBytes: nullableNumber.optional(),
  totalBytes: nullableNumber.optional(),
  gpuName: z.string().optional(),
  readLatencyMs: nullableNumber.optional(),
  writeLatencyMs: nullableNumber.optional(),
  queueLength: nullableNumber.optional(),
})

export const historySampleSchema = z.object({
  t: z.number(),
  cpu: nullableNumber,
  memory: nullableNumber,
  memoryPressure: nullableNumber,
  gpus: z.array(nullableNumber),
  gpuMax: nullableNumber,
  gpuTemperatureC: nullableNumber,
  gpuPowerPercent: nullableNumber,
  down: nullableNumber,
  up: nullableNumber,
  networkTotal: nullableNumber,
  disks: z.record(z.string(), z.number()),
  diskFreeBytes: z.record(z.string(), z.number()),
  cpuPowerW: nullableNumber,
  gpuPowerW: nullableNumber,
  totalPowerW: nullableNumber,
  energyWh: nullableNumber,
})

export const rawHistoryRingSchema = z.object({
  savedAt: z.number().optional(),
  samples: z.array(historySampleSchema),
})

export const alertEventSchema = z.object({
  id: z.string(),
  ruleId: z.enum([
    'cpu', 'memory', 'disk', 'gpu', 'gpuTemp', 'gpuPower',
    'processCpu', 'processMemory', 'electricityBudget', 'diskSaturation',
  ]),
  scope: z.string(),
  conditionKey: z.string(),
  severity: z.enum(['warning', 'critical']),
  startedAt: z.number(),
  lastSeenAt: z.number(),
  endedAt: nullableNumber,
  peak: z.number(),
  lastValue: z.number(),
  threshold: z.number(),
  windowSeconds: nullableNumber,
  evidence: alertEvidenceSchema.nullable().optional(),
})

export const budgetLedgerSchema = z.object({
  mode: z.enum(['monthly', 'cumulative']),
  cycleKey: z.string(),
  cycleStartAt: z.number(),
  cycleEndAt: nullableNumber,
  periodWh: z.number().nonnegative(),
  lastCounterWh: z.number().nonnegative(),
  updatedAt: z.number(),
  resetAt: nullableNumber,
})

/** The JSON-domain declaration; the Host storage service opens it when present. */
export const historyDomainSpec = {
  name: 'session_system_monitor',
  version: 1,
  layout: 'per-record',
  invalidRecords: 'backup-and-skip',
  tables: {
    events: { valueSchema: alertEventSchema },
    minutes: { valueSchema: historySampleSchema },
    raw: { valueSchema: rawHistoryRingSchema },
    budget: { valueSchema: budgetLedgerSchema },
  },
}

function finite(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function processEvidence(process) {
  if (!process || typeof process.name !== 'string' || process.name.length === 0) return null
  return {
    processName: process.name.slice(0, 160),
    processPid: finite(process.pid) ?? undefined,
    processCpuPercent: finite(process.cpuPercent),
    processMemoryBytes: finite(process.memoryBytes),
  }
}

function evidenceForCondition(condition, snapshot) {
  if (condition.ruleId === 'cpu') {
    return processEvidence(Array.isArray(snapshot.processes?.topCpu) ? snapshot.processes.topCpu[0] : null)
  }
  if (condition.ruleId === 'memory') {
    return processEvidence(Array.isArray(snapshot.processes?.topMemory) ? snapshot.processes.topMemory[0] : null)
  }
  if (condition.ruleId === 'disk') {
    const disk = (Array.isArray(snapshot.disks) ? snapshot.disks : [])
      .find(item => item?.id === condition.scope)
    if (!disk) return null
    const freeBytes = finite(disk.freeBytes)
    const totalBytes = finite(disk.totalBytes)
    if (freeBytes === null && totalBytes === null) return null
    return { freeBytes, totalBytes }
  }
  if (condition.ruleId === 'gpu' || condition.ruleId === 'gpuTemp' || condition.ruleId === 'gpuPower') {
    const gpus = Array.isArray(snapshot.gpu?.gpus) ? snapshot.gpu.gpus : []
    let best = null
    let bestScore = -Infinity
    for (const gpu of gpus) {
      const score = condition.ruleId === 'gpu'
        ? finite(gpu?.percent)
        : condition.ruleId === 'gpuTemp'
          ? finite(gpu?.temperatureC)
          : finite(gpu?.powerW) !== null && finite(gpu?.powerLimitW) > 0
            ? (gpu.powerW / gpu.powerLimitW) * 100
            : null
      if (score !== null && score > bestScore) {
        best = gpu
        bestScore = score
      }
    }
    return best && typeof best.name === 'string' && best.name.length > 0
      ? { gpuName: best.name.slice(0, 160) }
      : null
  }
  return null
}

function round(value, digits) {
  const scale = 10 ** digits
  return Math.round(value * scale) / scale
}

function averageFinite(values) {
  let total = 0
  let count = 0
  for (const value of values) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      total += value
      count += 1
    }
  }
  return count === 0 ? null : round(total / count, 2)
}

function aggregateSamples(samples, bucketMs) {
  const buckets = new Map()
  for (const sample of samples) {
    const start = Math.floor(sample.t / bucketMs) * bucketMs
    const bucket = buckets.get(start)
    if (bucket === undefined) buckets.set(start, { values: [sample], last: sample })
    else {
      bucket.values.push(sample)
      bucket.last = sample
    }
  }
  const result = []
  for (const [start, bucket] of [...buckets].sort((left, right) => left[0] - right[0])) {
    const members = bucket.values.length > 0 ? bucket.values : [bucket.last]
    const last = bucket.last
    const keys = new Set()
    for (const member of members) {
      for (const key of Object.keys(member)) keys.add(key)
    }
    const aggregate = { t: last.t }
    for (const key of [...keys].sort()) {
      if (key === 't') continue
      const values = members.map(member => member[key])
      if (key === 'energyWh') {
        const numeric = values.filter(value => typeof value === 'number' && Number.isFinite(value))
        aggregate[key] = numeric.length > 0 ? numeric[numeric.length - 1] : null
      } else if (values.some(Array.isArray)) {
        const length = Math.max(0, ...values.filter(Array.isArray).map(value => value.length))
        const array = []
        for (let index = 0; index < length; index += 1) {
          array.push(averageFinite(values.map(value => Array.isArray(value) ? value[index] : null)))
        }
        aggregate[key] = array
      } else if (values.some(value => value !== null && typeof value === 'object')) {
        const object = {}
        const objectKeys = new Set()
        for (const value of values) {
          if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
            for (const objectKey of Object.keys(value)) objectKeys.add(objectKey)
          }
        }
        for (const objectKey of objectKeys) {
          object[objectKey] = averageFinite(values.map(value => (
            value !== null && typeof value === 'object' && !Array.isArray(value) ? value[objectKey] : null
          )))
        }
        aggregate[key] = object
      } else {
        aggregate[key] = averageFinite(values)
      }
    }
    aggregate.t = last.t
    result.push(aggregate)
  }
  return result
}

/** Normalize one snapshot into the compact series shape shared by history and alerts. */
export function makeHistorySample(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return null
  const ts = finite(snapshot.ts)
  if (ts === null) return null

  const disks = {}
  const diskFreeBytes = {}
  for (const disk of Array.isArray(snapshot.disks) ? snapshot.disks : []) {
    if (!disk || typeof disk.id !== 'string' || disk.id.length === 0) continue
    const percent = finite(disk.percent)
    if (percent !== null) disks[disk.id] = Math.max(0, Math.min(100, percent))
    const freeBytes = finite(disk.freeBytes)
    if (freeBytes !== null) diskFreeBytes[disk.id] = Math.max(0, freeBytes)
  }

  const gpus = []
  let gpuMax = null
  let gpuPowerW = null
  let gpuTemperatureC = null
  let gpuPowerPercent = null
  for (const gpu of Array.isArray(snapshot.gpu?.gpus) ? snapshot.gpu.gpus : []) {
    const percent = finite(gpu?.percent)
    gpus.push(percent)
    if (percent !== null) gpuMax = gpuMax === null ? percent : Math.max(gpuMax, percent)
    const powerW = finite(gpu?.powerW)
    if (powerW !== null) gpuPowerW = (gpuPowerW ?? 0) + powerW
    const temperatureC = finite(gpu?.temperatureC)
    if (temperatureC !== null) {
      gpuTemperatureC = gpuTemperatureC === null ? temperatureC : Math.max(gpuTemperatureC, temperatureC)
    }
    const powerLimitW = finite(gpu?.powerLimitW)
    if (powerW !== null && powerLimitW !== null && powerLimitW > 0) {
      const ratio = (powerW / powerLimitW) * 100
      gpuPowerPercent = gpuPowerPercent === null ? ratio : Math.max(gpuPowerPercent, ratio)
    }
  }

  const memory = snapshot.memory ?? {}
  const totalBytes = finite(memory.totalBytes)
  const availableBytes = finite(memory.availableBytes) ?? finite(memory.freeBytes)
  let memoryPressure = null
  if (totalBytes !== null && totalBytes > 0 && availableBytes !== null) {
    const available = Math.max(0, Math.min(totalBytes, availableBytes))
    memoryPressure = (1 - available / totalBytes) * 100
  }
  const committedBytes = finite(memory.committedBytes)
  const commitLimitBytes = finite(memory.commitLimitBytes)
  if (committedBytes !== null && commitLimitBytes !== null && commitLimitBytes > 0) {
    const commitPressure = (committedBytes / commitLimitBytes) * 100
    memoryPressure = memoryPressure === null ? commitPressure : Math.max(memoryPressure, commitPressure)
  }

  const cpuPowerW = finite(snapshot.energy?.cpuPowerW)
  const totalPowerW = cpuPowerW !== null && gpuPowerW !== null ? cpuPowerW + gpuPowerW : null
  const sinceResetWh = finite(snapshot.energy?.sinceResetWh)
  const combinedWh = finite(snapshot.energy?.combinedSinceBootWh)
  const down = finite(snapshot.network?.downBps)
  const up = finite(snapshot.network?.upBps)
  const networkTotal = down === null && up === null ? null : (down ?? 0) + (up ?? 0)

  return {
    t: ts,
    cpu: finite(snapshot.cpu?.percent),
    memory: finite(memory.percent),
    memoryPressure: memoryPressure === null ? null : round(memoryPressure, 1),
    gpus,
    gpuMax,
    gpuTemperatureC: gpuTemperatureC === null ? null : round(gpuTemperatureC, 1),
    gpuPowerPercent: gpuPowerPercent === null ? null : round(gpuPowerPercent, 1),
    down,
    up,
    networkTotal,
    disks,
    diskFreeBytes,
    cpuPowerW,
    gpuPowerW,
    totalPowerW,
    energyWh: sinceResetWh ?? combinedWh,
  }
}

export class MonitorHistory {
  constructor({
    rawRetentionMs = RAW_HISTORY_MS,
    minuteRetentionMs = MINUTE_HISTORY_MS,
  } = {}) {
    this.rawRetentionMs = rawRetentionMs
    this.minuteRetentionMs = minuteRetentionMs
    this.raw = []
    this.minuteSamples = new Map()
    this.currentMinuteStart = null
    this.currentMinuteSample = null
    this.expiredMinuteKeys = []
  }

  add(snapshot) {
    const sample = makeHistorySample(snapshot)
    if (sample === null) return null
    const previous = this.raw[this.raw.length - 1]
    if (previous !== undefined && sample.t < previous.t) return null

    this.raw.push(sample)
    while (this.raw.length > 0 && this.raw[0].t < sample.t - this.rawRetentionMs) this.raw.shift()

    const minuteStart = Math.floor(sample.t / 60_000) * 60_000
    let completed = null
    if (this.currentMinuteStart !== null && minuteStart > this.currentMinuteStart) {
      completed = this.currentMinuteSample
    }
    this.currentMinuteStart = minuteStart
    this.currentMinuteSample = sample
    this.minuteSamples.set(minuteStart, sample)

    const minuteCutoff = sample.t - this.minuteRetentionMs
    for (const key of [...this.minuteSamples.keys()]) {
      if (key < minuteCutoff) {
        this.minuteSamples.delete(key)
        this.expiredMinuteKeys.push(key)
      }
    }
    return { sample, completed }
  }

  restoreMinutes(samples, now = Date.now()) {
    const cutoff = now - this.minuteRetentionMs
    for (const sample of Array.isArray(samples) ? samples : []) {
      const parsed = historySampleSchema.safeParse(sample)
      if (!parsed.success) continue
      const t = parsed.data.t
      if (!Number.isFinite(t) || t < cutoff) continue
      const key = Math.floor(t / 60_000) * 60_000
      const existing = this.minuteSamples.get(key)
      if (existing === undefined || t > existing.t) this.minuteSamples.set(key, parsed.data)
    }
  }

  restoreRaw(samples, now = Date.now()) {
    const cutoff = now - this.rawRetentionMs
    const merged = new Map(this.raw.map(sample => [sample.t, sample]))
    for (const sample of Array.isArray(samples) ? samples : []) {
      const parsed = historySampleSchema.safeParse(sample)
      if (!parsed.success) continue
      const t = parsed.data.t
      if (!Number.isFinite(t) || t < cutoff || t > now) continue
      merged.set(t, parsed.data)
    }
    this.raw = [...merged.values()]
      .filter(sample => sample.t >= cutoff)
      .sort((left, right) => left.t - right.t)
  }

  drainExpiredMinuteKeys() {
    return this.expiredMinuteKeys.splice(0)
  }

  minuteSamplesFor(rangeMs) {
    const latest = this.latestSample()
    if (latest === null) return []
    const cutoff = latest.t - rangeMs
    return [...this.minuteSamples.values()]
      .filter(sample => sample.t >= cutoff)
      .sort((left, right) => left.t - right.t)
  }

  samplesFor(window = '15m') {
    if (!Object.prototype.hasOwnProperty.call(HISTORY_WINDOWS, window)) return []
    const latest = this.latestSample()
    if (latest === null) return []
    const cutoff = latest.t - HISTORY_WINDOWS[window]
    if (window === '1h') return this.minuteSamplesFor(HISTORY_WINDOWS[window])
    if (window === '6h') return aggregateSamples(this.minuteSamplesFor(HISTORY_WINDOWS[window]), 5 * 60_000)
    if (window === '24h') return aggregateSamples(this.minuteSamplesFor(HISTORY_WINDOWS[window]), 60 * 60_000)
    return this.raw.filter(sample => sample.t >= cutoff)
  }

  rawSamples() {
    return this.raw
  }

  rawSamplesBetween(start, end) {
    return this.raw.filter(sample => sample.t >= start && sample.t <= end)
  }

  latestSample() {
    for (let index = this.raw.length - 1; index >= 0; index -= 1) {
      if (this.raw[index] !== null) return this.raw[index]
    }
    return null
  }

  clear() {
    this.raw = []
    this.minuteSamples.clear()
    this.currentMinuteStart = null
    this.currentMinuteSample = null
    this.expiredMinuteKeys = []
  }
}

function createEventId() {
  return `ev_${randomUUID().replaceAll('-', '')}`
}

function averageFor(history, metric, durationMs, now, samplingIntervalMs) {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return null
  const samples = history.rawSamplesBetween(now - durationMs, now)
  if (samples.length < 2) return null
  const first = samples[0]
  const last = samples[samples.length - 1]
  if (last.t - first.t < durationMs * 0.9) return null
  const expected = Math.max(2, Math.floor(durationMs / Math.max(1000, samplingIntervalMs)))
  if (samples.length < expected * 0.5) return null
  let maxGap = 0
  let previousT = first.t
  for (let index = 1; index < samples.length; index += 1) {
    maxGap = Math.max(maxGap, samples[index].t - previousT)
    previousT = samples[index].t
  }
  if (maxGap > Math.max(15_000, samplingIntervalMs * 4)) return null
  let total = 0
  let count = 0
  for (const sample of samples) {
    const value = finite(sample[metric])
    if (value === null) continue
    total += value
    count += 1
  }
  if (count < 2) return null
  return total / count
}

function severityFor(value, threshold) {
  const criticalAt = Math.min(100, threshold + CRITICAL_OFFSET_PERCENT)
  return value >= criticalAt ? 'critical' : 'warning'
}

export function exitBelowFor(threshold) {
  return threshold - Math.min(ALERT_HYSTERESIS_PERCENT, Math.max(0, threshold * 0.1))
}

export class AlertEngine {
  constructor({
    history,
    getSettings = () => DEFAULT_ALERT_SETTINGS,
    onChange = null,
    onDelete = null,
    now = () => Date.now(),
    createId = createEventId,
  } = {}) {
    this.history = history
    this.getSettings = getSettings
    this.onChange = onChange
    this.onDelete = onDelete
    this.now = now
    this.createId = createId
    this.events = new Map()
    this.active = new Map()
    this.persistedAt = new Map()
    this.nextPruneAt = 0
  }

  _emit(event, force = false) {
    if (event === null || event === undefined || typeof this.onChange !== 'function') return
    const previous = this.persistedAt.get(event.id) ?? 0
    const due = force || event.endedAt !== null || event.lastSeenAt - previous >= 30_000
    if (!due) return
    this.persistedAt.set(event.id, event.lastSeenAt)
    try {
      this.onChange({ ...event })
    } catch {
      // Storage failure must not stop local sampling.
    }
  }

  _rebuildActive() {
    this.active.clear()
    for (const event of this.events.values()) {
      if (event.endedAt === null) this.active.set(event.conditionKey, event)
    }
  }

  restoreEvents(records) {
    const now = this.now()
    for (const record of Array.isArray(records) ? records : []) {
      const parsed = alertEventSchema.safeParse(record)
      if (!parsed.success) continue
      let event = parsed.data
      if (event.endedAt === null) {
        event = { ...event, endedAt: event.lastSeenAt }
        this.events.set(event.id, event)
        this._emit(event, true)
      } else {
        this.events.set(event.id, event)
      }
    }
    this._rebuildActive()
    this._prune(now)
  }

  _start(condition, now) {
    const event = {
      id: this.createId(),
      ruleId: condition.ruleId,
      scope: condition.scope,
      conditionKey: condition.conditionKey,
      severity: condition.severity ?? severityFor(condition.value, condition.threshold),
      startedAt: now,
      lastSeenAt: now,
      endedAt: null,
      peak: condition.value,
      lastValue: condition.value,
      threshold: condition.threshold,
      windowSeconds: condition.windowSeconds ?? null,
    }
    if (condition.evidence !== undefined) event.evidence = condition.evidence
    this.events.set(event.id, event)
    this.active.set(event.conditionKey, event)
    this._emit(event, true)
  }

  _finish(event, now) {
    const ended = {
      ...event,
      endedAt: now,
      lastSeenAt: Math.max(event.lastSeenAt, now),
    }
    this.events.set(ended.id, ended)
    this.active.delete(ended.conditionKey)
    this._emit(ended, true)
  }

  _prune(now) {
    if (now < this.nextPruneAt) return
    this.nextPruneAt = now + 60_000
    const cutoff = now - EVENT_RETENTION_MS
    const removed = []
    for (const [id, event] of this.events) {
      if (event.endedAt === null || event.endedAt >= cutoff) continue
      this.events.delete(id)
      this.persistedAt.delete(id)
      removed.push(id)
    }
    if (removed.length > 0 && typeof this.onDelete === 'function') {
      try {
        this.onDelete(removed)
      } catch {
        // Storage failure must not stop local sampling.
      }
    }
  }

  evaluate(snapshot, extraConditions = []) {
    if (!snapshot || !Number.isFinite(snapshot.ts)) return
    const now = snapshot.ts
    const settings = this.getSettings() ?? DEFAULT_ALERT_SETTINGS
    const alerts = settings.alerts ?? DEFAULT_ALERT_SETTINGS.alerts
    const samplingIntervalMs = Math.max(1000, Number(settings.samplingIntervalSeconds) * 1000 || 2000)
    const conditions = new Map()

    const addAverage = (ruleId, metric, rule) => {
      if (rule?.enabled === false) return
      const durationMs = Math.max(0, Number(rule?.durationSeconds) * 1000 || 0)
      const value = averageFor(this.history, metric, durationMs, now, samplingIntervalMs)
      if (value === null) return
      const threshold = Number(rule?.thresholdPercent)
      if (!Number.isFinite(threshold)) return
      conditions.set(ruleId, {
        ruleId,
        scope: 'system',
        conditionKey: ruleId,
        value,
        threshold,
        windowSeconds: durationMs / 1000,
        exitBelow: exitBelowFor(threshold),
      })
    }

    addAverage('cpu', 'cpu', alerts.cpu)
    addAverage('memory', 'memoryPressure', alerts.memory)
    addAverage('gpu', 'gpuMax', alerts.gpu)

    for (const condition of Array.isArray(extraConditions) ? extraConditions : []) {
      if (!condition || typeof condition.conditionKey !== 'string') continue
      conditions.set(condition.conditionKey, {
        ...condition,
        exitBelow: condition.exitBelow ?? exitBelowFor(Number(condition.threshold)),
      })
    }

    const latest = this.history.latestSample()
    if (alerts.disk?.enabled !== false && latest !== null) {
      const threshold = Number(alerts.disk?.thresholdPercent)
      if (Number.isFinite(threshold)) {
        for (const [id, value] of Object.entries(latest.disks ?? {})) {
          const numeric = Number(value)
          if (!Number.isFinite(numeric)) continue
          conditions.set(`disk:${id}`, {
            ruleId: 'disk',
            scope: id,
            conditionKey: `disk:${id}`,
            value: numeric,
            threshold,
            windowSeconds: null,
            exitBelow: exitBelowFor(threshold),
          })
        }
      }
    }

    const diskSaturation = alerts.diskSaturation
    if (diskSaturation?.enabled !== false && Array.isArray(snapshot?.disks)) {
      const latencyThreshold = Number(diskSaturation?.latencyThresholdMs)
      const queueThreshold = Number(diskSaturation?.queueThreshold)
      if (Number.isFinite(latencyThreshold) && Number.isFinite(queueThreshold)) {
        for (const disk of snapshot.disks) {
          const id = typeof disk?.id === 'string' ? disk.id : ''
          const readLatencyMs = finite(disk?.readLatencyMs)
          const writeLatencyMs = finite(disk?.writeLatencyMs)
          const queueLength = finite(disk?.queueLength)
          if (!id || queueLength === null || queueLength < queueThreshold) continue
          const latency = readLatencyMs === null
            ? writeLatencyMs
            : writeLatencyMs === null
              ? readLatencyMs
              : Math.max(readLatencyMs, writeLatencyMs)
          if (latency === null || latency < exitBelowFor(latencyThreshold)) continue
          conditions.set(`diskSaturation:${id}`, {
            ruleId: 'diskSaturation',
            scope: id,
            conditionKey: `diskSaturation:${id}`,
            value: latency,
            threshold: latencyThreshold,
            windowSeconds: null,
            exitBelow: exitBelowFor(latencyThreshold),
            evidence: {
              freeBytes: finite(disk.freeBytes),
              totalBytes: finite(disk.totalBytes),
              readLatencyMs,
              writeLatencyMs,
              queueLength,
            },
          })
        }
      }
    }

    if (alerts.gpuTemp?.enabled !== false && latest !== null) {
      const threshold = Number(alerts.gpuTemp?.thresholdPercent)
      if (Number.isFinite(threshold) && latest.gpuTemperatureC !== null) {
        conditions.set('gpuTemp', {
          ruleId: 'gpuTemp',
          scope: 'gpu',
          conditionKey: 'gpuTemp',
          value: latest.gpuTemperatureC,
          threshold,
          windowSeconds: null,
          exitBelow: exitBelowFor(threshold),
        })
      }
    }

    if (alerts.gpuPower?.enabled !== false && latest !== null) {
      const threshold = Number(alerts.gpuPower?.thresholdPercent)
      if (Number.isFinite(threshold) && latest.gpuPowerPercent !== null) {
        conditions.set('gpuPower', {
          ruleId: 'gpuPower',
          scope: 'gpu',
          conditionKey: 'gpuPower',
          value: latest.gpuPowerPercent,
          threshold,
          windowSeconds: null,
          exitBelow: exitBelowFor(threshold),
        })
      }
    }

    for (const condition of conditions.values()) {
      const evidence = evidenceForCondition(condition, snapshot)
      if (evidence !== null) condition.evidence = evidence
    }

    for (const [conditionKey, event] of [...this.active]) {
      if (!conditions.has(conditionKey)) this._finish(event, now)
    }

    for (const [conditionKey, condition] of conditions) {
      const active = this.active.get(conditionKey)
      if (active === undefined) {
        if (condition.value >= (condition.startAt ?? condition.threshold)) this._start(condition, now)
        continue
      }
      if (condition.value < condition.exitBelow) {
        this._finish(active, now)
        continue
      }
      const severity = condition.severity ?? severityFor(condition.value, condition.threshold)
      const updated = {
        ...active,
        severity,
        lastSeenAt: now,
        peak: Math.max(active.peak, condition.value),
        lastValue: condition.value,
        threshold: condition.threshold,
        windowSeconds: condition.windowSeconds,
      }
      if (active.evidence === undefined || active.evidence === null) {
        if (condition.evidence !== undefined) updated.evidence = condition.evidence
      }
      this.events.set(updated.id, updated)
      this.active.set(conditionKey, updated)
      this._emit(updated, severity !== active.severity)
    }

    this._prune(now)
  }

  snapshot() {
    const active = [...this.active.values()].sort((left, right) => (
      Number(right.severity === 'critical') - Number(left.severity === 'critical')
      || right.startedAt - left.startedAt
    ))
    return {
      level: active.some(event => event.severity === 'critical')
        ? 'critical'
        : active.length > 0 ? 'warning' : 'normal',
      activeCount: active.length,
      active,
    }
  }

  recentEvents(limit = 100) {
    return [...this.events.values()]
      .sort((left, right) => (right.endedAt ?? right.lastSeenAt) - (left.endedAt ?? left.lastSeenAt))
      .slice(0, limit)
  }

  reset(now = this.now()) {
    for (const event of [...this.active.values()]) this._finish(event, now)
  }
}
