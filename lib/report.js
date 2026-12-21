export const REPORT_WINDOW_MS = 24 * 60 * 60_000

function finite(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function peakOf(samples, key) {
  let result = null
  for (const sample of samples) {
    const value = finite(sample?.[key])
    if (value === null) continue
    if (result === null || value > result.value) result = { value, t: sample.t }
  }
  return result
}

function diskPeaks(samples) {
  const result = {}
  for (const sample of samples) {
    for (const [id, raw] of Object.entries(sample?.disks ?? {})) {
      const value = finite(raw)
      if (value === null) continue
      if (result[id] === undefined || value > result[id].value) result[id] = { value, t: sample.t }
    }
  }
  return result
}

/**
 * Summarize the most recent rolling 24 hours. This is a rolling window, not a
 * natural-day ledger; the caller supplies the same minute history used by charts.
 */
export function buildDailyReport({ now = Date.now(), samples = [], events = [] } = {}) {
  const from = now - REPORT_WINDOW_MS
  const recentSamples = (Array.isArray(samples) ? samples : [])
    .filter(sample => finite(sample?.t) !== null && sample.t >= from && sample.t <= now)
    .sort((left, right) => left.t - right.t)
  const recentEvents = (Array.isArray(events) ? events : [])
    .filter(event => {
      if (!event || typeof event !== 'object') return false
      const last = finite(event.endedAt) ?? finite(event.lastSeenAt)
      return last !== null && last >= from
    })

  const eventSummary = {
    total: recentEvents.length,
    warning: recentEvents.filter(event => event.severity !== 'critical').length,
    critical: recentEvents.filter(event => event.severity === 'critical').length,
    active: recentEvents.filter(event => event.endedAt === null).length,
    durationMs: 0,
    firstAt: null,
    lastAt: null,
    byRule: {},
  }
  for (const event of recentEvents) {
    const rule = typeof event.ruleId === 'string' ? event.ruleId : 'unknown'
    eventSummary.byRule[rule] = (eventSummary.byRule[rule] ?? 0) + 1
    const startedAt = finite(event.startedAt) ?? finite(event.lastSeenAt) ?? from
    const endAt = finite(event.endedAt) ?? now
    const start = Math.max(startedAt, from)
    const end = Math.min(endAt, now)
    if (end >= start) {
      eventSummary.durationMs += end - start
      eventSummary.firstAt = eventSummary.firstAt === null
        ? start
        : Math.min(eventSummary.firstAt, start)
      eventSummary.lastAt = eventSummary.lastAt === null
        ? end
        : Math.max(eventSummary.lastAt, end)
    }
  }

  return {
    generatedAt: now,
    windowSeconds: REPORT_WINDOW_MS / 1000,
    sampleCount: recentSamples.length,
    firstSampleAt: recentSamples.length > 0 ? recentSamples[0].t : null,
    lastSampleAt: recentSamples.length > 0 ? recentSamples[recentSamples.length - 1].t : null,
    eventSummary,
    peaks: {
      cpu: peakOf(recentSamples, 'cpu'),
      memoryPressure: peakOf(recentSamples, 'memoryPressure'),
      gpuMax: peakOf(recentSamples, 'gpuMax'),
      gpuTemperatureC: peakOf(recentSamples, 'gpuTemperatureC'),
      gpuPowerPercent: peakOf(recentSamples, 'gpuPowerPercent'),
      networkTotal: peakOf(recentSamples, 'networkTotal'),
      disks: diskPeaks(recentSamples),
    },
  }
}
