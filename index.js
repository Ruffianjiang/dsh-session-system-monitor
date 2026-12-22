import Schema from '@deepseek-ai/schemastery'
import {
  AlertEngine,
  DEFAULT_ALERT_SETTINGS,
  HISTORY_WINDOWS,
  MINUTE_HISTORY_MS,
  MonitorHistory,
  historyDomainSpec,
} from './lib/history.js'
import { analyzeForecasts } from './lib/forecast.js'
import { makeBudgetCondition } from './lib/budget.js'
import { ProcessTracker } from './lib/process.js'
import { buildDailyReport, REPORT_WINDOW_MS } from './lib/report.js'
import { SystemMonitor } from './lib/monitor.js'
import {
  advanceBudgetLedger,
  budgetLedgerView,
  normalizeBudgetPeriod,
  resetBudgetLedger,
} from './lib/ledger.js'
import { isAlertScheduleActive } from './lib/schedule.js'

const SNAPSHOT_ROUTE = '/system-monitor/snapshot'
const RESET_ROUTE = '/system-monitor/reset'
const HISTORY_ROUTE = '/system-monitor/history'
const REPORT_ROUTE = '/system-monitor/report'
const RAW_PERSIST_INTERVAL_MS = 60_000
export const IDLE_SAMPLING_INTERVAL_MS = 30_000
export const UI_ACTIVE_GRACE_MS = 10_000

export const DEFAULT_ELECTRICITY_PRICE = 0.5
export const DEFAULT_ELECTRICITY_BUDGET_YUAN = 10
export const DEFAULT_SAMPLING_INTERVAL_SECONDS = DEFAULT_ALERT_SETTINGS.samplingIntervalSeconds
const MAX_THRESHOLD_PERCENT = 100
const MIN_DURATION_SECONDS = 30
const MAX_DURATION_SECONDS = 900

export function hasEnabledAlertRules(settings, nowMs = Date.now()) {
  if (!isAlertScheduleActive(settings?.schedule, nowMs)) return false
  if (settings?.budget?.enabled === true) return true
  return Object.values(settings?.alerts ?? {}).some(rule => rule?.enabled === true)
}

export function readUiActivity(request) {
  try {
    const value = String(request?.headers?.['x-dsh-system-monitor-ui'] ?? '').toLowerCase()
    return value === 'active' || value === 'idle' ? value : null
  } catch {
    return null
  }
}

/** Validate one user-facing electricity price in CNY per kWh. */
export function normalizeElectricityPrice(value) {
  const price = Number(value)
  if (!Number.isFinite(price) || price < 0 || price > 100) return DEFAULT_ELECTRICITY_PRICE
  return Math.round(price * 100) / 100
}

export function normalizeSamplingInterval(value) {
  const seconds = Number(value)
  if (!Number.isFinite(seconds) || seconds < 1 || seconds > 60) return DEFAULT_SAMPLING_INTERVAL_SECONDS
  return Math.round(seconds)
}

export function normalizeAlertThreshold(value, fallback) {
  const percent = Number(value)
  if (!Number.isFinite(percent) || percent < 1 || percent > MAX_THRESHOLD_PERCENT) return fallback
  return Math.round(percent * 10) / 10
}

export function normalizeAlertDuration(value, fallback) {
  const seconds = Number(value)
  if (!Number.isFinite(seconds) || seconds < MIN_DURATION_SECONDS || seconds > MAX_DURATION_SECONDS) {
    return fallback
  }
  return Math.round(seconds)
}

export function normalizeBudgetYuan(value) {
  const budget = Number(value)
  if (!Number.isFinite(budget) || budget < 0 || budget > 100_000) return DEFAULT_ELECTRICITY_BUDGET_YUAN
  return Math.round(budget * 100) / 100
}

export function normalizeBoundedInteger(value, fallback, min, max) {
  const number = Number(value)
  if (!Number.isFinite(number) || number < min || number > max) return fallback
  return Math.round(number)
}

const visibleSetting = (field, label) => Schema.boolean()
  .default(true)
  .volatile()
  .description(label)

export const Config = Schema.object({
  electricityPriceYuanPerKwh: Schema.number()
    .min(0)
    .max(100)
    .step(0.01)
    .default(DEFAULT_ELECTRICITY_PRICE)
    .volatile()
    .description('电价（元/kWh / CNY per kWh）；默认 0.50'),
  electricityBudgetEnabled: Schema.boolean()
    .default(false)
    .volatile()
    .description('启用累计电费预算提醒'),
  electricityBudgetYuan: Schema.number()
    .min(0)
    .max(100_000)
    .step(0.01)
    .default(DEFAULT_ELECTRICITY_BUDGET_YUAN)
    .volatile()
    .description('累计电费预算（元）；默认 10'),
  electricityBudgetMonthly: Schema.boolean()
    .default(true)
    .volatile()
    .description('按自然月账期计算电费预算；关闭则使用自上次重置的累计口径'),
  electricityBudgetStartDay: Schema.number()
    .min(1)
    .max(28)
    .step(1)
    .default(1)
    .volatile()
    .description('自然月账期的每月起始日（1–28）；默认 1'),
  samplingIntervalSeconds: Schema.number()
    .min(1)
    .max(60)
    .step(1)
    .default(DEFAULT_ALERT_SETTINGS.samplingIntervalSeconds)
    .volatile()
    .description('采样间隔（秒 / seconds）；默认 2'),
  alertCpuEnabled: Schema.boolean()
    .default(DEFAULT_ALERT_SETTINGS.alerts.cpu.enabled)
    .volatile()
    .description('启用 CPU 持续高占用提醒；默认关闭'),
  cpuThresholdPercent: Schema.number()
    .min(1)
    .max(100)
    .step(1)
    .default(DEFAULT_ALERT_SETTINGS.alerts.cpu.thresholdPercent)
    .volatile()
    .description('CPU 高占用阈值（%）；默认 85'),
  cpuDurationSeconds: Schema.number()
    .min(MIN_DURATION_SECONDS)
    .max(MAX_DURATION_SECONDS)
    .step(1)
    .default(DEFAULT_ALERT_SETTINGS.alerts.cpu.durationSeconds)
    .volatile()
    .description('CPU 达到阈值后需要持续的秒数；默认 300'),
  alertMemoryEnabled: Schema.boolean()
    .default(DEFAULT_ALERT_SETTINGS.alerts.memory.enabled)
    .volatile()
    .description('启用内存压力提醒；默认关闭'),
  memoryPressureThresholdPercent: Schema.number()
    .min(1)
    .max(100)
    .step(1)
    .default(DEFAULT_ALERT_SETTINGS.alerts.memory.thresholdPercent)
    .volatile()
    .description('内存压力阈值（%）；默认 85'),
  memoryDurationSeconds: Schema.number()
    .min(MIN_DURATION_SECONDS)
    .max(MAX_DURATION_SECONDS)
    .step(1)
    .default(DEFAULT_ALERT_SETTINGS.alerts.memory.durationSeconds)
    .volatile()
    .description('内存达到阈值后需要持续的秒数；默认 300'),
  alertDiskEnabled: Schema.boolean()
    .default(DEFAULT_ALERT_SETTINGS.alerts.disk.enabled)
    .volatile()
    .description('启用磁盘空间提醒；默认关闭'),
  diskThresholdPercent: Schema.number()
    .min(1)
    .max(100)
    .step(1)
    .default(DEFAULT_ALERT_SETTINGS.alerts.disk.thresholdPercent)
    .volatile()
    .description('磁盘已用空间阈值（%）；默认 90'),
  alertDiskSaturationEnabled: Schema.boolean()
    .default(DEFAULT_ALERT_SETTINGS.alerts.diskSaturation.enabled)
    .volatile()
    .description('启用磁盘延迟 / 队列饱和提醒'),
  diskLatencyThresholdMs: Schema.number()
    .min(1)
    .max(5000)
    .step(1)
    .default(DEFAULT_ALERT_SETTINGS.alerts.diskSaturation.latencyThresholdMs)
    .volatile()
    .description('磁盘读写延迟阈值（毫秒）；默认 50'),
  diskQueueThreshold: Schema.number()
    .min(1)
    .max(1000)
    .step(1)
    .default(DEFAULT_ALERT_SETTINGS.alerts.diskSaturation.queueThreshold)
    .volatile()
    .description('磁盘队列长度阈值；默认 2'),
  alertGpuEnabled: Schema.boolean()
    .default(DEFAULT_ALERT_SETTINGS.alerts.gpu.enabled)
    .volatile()
    .description('启用 GPU 持续高占用、温度与功耗保护提醒；默认关闭'),
  gpuThresholdPercent: Schema.number()
    .min(1)
    .max(100)
    .step(1)
    .default(DEFAULT_ALERT_SETTINGS.alerts.gpu.thresholdPercent)
    .volatile()
    .description('GPU 使用率阈值（%）；默认 90'),
  gpuDurationSeconds: Schema.number()
    .min(MIN_DURATION_SECONDS)
    .max(MAX_DURATION_SECONDS)
    .step(1)
    .default(DEFAULT_ALERT_SETTINGS.alerts.gpu.durationSeconds)
    .volatile()
    .description('GPU 达到阈值后需要持续的秒数；默认 300'),
  alertProcessEnabled: Schema.boolean()
    .default(DEFAULT_ALERT_SETTINGS.alerts.process.enabled)
    .volatile()
    .description('启用长时间占用进程提醒'),
  processCpuThresholdPercent: Schema.number()
    .min(1)
    .max(100)
    .step(1)
    .default(DEFAULT_ALERT_SETTINGS.alerts.process.cpuThresholdPercent)
    .volatile()
    .description('进程 CPU 持续占用阈值（占全部逻辑核心，%）；默认 25'),
  processMemoryThresholdPercent: Schema.number()
    .min(1)
    .max(100)
    .step(1)
    .default(DEFAULT_ALERT_SETTINGS.alerts.process.memoryThresholdPercent)
    .volatile()
    .description('进程工作集占物理内存阈值（%）；默认 20'),
  processDurationSeconds: Schema.number()
    .min(MIN_DURATION_SECONDS)
    .max(MAX_DURATION_SECONDS)
    .step(1)
    .default(DEFAULT_ALERT_SETTINGS.alerts.process.durationSeconds)
    .volatile()
    .description('同一进程持续留在 Top 3 并超过阈值的秒数；默认 300'),
  alertScheduleEnabled: Schema.boolean()
    .default(false)
    .volatile()
    .description('启用提醒规则的时间日程（仅日程内评估和生成提醒）'),
  alertScheduleStartHour: Schema.number()
    .min(0)
    .max(23)
    .step(1)
    .default(9)
    .volatile()
    .description('提醒日程开始小时（本地时间，0–23）'),
  alertScheduleEndHour: Schema.number()
    .min(0)
    .max(23)
    .step(1)
    .default(18)
    .volatile()
    .description('提醒日程结束小时（本地时间，0–23；支持跨夜）'),
  alertScheduleWeekdaysOnly: Schema.boolean()
    .default(false)
    .volatile()
    .description('提醒日程仅在工作日（周一至周五）生效'),
  showCpu: visibleSetting('showCpu', '显示 CPU 指标'),
  showMemory: visibleSetting('showMemory', '显示内存指标'),
  showDisks: visibleSetting('showDisks', '显示磁盘指标'),
  showGpu: visibleSetting('showGpu', '显示 GPU 指标'),
  showNetwork: visibleSetting('showNetwork', '显示网络指标'),
  showProcesses: visibleSetting('showProcesses', '显示 Top 进程'),
  showEnergy: visibleSetting('showEnergy', '显示能耗与电费'),
  hudTopbarEnabled: visibleSetting('hudTopbarEnabled', '在会话顶栏显示系统监控 HUD 徽标'),
  hudSidebarEnabled: visibleSetting('hudSidebarEnabled', '在侧栏底部显示系统监控 HUD 徽标'),
  hudActionsEnabled: Schema.boolean()
    .default(false)
    .volatile()
    .description('在会话标题旁显示系统监控 HUD 徽标；默认关闭'),
  notifyEnabled: Schema.boolean()
    .default(false)
    .volatile()
    .description('启用桌面通知（默认关闭；需要浏览器/系统通知权限）'),
  notifyQuietEnabled: Schema.boolean()
    .default(false)
    .volatile()
    .description('启用桌面通知免打扰时段'),
  notifyQuietStartHour: Schema.number()
    .min(0)
    .max(23)
    .step(1)
    .default(22)
    .volatile()
    .description('免打扰开始小时（本地时间，0–23）'),
  notifyQuietEndHour: Schema.number()
    .min(0)
    .max(23)
    .step(1)
    .default(7)
    .volatile()
    .description('免打扰结束小时（本地时间，0–23；跨夜时段受支持）'),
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

function readWindow(request) {
  try {
    const url = new URL(request?.url ?? '/', 'http://localhost')
    const raw = url.searchParams.get('window') ?? '15m'
    return Object.prototype.hasOwnProperty.call(HISTORY_WINDOWS, raw) ? raw : null
  } catch {
    return null
  }
}

function readSetting(config, field, fallback) {
  let value = config?.[field]
  if (value !== null && typeof value === 'object' && typeof value.get === 'function') value = value.get()
  return value === undefined || value === null ? fallback : value
}

function readBoolean(config, field, fallback = true) {
  const value = readSetting(config, field, fallback)
  return typeof value === 'boolean' ? value : fallback
}

/**
 * Host half: sample local resources, retain bounded history and threshold events,
 * expose read-only state to the owner, and reset the plugin's own baselines.
 */
export async function apply(ctx, config = {}) {
  const readElectricityPrice = () => normalizeElectricityPrice(
    readSetting(config, 'electricityPriceYuanPerKwh', DEFAULT_ELECTRICITY_PRICE),
  )

  const readSettings = () => {
    const defaults = DEFAULT_ALERT_SETTINGS.alerts
    const gpuEnabled = readBoolean(config, 'alertGpuEnabled', defaults.gpu.enabled)
    return {
      samplingIntervalSeconds: normalizeSamplingInterval(
        readSetting(config, 'samplingIntervalSeconds', DEFAULT_SAMPLING_INTERVAL_SECONDS),
      ),
      alerts: {
        cpu: {
          enabled: readBoolean(config, 'alertCpuEnabled', defaults.cpu.enabled),
          thresholdPercent: normalizeAlertThreshold(
            readSetting(config, 'cpuThresholdPercent', defaults.cpu.thresholdPercent),
            defaults.cpu.thresholdPercent,
          ),
          durationSeconds: normalizeAlertDuration(
            readSetting(config, 'cpuDurationSeconds', defaults.cpu.durationSeconds),
            defaults.cpu.durationSeconds,
          ),
        },
        memory: {
          enabled: readBoolean(config, 'alertMemoryEnabled', defaults.memory.enabled),
          thresholdPercent: normalizeAlertThreshold(
            readSetting(config, 'memoryPressureThresholdPercent', defaults.memory.thresholdPercent),
            defaults.memory.thresholdPercent,
          ),
          durationSeconds: normalizeAlertDuration(
            readSetting(config, 'memoryDurationSeconds', defaults.memory.durationSeconds),
            defaults.memory.durationSeconds,
          ),
        },
        disk: {
          enabled: readBoolean(config, 'alertDiskEnabled', defaults.disk.enabled),
          thresholdPercent: normalizeAlertThreshold(
            readSetting(config, 'diskThresholdPercent', defaults.disk.thresholdPercent),
            defaults.disk.thresholdPercent,
          ),
        },
        diskSaturation: {
          enabled: readBoolean(config, 'alertDiskSaturationEnabled', defaults.diskSaturation.enabled),
          latencyThresholdMs: normalizeBoundedInteger(
            readSetting(config, 'diskLatencyThresholdMs', defaults.diskSaturation.latencyThresholdMs),
            defaults.diskSaturation.latencyThresholdMs,
            1,
            5000,
          ),
          queueThreshold: normalizeBoundedInteger(
            readSetting(config, 'diskQueueThreshold', defaults.diskSaturation.queueThreshold),
            defaults.diskSaturation.queueThreshold,
            1,
            1000,
          ),
        },
        gpu: {
          enabled: gpuEnabled,
          thresholdPercent: normalizeAlertThreshold(
            readSetting(config, 'gpuThresholdPercent', defaults.gpu.thresholdPercent),
            defaults.gpu.thresholdPercent,
          ),
          durationSeconds: normalizeAlertDuration(
            readSetting(config, 'gpuDurationSeconds', defaults.gpu.durationSeconds),
            defaults.gpu.durationSeconds,
          ),
        },
        gpuTemp: { enabled: gpuEnabled, thresholdPercent: defaults.gpuTemp.thresholdPercent },
        gpuPower: { enabled: gpuEnabled, thresholdPercent: defaults.gpuPower.thresholdPercent },
        process: {
          enabled: readBoolean(config, 'alertProcessEnabled', defaults.process.enabled),
          cpuThresholdPercent: normalizeAlertThreshold(
            readSetting(config, 'processCpuThresholdPercent', defaults.process.cpuThresholdPercent),
            defaults.process.cpuThresholdPercent,
          ),
          memoryThresholdPercent: normalizeAlertThreshold(
            readSetting(config, 'processMemoryThresholdPercent', defaults.process.memoryThresholdPercent),
            defaults.process.memoryThresholdPercent,
          ),
          durationSeconds: normalizeAlertDuration(
            readSetting(config, 'processDurationSeconds', defaults.process.durationSeconds),
            defaults.process.durationSeconds,
          ),
        },
      },
      schedule: {
        enabled: readBoolean(config, 'alertScheduleEnabled', false),
        startHour: normalizeBoundedInteger(
          readSetting(config, 'alertScheduleStartHour', 9), 9, 0, 23,
        ),
        endHour: normalizeBoundedInteger(
          readSetting(config, 'alertScheduleEndHour', 18), 18, 0, 23,
        ),
        weekdaysOnly: readBoolean(config, 'alertScheduleWeekdaysOnly', false),
      },
      budget: {
        enabled: readBoolean(config, 'electricityBudgetEnabled', false),
        yuan: normalizeBudgetYuan(
          readSetting(config, 'electricityBudgetYuan', DEFAULT_ELECTRICITY_BUDGET_YUAN),
        ),
        monthly: readBoolean(config, 'electricityBudgetMonthly', true),
        startDay: normalizeBoundedInteger(
          readSetting(config, 'electricityBudgetStartDay', 1), 1, 1, 28,
        ),
      },
    }
  }

  const readVisibleMetrics = () => ({
    cpu: readBoolean(config, 'showCpu', true),
    memory: readBoolean(config, 'showMemory', true),
    disks: readBoolean(config, 'showDisks', true),
    gpu: readBoolean(config, 'showGpu', true),
    network: readBoolean(config, 'showNetwork', true),
    processes: readBoolean(config, 'showProcesses', true),
    energy: readBoolean(config, 'showEnergy', true),
  })

  const readPreferences = () => {
    const settings = readSettings()
    return {
      samplingIntervalSeconds: settings.samplingIntervalSeconds,
      visible: readVisibleMetrics(),
      hud: {
        topbar: readBoolean(config, 'hudTopbarEnabled', true),
        sidebar: readBoolean(config, 'hudSidebarEnabled', true),
        actions: readBoolean(config, 'hudActionsEnabled', false),
      },
      notifications: {
        enabled: readBoolean(config, 'notifyEnabled', false),
        quietEnabled: readBoolean(config, 'notifyQuietEnabled', false),
        quietStartHour: normalizeBoundedInteger(
          readSetting(config, 'notifyQuietStartHour', 22), 22, 0, 23,
        ),
        quietEndHour: normalizeBoundedInteger(
          readSetting(config, 'notifyQuietEndHour', 7), 7, 0, 23,
        ),
      },
      schedule: {
        enabled: settings.schedule.enabled,
        startHour: settings.schedule.startHour,
        endHour: settings.schedule.endHour,
        weekdaysOnly: settings.schedule.weekdaysOnly,
      },
      budget: {
        enabled: settings.budget.enabled,
        limitYuan: settings.budget.yuan,
        monthly: settings.budget.monthly,
        startDay: settings.budget.startDay,
      },
      thresholds: {
        cpu: settings.alerts.cpu.thresholdPercent,
        memory: settings.alerts.memory.thresholdPercent,
        disk: settings.alerts.disk.thresholdPercent,
        gpu: settings.alerts.gpu.thresholdPercent,
        gpuTemp: settings.alerts.gpuTemp.thresholdPercent,
        gpuPower: settings.alerts.gpuPower.thresholdPercent,
        diskLatencyMs: settings.alerts.diskSaturation.latencyThresholdMs,
        diskQueue: settings.alerts.diskSaturation.queueThreshold,
      },
    }
  }

  const history = new MonitorHistory()
  const processTracker = new ProcessTracker()
  let domain = null
  let storageWarned = false
  let lastRawPersistAt = 0
  let lastUiActiveAt = Date.now()
  let budgetLedger = null
  const warnStorage = error => {
    if (storageWarned) return
    storageWarned = true
    console.warn('[system-monitor] history storage write failed:', error?.message ?? error)
  }
  const readAlertSettings = () => {
    const settings = readSettings()
    if (isAlertScheduleActive(settings.schedule, Date.now())) return settings
    const disabledAlerts = Object.fromEntries(
      Object.entries(settings.alerts).map(([key, rule]) => [key, { ...rule, enabled: false }]),
    )
    return {
      ...settings,
      alerts: disabledAlerts,
      budget: { ...settings.budget, enabled: false },
    }
  }

  const alerts = new AlertEngine({
    history,
    getSettings: readAlertSettings,
    onChange: event => {
      if (domain === null) return
      const table = domain.table('events')
      void table.put(event.id, event).catch(warnStorage)
    },
    onDelete: ids => {
      if (domain === null) return
      const table = domain.table('events')
      void table.deleteMany(ids).catch(warnStorage)
    },
  })

  const storageDomain = typeof ctx.get === 'function' ? ctx.get('storageDomain') : undefined
  if (storageDomain && typeof storageDomain.open === 'function') {
    try {
      domain = await storageDomain.open(historyDomainSpec)
      ctx.effect(() => () => {
        const handle = domain
        domain = null
        if (handle) void handle.close().catch(() => {})
      }, 'system-monitor: history storage')

      const now = Date.now()
      const minuteSamples = []
      const staleMinuteKeys = []
      const minuteTable = domain.table('minutes')
      for (const [key, sample] of minuteTable.entries()) {
        if (!sample || typeof sample !== 'object' || !Number.isFinite(sample.t)
          || sample.t < now - MINUTE_HISTORY_MS) {
          staleMinuteKeys.push(key)
        } else {
          minuteSamples.push(sample)
        }
      }
      if (minuteSamples.length > 0) history.restoreMinutes(minuteSamples, now)
      if (staleMinuteKeys.length > 0) void minuteTable.deleteMany(staleMinuteKeys).catch(warnStorage)

      const rawSamples = []
      for (const [, ring] of domain.table('raw').entries()) {
        if (Array.isArray(ring?.samples)) rawSamples.push(...ring.samples)
      }
      if (rawSamples.length > 0) history.restoreRaw(rawSamples, now)
      lastRawPersistAt = now

      const events = []
      for (const [, event] of domain.table('events').entries()) events.push(event)
      alerts.restoreEvents(events)
      const storedLedger = domain.table('budget').get('ledger')
      if (storedLedger && typeof storedLedger === 'object') budgetLedger = storedLedger
    } catch (error) {
      if (domain !== null) {
        const handle = domain
        domain = null
        void handle.close().catch(() => {})
      }
      console.warn('[system-monitor] history storage unavailable:', error?.message ?? error)
    }
  }

  const readSamplingIntervalMs = () => {
    const settings = readSettings()
    const baseInterval = settings.samplingIntervalSeconds * 1000
    if (hasEnabledAlertRules(settings)) return baseInterval
    if (lastUiActiveAt === 0 || Date.now() - lastUiActiveAt > UI_ACTIVE_GRACE_MS) {
      return Math.max(baseInterval, IDLE_SAMPLING_INTERVAL_MS)
    }
    return baseInterval
  }

  const monitor = new SystemMonitor({
    getElectricityPrice: readElectricityPrice,
    getSamplingIntervalMs: readSamplingIntervalMs,
    onSample: snapshot => {
      const added = history.add(snapshot)
      if (added === null) return
      const settings = readSettings()
      const previousLedger = budgetLedger
      budgetLedger = advanceBudgetLedger(budgetLedger, {
        nowMs: snapshot.ts,
        combinedWh: snapshot.energy?.combinedSinceBootWh,
        period: settings.budget.monthly ? 'monthly' : 'cumulative',
        startDay: settings.budget.startDay,
      })
      const ledgerChanged = budgetLedger !== null && (
        previousLedger === null
        || previousLedger.cycleKey !== budgetLedger.cycleKey
        || previousLedger.mode !== budgetLedger.mode
      )
      const expiredKeys = history.drainExpiredMinuteKeys()
      if (domain !== null) {
        const minuteTable = domain.table('minutes')
        if (added.completed !== null) {
          const minuteKey = `m_${Math.floor(added.completed.t / 60_000) * 60_000}`
          void minuteTable.put(minuteKey, added.completed).catch(warnStorage)
        }
        if (expiredKeys.length > 0) {
          void minuteTable.deleteMany(expiredKeys.map(key => `m_${key}`)).catch(warnStorage)
        }
        const rawDue = snapshot.ts - lastRawPersistAt >= RAW_PERSIST_INTERVAL_MS
        if (rawDue) {
          lastRawPersistAt = snapshot.ts
          const rawTable = domain.table('raw')
          void rawTable.put('ring', {
            savedAt: snapshot.ts,
            samples: history.rawSamples().slice(),
          }).catch(warnStorage)
          if (budgetLedger !== null && settings.budget.enabled) {
            void domain.table('budget').put('ledger', budgetLedger).catch(warnStorage)
          }
        } else if (ledgerChanged && budgetLedger !== null && settings.budget.enabled) {
          void domain.table('budget').put('ledger', budgetLedger).catch(warnStorage)
        }
      }
      const scheduleActive = isAlertScheduleActive(settings.schedule, snapshot.ts)
      const extraConditions = scheduleActive
        ? processTracker.observe(snapshot, settings)
        : []
      if (!scheduleActive) processTracker.clear()
      const budgetCondition = scheduleActive
        ? makeBudgetCondition(snapshot, {
          enabled: settings.budget.enabled,
          budgetYuan: settings.budget.yuan,
          priceYuanPerKwh: readElectricityPrice(),
          energyWh: budgetLedger === null ? null : budgetLedger.periodWh,
        })
        : null
      if (budgetCondition !== null) extraConditions.push(budgetCondition)
      alerts.evaluate(snapshot, extraConditions)
    },
  })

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
      const uiActivity = readUiActivity(request)
      if (uiActivity === 'active') {
        const now = Date.now()
        const wasInactive = lastUiActiveAt === 0 || now - lastUiActiveAt > UI_ACTIVE_GRACE_MS
        lastUiActiveAt = now
        if (wasInactive) monitor.requestImmediateSample()
      } else if (uiActivity === 'idle') {
        lastUiActiveAt = 0
      }
      try {
        const snapshot = await monitor.waitForSnapshot()
        const settings = readSettings()
        sendJson(response, 200, {
          ...snapshot,
          alerts: alerts.snapshot(),
          preferences: readPreferences(),
          predictions: analyzeForecasts(history, {
            memoryThresholdPercent: settings.alerts.memory.thresholdPercent,
          }),
          budgetLedger: budgetLedgerView(budgetLedger),
        })
      } catch (error) {
        console.warn('[system-monitor] snapshot failed:', error)
        sendJson(response, 500, { code: 'sampling-failed', message: 'Could not read local system metrics' })
      }
    },
  }), 'system-monitor: snapshot route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: HISTORY_ROUTE,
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
      const window = readWindow(request)
      if (window === null) {
        sendJson(response, 400, {
          code: 'invalid-window',
          message: 'window must be one of 60s, 5m, 15m, 1h, 6h, 24h',
        })
        return
      }
      try {
        await monitor.waitForSnapshot()
        const latest = history.latestSample()
        sendJson(response, 200, {
          now: latest === null ? Date.now() : latest.t,
          window,
          samples: history.samplesFor(window),
          events: alerts.recentEvents(100),
        })
      } catch (error) {
        console.warn('[system-monitor] history failed:', error)
        sendJson(response, 500, { code: 'history-failed', message: 'Could not read local history' })
      }
    },
  }), 'system-monitor: history route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: REPORT_ROUTE,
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
        await monitor.waitForSnapshot()
        const now = Date.now()
        const events = alerts.recentEvents(5000)
        const samples = history.minuteSamplesFor(REPORT_WINDOW_MS)
        sendJson(response, 200, {
          ...buildDailyReport({ now, samples, events }),
          events,
        })
      } catch (error) {
        console.warn('[system-monitor] report failed:', error)
        sendJson(response, 500, { code: 'report-failed', message: 'Could not build the daily report' })
      }
    },
  }), 'system-monitor: report route')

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
        const settings = readSettings()
        budgetLedger = resetBudgetLedger(budgetLedger, {
          nowMs: result.resetAt,
          combinedWh: monitor.latest?.energy?.combinedSinceBootWh,
          period: settings.budget.monthly ? 'monthly' : 'cumulative',
          startDay: settings.budget.startDay,
        })
        processTracker.clear()
        lastRawPersistAt = 0
        history.clear()
        alerts.reset(result.resetAt)
        if (domain !== null) {
          const minuteTable = domain.table('minutes')
          void minuteTable.deleteMany([...minuteTable.keys()]).catch(warnStorage)
          const rawTable = domain.table('raw')
          const rawKeys = [...rawTable.keys()]
          if (rawKeys.length > 0) {
            void rawTable.deleteMany(rawKeys).catch(warnStorage)
          }
          if (budgetLedger !== null) {
            void domain.table('budget').put('ledger', budgetLedger).catch(warnStorage)
          }
        }
        sendJson(response, 200, { ok: true, resetAt: result.resetAt })
      } catch (error) {
        console.warn('[system-monitor] reset failed:', error)
        sendJson(response, 500, { code: 'reset-failed', message: 'Could not reset monitor statistics' })
      }
    },
  }), 'system-monitor: reset route')
}
