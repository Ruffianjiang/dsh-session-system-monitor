import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import {
  SystemMonitor,
  cpuCoreTimes,
  cpuTimes,
  cpuUsage,
  emptySnapshot,
  parseProcNetDevInterfaces,
  parseProcNetRoute,
  parseNvidiaSmi,
  parseProcNetDev,
  perCoreCpuUsage,
} from '../lib/monitor.js'
import { apply } from '../index.js'

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

function makeResponse() {
  return {
    statusCode: 0,
    headers: {},
    body: '',
    ended: false,
    setHeader(name, value) { this.headers[name.toLowerCase()] = value },
    end(value = '') { this.body += value; this.ended = true },
  }
}

function setupHost() {
  const cleanups = []
  const routes = []
  const ctx = {
    effect(callback) {
      const cleanup = callback()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
      return cleanup
    },
    webServer: {
      register(route) {
        routes.push(route)
        return () => { route.disposed = true }
      },
    },
  }
  return {
    ctx,
    routes,
    dispose() {
      for (const cleanup of cleanups.splice(0).reverse()) cleanup()
    },
  }
}

function translate(dict) {
  return (key, params = {}) => String(dict[key] ?? key).replace(/\{(\w+)\}/g, (_, name) => (
    params[name] === undefined ? '' : String(params[name])
  ))
}

function collectNodes(node, predicate, found = []) {
  if (Array.isArray(node)) {
    for (const child of node) collectNodes(child, predicate, found)
    return found
  }
  if (node === null || node === undefined || typeof node !== 'object') return found
  if (predicate(node)) found.push(node)
  if (Array.isArray(node.children)) {
    for (const child of node.children) collectNodes(child, predicate, found)
  }
  return found
}

function createReactHarness() {
  const slots = []
  let cursor = 0
  let pendingEffects = []
  const React = {
    Fragment: Symbol('react.fragment'),
    createElement(type, props, ...children) {
      return { type, props: props ?? {}, children }
    },
    useState(initial) {
      const index = cursor++
      if (!(index in slots)) {
        slots[index] = { value: typeof initial === 'function' ? initial() : initial }
      }
      const slot = slots[index]
      return [
        slot.value,
        update => {
          slot.value = typeof update === 'function' ? update(slot.value) : update
        },
      ]
    },
    useEffect(effect, deps) {
      const index = cursor++
      const slot = slots[index] ?? (slots[index] = {})
      const same = Array.isArray(slot.deps) && Array.isArray(deps)
        && deps.length === slot.deps.length
        && deps.every((value, i) => Object.is(value, slot.deps[i]))
      if (!same) {
        slot.cleanup?.()
        slot.deps = deps
        slot.effect = effect
        slot.cleanup = undefined
        pendingEffects.push(slot)
      }
    },
  }

  function render(Component, props) {
    cursor = 0
    pendingEffects = []
    const tree = Component(props)
    const effects = pendingEffects.splice(0)
    for (const slot of effects) slot.cleanup = slot.effect()
    return tree
  }

  function cleanup() {
    for (const slot of slots) {
      if (typeof slot?.cleanup === 'function') slot.cleanup()
      if (slot) slot.cleanup = undefined
    }
  }

  function reset() {
    cleanup()
    slots.length = 0
    cursor = 0
    pendingEffects = []
  }

  function expand(node) {
    if (node === null || node === undefined || typeof node === 'boolean') return null
    if (Array.isArray(node)) return node.map(expand)
    if (typeof node !== 'object') return String(node)
    if (node.type === React.Fragment) return node.children.map(expand)
    if (typeof node.type === 'function') return expand(node.type(node.props))
    if (node.type === 'style') return null
    return { type: node.type, props: node.props, children: node.children.map(expand) }
  }

  function collect(node, result = { text: [], labels: [] }) {
    if (node === null || node === undefined) return result
    if (Array.isArray(node)) {
      for (const child of node) collect(child, result)
      return result
    }
    if (typeof node === 'string') {
      result.text.push(node)
      return result
    }
    if (node.props?.['aria-label']) result.labels.push(node.props['aria-label'])
    if (node.props?.title) result.labels.push(node.props.title)
    collect(node.children, result)
    return result
  }

  return { React, render, cleanup, reset, expand, collect }
}

test('CPU delta arithmetic handles busy, idle, and empty intervals', () => {
  const sample = [{ times: { user: 10, nice: 0, sys: 0, irq: 0, idle: 90 } }]
  assert.deepEqual(cpuTimes(sample), { idle: 90, total: 100 })
  assert.equal(cpuUsage({ idle: 100, total: 200 }, { idle: 140, total: 300 }), 60)
  assert.equal(cpuUsage({ idle: 50, total: 100 }, { idle: 50, total: 100 }), null)
  assert.equal(cpuUsage({ idle: 100, total: 200 }, { idle: 250, total: 300 }), 0)
})

test('per-core CPU deltas return individual busy percentages', () => {
  const cpus = [
    { times: { user: 10, nice: 0, sys: 0, irq: 0, idle: 90 } },
    { times: { user: 30, nice: 0, sys: 0, irq: 0, idle: 70 } },
  ]
  assert.deepEqual(cpuCoreTimes(cpus), [{ idle: 90, total: 100 }, { idle: 70, total: 100 }])
  assert.deepEqual(perCoreCpuUsage(
    [{ idle: 90, total: 100 }, { idle: 80, total: 100 }],
    [{ idle: 100, total: 200 }, { idle: 100, total: 150 }],
  ), [90, 60])
  assert.deepEqual(perCoreCpuUsage([{ idle: 50, total: 100 }], [{ idle: 50, total: 100 }]), [null])
})

test('nvidia-smi CSV parsing converts MiB and tolerates unavailable fields', () => {
  const parsed = parseNvidiaSmi([
    'NVIDIA GeForce RTX 3070 Ti, 20, 1896, 8192, 35.5, 57.17, 220',
    'NVIDIA Test GPU, [N/A], 100, 4096, 42, [N/A], [N/A]',
  ].join('\n'))
  assert.equal(parsed.length, 2)
  assert.deepEqual(parsed[0], {
    name: 'NVIDIA GeForce RTX 3070 Ti',
    percent: 20,
    memoryUsedBytes: 1896 * 1024 * 1024,
    memoryTotalBytes: 8192 * 1024 * 1024,
    temperatureC: 35.5,
    powerW: 57.2,
    powerLimitW: 220,
  })
  assert.equal(parsed[1].percent, null)
  assert.equal(parsed[1].powerW, null)
  assert.equal(parsed[1].powerLimitW, null)
  assert.equal(parsed[1].memoryTotalBytes, 4096 * 1024 * 1024)
})

test('Linux /proc/net/dev parsing skips loopback and sums rx/tx bytes', () => {
  const sample = [
    'Inter-|   Receive                                                |  Transmit',
    ' face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed',
    '    lo: 9999 1 0 0 0 0 0 0 9999 1 0 0 0 0 0 0',
    '  eth0: 1000 10 0 0 0 0 0 0 500 20 0 0 0 0 0 0',
    ' wlan0: 2000 11 0 0 0 0 0 0 600 21 0 0 0 0 0 0',
  ].join('\n')
  assert.deepEqual(parseProcNetDev(sample), { rx: 3000, tx: 1100 })
  assert.deepEqual(parseProcNetDevInterfaces(sample), [
    { name: 'eth0', rx: 1000, tx: 500 },
    { name: 'wlan0', rx: 2000, tx: 600 },
  ])
})

test('Linux /proc/net/route selects the lowest-metric IPv4 default route', () => {
  const route = [
    'Iface\tDestination\tGateway\tFlags\tRefCnt\tUse\tMetric\tMask\tMTU\tWindow\tIRTT',
    'eth0\t00000000\t0102A8C0\t0003\t0\t0\t100\t00000000\t0\t0\t0',
    'wlan0\t00000000\t0102A8C0\t0003\t0\t0\t50\t00000000\t0\t0\t0',
    'eth0\t0002A8C0\t00000000\t0001\t0\t0\t0\t00FFFFFF\t0\t0\t0',
  ].join('\n')
  assert.equal(parseProcNetRoute(route), 'wlan0')
  assert.equal(parseProcNetRoute('Iface Destination Gateway Flags RefCnt Use Metric Mask\n'), null)
})

test('package metadata and referenced local assets are present', () => {
  const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))
  assert.equal(pkg.name, 'dsh-session-system-monitor')
  assert.equal(pkg.version, '1.2.0')
  assert.equal(pkg.private, undefined)
  assert.equal(pkg.license, 'MIT')
  assert.equal(pkg.author, 'Ruffianjiang')
  assert.equal(pkg.repository.url, 'git+https://github.com/Ruffianjiang/dsh-session-system-monitor.git')
  assert.equal(pkg.homepage, 'https://github.com/Ruffianjiang/dsh-session-system-monitor#readme')
  assert.equal(pkg.engines.dsh, '^0.3.0-rc.3')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  for (const key of ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'locale/en.json', 'locale/zh.json', 'lib/monitor.js', 'README.md', 'LICENSE', '.gitignore']) {
    assert.equal(existsSync(path.join(root, key)), true, `${key} must exist`)
  }
  const icon = readFileSync(path.join(root, 'icon.svg'), 'utf8')
  assert.match(icon, /^<svg\b[^>]*width="36"[^>]*height="36"[^>]*viewBox="0 0 36 36"/)
  assert.doesNotMatch(icon, /<script|<style|<text|<image|<foreignObject|on\w+=/i)
  for (const locale of ['en', 'zh']) {
    const meta = JSON.parse(readFileSync(path.join(root, `locale/${locale}.json`), 'utf8')).meta
    assert.equal(typeof meta.title, 'string')
    assert.ok(meta.title.length > 0)
    assert.ok(meta.description.length > 40)
  }
})

test('client factory registers the Session panel section and matching zh/en dictionaries', async () => {
  const loaded = []
  const previousWindow = globalThis.window
  globalThis.window = { __ModuleLoader__: { load(definition) { loaded.push(definition) } } }
  try {
    const url = pathToFileURL(path.join(root, 'client.js')).href + `?test=${Date.now()}`
    await import(url)
  } finally {
    if (previousWindow === undefined) delete globalThis.window
    else globalThis.window = previousWindow
  }
  assert.equal(loaded.length, 1)
  assert.equal(loaded[0].id, 'dsh-session-system-monitor')

  const harness = createReactHarness()
  const plugin = loaded[0].factory(name => {
    if (name === 'react') return harness.React
    throw new Error(`Unexpected module request: ${name}`)
  })
  let dictionaries = null
  let registration = null
  let slotKey = null
  const cleanups = []
  const ctx = {
    effect(callback) {
      const cleanup = callback()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
      return cleanup
    },
    locale: {
      register(namespace, values) {
        assert.equal(namespace, 'system-monitor')
        dictionaries = values
        return () => {}
      },
      bind(namespace) {
        assert.equal(namespace, 'system-monitor')
        return translate(dictionaries.en)
      },
    },
    slots: {
      inject(key, callback) {
        slotKey = key
        return callback()
      },
      register(metadata, component) {
        registration = { metadata, component }
        return () => {}
      },
    },
  }
  plugin.apply(ctx)
  assert.equal(slotKey, 'conversation.session.panel.section')
  assert.equal(registration.metadata.name, 'conversation.session.panel.section')
  assert.equal(registration.metadata.id, 'system-monitor')
  assert.equal(registration.metadata.order, 50)
  assert.equal(typeof registration.metadata.label, 'function')
  assert.equal(registration.metadata.label(), 'System monitor')
  assert.equal(registration.metadata.locale, 'system-monitor')
  assert.deepEqual(Object.keys(dictionaries.zh).sort(), Object.keys(dictionaries.en).sort())
  const clientSource = readFileSync(path.join(root, 'client.js'), 'utf8')
  const usedLocaleKeys = new Set([...clientSource.matchAll(/\bt\('([^']+)'/g)].map(match => match[1]))
  assert.ok(usedLocaleKeys.size > 0)
  for (const key of usedLocaleKeys) {
    assert.equal(typeof dictionaries.en[key], 'string', `missing English locale key: ${key}`)
    assert.equal(typeof dictionaries.zh[key], 'string', `missing Chinese locale key: ${key}`)
  }

  const t = translate(dictionaries.en)
  const responseData = {
    ts: Date.now(),
    ready: true,
    stale: false,
    cpu: { model: 'Test CPU', cores: 8, percent: 25, perCore: [25, 10, 45, 5, 60, 20, 15, 30] },
    memory: {
      totalBytes: 16 * 1024 ** 3,
      usedBytes: 8 * 1024 ** 3,
      freeBytes: 8 * 1024 ** 3,
      percent: 50,
      availableBytes: 8 * 1024 ** 3,
      cacheBytes: 2 * 1024 ** 3,
      committedBytes: 9 * 1024 ** 3,
      commitLimitBytes: 24 * 1024 ** 3,
    },
    disks: [{
      id: 'C:',
      label: 'System',
      totalBytes: 100 * 1024 ** 3,
      usedBytes: 40 * 1024 ** 3,
      freeBytes: 60 * 1024 ** 3,
      percent: 40,
      readBps: 2048,
      writeBps: 4096,
    }],
    gpu: {
      source: 'nvidia-smi',
      error: false,
      gpus: [{
        name: 'Test GPU',
        percent: 10,
        memoryUsedBytes: 2 * 1024 ** 3,
        memoryTotalBytes: 8 * 1024 ** 3,
        temperatureC: 42,
        powerW: 20,
        powerLimitW: 300,
      }],
    },
    network: {
      downBps: 1200,
      upBps: 300,
      supported: true,
      error: false,
      defaultInterface: 'Test LAN',
      interfaces: [
        { name: 'Test LAN', downBps: 1000, upBps: 200 },
        { name: 'Test VPN', downBps: 200, upBps: 100 },
      ],
    },
  }
  let fetchCalls = []
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url, options) => {
    fetchCalls.push({ url, options })
    return { ok: true, status: 200, async json() { return responseData } }
  }
  try {
    let Component = registration.component
    function restartClient() {
      harness.cleanup()
      harness.reset()
      for (const cleanup of cleanups.splice(0)) cleanup()
      plugin.apply(ctx)
      Component = registration.component
    }
    const loadingTree = harness.render(Component, { t })
    const loadingView = harness.collect(harness.expand(loadingTree))
    assert.match(loadingView.text.join(' '), /Reading system stats/)
    await sleep(5)
    assert.equal(fetchCalls.length, 1)
    assert.equal(fetchCalls[0].url, 'system-monitor/snapshot')
    assert.equal(fetchCalls[0].options.cache, 'no-store')

    const dataTree = harness.render(Component, { t })
    const dataNodes = harness.expand(dataTree)
    const dataView = harness.collect(dataNodes)
    const text = dataView.text.join(' ')
    assert.match(text, /Watching trend…/)
    assert.match(text, /CPU/)
    assert.match(text, /25%/)
    assert.match(text, /Memory/)
    assert.match(text, /50%/)
    assert.match(text, /Disk C:/)
    assert.match(text, /40%/)
    assert.match(text, /GPU/)
    assert.match(text, /10%/)
    assert.match(text, /↓ 1\.17 KB\/s ↑ 300 B\/s/)
    assert.match(text, /Live · updates every 2 seconds/)
    assert.ok(dataView.labels.some(label => label.includes('System monitor, updates every 2 seconds')))
    assert.doesNotMatch(text, /Test CPU/)
    assert.doesNotMatch(text, /All network interfaces combined/)
    assert.doesNotMatch(text, /Collecting trend/)

    let buttons = collectNodes(dataNodes, node => node.type === 'button')
    assert.equal(buttons.length, 5)
    assert.ok(buttons.every(button => button.props['aria-expanded'] === false))
    for (const button of buttons) button.props.onClick()
    const openedTree = harness.render(Component, { t })
    const openedNodes = harness.expand(openedTree)
    const openedView = harness.collect(openedNodes)
    const openedText = openedView.text.join(' ')
    assert.match(openedText, /Test CPU/)
    assert.match(openedText, /8 logical cores/)
    assert.match(openedText, /Per-core usage/)
    assert.match(openedText, /8 GB used of 16 GB/)
    assert.match(openedText, /Available 8 GB/)
    assert.match(openedText, /Cached 2 GB/)
    assert.match(openedText, /Committed 9 GB \/ 24 GB/)
    assert.match(openedText, /System/)
    assert.match(openedText, /40 GB used of 100 GB/)
    assert.match(openedText, /Free 60 GB/)
    assert.match(openedText, /Read 2 KB\/s · write 4 KB\/s/)
    assert.match(openedText, /Test GPU/)
    assert.match(openedText, /VRAM 25% · 2 GB \/ 8 GB · 42°C · 20 W/)
    assert.match(openedText, /All network interfaces combined/)
    assert.match(openedText, /Test LAN \(default\): ↓ 1000 B\/s ↑ 200 B\/s/)
    assert.match(openedText, /Test VPN: ↓ 200 B\/s ↑ 100 B\/s/)
    assert.match(openedText, /Collecting trend…/)
    assert.ok(openedView.labels.includes('Core 1: 25%'))
    assert.ok(openedView.labels.includes('Core 8: 30%'))
    buttons = collectNodes(openedNodes, node => node.type === 'button')
    assert.ok(buttons.every(button => button.props['aria-expanded'] === true))

    harness.cleanup()
    harness.reset()
    const retainedTree = harness.render(Component, { t })
    const retainedText = harness.collect(harness.expand(retainedTree)).text.join(' ')
    assert.match(retainedText, /25%/)
    assert.match(retainedText, /All network interfaces combined/)
    assert.doesNotMatch(retainedText, /Reading system stats/)
    restartClient()
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      async json() { return { ...responseData, ts: 0, ready: false } },
    })
    harness.render(Component, { t })
    await sleep(5)
    const pendingTree = harness.render(Component, { t })
    const pendingView = harness.collect(harness.expand(pendingTree))
    assert.match(pendingView.text.join(' '), /Reading system stats/)
    assert.doesNotMatch(pendingView.text.join(' '), /25%/)

    restartClient()
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      async json() {
        return {
          ...responseData,
          gpu: { ...responseData.gpu, error: true, gpus: [{ ...responseData.gpu.gpus[0], percent: null }] },
          network: { downBps: null, upBps: null, supported: true, error: true },
        }
      },
    })
    harness.render(Component, { t })
    await sleep(5)
    const degradedTree = harness.render(Component, { t })
    const degradedNodesBeforeOpen = harness.expand(degradedTree)
    assert.match(harness.collect(degradedNodesBeforeOpen).text.join(' '), /Unavailable/)
    const degradedButtons = collectNodes(degradedNodesBeforeOpen, node => node.type === 'button')
    for (const button of degradedButtons) button.props.onClick()
    const degradedNodes = harness.expand(harness.render(Component, { t }))
    const degradedText = harness.collect(degradedNodes).text.join(' ')
    assert.match(degradedText, /Network speed is temporarily unavailable/)
    assert.match(degradedText, /Live GPU readings are temporarily unavailable/)

    restartClient()
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      async json() {
        return {
          ...responseData,
          gpu: {
            ...responseData.gpu,
            gpus: [{
              ...responseData.gpu.gpus[0],
              temperatureC: 90,
              powerW: 99,
              powerLimitW: 100,
            }],
          },
        }
      },
    })
    harness.render(Component, { t })
    await sleep(5)
    const hotTree = harness.render(Component, { t })
    const hotNodes = harness.expand(hotTree)
    const hotSummary = harness.collect(hotNodes).text.join(' ')
    assert.match(hotSummary, /GPU temperature high \(90°C\)/)
    assert.match(hotSummary, /1 more/)
    const hotGpuButton = collectNodes(hotNodes, node => node.type === 'button')
      .find(button => button.props['data-metric'] === 'gpu-0')
    assert.ok(hotGpuButton)
    hotGpuButton.props.onClick()
    const hotOpenedText = harness.collect(harness.expand(harness.render(Component, { t }))).text.join(' ')
    assert.match(hotOpenedText, /GPU power near or at limit \(99 W \/ 100 W\)/)
    assert.match(hotOpenedText, /VRAM 25% · 2 GB \/ 8 GB/)

    restartClient()
    const originalDateNow = Date.now
    const originalSetTimeout = globalThis.setTimeout
    let fakeNow = 1_800_000_000_000
    let fakePayload = { ...responseData, cpu: { ...responseData.cpu, percent: 90 } }
    try {
      Date.now = () => fakeNow
      globalThis.fetch = async () => {
        fakeNow += 5000
        return {
          ok: true,
          status: 200,
          async json() {
            return { ...fakePayload, ts: fakeNow }
          },
        }
      }
      globalThis.setTimeout = (callback, delay, ...args) => originalSetTimeout(
        callback,
        delay === 2000 ? 20 : delay,
        ...args,
      )
      harness.render(Component, { t })
      await sleep(500)
      const warningTree = harness.render(Component, { t })
      const warningNodes = harness.expand(warningTree)
      const warningText = harness.collect(warningNodes).text.join(' ')
      assert.match(warningText, /CPU busy for /)
      const sparkLines = collectNodes(warningNodes, node => node.type === 'polyline')
      assert.ok(sparkLines.length >= 5)
      assert.ok(sparkLines.every(line => !line.props.points.includes('NaN')))
      const warningButtons = collectNodes(warningNodes, node => node.type === 'button')
      const cpuButton = warningButtons.find(button => button.props['data-metric'] === 'cpu')
      assert.ok(cpuButton)
      cpuButton.props.onClick()
      const warningOpenedView = harness.collect(harness.expand(harness.render(Component, { t })))
      assert.match(warningOpenedView.text.join(' '), /Trend avg 90% · peak 90%/)

      fakePayload = { ...responseData, cpu: { ...responseData.cpu, percent: 25 } }
      await sleep(60)
      const normalText = harness.collect(harness.expand(harness.render(Component, { t }))).text.join(' ')
      assert.match(normalText, /Running normally/)
      assert.match(normalText, /Live · updates every 2 seconds/)

      fakePayload = {
        ...responseData,
        network: { downBps: null, upBps: null, supported: true, error: true },
      }
      await sleep(60)
      const partialText = harness.collect(harness.expand(harness.render(Component, { t }))).text.join(' ')
      assert.match(partialText, /Some metrics unavailable/)

      globalThis.fetch = async () => { throw new Error('offline') }
      await sleep(60)
      const staleText = harness.collect(harness.expand(harness.render(Component, { t }))).text.join(' ')
      assert.match(staleText, /Not updated\. Retrying…/)
      assert.doesNotMatch(staleText, /Live · updates every 2 seconds/)
    } finally {
      harness.cleanup()
      Date.now = originalDateNow
      globalThis.setTimeout = originalSetTimeout
    }
  } finally {
    harness.cleanup()
    if (previousFetch === undefined) delete globalThis.fetch
    else globalThis.fetch = previousFetch
    for (const cleanup of cleanups) cleanup()
  }
})

test('host snapshot route is exact, owner-only, no-store, and returns live metrics', { timeout: 30_000 }, async t => {
  const host = setupHost()
  t.after(() => host.dispose())
  apply(host.ctx)
  assert.equal(host.routes.length, 1)
  const route = host.routes[0]
  assert.equal(route.kind, 'exact')
  assert.equal(route.path, '/system-monitor/snapshot')
  assert.equal(route.auth, 'required')

  const denied = makeResponse()
  await route.handler({ method: 'GET' }, denied, { principal: { kind: 'guest' } })
  assert.equal(denied.statusCode, 403)
  assert.equal(JSON.parse(denied.body).code, 'forbidden')

  const wrongMethod = makeResponse()
  await route.handler({ method: 'POST' }, wrongMethod, { principal: { kind: 'owner' } })
  assert.equal(wrongMethod.statusCode, 405)
  assert.equal(wrongMethod.headers.allow, 'GET')

  const allowed = makeResponse()
  await route.handler({ method: 'GET' }, allowed, { principal: { kind: 'owner' } })
  assert.equal(allowed.statusCode, 200)
  assert.equal(allowed.headers['cache-control'], 'no-store')
  assert.equal(allowed.headers['content-type'], 'application/json; charset=utf-8')
  const payload = JSON.parse(allowed.body)
  assert.equal(typeof payload.ts, 'number')
  assert.equal(payload.ready, true)
  assert.equal(payload.stale, false)
  assert.ok(payload.cpu.cores > 0)
  assert.equal(typeof payload.cpu.percent, 'number')
  assert.ok(Array.isArray(payload.cpu.perCore))
  assert.equal(payload.cpu.perCore.length, payload.cpu.cores)
  assert.ok(payload.cpu.perCore.every(value => value === null
    || (typeof value === 'number' && value >= 0 && value <= 100)))
  assert.ok(payload.memory.totalBytes > 0)
  assert.equal(typeof payload.memory.percent, 'number')
  assert.equal(typeof payload.memory.availableBytes, 'number')
  assert.ok('cacheBytes' in payload.memory)
  assert.ok('committedBytes' in payload.memory)
  assert.ok('commitLimitBytes' in payload.memory)
  assert.ok(Array.isArray(payload.disks))
  assert.ok(payload.disks.length > 0)
  assert.ok(payload.disks[0].totalBytes > 0)
  assert.ok(payload.disks[0].percent >= 0 && payload.disks[0].percent <= 100)
  assert.ok('readBps' in payload.disks[0])
  assert.ok('writeBps' in payload.disks[0])
  assert.equal(payload.network.supported, process.platform === 'win32' || process.platform === 'linux')
  assert.equal(payload.network.error, false)
  assert.ok(Array.isArray(payload.network.interfaces))
  assert.ok('defaultInterface' in payload.network)
  assert.ok(payload.gpu && Array.isArray(payload.gpu.gpus))
  if (payload.gpu.gpus.length > 0) assert.ok('powerLimitW' in payload.gpu.gpus[0])

  host.dispose()
  assert.equal(route.disposed, true)
})

test('a monitor still preparing returns an unready snapshot instead of fake zeros', async t => {
  const monitor = new SystemMonitor({ firstDelayMs: 60_000 })
  t.after(() => monitor.stop())
  monitor.start()
  const pending = await monitor.waitForSnapshot(20)
  assert.equal(pending.ready, false)
  assert.equal(pending.ts, 0)
  assert.equal(pending.gpu.source, 'loading')
  assert.equal(pending.cpu.percent, null)
  assert.equal(pending.cpu.perCore, null)
  assert.equal(pending.memory.availableBytes, null)
  const empty = emptySnapshot()
  assert.equal(empty.ready, false)
  assert.equal(empty.network.error, false)
  assert.equal(empty.network.defaultInterface, null)
  assert.deepEqual(empty.network.interfaces, [])
})

test('live monitor refreshes CPU and network readings', { timeout: 30_000 }, async t => {
  const monitor = new SystemMonitor({ firstDelayMs: 150, intervalMs: 500 })
  t.after(() => monitor.stop())
  monitor.start()
  const first = await monitor.waitForSnapshot(8000)
  assert.equal(typeof first.ts, 'number')
  assert.ok(first.cpu.cores > 0)
  assert.equal(typeof first.cpu.percent, 'number')
  assert.ok(Array.isArray(first.cpu.perCore))
  assert.equal(first.cpu.perCore.length, first.cpu.cores)
  assert.ok(first.memory.totalBytes > 0)
  assert.ok(first.disks.length > 0)

  let latest = first
  const deadline = Date.now() + 12_000
  while (Date.now() < deadline) {
    latest = await monitor.waitForSnapshot(1000)
    if (latest.ts > first.ts && typeof latest.network.downBps === 'number' && typeof latest.network.upBps === 'number') break
    await sleep(200)
  }
  if (process.platform === 'win32' || process.platform === 'linux') {
    assert.equal(typeof latest.network.downBps, 'number')
    assert.equal(typeof latest.network.upBps, 'number')
    assert.ok(latest.network.downBps >= 0)
    assert.ok(latest.network.upBps >= 0)
    assert.ok(latest.network.interfaces.length > 0)
    assert.ok(latest.network.interfaces.every(iface => typeof iface.name === 'string' && iface.name.length > 0))
    assert.ok(latest.network.interfaces.some(iface => typeof iface.downBps === 'number'))
  }
  assert.ok(Array.isArray(latest.cpu.perCore))
  assert.equal(latest.cpu.perCore.length, latest.cpu.cores)
  assert.ok(latest.cpu.perCore.every(value => value === null
    || (typeof value === 'number' && value >= 0 && value <= 100)))
  if (process.platform === 'win32') {
    assert.equal(typeof latest.memory.cacheBytes, 'number')
    assert.equal(typeof latest.memory.committedBytes, 'number')
    assert.equal(typeof latest.memory.commitLimitBytes, 'number')
    assert.ok(latest.disks.some(disk => typeof disk.readBps === 'number'))
    assert.ok(latest.disks.some(disk => typeof disk.writeBps === 'number'))
    assert.equal(typeof latest.network.defaultInterface, 'string')
    assert.ok(latest.network.defaultInterface.length > 0)
  }
  assert.ok(latest.ts > first.ts)
  assert.ok(latest.cpu.percent >= 0 && latest.cpu.percent <= 100)
  if (latest.gpu.gpus.length > 0) {
    assert.ok(latest.gpu.gpus[0].name.length > 0)
  }
  console.log('LIVE_METRICS', JSON.stringify({
    ts: latest.ts,
    cpu: latest.cpu,
    memoryPercent: latest.memory.percent,
    disks: latest.disks.map(disk => ({
      id: disk.id,
      label: disk.label,
      percent: disk.percent,
      readBps: disk.readBps,
      writeBps: disk.writeBps,
    })),
    gpu: latest.gpu,
    network: latest.network,
    memory: latest.memory,
  }))

  const stoppedAt = monitor.latest.ts
  monitor.stop()
  assert.equal(monitor.interval, null)
  assert.equal(monitor.networkHelper, null)
  await sleep(800)
  assert.equal(monitor.latest.ts, stoppedAt, 'stopped monitor must not keep sampling')
})
