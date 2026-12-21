export const MIN_FORECAST_SPAN_MS = 10 * 60_000
export const DISK_FORECAST_HORIZON_MS = 7 * 24 * 60 * 60_000
const MIN_MEMORY_SLOPE_PERCENT_PER_HOUR = 0.1

function finite(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function round(value, digits) {
  const scale = 10 ** digits
  return Math.round(value * scale) / scale
}

function makePoints(samples, getter) {
  const points = []
  for (const sample of Array.isArray(samples) ? samples : []) {
    const t = finite(sample?.t)
    const value = t === null ? null : finite(getter(sample))
    if (t !== null && value !== null) points.push({ t, value })
  }
  points.sort((left, right) => left.t - right.t)
  return points
}

function trendFor(points) {
  if (points.length < 3) {
    return {
      ready: false,
      sampleCount: points.length,
      spanMs: points.length > 1 ? points[points.length - 1].t - points[0].t : 0,
      slopePerHour: null,
      confidence: null,
    }
  }
  const first = points[0]
  const last = points[points.length - 1]
  const spanMs = last.t - first.t
  const expected = Math.floor(spanMs / 60_000) + 1
  if (spanMs < MIN_FORECAST_SPAN_MS || points.length < Math.max(3, Math.ceil(expected * 0.5))) {
    return { ready: false, sampleCount: points.length, spanMs, slopePerHour: null, confidence: null }
  }

  let sumX = 0
  let sumY = 0
  let sumXX = 0
  let sumXY = 0
  let sumYY = 0
  const n = points.length
  for (const point of points) {
    const x = (point.t - first.t) / 3_600_000
    const y = point.value
    sumX += x
    sumY += y
    sumXX += x * x
    sumXY += x * y
    sumYY += y * y
  }
  const denominator = n * sumXX - sumX * sumX
  const slopePerHour = denominator > 0
    ? (n * sumXY - sumX * sumY) / denominator
    : 0
  const meanY = sumY / n
  const varianceY = sumYY - n * meanY * meanY
  const covariance = n * sumXY - sumX * sumY
  const r2 = varianceY > 0 && denominator > 0
    ? Math.max(0, Math.min(1, (covariance * covariance) / (denominator * varianceY)))
    : 0
  const coverage = points.length / Math.max(1, expected)
  const confidence = r2 >= 0.8 && coverage >= 0.8
    ? 'high'
    : r2 >= 0.5 && coverage >= 0.6
      ? 'medium'
      : 'low'
  return {
    ready: true,
    sampleCount: n,
    spanMs,
    slopePerHour,
    confidence,
  }
}

function emptyTrend(state, points, extra = {}) {
  return {
    state,
    sampleCount: points.length,
    spanMs: points.length > 1 ? points[points.length - 1].t - points[0].t : 0,
    ...extra,
  }
}

/**
 * Turn the persisted minute history into conservative, window-based forecasts.
 * A reading is only produced after ten minutes of reasonably dense samples.
 */
export function analyzeForecasts(history, { memoryThresholdPercent = 85 } = {}) {
  const samples = history && typeof history.samplesFor === 'function'
    ? history.samplesFor('1h')
    : []
  const latest = history && typeof history.latestSample === 'function'
    ? history.latestSample()
    : null

  const diskIds = new Set()
  for (const sample of Array.isArray(samples) ? samples : []) {
    for (const id of Object.keys(sample?.diskFreeBytes ?? {})) diskIds.add(id)
  }
  for (const id of Object.keys(latest?.diskFreeBytes ?? {})) diskIds.add(id)

  const disk = {}
  for (const id of diskIds) {
    const points = makePoints(samples, sample => sample.diskFreeBytes?.[id])
    const latestFree = points.length > 0 ? points[points.length - 1].value : finite(latest?.diskFreeBytes?.[id])
    const trend = trendFor(points)
    if (!trend.ready) {
      disk[id] = emptyTrend('collecting', points, {
        freeBytes: latestFree,
        slopeBytesPerHour: null,
        etaMs: null,
        confidence: null,
      })
      continue
    }
    const slopeBytesPerHour = round(trend.slopePerHour, 2)
    if (slopeBytesPerHour >= 0) {
      disk[id] = emptyTrend('stable', points, {
        freeBytes: latestFree,
        slopeBytesPerHour,
        etaMs: null,
        confidence: null,
      })
      continue
    }
    const etaMs = latestFree === null ? null : (latestFree / -slopeBytesPerHour) * 3_600_000
    disk[id] = emptyTrend('forecast', points, {
      freeBytes: latestFree,
      slopeBytesPerHour,
      etaMs,
      beyondHorizon: etaMs !== null && etaMs > DISK_FORECAST_HORIZON_MS,
      confidence: trend.confidence,
    })
  }

  const memoryPoints = makePoints(samples, sample => sample.memoryPressure)
  const memoryTrend = trendFor(memoryPoints)
  let memory
  if (!memoryTrend.ready) {
    memory = emptyTrend('collecting', memoryPoints, {
      currentPressure: memoryPoints.length > 0 ? memoryPoints[memoryPoints.length - 1].value : null,
      thresholdPercent: memoryThresholdPercent,
      slopePercentPerHour: null,
      etaMs: null,
      confidence: null,
    })
  } else {
    const slopePercentPerHour = round(memoryTrend.slopePerHour, 2)
    const currentPressure = memoryPoints[memoryPoints.length - 1].value
    const stable = Math.abs(slopePercentPerHour) < MIN_MEMORY_SLOPE_PERCENT_PER_HOUR
    const state = stable ? 'stable' : slopePercentPerHour > 0 ? 'rising' : 'falling'
    let etaMs = null
    if (state === 'rising') {
      const remaining = Math.max(0, memoryThresholdPercent - currentPressure)
      etaMs = remaining === 0 ? 0 : (remaining / slopePercentPerHour) * 3_600_000
    }
    memory = emptyTrend(state, memoryPoints, {
      currentPressure,
      thresholdPercent: memoryThresholdPercent,
      slopePercentPerHour,
      etaMs,
      confidence: memoryTrend.confidence,
    })
  }

  return { disk, memory }
}
