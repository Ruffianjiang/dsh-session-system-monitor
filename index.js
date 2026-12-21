import Schema from '@deepseek-ai/schemastery'
import { SystemMonitor } from './lib/monitor.js'

const SNAPSHOT_ROUTE = '/system-monitor/snapshot'
const RESET_ROUTE = '/system-monitor/reset'
export const DEFAULT_ELECTRICITY_PRICE = 0.5

/** Validate one user-facing electricity price in CNY per kWh. */
export function normalizeElectricityPrice(value) {
  const price = Number(value)
  if (!Number.isFinite(price) || price < 0 || price > 100) return DEFAULT_ELECTRICITY_PRICE
  return Math.round(price * 100) / 100
}

export const Config = Schema.object({
  electricityPriceYuanPerKwh: Schema.number()
    .min(0)
    .max(100)
    .step(0.01)
    .default(DEFAULT_ELECTRICITY_PRICE)
    .volatile()
    .description('电价（元/kWh / CNY per kWh）；默认 0.50'),
})

export const name = 'system-monitor'
export const inject = ['webServer']

function sendJson(response, status, payload) {
  response.statusCode = status
  response.setHeader('content-type', 'application/json; charset=utf-8')
  response.setHeader('cache-control', 'no-store')
  response.setHeader('x-content-type-options', 'nosniff')
  response.end(JSON.stringify(payload))
}

/**
 * Host half: sample local resources, expose the latest sample to the owner,
 * and let that owner reset the plugin's own accumulated statistics.
 */
export function apply(ctx, config = {}) {
  const priceField = config?.electricityPriceYuanPerKwh
  const readElectricityPrice = () => {
    let value = priceField
    if (value !== null && typeof value === 'object' && typeof value.get === 'function') value = value.get()
    return normalizeElectricityPrice(value)
  }
  const monitor = new SystemMonitor({ getElectricityPrice: readElectricityPrice })

  ctx.effect(() => {
    monitor.start()
    return () => monitor.stop()
  }, 'system-monitor: local sampling')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: SNAPSHOT_ROUTE,
    auth: 'required',
    handler: async (request, response, peer) => {
      if (peer?.principal?.kind !== 'owner') {
        sendJson(response, 403, { code: 'forbidden', message: 'Owner access required' })
        return
      }
      if (request.method !== 'GET') {
        response.setHeader('allow', 'GET')
        sendJson(response, 405, { code: 'method-not-allowed', message: 'Use GET' })
        return
      }
      try {
        sendJson(response, 200, await monitor.waitForSnapshot())
      } catch (error) {
        console.warn('[system-monitor] snapshot failed:', error)
        sendJson(response, 500, { code: 'sampling-failed', message: 'Could not read local system metrics' })
      }
    },
  }), 'system-monitor: snapshot route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: RESET_ROUTE,
    auth: 'required',
    handler: async (request, response, peer) => {
      if (peer?.principal?.kind !== 'owner') {
        sendJson(response, 403, { code: 'forbidden', message: 'Owner access required' })
        return
      }
      if (request.method !== 'POST') {
        response.setHeader('allow', 'POST')
        sendJson(response, 405, { code: 'method-not-allowed', message: 'Use POST' })
        return
      }
      const intent = request.headers?.['x-dsh-system-monitor']
      if (intent !== 'reset') {
        sendJson(response, 400, { code: 'reset-header-required', message: 'Missing reset intent header' })
        return
      }
      try {
        const result = monitor.resetStatistics()
        sendJson(response, 200, { ok: true, resetAt: result.resetAt })
      } catch (error) {
        console.warn('[system-monitor] reset failed:', error)
        sendJson(response, 500, { code: 'reset-failed', message: 'Could not reset monitor statistics' })
      }
    },
  }), 'system-monitor: reset route')
}
