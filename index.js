import { SystemMonitor } from './lib/monitor.js'

const SNAPSHOT_ROUTE = '/system-monitor/snapshot'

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
 * Host half: sample local resources and expose the latest sample to the owner
 * through one read-only, authenticated Web route.
 */
export function apply(ctx) {
  const monitor = new SystemMonitor()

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
}
