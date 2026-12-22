import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'
import {
  SystemMonitor,
  buildWindowsNetworkScript,
  cpuCoreTimes,
  cpuTimes,
  cpuUsage,
  emptySnapshot,
  parseProcNetDevInterfaces,
  parseProcNetRoute,
  parseNvidiaSmi,
  parseProcNetDev,
  parseWindowsDiskIo,
  perCoreCpuUsage,
} from '../lib/monitor.js'
import {
  apply,
  Config,
  DEFAULT_ELECTRICITY_PRICE,
  IDLE_SAMPLING_INTERVAL_MS,
  UI_ACTIVE_GRACE_MS,
  hasEnabledAlertRules,
  normalizeBudgetYuan,
  normalizeAlertDuration,
  normalizeAlertThreshold,
  normalizeBoundedInteger,
  normalizeElectricityPrice,
  normalizeSamplingInterval,
  readUiActivity,
} from '../index.js'
import {
  AlertEngine,
  DEFAULT_ALERT_SETTINGS,
  MonitorHistory,
  alertEventSchema,
  makeHistorySample,
} from '../lib/history.js'
import { analyzeForecasts, MIN_FORECAST_SPAN_MS } from '../lib/forecast.js'
import { makeBudgetCondition } from '../lib/budget.js'
import {
  advanceBudgetLedger,
  billingCycleFor,
  budgetLedgerView,
  normalizeBudgetStartDay,
  resetBudgetLedger,
} from '../lib/ledger.js'
import { isAlertScheduleActive } from '../lib/schedule.js'
import { ProcessTracker } from '../lib/process.js'
import { buildDailyReport, REPORT_WINDOW_MS } from '../lib/report.js'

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

test('Windows disk parsing keeps read/write latency and queue length', () => {
  const parsed = parseWindowsDiskIo([
    { n: 'c:', r: 2048, w: 4096, rl: 1.25, wl: 2.5, q: 3 },
    { n: 'D:', r: 0, w: 0, rl: null, wl: null, q: null },
  ])
  assert.deepEqual(parsed.get('C:'), {
    readBps: 2048,
    writeBps: 4096,
    readLatencyMs: 1.25,
    writeLatencyMs: 2.5,
    queueLength: 3,
  })
  assert.deepEqual(parsed.get('D:'), {
    readBps: 0,
    writeBps: 0,
    readLatencyMs: null,
    writeLatencyMs: null,
    queueLength: null,
  })
})

test('Windows helper loop cadence follows sampling interval', () => {
  assert.match(buildWindowsNetworkScript(2000), /\$interval = 2000/)
  assert.match(buildWindowsNetworkScript(5000), /\$interval = 5000/)
  assert.match(buildWindowsNetworkScript(1), /\$interval = 1000/)
  assert.match(buildWindowsNetworkScript(120000), /\$interval = 60000/)
  assert.doesNotMatch(buildWindowsNetworkScript(2000), /\$interval = 1000/)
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
  assert.equal(pkg.version, '1.8.2')
  assert.equal(pkg.private, undefined)
  assert.equal(pkg.license, 'SEE LICENSE IN LICENSE')
  assert.ok(pkg.files.includes('README.en.md'))
  assert.ok(pkg.files.includes('SECURITY.en.md'))
  assert.ok(pkg.files.includes('PERFORMANCE.md'))
  assert.ok(pkg.files.includes('RISK-ASSESSMENT.md'))
  assert.ok(pkg.files.includes('scripts'))
  assert.equal(pkg.author, 'Ruffianjiang')
  assert.equal(pkg.repository.url, 'git+https://github.com/Ruffianjiang/dsh-session-system-monitor.git')
  assert.equal(pkg.homepage, 'https://github.com/Ruffianjiang/dsh-session-system-monitor#readme')
  assert.equal(pkg.engines.dsh, '^0.3.0-rc.3')
  assert.equal(pkg.dependencies['@deepseek-ai/schemastery'], '~3.20.1')
  assert.equal(pkg.dependencies.zod, '4.6.6')
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  for (const key of ['index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'locale/en.json', 'locale/zh.json', 'lib/monitor.js', 'lib/history.js', 'lib/forecast.js', 'lib/process.js', 'lib/budget.js', 'lib/ledger.js', 'lib/schedule.js', 'lib/report.js', 'README.md', 'README.en.md', 'SECURITY.md', 'SECURITY.en.md', 'PERFORMANCE.md', 'RISK-ASSESSMENT.md', 'scripts/measure-v19-performance.ps1', 'LICENSE', '.gitignore']) {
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
  const licenseText = readFileSync(path.join(root, 'LICENSE'), 'utf8')
  assert.match(licenseText, /^MIT \+ NO CLAUDE License \(MITNC-1\.0\)\nSPDX-License-Identifier: LicenseRef-MITNC-1\.0/)
  assert.match(licenseText, /Copyright \(c\) 2026 Ruffianjiang/)
  assert.doesNotMatch(licenseText, /Copyright \(c\) 2026 The Shop/)
  const zhReadme = readFileSync(path.join(root, 'README.md'), 'utf8')
  const enReadme = readFileSync(path.join(root, 'README.en.md'), 'utf8')
  const zhSecurity = readFileSync(path.join(root, 'SECURITY.md'), 'utf8')
  const enSecurity = readFileSync(path.join(root, 'SECURITY.en.md'), 'utf8')
  assert.match(zhReadme, /\[English\]\(README\.en\.md\)/)
  assert.match(enReadme, /\[中文\]\(README\.md\)/)
  assert.match(zhReadme, /\[英语 README\]|\[English README\]/)
  assert.match(enReadme, /\[简体中文文档\]\(README\.md\)/)
  assert.match(zhSecurity, /\[English\]\(SECURITY\.en\.md\)/)
  assert.match(enSecurity, /\[中文\]\(SECURITY\.md\)/)
  assert.match(zhReadme, /MITNC-1\.0/)
  assert.match(enReadme, /MITNC-1\.0/)
})

test('monitor Config is volatile with sensible alert, sampling, visibility, and price defaults', () => {
  assert.equal(DEFAULT_ELECTRICITY_PRICE, 0.5)
  const parsed = Config({})
  assert.equal(typeof parsed.electricityPriceYuanPerKwh.get, 'function')
  assert.equal(parsed.electricityPriceYuanPerKwh.get(), 0.5)
  assert.equal(parsed.electricityBudgetEnabled.get(), false)
  assert.equal(parsed.electricityBudgetYuan.get(), 10)
  assert.equal(parsed.electricityBudgetMonthly.get(), true)
  assert.equal(parsed.electricityBudgetStartDay.get(), 1)
  assert.equal(parsed.samplingIntervalSeconds.get(), 2)
  assert.equal(parsed.alertCpuEnabled.get(), false)
  assert.equal(parsed.cpuThresholdPercent.get(), 85)
  assert.equal(parsed.cpuDurationSeconds.get(), 300)
  assert.equal(parsed.memoryPressureThresholdPercent.get(), 85)
  assert.equal(parsed.memoryDurationSeconds.get(), 300)
  assert.equal(parsed.diskThresholdPercent.get(), 90)
  assert.equal(parsed.alertMemoryEnabled.get(), false)
  assert.equal(parsed.alertDiskEnabled.get(), false)
  assert.equal(parsed.alertDiskSaturationEnabled.get(), false)
  assert.equal(parsed.diskLatencyThresholdMs.get(), 50)
  assert.equal(parsed.diskQueueThreshold.get(), 2)
  assert.equal(parsed.gpuThresholdPercent.get(), 90)
  assert.equal(parsed.gpuDurationSeconds.get(), 300)
  assert.equal(parsed.alertGpuEnabled.get(), false)
  assert.equal(parsed.alertProcessEnabled.get(), false)
  assert.equal(parsed.processCpuThresholdPercent.get(), 25)
  assert.equal(parsed.processMemoryThresholdPercent.get(), 20)
  assert.equal(parsed.processDurationSeconds.get(), 300)
  assert.equal(parsed.showCpu.get(), true)
  assert.equal(parsed.showProcesses.get(), true)
  assert.equal(parsed.hudTopbarEnabled.get(), true)
  assert.equal(parsed.hudSidebarEnabled.get(), true)
  assert.equal(parsed.hudActionsEnabled.get(), false)
  assert.equal(parsed.notifyEnabled.get(), false)
  assert.equal(parsed.notifyQuietEnabled.get(), false)
  assert.equal(parsed.notifyQuietStartHour.get(), 22)
  assert.equal(parsed.notifyQuietEndHour.get(), 7)
  assert.equal(parsed.alertScheduleEnabled.get(), false)
  assert.equal(parsed.alertScheduleStartHour.get(), 9)
  assert.equal(parsed.alertScheduleEndHour.get(), 18)
  assert.equal(parsed.alertScheduleWeekdaysOnly.get(), false)
  const configured = Config({ electricityPriceYuanPerKwh: 0.62 })
  assert.equal(configured.electricityPriceYuanPerKwh.get(), 0.62)
  const serialized = JSON.stringify(Config.toJSON())
  assert.match(serialized, /electricityPriceYuanPerKwh/)
  assert.match(serialized, /"volatile":true/)
  assert.match(serialized, /"min":0/)
  assert.match(serialized, /"max":100/)
  assert.equal(IDLE_SAMPLING_INTERVAL_MS, 30_000)
  assert.equal(UI_ACTIVE_GRACE_MS, 10_000)
  assert.equal(hasEnabledAlertRules(DEFAULT_ALERT_SETTINGS), false)
  assert.equal(hasEnabledAlertRules({ alerts: { cpu: { enabled: true } } }), true)
  assert.equal(hasEnabledAlertRules({ alerts: { cpu: { enabled: false } }, budget: { enabled: false } }), false)
  assert.equal(readUiActivity({ headers: { 'x-dsh-system-monitor-ui': 'ACTIVE' } }), 'active')
  assert.equal(readUiActivity({ headers: { 'x-dsh-system-monitor-ui': 'idle' } }), 'idle')
  assert.equal(readUiActivity({ headers: { 'x-dsh-system-monitor-ui': 'other' } }), null)
  assert.equal(normalizeElectricityPrice(0.62), 0.62)
  assert.equal(normalizeElectricityPrice(undefined), 0.5)
  assert.equal(normalizeElectricityPrice(-0.01), 0.5)
  assert.equal(normalizeElectricityPrice(100.01), 0.5)
  assert.equal(normalizeElectricityPrice(12.345), 12.35)
  assert.equal(normalizeBudgetYuan(undefined), 10)
  assert.equal(normalizeBudgetYuan(-1), 10)
  assert.equal(normalizeBudgetYuan(100000.01), 10)
  assert.equal(normalizeBudgetYuan('12.345'), 12.35)
  assert.equal(normalizeSamplingInterval(undefined), 2)
  assert.equal(normalizeSamplingInterval(5), 5)
  assert.equal(normalizeSamplingInterval(0), 2)
  assert.equal(normalizeSamplingInterval(99), 2)
  assert.equal(normalizeAlertThreshold(90, 85), 90)
  assert.equal(normalizeAlertThreshold(0, 85), 85)
  assert.equal(normalizeAlertThreshold(101, 85), 85)
  assert.equal(normalizeAlertDuration(undefined, 300), 300)
  assert.equal(normalizeAlertDuration(5, 300), 300)
  assert.equal(normalizeAlertDuration(900, 300), 900)
  assert.equal(normalizeBoundedInteger(undefined, 50, 1, 5000), 50)
  assert.equal(normalizeBoundedInteger(23.6, 50, 1, 5000), 24)
  assert.equal(normalizeBoundedInteger(0, 50, 1, 5000), 50)
  assert.equal(DEFAULT_ALERT_SETTINGS.alerts.gpuTemp.enabled, false)
  assert.equal(DEFAULT_ALERT_SETTINGS.alerts.gpuPower.enabled, false)
})

function syntheticSnapshot(ts, {
  cpu = 10,
  availableBytes = 500,
  totalBytes = 1000,
  committedBytes = 0,
  commitLimitBytes = 1000,
  disks = [{ id: 'C:', percent: 50, freeBytes: 500 }],
  gpus = [{ percent: 10, temperatureC: 50, powerW: 10, powerLimitW: 100 }],
  processes = undefined,
} = {}) {
  return {
    ts,
    cpu: { percent: cpu },
    memory: {
      totalBytes,
      availableBytes,
      usedBytes: totalBytes - availableBytes,
      percent: ((totalBytes - availableBytes) / totalBytes) * 100,
      committedBytes,
      commitLimitBytes,
    },
    disks,
    gpu: { gpus },
    network: { downBps: 0, upBps: 0 },
    energy: { cpuPowerW: 1, combinedSinceBootWh: 0, sinceResetWh: 0 },
    processes,
  }
}

function makeAlertEvent(ruleId, overrides = {}) {
  const now = Date.now()
  const threshold = ruleId === 'gpuPower' ? 95 : ruleId === 'disk' ? 90 : 85
  return {
    id: `${ruleId}-event`,
    ruleId,
    scope: ruleId === 'disk' ? 'C:' : ruleId === 'gpuTemp' || ruleId === 'gpuPower' ? 'gpu' : 'system',
    conditionKey: ruleId === 'disk' ? 'disk:C:' : ruleId,
    severity: 'warning',
    startedAt: now - 60_000,
    lastSeenAt: now,
    endedAt: null,
    peak: threshold + 2,
    lastValue: threshold + 2,
    threshold,
    windowSeconds: ['cpu', 'memory', 'gpu'].includes(ruleId) ? 300 : null,
    ...overrides,
  }
}

test('alert schedules support local windows, overnight ranges, and weekdays only', () => {
  const monday = new Date(2023, 0, 2, 10).getTime()
  assert.equal(new Date(monday).getDay(), 1)
  assert.equal(isAlertScheduleActive({ enabled: false }, monday), true)
  assert.equal(isAlertScheduleActive({ enabled: true, startHour: 9, endHour: 18 }, monday), true)
  assert.equal(isAlertScheduleActive({ enabled: true, startHour: 9, endHour: 18 }, new Date(2023, 0, 2, 18).getTime()), false)
  assert.equal(isAlertScheduleActive({ enabled: true, startHour: 22, endHour: 6 }, new Date(2023, 0, 2, 23).getTime()), true)
  assert.equal(isAlertScheduleActive({ enabled: true, startHour: 22, endHour: 6 }, new Date(2023, 0, 2, 5).getTime()), true)
  assert.equal(isAlertScheduleActive({ enabled: true, startHour: 22, endHour: 6 }, new Date(2023, 0, 2, 12).getTime()), false)
  assert.equal(isAlertScheduleActive({ enabled: true, startHour: 9, endHour: 9 }, new Date(2023, 0, 2, 3).getTime()), true)
  assert.equal(isAlertScheduleActive({ enabled: true, startHour: 9, endHour: 18, weekdaysOnly: true }, monday), true)
  assert.equal(isAlertScheduleActive({ enabled: true, startHour: 9, endHour: 18, weekdaysOnly: true }, new Date(2023, 0, 7, 10).getTime()), false)
  const enabled = { alerts: { cpu: { enabled: true } }, schedule: { enabled: true, startHour: 9, endHour: 18 } }
  assert.equal(hasEnabledAlertRules(enabled, monday), true)
  assert.equal(hasEnabledAlertRules(enabled, new Date(2023, 0, 2, 20).getTime()), false)
})

test('MonitorHistory keeps 5m/15m raw windows and a one-hour minute series', () => {
  const base = 1_800_000_000_000
  const history = new MonitorHistory({ rawRetentionMs: 16 * 60_000, minuteRetentionMs: 60 * 60_000 })
  let lastAdded = null
  for (let index = 0; index < 420; index += 1) {
    const sample = syntheticSnapshot(base + index * 10_000, { cpu: index % 2 === 0 ? 25 : 35 })
    lastAdded = history.add(sample)
    assert.ok(lastAdded)
  }
  const sample = makeHistorySample(syntheticSnapshot(base + 4_200_000, {
    availableBytes: 100,
    totalBytes: 1000,
    committedBytes: 900,
    commitLimitBytes: 1000,
  }))
  assert.equal(sample.cpu, 10)
  assert.equal(sample.memoryPressure, 90)
  assert.equal(sample.gpuTemperatureC, 50)
  assert.equal(sample.gpuPowerPercent, 10)
  const raw = history.samplesFor('5m')
  assert.ok(raw.length > 20)
  assert.ok(raw.length < 80)
  assert.ok(raw.every(item => Number.isFinite(item.t)))
  const long = history.samplesFor('1h')
  assert.ok(long.length >= 55 && long.length <= 61)
  assert.ok(long.every((item, index) => index === 0 || item.t > long[index - 1].t))
  assert.ok(history.rawSamples().length > 80)
  assert.ok(history.samplesFor('15m').length > raw.length)
  assert.ok(history.drainExpiredMinuteKeys().length > 0)
})

test('MonitorHistory restores recent raw history and drops expired raw samples', () => {
  const base = 1_800_000_000_000
  const history = new MonitorHistory()
  let latest = base
  for (let index = 0; index < 100; index += 1) {
    latest = base + index * 10_000
    history.add(syntheticSnapshot(latest))
  }
  const restored = new MonitorHistory()
  const copies = history.rawSamples().map(sample => ({ ...sample }))
  restored.restoreRaw([...copies, { ...copies[0], t: base - 20 * 60_000 }], latest)
  assert.ok(restored.rawSamples().length >= 95)
  assert.ok(restored.rawSamples().every(sample => sample.t >= latest - 16 * 60_000))
  assert.equal(restored.samplesFor('5m').length, history.samplesFor('5m').length)
  assert.equal(restored.latestSample().t, latest)
})

test('MonitorHistory aggregates 6h in five-minute buckets and 24h in hourly buckets', () => {
  const base = 1_800_000_000_000
  const history = new MonitorHistory()
  for (let index = 0; index < 180; index += 1) {
    history.add(syntheticSnapshot(base + index * 60_000, { cpu: index }))
  }
  const sixHours = history.samplesFor('6h')
  assert.equal(sixHours.length, 36)
  assert.equal(sixHours[0].t, base + 4 * 60_000)
  assert.equal(sixHours[0].cpu, 2)
  assert.equal(sixHours[35].t, base + 179 * 60_000)
  const day = history.samplesFor('24h')
  assert.equal(day.length, 3)
  assert.equal(day[0].cpu, 29.5)
  const oneHour = history.samplesFor('1h')
  assert.equal(oneHour.length, 61)
  assert.ok(sixHours.length < oneHour.length)
})

test('analyzeForecasts produces disk ETA and memory trend only after enough coverage', () => {
  const base = 1_800_000_000_000
  const history = new MonitorHistory()
  for (let index = 0; index <= 5; index += 1) {
    history.add(syntheticSnapshot(base + index * 60_000, {
      availableBytes: 1000 - index * 5,
      totalBytes: 1000,
      disks: [{ id: 'C:', percent: 50 + index, freeBytes: 120_000_000 - index * 1_000_000, totalBytes: 2_000_000_000 }],
    }))
  }
  const early = analyzeForecasts(history, { memoryThresholdPercent: 85 })
  assert.equal(early.disk['C:'].state, 'collecting')
  assert.equal(early.memory.state, 'collecting')
  assert.ok(early.disk['C:'].spanMs < MIN_FORECAST_SPAN_MS)

  for (let index = 6; index <= 11; index += 1) {
    history.add(syntheticSnapshot(base + index * 60_000, {
      availableBytes: 1000 - index * 5,
      totalBytes: 1000,
      disks: [{ id: 'C:', percent: 50 + index, freeBytes: 120_000_000 - index * 1_000_000, totalBytes: 2_000_000_000 }],
    }))
  }
  const forecast = analyzeForecasts(history, { memoryThresholdPercent: 85 })
  assert.equal(forecast.disk['C:'].state, 'forecast')
  assert.ok(forecast.disk['C:'].etaMs > 0)
  assert.ok(forecast.disk['C:'].etaMs < 2 * 60 * 60_000)
  assert.equal(forecast.disk['C:'].confidence, 'high')
  assert.equal(forecast.memory.state, 'rising')
  assert.ok(forecast.memory.slopePercentPerHour > 0)
  assert.ok(forecast.memory.etaMs > 0)
  assert.equal(forecast.memory.thresholdPercent, 85)
})

test('analyzeForecasts keeps flat disk and memory readings stable', () => {
  const base = 1_800_000_000_000
  const history = new MonitorHistory()
  for (let index = 0; index <= 11; index += 1) {
    history.add(syntheticSnapshot(base + index * 60_000, { availableBytes: 500, totalBytes: 1000 }))
  }
  const forecast = analyzeForecasts(history, { memoryThresholdPercent: 85 })
  assert.equal(forecast.disk['C:'].state, 'stable')
  assert.equal(forecast.memory.state, 'stable')
  assert.equal(forecast.memory.etaMs, null)
})

test('ProcessTracker keeps the same PID and start time across the full duration', () => {
  const base = 1_800_000_000_000
  const tracker = new ProcessTracker()
  const settings = {
    samplingIntervalSeconds: 10,
    alerts: {
      process: {
        enabled: true,
        cpuThresholdPercent: 20,
        memoryThresholdPercent: 20,
        durationSeconds: 30,
      },
    },
  }
  const processAt = startedAt => [{
    name: 'Long App',
    pid: 42,
    cpuPercent: 30,
    memoryBytes: 300,
    startedAt,
  }]
  const step = (ms, startedAt) => tracker.observe(syntheticSnapshot(base + ms, {
    totalBytes: 1000,
    processes: { topCpu: processAt(startedAt), topMemory: processAt(startedAt) },
  }), settings)

  assert.equal(step(0, 1000).length, 0)
  assert.equal(step(10_000, 1000).length, 0)
  assert.equal(step(20_000, 1000).length, 0)
  const conditions = step(30_000, 1000)
  assert.deepEqual(conditions.map(condition => condition.ruleId).sort(), ['processCpu', 'processMemory'])
  const processCpu = conditions.find(condition => condition.ruleId === 'processCpu')
  assert.equal(processCpu.value, 30)
  assert.equal(processCpu.threshold, 20)
  assert.equal(processCpu.windowSeconds, 30)
  assert.equal(processCpu.evidence.processPid, 42)
  assert.equal(processCpu.evidence.processMemoryBytes, 300)
  assert.equal(step(40_000, 1000).length, 2)
  assert.equal(step(50_000, null).length, 0)
  // A reused PID with a different process start time starts a new track.
  assert.equal(step(60_000, 2000).length, 0)
  assert.equal(step(90_000, 2000).length, 2)
})

test('budget condition warns at 80%, escalates at 100%, and ends below 75%', () => {
  const base = 1_800_000_000_000
  const history = new MonitorHistory()
  let nextId = 0
  const alerts = new AlertEngine({
    history,
    getSettings: () => ({ samplingIntervalSeconds: 2, alerts: DEFAULT_ALERT_SETTINGS.alerts }),
    createId: () => `budget_event_${++nextId}`,
  })
  const atCost = (cost, offset) => {
    const snapshot = syntheticSnapshot(base + offset)
    snapshot.energy = { ...snapshot.energy, combinedSinceBootWh: cost * 1000, sinceResetWh: null }
    return snapshot
  }
  const evaluate = (cost, offset) => {
    const snapshot = atCost(cost, offset)
    const condition = makeBudgetCondition(snapshot, {
      enabled: true,
      budgetYuan: 10,
      priceYuanPerKwh: 1,
    })
    assert.ok(condition)
    alerts.evaluate(snapshot, [condition])
  }

  evaluate(7.5, 0)
  assert.equal(alerts.snapshot().activeCount, 0)
  evaluate(8, 1)
  assert.equal(alerts.snapshot().active[0].ruleId, 'electricityBudget')
  assert.equal(alerts.snapshot().active[0].severity, 'warning')
  evaluate(10, 2)
  assert.equal(alerts.snapshot().active[0].severity, 'critical')
  evaluate(7.4, 3)
  assert.equal(alerts.snapshot().activeCount, 0)
  assert.equal(alerts.recentEvents().filter(event => event.ruleId === 'electricityBudget').length, 1)
  assert.equal(makeBudgetCondition(atCost(9, 4), { enabled: false, budgetYuan: 10, priceYuanPerKwh: 1 }), null)
  assert.equal(makeBudgetCondition(atCost(9, 4), {
    enabled: true,
    budgetYuan: 10,
    priceYuanPerKwh: 1,
    energyWh: null,
  }), null)
  assert.equal(makeBudgetCondition(atCost(9, 4), {
    enabled: true,
    budgetYuan: 10,
    priceYuanPerKwh: 1,
    energyWh: 2000,
  }).value, 2)
})

test('budget ledger rolls billing cycles, accumulates counters, and serializes safely', () => {
  const startDay = 5
  assert.equal(normalizeBudgetStartDay(0), 1)
  assert.equal(normalizeBudgetStartDay(28), 28)
  assert.equal(normalizeBudgetStartDay(29), 1)
  const mid = new Date(2026, 11, 20, 12).getTime()
  const cycle = billingCycleFor(mid, startDay)
  assert.equal(new Date(cycle.startAt).getDate(), 5)
  assert.equal(new Date(cycle.startAt).getHours(), 0)
  assert.equal(new Date(cycle.endAt).getDate(), 5)
  assert.equal(new Date(cycle.endAt).getHours(), 0)
  assert.equal(new Date(billingCycleFor(new Date(2026, 11, 4, 12).getTime(), startDay).startAt).getMonth(), 10)

  let ledger = advanceBudgetLedger(null, { nowMs: mid, combinedWh: 100, period: 'monthly', startDay })
  assert.equal(ledger.periodWh, 0)
  assert.equal(ledger.lastCounterWh, 100)
  ledger = advanceBudgetLedger(ledger, { nowMs: mid + 2000, combinedWh: 105, period: 'monthly', startDay })
  assert.equal(ledger.periodWh, 5)
  ledger = advanceBudgetLedger(ledger, { nowMs: mid + 4000, combinedWh: 105, period: 'monthly', startDay })
  assert.equal(ledger.periodWh, 5)
  ledger = advanceBudgetLedger(ledger, { nowMs: mid + 6000, combinedWh: 3, period: 'monthly', startDay })
  assert.equal(ledger.periodWh, 8)
  const nextStart = cycle.endAt + 1000
  ledger = advanceBudgetLedger(ledger, { nowMs: nextStart, combinedWh: 4, period: 'monthly', startDay })
  assert.equal(ledger.periodWh, 0)
  assert.equal(ledger.cycleStartAt, billingCycleFor(nextStart, startDay).startAt)
  const restored = advanceBudgetLedger(JSON.parse(JSON.stringify(ledger)), {
    nowMs: nextStart + 500,
    combinedWh: 6,
    period: 'monthly',
    startDay,
  })
  assert.equal(restored.periodWh, 2)
  assert.equal(restored.lastCounterWh, 6)
  const reset = resetBudgetLedger(ledger, { nowMs: nextStart + 1000, combinedWh: 4, period: 'monthly', startDay })
  assert.equal(reset.periodWh, 0)
  assert.equal(reset.cycleStartAt, ledger.cycleStartAt)
  assert.equal(reset.resetAt, nextStart + 1000)
  const view = budgetLedgerView(reset)
  assert.equal(view.lastCounterWh, undefined)
  assert.equal(view.mode, 'monthly')
  assert.equal(view.periodWh, 0)
  const cumulative = advanceBudgetLedger(null, { nowMs: mid, combinedWh: 50, period: 'cumulative' })
  assert.equal(cumulative.mode, 'cumulative')
  assert.equal(cumulative.cycleEndAt, null)
})

test('buildDailyReport summarizes rolling 24h samples and events', () => {
  const now = 1_800_000_000_000
  const sampleAt = (t, cpu, availableBytes, diskPercent, gpuPercent) => makeHistorySample(syntheticSnapshot(t, {
    cpu,
    availableBytes,
    totalBytes: 1000,
    disks: [{ id: 'C:', percent: diskPercent, freeBytes: 500 }],
    gpus: [{ percent: gpuPercent, temperatureC: 50, powerW: 10, powerLimitW: 100 }],
  }))
  const samples = [
    sampleAt(now - 23 * 3_600_000, 10, 500, 40, 20),
    sampleAt(now - 3_600_000, 80, 100, 90, 60),
    sampleAt(now - 1000, 30, 400, 50, 10),
    sampleAt(now - REPORT_WINDOW_MS - 1000, 99, 100, 99, 99),
  ]
  const event = (id, ruleId, severity, startedAt, endedAt) => ({
    id,
    ruleId,
    severity,
    scope: 'system',
    conditionKey: id,
    startedAt,
    lastSeenAt: endedAt ?? now - 500,
    endedAt,
    peak: 90,
    lastValue: 90,
    threshold: 85,
    windowSeconds: 300,
  })
  const events = [
    event('old', 'cpu', 'warning', now - REPORT_WINDOW_MS - 120_000, now - REPORT_WINDOW_MS - 60_000),
    event('recent-cpu', 'cpu', 'critical', now - 3_600_000, now - 3_500_000),
    event('active-process', 'processCpu', 'warning', now - 60_000, null),
  ]
  const report = buildDailyReport({ now, samples, events })
  assert.equal(report.windowSeconds, REPORT_WINDOW_MS / 1000)
  assert.equal(report.generatedAt, now)
  assert.equal(report.sampleCount, 3)
  assert.equal(report.firstSampleAt, now - 23 * 3_600_000)
  assert.equal(report.lastSampleAt, now - 1000)
  assert.equal(report.peaks.cpu.value, 80)
  assert.equal(report.peaks.cpu.t, now - 3_600_000)
  assert.equal(report.peaks.gpuMax.value, 60)
  assert.equal(report.peaks.disks['C:'].value, 90)
  assert.equal(report.eventSummary.total, 2)
  assert.equal(report.eventSummary.critical, 1)
  assert.equal(report.eventSummary.warning, 1)
  assert.equal(report.eventSummary.active, 1)
  assert.equal(report.eventSummary.durationMs, 160_000)
  assert.equal(report.eventSummary.firstAt, now - 3_600_000)
  assert.equal(report.eventSummary.lastAt, now)
  assert.equal(report.eventSummary.byRule.cpu, 1)
  assert.equal(report.eventSummary.byRule.processCpu, 1)
})

test('AlertEngine opens, escalates, and resolves sustained and immediate events', () => {
  const base = 1_800_000_000_000
  const settings = {
    samplingIntervalSeconds: 10,
    alerts: {
      ...DEFAULT_ALERT_SETTINGS.alerts,
      cpu: { enabled: true, thresholdPercent: 80, durationSeconds: 30 },
      memory: { ...DEFAULT_ALERT_SETTINGS.alerts.memory, enabled: false },
      disk: { enabled: true, thresholdPercent: 90 },
      gpu: { ...DEFAULT_ALERT_SETTINGS.alerts.gpu, enabled: false },
      gpuTemp: { ...DEFAULT_ALERT_SETTINGS.alerts.gpuTemp, enabled: false },
      gpuPower: { ...DEFAULT_ALERT_SETTINGS.alerts.gpuPower, enabled: false },
    },
  }
  const history = new MonitorHistory()
  let nextId = 0
  const changed = []
  const alerts = new AlertEngine({
    history,
    getSettings: () => settings,
    createId: () => `test_event_${++nextId}`,
    onChange: event => changed.push(event),
  })
  const step = (offset, options) => {
    const snapshot = syntheticSnapshot(base + offset, options)
    history.add(snapshot)
    alerts.evaluate(snapshot)
  }

  step(0, { cpu: 90 })
  step(10_000, { cpu: 90 })
  step(20_000, { cpu: 90 })
  assert.equal(alerts.snapshot().activeCount, 0)
  step(30_000, {
    cpu: 90,
    processes: {
      topCpu: [{ name: 'Busy Process', pid: 4242, cpuPercent: 87.5, memoryBytes: 2048 }],
      topMemory: [],
    },
  })
  let active = alerts.snapshot().active
  assert.equal(active.length, 1)
  assert.equal(active[0].ruleId, 'cpu')
  assert.equal(active[0].severity, 'critical')
  assert.equal(active[0].startedAt, base + 30_000)
  assert.equal(active[0].evidence.processName, 'Busy Process')
  assert.equal(active[0].evidence.processPid, 4242)
  assert.equal(active[0].evidence.processCpuPercent, 87.5)
  assert.equal(alertEventSchema.safeParse(active[0]).success, true)
  assert.ok(changed.some(event => event.id === active[0].id))

  step(40_000, { cpu: 90 })
  step(50_000, { cpu: 0 })
  assert.equal(alerts.snapshot().activeCount, 0)
  const cpuEvents = alerts.recentEvents().filter(event => event.ruleId === 'cpu')
  assert.equal(cpuEvents.length, 1)
  assert.equal(cpuEvents[0].endedAt, base + 50_000)

  step(60_000, { cpu: 50, disks: [{ id: 'C:', percent: 92, freeBytes: 500, totalBytes: 2000 }] })
  active = alerts.snapshot().active
  assert.equal(active.length, 1)
  assert.equal(active[0].ruleId, 'disk')
  assert.equal(active[0].severity, 'warning')
  assert.equal(active[0].evidence.freeBytes, 500)
  assert.equal(active[0].evidence.totalBytes, 2000)
  step(70_000, { cpu: 50, disks: [{ id: 'C:', percent: 96, freeBytes: 500 }] })
  active = alerts.snapshot().active
  assert.equal(active[0].severity, 'critical')
  step(80_000, { cpu: 50, disks: [{ id: 'C:', percent: 84, freeBytes: 500 }] })
  assert.equal(alerts.snapshot().activeCount, 0)
  assert.equal(alerts.recentEvents().filter(event => event.ruleId === 'disk').length, 1)
  assert.equal(alerts.recentEvents().filter(event => event.ruleId === 'disk')[0].endedAt, base + 80_000)

  // Resetting closes active events without deleting their recorded history.
  step(90_000, { cpu: 50, disks: [{ id: 'C:', percent: 99, freeBytes: 500 }] })
  const activeBeforeReset = alerts.snapshot().active
  assert.equal(activeBeforeReset.length, 1)
  alerts.reset(base + 95_000)
  assert.equal(alerts.snapshot().activeCount, 0)
  assert.equal(alerts.recentEvents().filter(event => event.id === activeBeforeReset[0].id)[0].endedAt, base + 95_000)
})

test('AlertEngine opens disk saturation only when latency and queue are both high', () => {
  const base = 1_800_000_000_000
  const settings = {
    samplingIntervalSeconds: 10,
    alerts: {
      ...DEFAULT_ALERT_SETTINGS.alerts,
      cpu: { ...DEFAULT_ALERT_SETTINGS.alerts.cpu, enabled: false },
      memory: { ...DEFAULT_ALERT_SETTINGS.alerts.memory, enabled: false },
      gpu: { ...DEFAULT_ALERT_SETTINGS.alerts.gpu, enabled: false },
      disk: { ...DEFAULT_ALERT_SETTINGS.alerts.disk, enabled: false },
      diskSaturation: { enabled: true, latencyThresholdMs: 50, queueThreshold: 2 },
    },
  }
  const history = new MonitorHistory()
  let nextId = 0
  const alerts = new AlertEngine({
    history,
    getSettings: () => settings,
    createId: () => `saturation_event_${++nextId}`,
  })
  const step = (offset, disk) => {
    const snapshot = syntheticSnapshot(base + offset, { disks: [{ id: 'C:', percent: 40, ...disk }] })
    history.add(snapshot)
    alerts.evaluate(snapshot)
  }

  step(0, { readLatencyMs: 80, writeLatencyMs: 20, queueLength: 1 })
  assert.equal(alerts.snapshot().activeCount, 0)
  step(10_000, { readLatencyMs: 80, writeLatencyMs: 20, queueLength: 3 })
  assert.equal(alerts.snapshot().active[0].ruleId, 'diskSaturation')
  assert.equal(alerts.snapshot().active[0].evidence.queueLength, 3)
  assert.equal(alerts.snapshot().active[0].evidence.readLatencyMs, 80)
  step(20_000, { readLatencyMs: 80, writeLatencyMs: 20, queueLength: 1 })
  assert.equal(alerts.snapshot().activeCount, 0)
})

test('AlertEngine rehydrates unfinished events as resolved after a Host restart', () => {
  const base = 1_800_000_000_000
  const settings = {
    samplingIntervalSeconds: 10,
    alerts: {
      ...DEFAULT_ALERT_SETTINGS.alerts,
      cpu: { ...DEFAULT_ALERT_SETTINGS.alerts.cpu, enabled: false },
      memory: { ...DEFAULT_ALERT_SETTINGS.alerts.memory, enabled: false },
      disk: { ...DEFAULT_ALERT_SETTINGS.alerts.disk, enabled: false },
      gpu: { ...DEFAULT_ALERT_SETTINGS.alerts.gpu, enabled: false },
      gpuTemp: { ...DEFAULT_ALERT_SETTINGS.alerts.gpuTemp, enabled: false },
      gpuPower: { ...DEFAULT_ALERT_SETTINGS.alerts.gpuPower, enabled: false },
    },
  }
  const history = new MonitorHistory()
  const alerts = new AlertEngine({ history, getSettings: () => settings, now: () => base + 120_000 })
  alerts.restoreEvents([{
    id: 'persisted',
    ruleId: 'disk',
    scope: 'C:',
    conditionKey: 'disk:C:',
    severity: 'warning',
    startedAt: base,
    lastSeenAt: base + 60_000,
    endedAt: null,
    peak: 94,
    lastValue: 92,
    threshold: 90,
    windowSeconds: null,
  }])
  assert.equal(alerts.snapshot().activeCount, 0)
  const restored = alerts.recentEvents().find(event => event.id === 'persisted')
  assert.ok(restored)
  assert.equal(restored.endedAt, base + 60_000)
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
  const addedLanguages = []
  const registrations = new Map()
  const slotKeys = []
  const cleanups = []
  const defaultSettings = {
    electricityPriceYuanPerKwh: 0.5,
    electricityBudgetEnabled: false,
    electricityBudgetYuan: 10,
    electricityBudgetMonthly: true,
    electricityBudgetStartDay: 1,
    samplingIntervalSeconds: 2,
    alertCpuEnabled: false,
    cpuThresholdPercent: 85,
    cpuDurationSeconds: 300,
    alertMemoryEnabled: false,
    memoryPressureThresholdPercent: 85,
    memoryDurationSeconds: 300,
    alertDiskEnabled: false,
    diskThresholdPercent: 90,
    alertDiskSaturationEnabled: false,
    diskLatencyThresholdMs: 50,
    diskQueueThreshold: 2,
    alertGpuEnabled: false,
    gpuThresholdPercent: 90,
    gpuDurationSeconds: 300,
    alertProcessEnabled: false,
    processCpuThresholdPercent: 25,
    processMemoryThresholdPercent: 20,
    processDurationSeconds: 300,
    showCpu: true,
    showMemory: true,
    showDisks: true,
    showGpu: true,
    showNetwork: true,
    showProcesses: true,
    showEnergy: true,
    hudTopbarEnabled: true,
    hudSidebarEnabled: true,
    hudActionsEnabled: false,
    notifyEnabled: false,
    notifyQuietEnabled: false,
    notifyQuietStartHour: 22,
    notifyQuietEndHour: 7,
    alertScheduleEnabled: false,
    alertScheduleStartHour: 9,
    alertScheduleEndHour: 18,
    alertScheduleWeekdaysOnly: false,
  }
  let settingsValues = { ...defaultSettings, electricityPriceYuanPerKwh: 0.62 }
  let settingsRevision = 1
  const settingsListeners = new Set()
  const settingsMutations = []
  const settingsForm = {
    getSnapshot() {
      return {
        status: 'ready',
        value: { ...settingsValues },
        base: { ...defaultSettings },
        user: null,
        revision: settingsRevision,
        writable: true,
      }
    },
    subscribe(listener) {
      settingsListeners.add(listener)
      return () => settingsListeners.delete(listener)
    },
    async mutate(operations) {
      settingsMutations.push(operations)
      for (const operation of operations) {
        assert.equal(operation.path.length, 1)
        const field = operation.path[0]
        if (operation.op === 'set') settingsValues = { ...settingsValues, [field]: operation.value }
        else if (operation.op === 'unset') {
          settingsValues = { ...settingsValues, [field]: defaultSettings[field] }
        }
      }
      settingsRevision += 1
      for (const listener of [...settingsListeners]) listener()
      return true
    },
  }
  const configFormRequests = []
  const configForms = {
    get(namespace) {
      configFormRequests.push(namespace)
      return settingsForm
    },
  }
  const sidebarTabs = []
  let sidebarOpened = []
  const sidebarRight = {
    openTab(kind, options) {
      sidebarOpened.push({ kind, options })
    },
  }
  const sidebarRightTabs = {
    register(definition) {
      sidebarTabs.push(definition)
      return () => {}
    },
  }
  const ctx = {
    effect(callback) {
      const cleanup = callback()
      if (typeof cleanup === 'function') cleanups.push(cleanup)
      return cleanup
    },
    inject(names, callback) {
      return callback(ctx)
    },
    configForms,
    sidebarRight,
    sidebarRightTabs,
    locale: {
      register(namespace, values) {
        assert.equal(namespace, 'system-monitor')
        dictionaries = values
        return () => {}
      },
      addLanguage(input) {
        addedLanguages.push(input)
        return () => {}
      },
      bind(namespace) {
        assert.equal(namespace, 'system-monitor')
        return translate(dictionaries.en)
      },
    },
    slots: {
      inject(key, callback) {
        slotKeys.push(key)
        return callback()
      },
      register(metadata, component) {
        registrations.set(metadata.name, { metadata, component })
        return () => {}
      },
    },
  }
  plugin.apply(ctx)
  let registration = registrations.get('conversation.session.panel.section')
  const settingsRegistration = registrations.get('settings.section')
  const headerHudRegistration = registrations.get('conversation.session.header.utilities')
  const actionsHudRegistration = registrations.get('conversation.session.header.actions')
  const sidebarHudRegistration = registrations.get('sidebar.footer.action')
  const sidebarBodyRegistration = registrations.get('sidebar.right.pane.tab')
  assert.ok(registration)
  assert.ok(settingsRegistration)
  assert.ok(headerHudRegistration)
  assert.ok(actionsHudRegistration)
  assert.ok(sidebarHudRegistration)
  assert.ok(sidebarBodyRegistration)
  assert.equal(sidebarTabs.length, 1)
  assert.equal(sidebarTabs[0].id, 'dsh-session-system-monitor/monitor')
  assert.equal(sidebarTabs[0].kind, 'system-monitor-hud')
  assert.equal(sidebarTabs[0].title(), 'System monitor')
  assert.equal(sidebarBodyRegistration.metadata.key, 'dsh-session-system-monitor/monitor')
  assert.deepEqual(slotKeys.slice().sort(), [
    'conversation.session.header.actions',
    'conversation.session.header.utilities',
    'conversation.session.panel.section',
    'settings.section',
    'sidebar.footer.action',
    'sidebar.right.pane.tab',
  ])
  assert.deepEqual(configFormRequests, ['system-monitor'])
  assert.deepEqual(addedLanguages, [{ id: 'ja', label: '日本語', fallback: 'en' }])
  assert.equal(dictionaries.ja.title, 'システムモニター')
  assert.equal(settingsRegistration.metadata.id, 'system-monitor')
  assert.equal(settingsRegistration.metadata.order, 30)
  assert.equal(settingsRegistration.metadata.label(), 'System monitor')
  assert.equal(settingsRegistration.metadata.locale, 'system-monitor')
  assert.equal(typeof settingsRegistration.metadata.inject, 'function')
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
  assert.match(clientSource, /const HIDDEN_POLL_MS = 30_000/)
  assert.match(clientSource, /\['visibilitychange', 'focus', 'blur'\]/)
  assert.match(clientSource, /\.dsh-sysmon__row\[aria-expanded='true'\] \{[^}]*box-shadow: inset 3px 0 0 var\(--dsw-alias-brand-primary\)/)
  assert.match(clientSource, /\.dsh-sysmon__body \{[^}]*border: 1px solid var\(--dsw-alias-border-l1\)/)
  assert.match(clientSource, /\.dsh-sysmon__row \{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/)
  assert.match(clientSource, /\.dsh-sysmon__summary \{[^}]*grid-template-columns: repeat\(3, minmax\(0, 1fr\)\);/)
  assert.match(clientSource, /\.dsh-sysmon__value \{[^}]*text-align: center;/)
  assert.match(clientSource, /points: energyPoints,/)
  assert.doesNotMatch(clientSource, /--dsw-alias-label-tertiary/)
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
      readLatencyMs: 12.5,
      writeLatencyMs: 3,
      queueLength: 1,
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
    processes: {
      supported: true,
      topCpu: [
        { name: 'Busy App', pid: 1234, cpuPercent: 12.5, memoryBytes: 500 * 1024 ** 2 },
        { name: 'Browser', pid: 2345, cpuPercent: 4.2, memoryBytes: 1024 ** 3 },
        { name: 'Terminal', pid: 3456, cpuPercent: 1.1, memoryBytes: 200 * 1024 ** 2 },
      ],
      topMemory: [
        { name: 'Heavy App', pid: 4567, cpuPercent: 1.2, memoryBytes: 2 * 1024 ** 3 },
        { name: 'Browser', pid: 2345, cpuPercent: 4.2, memoryBytes: 1024 ** 3 },
        { name: 'Busy App', pid: 1234, cpuPercent: 12.5, memoryBytes: 500 * 1024 ** 2 },
      ],
    },
    energy: {
      supported: true,
      cpuSupported: true,
      gpuSupported: true,
      cpuSinceBootWh: 3337.8,
      gpuSinceDriverWh: 4207.6,
      combinedSinceBootWh: 7545.4,
      sinceResetWh: null,
      cpuPowerW: 42.8,
      gpuSupportedDevices: 1,
      gpuTotalDevices: 1,
      priceYuanPerKwh: 0.62,
      monitorStartedAt: Date.now() - 3_600_000,
      observedMs: 3_600_000,
      cpuBootAt: Date.now() - 7_200_000,
      resetAt: null,
    },
    alerts: {
      level: 'normal',
      activeCount: 0,
      active: [],
    },
    preferences: {
      samplingIntervalSeconds: 2,
      hud: { topbar: true, sidebar: true },
      budget: { enabled: true, limitYuan: 10 },
      visible: {
        cpu: true,
        memory: true,
        disks: true,
        gpu: true,
        network: true,
        processes: true,
        energy: true,
      },
      thresholds: {
        cpu: 85,
        memory: 85,
        disk: 90,
        gpu: 90,
        gpuTemp: 85,
        gpuPower: 95,
      },
    },
    predictions: {
      disk: {
        'C:': {
          state: 'forecast',
          sampleCount: 11,
          spanMs: 600_000,
          freeBytes: 60 * 1024 ** 3,
          slopeBytesPerHour: -(1024 ** 3),
          etaMs: 2 * 60 * 60_000,
          beyondHorizon: false,
          confidence: 'high',
        },
      },
      memory: {
        state: 'rising',
        sampleCount: 11,
        spanMs: 600_000,
        currentPressure: 50,
        thresholdPercent: 85,
        slopePercentPerHour: 2,
        etaMs: 10 * 60_000,
        confidence: 'low',
      },
    },
  }
  let fetchCalls = []
  let resetCalls = []
  let historyCalls = []
  let reportCalls = []
  let hostHistorySamples = []
  let hostHistoryEvents = []
  let snapshotTs = 0
  const previousFetch = globalThis.fetch
  globalThis.fetch = async (url, options) => {
    fetchCalls.push({ url, options })
    if (url === 'system-monitor/reset') {
      resetCalls.push({ url, options })
      return { ok: true, status: 200, async json() { return { ok: true, resetAt: Date.now() } } }
    }
    if (url.startsWith('system-monitor/history?')) {
      historyCalls.push({ url, options })
      const window = new URL(url, 'http://localhost').searchParams.get('window')
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            now: snapshotTs,
            window,
            samples: hostHistorySamples,
            events: hostHistoryEvents,
          }
        },
      }
    }
    if (url === 'system-monitor/report') {
      reportCalls.push({ url, options })
      const events = Array.isArray(responseData.alerts?.active) ? responseData.alerts.active : []
      const now = Date.now()
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            generatedAt: now,
            windowSeconds: 86_400,
            sampleCount: 4,
            firstSampleAt: now - 2 * 3_600_000,
            lastSampleAt: now,
            eventSummary: {
              total: events.length,
              warning: events.filter(event => event.severity !== 'critical').length,
              critical: events.filter(event => event.severity === 'critical').length,
              active: events.filter(event => event.endedAt === null).length,
              byRule: {},
            },
            peaks: {
              cpu: { value: 80, t: now - 3_600_000 },
              memoryPressure: { value: 71, t: now - 1_800_000 },
              gpuMax: { value: 60, t: now - 1_800_000 },
              gpuTemperatureC: { value: 75, t: now - 1_800_000 },
              gpuPowerPercent: { value: 88, t: now - 1_800_000 },
              networkTotal: { value: 1_048_576, t: now - 1_800_000 },
              disks: { 'C:': { value: 61, t: now - 3_600_000 } },
            },
            events,
          }
        },
      }
    }
    return {
      ok: true,
      status: 200,
      async json() {
        snapshotTs = Math.max(snapshotTs + 1, Date.now())
        return { ...responseData, ts: snapshotTs }
      },
    }
  }
  try {
    let Component = registration.component
    function restartClient() {
      harness.cleanup()
      harness.reset()
      for (const cleanup of cleanups.splice(0)) cleanup()
      plugin.apply(ctx)
      registration = registrations.get('conversation.session.panel.section')
      Component = registration.component
    }
    const loadingTree = harness.render(Component, { t })
    const loadingView = harness.collect(harness.expand(loadingTree))
    assert.match(loadingView.text.join(' '), /Reading system stats/)
    await sleep(5)
    assert.ok(fetchCalls.length >= 1)
    assert.equal(fetchCalls[0].url, 'system-monitor/snapshot')
    assert.equal(fetchCalls[0].options.cache, 'no-store')
    assert.equal(fetchCalls[0].options.headers['x-dsh-system-monitor-ui'], 'active')
    assert.equal(historyCalls.length, 1)
    assert.equal(historyCalls[0].url, 'system-monitor/history?window=60s')
    assert.equal(historyCalls[0].options.cache, 'no-store')

    const dataTree = harness.render(Component, { t })
    const dataNodes = harness.expand(dataTree)
    const dataView = harness.collect(dataNodes)
    const text = dataView.text.join(' ')
    assert.doesNotMatch(text, /[\u3400-\u9fff]/, 'English UI should not contain CJK text')
    assert.match(text, /Watching trend…/)
    assert.match(text, /CPU/)
    assert.match(text, /25%/)
    assert.match(text, /Memory/)
    assert.match(text, /50%/)
    assert.match(text, /Disk C:/)
    assert.match(text, /40%/)
    assert.match(text, /GPU/)
    assert.match(text, /10%/)
    assert.match(text, /↑ 300 B\/s ↓ 1\.17 KB\/s/)
    assert.match(text, /Energy \(not whole PC\)/)
    assert.match(text, /Total 7\.55 kWh · ¥4\.68/)
    assert.match(text, /Live · updates every 2 seconds/)
    assert.ok(dataView.labels.some(label => label.includes('System monitor, updates every 2 seconds')))
    assert.doesNotMatch(text, /Test CPU/)
    assert.doesNotMatch(text, /All network interfaces combined/)
    assert.doesNotMatch(text, /Collecting trend/)

    let buttons = collectNodes(dataNodes, node => node.type === 'button' && typeof node.props['data-metric'] === 'string')
    assert.equal(buttons.length, 6)
    assert.ok(buttons.every(button => button.props['aria-expanded'] === false))
    for (const button of buttons) button.props.onClick()
    const openedTree = harness.render(Component, { t })
    const openedNodes = harness.expand(openedTree)
    const openedView = harness.collect(openedNodes)
    const openedText = openedView.text.join(' ')
    assert.doesNotMatch(openedText, /[\u3400-\u9fff]/, 'Expanded English UI should not contain CJK text')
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
    assert.match(openedText, /Fill forecast: full in about 2h 0m 0s/)
    assert.match(openedText, /Memory pressure trend: \+2%\/h/)
    assert.match(openedText, /low confidence/)
    assert.match(openedText, /Read 2 KB\/s · write 4 KB\/s/)
    assert.match(openedText, /Average latency: read 12\.5 ms · write 3 ms · queue 1/)
    assert.match(openedText, /Test GPU/)
    assert.match(openedText, /VRAM 25% · 2 GB \/ 8 GB · 42°C · 20 W/)
    assert.match(openedText, /All network interfaces combined/)
    assert.match(openedText, /Test LAN \(default\): ↑ 200 B\/s ↓ 1000 B\/s/)
    assert.match(openedText, /Test VPN: ↑ 100 B\/s ↓ 200 B\/s/)
    assert.match(openedText, /Top 3 CPU/)
    assert.match(openedText, /#1 Busy App \(1234\) · CPU 12\.5% · 500 MB/)
    assert.match(openedText, /Top 3 memory \(working set\)/)
    assert.match(openedText, /#1 Heavy App \(4567\) · 2 GB · CPU 1\.2%/)
    assert.match(openedText, /not whole-machine power/)
    assert.match(openedText, /CPU package \(since boot\) 3\.34 kWh/)
    assert.match(openedText, /GPU \(since driver load\) 4\.21 kWh/)
    assert.match(openedText, /CPU\+GPU combined 7\.55 kWh/)
    assert.match(openedText, /Electricity price ¥0\.62 \/ kWh/)
    assert.match(openedText, /Estimated cost since boot ¥4\.68/)
    assert.match(openedText, /Electricity budget: ¥4\.68 \/ ¥10\.00 \(47%\)/)
    assert.match(openedText, /Monitoring started .* · 1h 0m 0s elapsed/)
    assert.match(openedText, /System booted around .*; CPU energy counts from boot/)
    assert.match(openedText, /GPU energy counts from driver load/)
    assert.match(openedText, /Power \/ energy trends/)
    assert.match(openedText, /Cumulative energy/)
    assert.match(openedText, /Total power \(CPU\+GPU\)/)
    assert.match(openedText, /CPU power/)
    assert.match(openedText, /GPU power/)
    assert.match(openedText, /62\.8 W/)
    assert.match(openedText, /Collecting trend…/)
    assert.ok(openedView.labels.includes('Core 1: 25%'))
    assert.ok(openedView.labels.includes('Core 8: 30%'))
    buttons = collectNodes(openedNodes, node => node.type === 'button' && typeof node.props['data-metric'] === 'string')
    assert.ok(buttons.every(button => button.props['aria-expanded'] === true))

    await sleep(2100)
    const secondNodes = harness.expand(harness.render(Component, { t }))
    assert.ok(collectNodes(secondNodes, node => node.type === 'polyline').length >= 9)
    const secondText = harness.collect(secondNodes).text.join(' ')
    assert.match(secondText, /Trend avg 25% · peak 25%/)
    assert.match(secondText, /Trend avg ↑ 300 B\/s ↓ 1\.17 KB\/s/)

    harness.cleanup()
    harness.reset()
    const retainedTree = harness.render(Component, { t })
    const retainedNodes = harness.expand(retainedTree)
    const retainedText = harness.collect(retainedNodes).text.join(' ')
    assert.match(retainedText, /25%/)
    assert.match(retainedText, /All network interfaces combined/)
    assert.match(retainedText, /Trend avg 25% · peak 25%/)
    assert.ok(collectNodes(retainedNodes, node => node.type === 'polyline').length >= 9)
    assert.doesNotMatch(retainedText, /Reading system stats/)

    const footerNodes = collectNodes(retainedNodes, node => (
      node.type === 'div' && node.props?.className === 'dsh-sysmon__footer'
    ))
    assert.equal(footerNodes.length, 1)
    const resetButton = collectNodes(footerNodes[0], node => (
      node.type === 'button' && node.props['data-action'] === 'reset'
    ))[0]
    assert.ok(resetButton)
    resetButton.props.onClick()
    await sleep(5)
    assert.equal(resetCalls.length, 1)
    assert.equal(resetCalls[0].url, 'system-monitor/reset')
    assert.equal(resetCalls[0].options.method, 'POST')
    assert.equal(resetCalls[0].options.headers['x-dsh-system-monitor'], 'reset')
    const resetNodesAfterClick = harness.expand(harness.render(Component, { t }))
    const resetViewAfterClick = harness.collect(resetNodesAfterClick)
    assert.equal(collectNodes(resetNodesAfterClick, node => node.type === 'polyline').length, 0)
    assert.match(resetViewAfterClick.text.join(' '), /Watching trend…/)
    assert.match(resetViewAfterClick.text.join(' '), /Stats reset/)
    assert.match(resetViewAfterClick.text.join(' '), /Reset 0 Wh · ¥0\.00/)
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
    const gpuTempAlert = makeAlertEvent('gpuTemp', {
      id: 'gpu-temp-event',
      severity: 'critical',
      lastValue: 90,
      peak: 90,
      evidence: { gpuName: 'Test GPU' },
    })
    const gpuPowerAlert = makeAlertEvent('gpuPower', {
      id: 'gpu-power-event',
      severity: 'critical',
      lastValue: 99,
      peak: 99,
    })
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
    const degradedButtons = collectNodes(degradedNodesBeforeOpen, node => (
      node.type === 'button' && typeof node.props['data-metric'] === 'string'
    ))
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
          alerts: {
            level: 'critical',
            activeCount: 2,
            active: [gpuTempAlert, gpuPowerAlert],
          },
        }
      },
    })
    harness.render(Component, { t })
    await sleep(5)
    const hotTree = harness.render(Component, { t })
    const hotNodes = harness.expand(hotTree)
    const hotSummary = harness.collect(hotNodes).text.join(' ')
    assert.match(hotSummary, /Critical: 2/)
    assert.match(hotSummary, /GPU temperature is high: 90°C \(threshold 85°C\)/)
    assert.match(hotSummary, /GPU power is near its limit: 99% \(threshold 95%\)/)
    assert.match(hotSummary, /GPU: Test GPU/)
    const hotGpuButton = collectNodes(hotNodes, node => node.type === 'button')
      .find(button => button.props['data-metric'] === 'gpu-0')
    assert.ok(hotGpuButton)
    hotGpuButton.props.onClick()
    const hotOpenedText = harness.collect(harness.expand(harness.render(Component, { t }))).text.join(' ')
    assert.match(hotOpenedText, /GPU power near or at limit \(99 W \/ 100 W\)/)
    assert.match(hotOpenedText, /VRAM 25% · 2 GB \/ 8 GB/)

    const beforeSnoozeNodes = harness.expand(harness.render(Component, { t }))
    const snoozeButton = collectNodes(beforeSnoozeNodes, node => (
      node.type === 'button' && node.props['data-action'] === 'snooze-15m'
    ))[0]
    assert.ok(snoozeButton)
    snoozeButton.props.onClick()
    const afterSnoozeNodes = harness.expand(harness.render(Component, { t }))
    const afterSnoozeText = harness.collect(afterSnoozeNodes).text.join(' ')
    assert.match(afterSnoozeText, /Muted/)
    assert.match(afterSnoozeText, /Resume alerts/)
    assert.ok(collectNodes(afterSnoozeNodes, node => node.props?.['data-snoozed'] !== undefined).length >= 1)

    harness.reset()
    const HeaderHud = registrations.get('conversation.session.header.utilities').component
    let hudNodes = harness.expand(harness.render(HeaderHud, { t }))
    let hudText = harness.collect(hudNodes).text.join(' ')
    assert.match(hudText, /Critical: 1/)
    const hudButton = collectNodes(hudNodes, node => node.type === 'button' && node.props['data-hud'] === 'topbar')[0]
    assert.ok(hudButton)
    const openedBeforeHudClick = sidebarOpened.length
    hudButton.props.onClick()
    assert.equal(sidebarOpened.length, openedBeforeHudClick + 1)
    assert.equal(sidebarOpened.at(-1).kind, 'system-monitor-hud')

    harness.reset()
    const SidebarHud = registrations.get('sidebar.footer.action').component
    hudNodes = harness.expand(harness.render(SidebarHud, { t, wide: true }))
    hudText = harness.collect(hudNodes).text.join(' ')
    assert.match(hudText, /Critical: 1/)
    const sidebarHudButton = collectNodes(hudNodes, node => node.type === 'button' && node.props['data-hud'] === 'sidebar')[0]
    assert.ok(sidebarHudButton)
    const openedBeforeSidebarHudClick = sidebarOpened.length
    sidebarHudButton.props.onClick()
    assert.equal(sidebarOpened.length, openedBeforeSidebarHudClick + 1)
    assert.equal(sidebarOpened.at(-1).kind, 'system-monitor-hud')

    harness.reset()
    const ActionsHud = registrations.get('conversation.session.header.actions').component
    assert.equal(harness.render(ActionsHud, { t }), null)
    responseData.preferences.hud.actions = true
    harness.reset()
    const actionsHudNodes = harness.expand(harness.render(ActionsHud, { t }))
    const actionsHudButton = collectNodes(actionsHudNodes, node => (
      node.type === 'button' && node.props['data-hud'] === 'actions'
    ))[0]
    assert.ok(actionsHudButton)
    assert.match(harness.collect(actionsHudNodes).text.join(' '), /Critical: 1/)
    actionsHudButton.props.onClick()
    assert.equal(sidebarOpened.at(-1).kind, 'system-monitor-hud')
    responseData.preferences.hud.actions = false

    harness.reset()
    const withSnoozeNodes = harness.expand(harness.render(Component, { t }))
    const clearSnooze = collectNodes(withSnoozeNodes, node => (
      node.type === 'button' && node.props['data-action'] === 'clear-snooze'
    ))[0]
    assert.ok(clearSnooze)
    clearSnooze.props.onClick()
    harness.reset()
    hudNodes = harness.expand(harness.render(HeaderHud, { t }))
    assert.match(harness.collect(hudNodes).text.join(' '), /Critical: 2/)

    const previousNotificationClass = globalThis.Notification
    const deliveredNotifications = []
    class TestNotification {
      static permission = 'granted'
      constructor(title, options) {
        this.title = title
        this.options = options
        this.closed = false
        deliveredNotifications.push(this)
      }
      close() { this.closed = true }
    }
    try {
      globalThis.Notification = TestNotification
      responseData.preferences.notifications = {
        enabled: true,
        quietEnabled: false,
        quietStartHour: 0,
        quietEndHour: 0,
      }
      harness.reset()
      harness.render(HeaderHud, { t })
      assert.equal(deliveredNotifications.length, 2)
      assert.equal(deliveredNotifications[0].title, 'System monitor alert')
      assert.match(deliveredNotifications[0].options.body, /GPU temperature is high/)

      harness.reset()
      harness.render(HeaderHud, { t })
      assert.equal(deliveredNotifications.length, 2)
      const openedBeforeNotificationClick = sidebarOpened.length
      deliveredNotifications[0].onclick()
      assert.equal(sidebarOpened.length, openedBeforeNotificationClick + 1)
      assert.equal(deliveredNotifications[0].closed, true)

      gpuTempAlert.id = 'gpu-temp-quiet-event'
      gpuPowerAlert.id = 'gpu-power-quiet-event'
      const currentHour = new Date().getHours()
      responseData.preferences.notifications = {
        enabled: true,
        quietEnabled: true,
        quietStartHour: currentHour,
        quietEndHour: (currentHour + 1) % 24,
      }
      harness.reset()
      harness.render(HeaderHud, { t })
      assert.equal(deliveredNotifications.length, 2)
      responseData.preferences.notifications = {
        ...responseData.preferences.notifications,
        quietEnabled: false,
      }
      harness.reset()
      harness.render(HeaderHud, { t })
      assert.equal(deliveredNotifications.length, 2)
    } finally {
      delete responseData.preferences.notifications
      if (previousNotificationClass === undefined) delete globalThis.Notification
      else globalThis.Notification = previousNotificationClass
    }

    restartClient()
    const originalDateNow = Date.now
    const originalSetTimeout = globalThis.setTimeout
    let fakeNow = 1_800_000_000_000
    let fakePayload = { ...responseData, cpu: { ...responseData.cpu, percent: 90 } }
    try {
      Date.now = () => fakeNow
      const cpuAlert = makeAlertEvent('cpu', {
        id: 'cpu-event',
        severity: 'critical',
        startedAt: fakeNow - 300_000,
        lastSeenAt: fakeNow,
        lastValue: 90,
        peak: 90,
        evidence: {
          processName: 'Busy App',
          processPid: 1234,
          processCpuPercent: 12.5,
          processMemoryBytes: 500 * 1024 ** 2,
        },
      })
      fakePayload = {
        ...fakePayload,
        alerts: { level: 'critical', activeCount: 1, active: [cpuAlert] },
      }
      globalThis.fetch = async url => {
        if (typeof url === 'string' && url.startsWith('system-monitor/history?')) {
          return {
            ok: true,
            status: 200,
            async json() {
              return { now: fakeNow, window: '60s', samples: [], events: [] }
            },
          }
        }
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
      assert.match(warningText, /Critical: 1/)
      assert.match(warningText, /CPU sustained high usage: 90% \(threshold 85%\)/)
      assert.match(warningText, /Related process: Busy App \(PID 1234\) · CPU 12\.5% · memory 500 MB/)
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

    responseData.preferences.visible.network = false
    responseData.preferences.visible.processes = false
    restartClient()
    const rangeBase = Date.now()
    const rangeSample = (offset, cpu) => makeHistorySample({
      ...responseData,
      ts: rangeBase + offset,
      cpu: { ...responseData.cpu, percent: cpu },
    })
    const rangeHistoryCalls = []
    let rangeEvents = []
    globalThis.fetch = async (url, options) => {
      if (url.startsWith('system-monitor/history?')) {
        rangeHistoryCalls.push({ url, options })
        const window = new URL(url, 'http://localhost').searchParams.get('window')
        const samples = window === '60s'
          ? [rangeSample(-30_000, 25), rangeSample(0, 25)]
          : window === '15m'
            ? [rangeSample(-15 * 60_000, 50), rangeSample(0, 90)]
            : []
        return {
          ok: true,
          status: 200,
          async json() { return { now: rangeBase, window, samples, events: rangeEvents } },
        }
      }
      if (url === 'system-monitor/report') {
        reportCalls.push({ url, options })
        const now = Date.now()
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              generatedAt: now,
              windowSeconds: 86_400,
              sampleCount: 4,
              firstSampleAt: now - 2 * 3_600_000,
              lastSampleAt: now,
              eventSummary: {
                total: 1, warning: 1, critical: 0, active: 0,
                durationMs: 60_000, firstAt: now - 60_000, lastAt: now,
                byRule: { disk: 1 },
              },
              peaks: {
                cpu: { value: 80, t: now - 3_600_000 },
                memoryPressure: { value: 71, t: now - 1_800_000 },
                disks: { 'C:': { value: 61, t: now - 3_600_000 } },
              },
              events: rangeEvents,
            }
          },
        }
      }
      return { ok: true, status: 200, async json() { return { ...responseData, ts: Date.now() } } }
    }
    harness.render(Component, { t })
    await sleep(20)
    let rangeTree = harness.render(Component, { t })
    let rangeNodes = harness.expand(rangeTree)
    let rangeText = harness.collect(rangeNodes).text.join(' ')
    let rangeButtons = collectNodes(rangeNodes, node => (
      node.type === 'button' && typeof node.props['data-metric'] === 'string'
    ))
    assert.equal(rangeButtons.length, 5)
    assert.ok(rangeButtons.every(button => button.props['data-metric'] !== 'network'))
    assert.match(rangeText, /Running normally/)
    const rangeSelect = collectNodes(rangeNodes, node => (
      node.type === 'select' && node.props['data-action'] === 'trend-range'
    ))[0]
    assert.ok(rangeSelect)
    assert.deepEqual(
      collectNodes(rangeSelect, node => node.type === 'option').map(option => option.props.value),
      ['60s', '5m', '15m', '1h', '6h', '24h'],
    )
    rangeSelect.props.onChange({ target: { value: '15m' } })
    await sleep(20)
    rangeTree = harness.render(Component, { t })
    rangeNodes = harness.expand(rangeTree)
    assert.ok(rangeHistoryCalls.some(call => call.url === 'system-monitor/history?window=15m'))
    let cpuMetric = collectNodes(rangeNodes, node => (
      node.type === 'button' && node.props['data-metric'] === 'cpu'
    ))[0]
    assert.ok(cpuMetric)
    cpuMetric.props.onClick()
    rangeTree = harness.render(Component, { t })
    rangeNodes = harness.expand(rangeTree)
    rangeText = harness.collect(rangeNodes).text.join(' ')
    assert.match(rangeText, /Trend avg 70% · peak 90% · min 50%/)
    assert.doesNotMatch(rangeText, /Top 3 CPU/)

    rangeEvents = [makeAlertEvent('disk', {
      id: 'resolved-disk-event',
      lastValue: 92,
      peak: 94,
      endedAt: Date.now(),
      lastSeenAt: Date.now(),
    })]
    const eventsButton = collectNodes(rangeNodes, node => (
      node.type === 'button' && node.props['data-action'] === 'toggle-events'
    ))[0]
    assert.ok(eventsButton)
    assert.equal(eventsButton.props['aria-expanded'], false)
    eventsButton.props.onClick()
    await sleep(20)
    rangeTree = harness.render(Component, { t })
    rangeNodes = harness.expand(rangeTree)
    rangeText = harness.collect(rangeNodes).text.join(' ')
    assert.match(rangeText, /Recent events/)
    assert.match(rangeText, /Last 24 hours report/)
    assert.match(rangeText, /Samples 4 · covers 2h 0m 0s/)
    assert.match(rangeText, /Events 1 · critical 0 · warning 1 · active 0/)
    assert.match(rangeText, /Total alert time 1m 0s/)
    assert.match(rangeText, /Alert span:/)
    assert.match(rangeText, /CPU peak 80%/)
    assert.match(rangeText, /Highest disk usage: C: 61%/)
    assert.match(rangeText, /Disk C: is filling up: 92% used \(threshold 90%\)/)
    assert.ok(reportCalls.some(call => call.url === 'system-monitor/report'))
    const exports = []
    let exportedBlob = null
    const originalDocument = globalThis.document
    const originalCreateObjectURL = URL.createObjectURL
    const originalRevokeObjectURL = URL.revokeObjectURL
    URL.createObjectURL = blob => {
      exportedBlob = blob
      return 'blob:system-monitor-test'
    }
    URL.revokeObjectURL = () => {}
    globalThis.document = {
      body: { appendChild() {} },
      createElement() {
        return {
          href: '',
          download: '',
          click() { exports.push(this.download) },
          remove() {},
        }
      },
    }
    try {
      const exportNode = action => collectNodes(rangeNodes, node => (
        node.type === 'button' && node.props['data-action'] === action
      ))[0]
      exportNode('export-csv').props.onClick()
      assert.match(exports.at(-1), /^system-monitor-events-\d{8}-\d{4}\.csv$/)
      const csvText = await exportedBlob.text()
      assert.match(csvText, /^id,ruleId,severity,scope,startedAt/)
      assert.match(csvText, /resolved-disk-event,disk,warning,C:/)
      assert.match(csvText, /Disk C: is filling up: 92% used/)
      exportNode('export-metrics-csv').props.onClick()
      assert.match(exports.at(-1), /^system-monitor-metrics-15m-\d{8}-\d{4}\.csv$/)
      const metricCsvText = await exportedBlob.text()
      const metricLines = metricCsvText.trim().split(/\r?\n/)
      const metricHeader = metricLines[0].split(',')
      assert.equal(metricLines.length, 3)
      assert.ok(metricHeader.includes('cpu_percent'))
      assert.ok(metricHeader.includes('disk[C:]_percent'))
      assert.ok(metricHeader.includes('gpu_0_percent'))
      assert.equal(metricLines[1].split(',')[metricHeader.indexOf('cpu_percent')], '50')
      assert.equal(metricLines[2].split(',')[metricHeader.indexOf('cpu_percent')], '90')
      exportNode('export-json').props.onClick()
      assert.ok(exports.at(-1).endsWith('.json'))
      const jsonText = await exportedBlob.text()
      assert.equal(JSON.parse(jsonText).events[0].id, 'resolved-disk-event')
      exportNode('export-report').props.onClick()
      assert.ok(exports.at(-1).endsWith('.txt'))
      const reportText = await exportedBlob.text()
      assert.match(reportText, /Last 24 hours report/)
      assert.match(reportText, /CPU peak 80%/)
      let copiedReport = ''
      const previousClipboard = globalThis.navigator.clipboard
      globalThis.navigator.clipboard = {
        async writeText(text) { copiedReport = text },
      }
      try {
        exportNode('copy-report').props.onClick()
        await sleep(2)
        assert.match(copiedReport, /Last 24 hours report/)
        assert.match(copiedReport, /Total alert time 1m 0s/)
      } finally {
        globalThis.navigator.clipboard = previousClipboard
      }
    } finally {
      globalThis.document = originalDocument
      URL.createObjectURL = originalCreateObjectURL
      URL.revokeObjectURL = originalRevokeObjectURL
    }
    const expandedEventsButton = collectNodes(rangeNodes, node => (
      node.type === 'button' && node.props['data-action'] === 'toggle-events'
    ))[0]
    assert.equal(expandedEventsButton.props['aria-expanded'], true)

    responseData.alerts = {
      level: 'warning',
      activeCount: 3,
      active: [
        makeAlertEvent('processCpu', {
          id: 'process-cpu-event',
          scope: 'Long App',
          conditionKey: 'processCpu:4242:1000',
          severity: 'warning',
          lastValue: 22,
          peak: 27,
          threshold: 10,
          windowSeconds: 300,
          evidence: {
            processName: 'Long App',
            processPid: 4242,
            processCpuPercent: 22,
            processMemoryBytes: 300 * 1024 ** 2,
          },
        }),
        makeAlertEvent('electricityBudget', {
          id: 'budget-event',
          scope: 'energy',
          conditionKey: 'electricityBudget',
          severity: 'warning',
          lastValue: 9,
          peak: 9,
          threshold: 10,
          windowSeconds: null,
        }),
        makeAlertEvent('diskSaturation', {
          id: 'disk-saturation-event',
          scope: 'C:',
          conditionKey: 'diskSaturation:C:',
          severity: 'warning',
          lastValue: 80,
          peak: 95,
          threshold: 50,
          windowSeconds: null,
          evidence: {
            freeBytes: 60 * 1024 ** 3,
            totalBytes: 100 * 1024 ** 3,
            readLatencyMs: 80,
            writeLatencyMs: 20,
            queueLength: 3,
          },
        }),
      ],
    }
    restartClient()
    harness.render(Component, { t })
    await sleep(20)
    const newAlertText = harness.collect(harness.expand(harness.render(Component, { t }))).text.join(' ')
    assert.match(newAlertText, /Process Long App sustained CPU use: 22% \(threshold 10%\)/)
    assert.match(newAlertText, /Estimated electricity cost reached 90% of budget: ¥9\.00 \/ ¥10\.00/)
    assert.match(newAlertText, /Related process: Long App \(PID 4242\) · CPU 22%/)
    assert.match(newAlertText, /Disk C: latency and queue are both high: 80 ms \(threshold 50 ms, queue 3\)/)
    assert.match(newAlertText, /Read latency 80 ms · write latency 20 ms · queue 3/)

    harness.reset()
    const settingsProps = {
      t,
      ...settingsRegistration.metadata.inject(),
    }
    assert.equal(settingsProps.configForm, settingsForm)
    let settingsTree = harness.render(settingsRegistration.component, settingsProps)
    let settingsNodes = harness.expand(settingsTree)
    let settingsText = harness.collect(settingsNodes).text.join(' ')
    assert.match(settingsText, /System monitor settings/)
    assert.match(settingsText, /Electricity price/)
    assert.match(settingsText, /Disk latency \/ queue saturation/)
    assert.match(settingsText, /All alert rules are off by default/)
    assert.doesNotMatch(settingsText, /[\u3400-\u9fff]/, 'English settings should not contain CJK text')
    const alertRuleChecks = collectNodes(settingsNodes, node => (
      node.type === 'input' && /^alert[A-Za-z]+Enabled$/.test(String(node.props['data-field'] ?? ''))
    ))
    assert.equal(alertRuleChecks.length, 7)
    assert.ok(alertRuleChecks.every(input => input.props.checked === false))
    assert.match(settingsText, /Current: ¥0\.62 \/ kWh/)
    assert.equal(collectNodes(settingsNodes, node => (
      node.type === 'details' && typeof node.props['data-settings-group'] === 'string'
    )).length, 4)
    assert.equal(collectNodes(settingsNodes, node => (
      node.type === 'details' && node.props['data-settings-group'] === 'basic'
    ))[0].props.open, true)
    assert.equal(collectNodes(settingsNodes, node => (
      node.type === 'details' && node.props['data-settings-group'] === 'alerts'
    ))[0].props.open, false)
    let priceInput = collectNodes(settingsNodes, node => (
      node.type === 'input' && node.props['data-field'] === 'electricityPriceYuanPerKwh'
    ))[0]
    assert.ok(priceInput)
    assert.equal(priceInput.props.type, 'number')
    assert.equal(priceInput.props.value, '0.62')
    priceInput.props.onChange({ target: { value: '0.75' } })

    let samplingSelect = collectNodes(settingsNodes, node => (
      node.type === 'select' && node.props['data-field'] === 'samplingIntervalSeconds'
    ))[0]
    assert.ok(samplingSelect)
    assert.equal(samplingSelect.props.value, '2')
    samplingSelect.props.onChange({ target: { value: '5' } })
    let thresholdInput = collectNodes(settingsNodes, node => (
      node.type === 'input' && node.props['data-field'] === 'cpuThresholdPercent'
    ))[0]
    assert.ok(thresholdInput)
    thresholdInput.props.onChange({ target: { value: '90' } })
    let showNetwork = collectNodes(settingsNodes, node => (
      node.type === 'input' && node.props['data-field'] === 'showNetwork'
    ))[0]
    assert.ok(showNetwork)
    assert.equal(showNetwork.props.checked, true)
    showNetwork.props.onChange({ target: { checked: false } })
    let budgetEnabled = collectNodes(settingsNodes, node => (
      node.type === 'input' && node.props['data-field'] === 'electricityBudgetEnabled'
    ))[0]
    assert.ok(budgetEnabled)
    assert.equal(budgetEnabled.props.checked, false)
    budgetEnabled.props.onChange({ target: { checked: true } })
    let budgetInput = collectNodes(settingsNodes, node => (
      node.type === 'input' && node.props['data-field'] === 'electricityBudgetYuan'
    ))[0]
    assert.ok(budgetInput)
    budgetInput.props.onChange({ target: { value: '25' } })
    let processCpuInput = collectNodes(settingsNodes, node => (
      node.type === 'input' && node.props['data-field'] === 'processCpuThresholdPercent'
    ))[0]
    assert.ok(processCpuInput)
    processCpuInput.props.onChange({ target: { value: '15' } })
    let processMemoryInput = collectNodes(settingsNodes, node => (
      node.type === 'input' && node.props['data-field'] === 'processMemoryThresholdPercent'
    ))[0]
    assert.ok(processMemoryInput)
    processMemoryInput.props.onChange({ target: { value: '12' } })
    let processDurationInput = collectNodes(settingsNodes, node => (
      node.type === 'input' && node.props['data-field'] === 'processDurationSeconds'
    ))[0]
    assert.ok(processDurationInput)
    processDurationInput.props.onChange({ target: { value: '120' } })
    let diskSaturationEnabled = collectNodes(settingsNodes, node => (
      node.type === 'input' && node.props['data-field'] === 'alertDiskSaturationEnabled'
    ))[0]
    assert.ok(diskSaturationEnabled)
    assert.equal(diskSaturationEnabled.props.checked, false)
    diskSaturationEnabled.props.onChange({ target: { checked: true } })
    let diskLatencyInput = collectNodes(settingsNodes, node => (
      node.type === 'input' && node.props['data-field'] === 'diskLatencyThresholdMs'
    ))[0]
    assert.ok(diskLatencyInput)
    diskLatencyInput.props.onChange({ target: { value: '65' } })
    let diskQueueInput = collectNodes(settingsNodes, node => (
      node.type === 'input' && node.props['data-field'] === 'diskQueueThreshold'
    ))[0]
    assert.ok(diskQueueInput)
    diskQueueInput.props.onChange({ target: { value: '4' } })
    const notifyToggle = collectNodes(settingsNodes, node => (
      node.type === 'input' && node.props['data-field'] === 'notifyEnabled'
    ))[0]
    const quietToggle = collectNodes(settingsNodes, node => (
      node.type === 'input' && node.props['data-field'] === 'notifyQuietEnabled'
    ))[0]
    assert.ok(notifyToggle)
    assert.ok(quietToggle)
    const previousNotification = globalThis.Notification
    let notificationPermissionRequests = 0
    try {
      globalThis.Notification = class {
        static permission = 'default'
        static requestPermission() {
          notificationPermissionRequests += 1
          return Promise.resolve('granted')
        }
      }
      notifyToggle.props.onChange({ target: { checked: true } })
      assert.equal(notificationPermissionRequests, 1)
      quietToggle.props.onChange({ target: { checked: true } })
    } finally {
      if (previousNotification === undefined) delete globalThis.Notification
      else globalThis.Notification = previousNotification
    }

    settingsTree = harness.render(settingsRegistration.component, settingsProps)
    settingsNodes = harness.expand(settingsTree)
    priceInput = collectNodes(settingsNodes, node => (
      node.type === 'input' && node.props['data-field'] === 'electricityPriceYuanPerKwh'
    ))[0]
    assert.equal(priceInput.props.value, '0.75')
    samplingSelect = collectNodes(settingsNodes, node => (
      node.type === 'select' && node.props['data-field'] === 'samplingIntervalSeconds'
    ))[0]
    assert.equal(samplingSelect.props.value, '5')

    let settingsSave = collectNodes(settingsNodes, node => (
      node.type === 'button' && node.props['data-action'] === 'save-settings'
    ))[0]
    assert.ok(settingsSave)
    settingsSave.props.onClick()
    await sleep(5)
    settingsTree = harness.render(settingsRegistration.component, settingsProps)
    settingsNodes = harness.expand(settingsTree)
    settingsText = harness.collect(settingsNodes).text.join(' ')
    assert.equal(settingsValues.electricityPriceYuanPerKwh, 0.75)
    assert.equal(settingsValues.samplingIntervalSeconds, 5)
    assert.equal(settingsValues.cpuThresholdPercent, 90)
    assert.equal(settingsValues.showNetwork, false)
    assert.equal(settingsValues.electricityBudgetEnabled, true)
    assert.equal(settingsValues.electricityBudgetYuan, 25)
    assert.equal(settingsValues.processCpuThresholdPercent, 15)
    assert.equal(settingsValues.processMemoryThresholdPercent, 12)
    assert.equal(settingsValues.processDurationSeconds, 120)
    assert.equal(settingsValues.alertDiskSaturationEnabled, true)
    assert.equal(settingsValues.diskLatencyThresholdMs, 65)
    assert.equal(settingsValues.diskQueueThreshold, 4)
    assert.equal(settingsValues.notifyEnabled, true)
    assert.equal(settingsValues.notifyQuietEnabled, true)
    assert.equal(settingsValues.notifyQuietStartHour, 22)
    assert.equal(settingsValues.notifyQuietEndHour, 7)
    assert.equal(settingsMutations.length, 1)
    assert.match(settingsText, /Current: ¥0\.75 \/ kWh/)
    assert.match(settingsText, /Saved/)

    priceInput = collectNodes(settingsNodes, node => (
      node.type === 'input' && node.props['data-field'] === 'electricityPriceYuanPerKwh'
    ))[0]
    priceInput.props.onChange({ target: { value: '101' } })
    harness.render(settingsRegistration.component, settingsProps)
    settingsTree = harness.render(settingsRegistration.component, settingsProps)
    settingsNodes = harness.expand(settingsTree)
    settingsSave = collectNodes(settingsNodes, node => (
      node.type === 'button' && node.props['data-action'] === 'save-settings'
    ))[0]
    settingsSave.props.onClick()
    await sleep(2)
    settingsText = harness.collect(harness.expand(
      harness.render(settingsRegistration.component, settingsProps),
    )).text.join(' ')
    assert.equal(settingsMutations.length, 1)
    assert.equal(settingsValues.electricityPriceYuanPerKwh, 0.75)
    assert.match(settingsText, /Check the numbers/)

    const restoreButton = collectNodes(settingsNodes, node => (
      node.type === 'button' && node.props['data-action'] === 'restore-defaults'
    ))[0]
    assert.ok(restoreButton)
    restoreButton.props.onClick()
    await sleep(5)
    settingsText = harness.collect(harness.expand(
      harness.render(settingsRegistration.component, settingsProps),
    )).text.join(' ')
    assert.equal(settingsValues.electricityPriceYuanPerKwh, 0.5)
    assert.equal(settingsValues.samplingIntervalSeconds, 2)
    assert.equal(settingsValues.cpuThresholdPercent, 85)
    assert.equal(settingsValues.showNetwork, true)
    assert.equal(settingsValues.electricityBudgetEnabled, false)
    assert.equal(settingsValues.electricityBudgetYuan, 10)
    assert.equal(settingsValues.processCpuThresholdPercent, 25)
    assert.equal(settingsValues.processMemoryThresholdPercent, 20)
    assert.equal(settingsValues.processDurationSeconds, 300)
    assert.equal(settingsValues.alertDiskSaturationEnabled, false)
    assert.equal(settingsValues.alertCpuEnabled, false)
    assert.equal(settingsValues.alertGpuEnabled, false)
    assert.equal(settingsValues.alertProcessEnabled, false)
    assert.equal(settingsValues.diskLatencyThresholdMs, 50)
    assert.equal(settingsValues.diskQueueThreshold, 2)
    assert.equal(settingsValues.notifyEnabled, false)
    assert.equal(settingsValues.notifyQuietEnabled, false)
    assert.match(settingsText, /Defaults restored/)
    settingsTree = harness.render(settingsRegistration.component, settingsProps)
    settingsNodes = harness.expand(settingsTree)
    const relaxedTemplate = collectNodes(settingsNodes, node => (
      node.type === 'button' && node.props['data-template'] === 'relaxed'
    ))[0]
    assert.ok(relaxedTemplate)
    relaxedTemplate.props.onClick()
    settingsNodes = harness.expand(harness.render(settingsRegistration.component, settingsProps))
    const templateCpuInput = collectNodes(settingsNodes, node => (
      node.type === 'input' && node.props['data-field'] === 'cpuThresholdPercent'
    ))[0]
    const templateCpuToggle = collectNodes(settingsNodes, node => (
      node.type === 'input' && node.props['data-field'] === 'alertCpuEnabled'
    ))[0]
    assert.equal(templateCpuInput.props.value, '90')
    assert.equal(templateCpuToggle.props.checked, false)
  } finally {
    harness.cleanup()
    if (previousFetch === undefined) delete globalThis.fetch
    else globalThis.fetch = previousFetch
    for (const cleanup of cleanups) cleanup()
  }
})

test('host snapshot and reset routes are owner-only and reset starts a new energy baseline', { timeout: 30_000 }, async t => {
  const host = setupHost()
  t.after(() => host.dispose())
  await apply(host.ctx, Config({
    electricityPriceYuanPerKwh: 0.62,
    electricityBudgetEnabled: true,
    electricityBudgetYuan: 123.45,
    samplingIntervalSeconds: 5,
    cpuThresholdPercent: 90,
    memoryPressureThresholdPercent: 80,
    diskThresholdPercent: 85,
    gpuThresholdPercent: 88,
    showNetwork: false,
    showProcesses: false,
    hudSidebarEnabled: false,
  }))
  assert.equal(host.routes.length, 4)
  const route = host.routes.find(item => item.path === '/system-monitor/snapshot')
  const historyRoute = host.routes.find(item => item.path === '/system-monitor/history')
  const reportRoute = host.routes.find(item => item.path === '/system-monitor/report')
  const resetRoute = host.routes.find(item => item.path === '/system-monitor/reset')
  assert.ok(route)
  assert.ok(historyRoute)
  assert.ok(reportRoute)
  assert.ok(resetRoute)
  assert.equal(route.kind, 'exact')
  assert.equal(route.path, '/system-monitor/snapshot')
  assert.equal(route.auth, 'required')
  assert.equal(historyRoute.kind, 'exact')
  assert.equal(historyRoute.path, '/system-monitor/history')
  assert.equal(historyRoute.auth, 'required')
  assert.equal(reportRoute.kind, 'exact')
  assert.equal(reportRoute.path, '/system-monitor/report')
  assert.equal(reportRoute.auth, 'required')
  assert.equal(resetRoute.kind, 'exact')
  assert.equal(resetRoute.path, '/system-monitor/reset')
  assert.equal(resetRoute.auth, 'required')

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
  assert.ok('readLatencyMs' in payload.disks[0])
  assert.ok('writeLatencyMs' in payload.disks[0])
  assert.ok('queueLength' in payload.disks[0])
  assert.equal(payload.network.supported, process.platform === 'win32' || process.platform === 'linux')
  assert.equal(payload.network.error, false)
  assert.ok(Array.isArray(payload.network.interfaces))
  assert.ok('defaultInterface' in payload.network)
  assert.ok(payload.gpu && Array.isArray(payload.gpu.gpus))
  if (payload.gpu.gpus.length > 0) assert.ok('powerLimitW' in payload.gpu.gpus[0])
  assert.ok(payload.processes && typeof payload.processes === 'object')
  assert.equal(typeof payload.processes.supported, 'boolean')
  assert.ok(Array.isArray(payload.processes.topCpu))
  assert.ok(Array.isArray(payload.processes.topMemory))
  assert.ok(payload.energy && typeof payload.energy === 'object')
  assert.equal(typeof payload.energy.supported, 'boolean')
  assert.equal(typeof payload.energy.cpuSupported, 'boolean')
  assert.equal(typeof payload.energy.gpuSupported, 'boolean')
  assert.ok('cpuSinceBootWh' in payload.energy)
  assert.ok('gpuSinceDriverWh' in payload.energy)
  assert.ok('combinedSinceBootWh' in payload.energy)
  assert.ok('sinceResetWh' in payload.energy)
  assert.ok('cpuPowerW' in payload.energy)
  assert.ok('gpuSupportedDevices' in payload.energy)
  assert.ok('gpuTotalDevices' in payload.energy)
  assert.equal(payload.energy.priceYuanPerKwh, 0.62)
  assert.equal(typeof payload.energy.monitorStartedAt, 'number')
  assert.equal(typeof payload.energy.observedMs, 'number')
  assert.ok(payload.energy.observedMs >= 0)
  assert.equal(typeof payload.energy.cpuBootAt, 'number')
  assert.ok(payload.energy.cpuBootAt <= payload.energy.monitorStartedAt)
  assert.ok('resetAt' in payload.energy)
  assert.ok(payload.alerts && typeof payload.alerts === 'object')
  assert.equal(typeof payload.alerts.activeCount, 'number')
  assert.equal(payload.alerts.activeCount, 0)
  assert.ok(Array.isArray(payload.alerts.active))
  assert.ok(['normal', 'warning', 'critical'].includes(payload.alerts.level))
  assert.equal(payload.preferences.samplingIntervalSeconds, 5)
  assert.equal(payload.preferences.thresholds.cpu, 90)
  assert.equal(payload.preferences.thresholds.memory, 80)
  assert.equal(payload.preferences.thresholds.disk, 85)
  assert.equal(payload.preferences.thresholds.gpu, 88)
  assert.equal(payload.preferences.thresholds.gpuTemp, 85)
  assert.equal(payload.preferences.thresholds.gpuPower, 95)
  assert.equal(payload.preferences.thresholds.diskLatencyMs, 50)
  assert.equal(payload.preferences.thresholds.diskQueue, 2)
  assert.deepEqual(payload.preferences.hud, { topbar: true, sidebar: false, actions: false })
  assert.deepEqual(payload.preferences.notifications, {
    enabled: false,
    quietEnabled: false,
    quietStartHour: 22,
    quietEndHour: 7,
  })
  assert.deepEqual(payload.preferences.schedule, {
    enabled: false,
    startHour: 9,
    endHour: 18,
    weekdaysOnly: false,
  })
  assert.deepEqual(payload.preferences.budget, {
    enabled: true,
    limitYuan: 123.45,
    monthly: true,
    startDay: 1,
  })
  assert.ok(payload.predictions && typeof payload.predictions === 'object')
  assert.ok(payload.predictions.disk && typeof payload.predictions.disk === 'object')
  assert.ok(['collecting', 'stable', 'forecast'].includes(payload.predictions.memory.state))
  assert.deepEqual(payload.preferences.visible, {
    cpu: true,
    memory: true,
    disks: true,
    gpu: true,
    network: false,
    processes: false,
    energy: true,
  })

  const historyDenied = makeResponse()
  await historyRoute.handler({ method: 'GET' }, historyDenied, { principal: { kind: 'guest' } })
  assert.equal(historyDenied.statusCode, 403)
  assert.equal(JSON.parse(historyDenied.body).code, 'forbidden')

  const historyWrongMethod = makeResponse()
  await historyRoute.handler(
    { method: 'POST' },
    historyWrongMethod,
    { principal: { kind: 'owner' } },
  )
  assert.equal(historyWrongMethod.statusCode, 405)
  assert.equal(historyWrongMethod.headers.allow, 'GET')

  const historyBadWindow = makeResponse()
  await historyRoute.handler(
    { method: 'GET', url: '/system-monitor/history?window=2h' },
    historyBadWindow,
    { principal: { kind: 'owner' } },
  )
  assert.equal(historyBadWindow.statusCode, 400)
  assert.equal(JSON.parse(historyBadWindow.body).code, 'invalid-window')

  const historyAllowed = makeResponse()
  await historyRoute.handler(
    { method: 'GET', url: '/system-monitor/history?window=5m' },
    historyAllowed,
    { principal: { kind: 'owner' } },
  )
  assert.equal(historyAllowed.statusCode, 200)
  assert.equal(historyAllowed.headers['cache-control'], 'no-store')
  assert.equal(historyAllowed.headers['content-type'], 'application/json; charset=utf-8')
  const historyPayload = JSON.parse(historyAllowed.body)
  assert.equal(historyPayload.window, '5m')
  assert.equal(typeof historyPayload.now, 'number')
  assert.ok(Array.isArray(historyPayload.samples))
  assert.ok(historyPayload.samples.length > 0)
  assert.equal(typeof historyPayload.samples[0].t, 'number')
  assert.equal(typeof historyPayload.samples[0].memoryPressure, 'number')
  assert.equal(typeof historyPayload.samples[0].disks['C:'], 'number')
  assert.ok(historyPayload.samples.every(sample => typeof sample.t === 'number'))
  assert.ok(Array.isArray(historyPayload.events))

  for (const window of ['6h', '24h']) {
    const allowedWindow = makeResponse()
    await historyRoute.handler(
      { method: 'GET', url: `/system-monitor/history?window=${window}` },
      allowedWindow,
      { principal: { kind: 'owner' } },
    )
    assert.equal(allowedWindow.statusCode, 200)
    const windowPayload = JSON.parse(allowedWindow.body)
    assert.equal(windowPayload.window, window)
    assert.ok(Array.isArray(windowPayload.samples))
    assert.ok(windowPayload.samples.length > 0)
  }

  const reportDenied = makeResponse()
  await reportRoute.handler({ method: 'GET' }, reportDenied, { principal: { kind: 'guest' } })
  assert.equal(reportDenied.statusCode, 403)
  assert.equal(JSON.parse(reportDenied.body).code, 'forbidden')

  const reportWrongMethod = makeResponse()
  await reportRoute.handler({ method: 'POST' }, reportWrongMethod, { principal: { kind: 'owner' } })
  assert.equal(reportWrongMethod.statusCode, 405)
  assert.equal(reportWrongMethod.headers.allow, 'GET')

  const reportAllowed = makeResponse()
  await reportRoute.handler({ method: 'GET' }, reportAllowed, { principal: { kind: 'owner' } })
  assert.equal(reportAllowed.statusCode, 200)
  assert.equal(reportAllowed.headers['cache-control'], 'no-store')
  assert.equal(reportAllowed.headers['content-type'], 'application/json; charset=utf-8')
  const reportPayload = JSON.parse(reportAllowed.body)
  assert.equal(typeof reportPayload.generatedAt, 'number')
  assert.equal(reportPayload.windowSeconds, 86_400)
  assert.equal(typeof reportPayload.sampleCount, 'number')
  assert.equal(typeof reportPayload.eventSummary.total, 'number')
  assert.ok(reportPayload.peaks && typeof reportPayload.peaks === 'object')
  assert.ok(Array.isArray(reportPayload.events))

  const resetDenied = makeResponse()
  await resetRoute.handler(
    { method: 'POST', headers: { 'x-dsh-system-monitor': 'reset' } },
    resetDenied,
    { principal: { kind: 'guest' } },
  )
  assert.equal(resetDenied.statusCode, 403)
  assert.equal(JSON.parse(resetDenied.body).code, 'forbidden')

  const resetWrongMethod = makeResponse()
  await resetRoute.handler(
    { method: 'GET', headers: { 'x-dsh-system-monitor': 'reset' } },
    resetWrongMethod,
    { principal: { kind: 'owner' } },
  )
  assert.equal(resetWrongMethod.statusCode, 405)
  assert.equal(resetWrongMethod.headers.allow, 'POST')

  const resetMissingIntent = makeResponse()
  await resetRoute.handler(
    { method: 'POST', headers: {} },
    resetMissingIntent,
    { principal: { kind: 'owner' } },
  )
  assert.equal(resetMissingIntent.statusCode, 400)
  assert.equal(JSON.parse(resetMissingIntent.body).code, 'reset-header-required')

  const resetAllowed = makeResponse()
  await resetRoute.handler(
    { method: 'POST', headers: { 'x-dsh-system-monitor': 'reset' } },
    resetAllowed,
    { principal: { kind: 'owner' } },
  )
  assert.equal(resetAllowed.statusCode, 200)
  const resetPayload = JSON.parse(resetAllowed.body)
  assert.equal(resetPayload.ok, true)
  assert.equal(typeof resetPayload.resetAt, 'number')

  host.dispose()
  assert.equal(route.disposed, true)
  assert.equal(historyRoute.disposed, true)
  assert.equal(reportRoute.disposed, true)
  assert.equal(resetRoute.disposed, true)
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
  assert.equal(pending.processes.supported, process.platform === 'win32')
  assert.deepEqual(pending.processes.topCpu, [])
  assert.equal(pending.energy.supported, false)
  assert.equal(pending.energy.cpuSinceBootWh, null)
  assert.equal(pending.energy.combinedSinceBootWh, null)
  assert.equal(pending.energy.priceYuanPerKwh, 0.5)
  const empty = emptySnapshot()
  assert.equal(empty.ready, false)
  assert.equal(empty.network.error, false)
  assert.equal(empty.network.defaultInterface, null)
  assert.deepEqual(empty.network.interfaces, [])
  assert.equal(empty.processes.supported, process.platform === 'win32')
  assert.equal(empty.energy.supported, false)
  assert.equal(empty.energy.combinedSinceBootWh, null)
  assert.equal(empty.energy.priceYuanPerKwh, 0.5)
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
  const deadline = Date.now() + 20_000
  while (Date.now() < deadline) {
    latest = await monitor.waitForSnapshot(1000)
    const hasNetwork = typeof latest.network.downBps === 'number' && typeof latest.network.upBps === 'number'
    const hasWindowsExtras = process.platform !== 'win32' || (
      latest.processes.topCpu.length > 0
      && latest.processes.topMemory.length > 0
      && latest.energy.supported === true
      && latest.energy.cpuSupported === true
      && latest.energy.gpuSupported === true
      && typeof latest.energy.combinedSinceBootWh === 'number'
    )
    if (latest.ts > first.ts && hasNetwork && hasWindowsExtras) break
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
    assert.ok(latest.disks.some(disk => typeof disk.readLatencyMs === 'number'))
    assert.ok(latest.disks.some(disk => typeof disk.writeLatencyMs === 'number'))
    assert.ok(latest.disks.some(disk => typeof disk.queueLength === 'number'))
    assert.equal(typeof latest.network.defaultInterface, 'string')
    assert.ok(latest.network.defaultInterface.length > 0)
    assert.equal(latest.processes.supported, true)
    assert.ok(latest.processes.topCpu.length > 0)
    assert.ok(latest.processes.topMemory.length > 0)
    for (const proc of [...latest.processes.topCpu, ...latest.processes.topMemory]) {
      assert.ok(proc.name.length > 0)
      assert.ok(Number.isInteger(proc.pid) && proc.pid > 0)
      assert.equal(typeof proc.cpuPercent, 'number')
      assert.equal(typeof proc.memoryBytes, 'number')
      assert.ok(proc.startedAt === null || typeof proc.startedAt === 'number')
    }
    assert.equal(latest.energy.supported, true)
    assert.equal(latest.energy.cpuSupported, true)
    assert.equal(latest.energy.gpuSupported, true)
    assert.equal(typeof latest.energy.cpuSinceBootWh, 'number')
    assert.ok(latest.energy.cpuSinceBootWh >= 0)
    assert.equal(typeof latest.energy.gpuSinceDriverWh, 'number')
    assert.ok(latest.energy.gpuSinceDriverWh >= 0)
    assert.equal(typeof latest.energy.combinedSinceBootWh, 'number')
    assert.ok(Math.abs(
      latest.energy.combinedSinceBootWh
      - latest.energy.cpuSinceBootWh
      - latest.energy.gpuSinceDriverWh,
    ) < 0.01)
    assert.equal(typeof latest.energy.cpuPowerW, 'number')
    assert.ok(latest.energy.cpuPowerW >= 0)
    assert.ok(latest.energy.gpuTotalDevices >= latest.energy.gpuSupportedDevices)
    assert.ok(latest.energy.gpuSupportedDevices > 0)
    assert.equal(latest.energy.sinceResetWh, null)
    assert.equal(latest.energy.resetAt, null)
    assert.equal(latest.energy.priceYuanPerKwh, 0.5)
  }
  assert.ok(latest.ts > first.ts)
  assert.ok(latest.cpu.percent >= 0 && latest.cpu.percent <= 100)
  if (latest.gpu.gpus.length > 0) {
    assert.ok(latest.gpu.gpus[0].name.length > 0)
  }
  if (process.platform === 'win32') {
    const reset = monitor.resetStatistics()
    assert.equal(typeof reset.resetAt, 'number')
    const resetDeadline = Date.now() + 5000
    let afterReset = latest
    while (Date.now() < resetDeadline) {
      await sleep(100)
      afterReset = await monitor.waitForSnapshot(1000)
      if (afterReset.ts > latest.ts && afterReset.energy.resetAt === reset.resetAt) break
    }
    assert.ok(afterReset.ts > latest.ts)
    assert.equal(afterReset.energy.resetAt, reset.resetAt)
    assert.equal(typeof afterReset.energy.sinceResetWh, 'number')
    assert.ok(afterReset.energy.sinceResetWh >= 0)
    assert.ok(afterReset.energy.sinceResetWh <= afterReset.energy.combinedSinceBootWh)
    latest = afterReset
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
      readLatencyMs: disk.readLatencyMs,
      writeLatencyMs: disk.writeLatencyMs,
      queueLength: disk.queueLength,
    })),
    gpu: latest.gpu,
    network: latest.network,
    memory: latest.memory,
    processes: latest.processes,
    energy: latest.energy,
  }))

  const stoppedAt = monitor.latest.ts
  monitor.stop()
  assert.equal(monitor.interval, null)
  assert.equal(monitor.networkHelper, null)
  await sleep(800)
  assert.equal(monitor.latest.ts, stoppedAt, 'stopped monitor must not keep sampling')
})
