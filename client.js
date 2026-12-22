window.__ModuleLoader__.load({
  id: 'dsh-session-system-monitor',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'system-monitor'
    const SNAPSHOT_ROUTE = 'system-monitor/snapshot'
    const RESET_ROUTE = 'system-monitor/reset'
    const HISTORY_ROUTE = 'system-monitor/history'
    const REPORT_ROUTE = 'system-monitor/report'
    const SETTINGS_NAMESPACE = 'system-monitor'
    const SETTINGS_FIELD = 'electricityPriceYuanPerKwh'
    const DEFAULT_ELECTRICITY_PRICE = 0.5
    const MAX_ELECTRICITY_PRICE = 100
    const POLL_MS = 2000
    const HIDDEN_POLL_MS = 30_000
    const HISTORY_REFRESH_MS = 5000
    const FETCH_TIMEOUT_MS = 8000
    const TREND_WINDOW_MS = 60_000
    const TREND_RANGES = [
      { id: '60s', ms: 60_000, labelKey: 'range60s' },
      { id: '5m', ms: 5 * 60_000, labelKey: 'range5m' },
      { id: '15m', ms: 15 * 60_000, labelKey: 'range15m' },
      { id: '1h', ms: 60 * 60_000, labelKey: 'range1h' },
      { id: '6h', ms: 6 * 60 * 60_000, labelKey: 'range6h' },
      { id: '24h', ms: 24 * 60 * 60_000, labelKey: 'range24h' },
    ]
    const DEFAULT_TREND_RANGE = '60s'
    const EVENT_HISTORY_LIMIT = 20
    const SNOOZE_STORAGE_KEY = 'dsh.systemMonitor.snoozes.v1'
    const SNOOZE_SHORT_MS = 15 * 60_000
    const SNOOZE_LONG_MS = 60 * 60_000
    const HUD_TAB_KIND = 'system-monitor-hud'
    const HUD_TAB_ID = 'dsh-session-system-monitor/monitor'
    const STREAK_WINDOW_MS = 10 * 60_000
    const HISTORY_GAP_MS = 6000
    const HISTORY_LIMIT = 360
    const SUSTAINED_MS = 30_000
    const HIGH_CPU = 85
    const HIGH_MEMORY = 85
    const HIGH_GPU = 90
    const HIGH_DISK = 90
    const GPU_TEMP_WARN = 85
    const GPU_POWER_WARN = 95
    const SETTINGS_DEFAULTS = Object.freeze({
      electricityPriceYuanPerKwh: DEFAULT_ELECTRICITY_PRICE,
      electricityBudgetEnabled: false,
      electricityBudgetYuan: 10,
      electricityBudgetMonthly: true,
      electricityBudgetStartDay: 1,
      samplingIntervalSeconds: 2,
      alertCpuEnabled: false,
      cpuThresholdPercent: HIGH_CPU,
      cpuDurationSeconds: 300,
      alertMemoryEnabled: false,
      memoryPressureThresholdPercent: HIGH_MEMORY,
      memoryDurationSeconds: 300,
      alertDiskEnabled: false,
      diskThresholdPercent: HIGH_DISK,
      alertDiskSaturationEnabled: false,
      diskLatencyThresholdMs: 50,
      diskQueueThreshold: 2,
      alertGpuEnabled: false,
      gpuThresholdPercent: HIGH_GPU,
      gpuDurationSeconds: 300,
      alertProcessEnabled: false,
      processCpuThresholdPercent: 25,
      processMemoryThresholdPercent: 20,
      processDurationSeconds: 300,
      alertScheduleEnabled: false,
      alertScheduleStartHour: 9,
      alertScheduleEndHour: 18,
      alertScheduleWeekdaysOnly: false,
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
    })
    const ALERT_TEMPLATES = Object.freeze([
      {
        id: 'relaxed',
        labelKey: 'settingsTemplateRelaxed',
        values: {
          cpuThresholdPercent: 90, cpuDurationSeconds: 600,
          memoryPressureThresholdPercent: 90, memoryDurationSeconds: 600,
          diskThresholdPercent: 95, diskLatencyThresholdMs: 80, diskQueueThreshold: 4,
          gpuThresholdPercent: 95, gpuDurationSeconds: 600,
          processCpuThresholdPercent: 35, processMemoryThresholdPercent: 30, processDurationSeconds: 600,
        },
      },
      {
        id: 'balanced',
        labelKey: 'settingsTemplateBalanced',
        values: {
          cpuThresholdPercent: 85, cpuDurationSeconds: 300,
          memoryPressureThresholdPercent: 85, memoryDurationSeconds: 300,
          diskThresholdPercent: 90, diskLatencyThresholdMs: 50, diskQueueThreshold: 2,
          gpuThresholdPercent: 90, gpuDurationSeconds: 300,
          processCpuThresholdPercent: 25, processMemoryThresholdPercent: 20, processDurationSeconds: 300,
        },
      },
      {
        id: 'strict',
        labelKey: 'settingsTemplateStrict',
        values: {
          cpuThresholdPercent: 75, cpuDurationSeconds: 120,
          memoryPressureThresholdPercent: 75, memoryDurationSeconds: 120,
          diskThresholdPercent: 80, diskLatencyThresholdMs: 25, diskQueueThreshold: 1,
          gpuThresholdPercent: 80, gpuDurationSeconds: 120,
          processCpuThresholdPercent: 15, processMemoryThresholdPercent: 10, processDurationSeconds: 120,
        },
      },
    ])
    const SAMPLING_INTERVALS = [2, 5, 10, 30]

    const zh = {
      title: '系统监控',
      groupAria: '系统监控，每 {seconds} 秒自动刷新',
      loading: '正在读取系统数据…',
      error: '暂时无法读取系统数据，正在重试…',
      stale: '数据未更新，正在重试',
      cpu: 'CPU',
      memory: '内存',
      disk: '磁盘',
      diskNamed: '磁盘 {id}',
      gpu: 'GPU',
      gpuIndexed: 'GPU {index}',
      network: '网络',
      sampling: '采样中…',
      unavailable: '不可用',
      gpuLoading: '正在检测 GPU…',
      gpuReadFailed: '实时 GPU 读数暂时不可用',
      gpuNoUsage: '无实时使用率',
      cpuUnknown: '未知处理器',
      coresDetail: '{cores} 个逻辑核心',
      memoryDetail: '已用 {used}，共 {total}',
      diskDetail: '已用 {used}，共 {total}',
      noDisk: '未检测到磁盘',
      vram: '显存 {percent} · {used} / {total}',
      noGpu: '未检测到 GPU',
      networkValue: '↑ {up} ↓ {down}',
      networkSubtitle: '所有网络接口合计',
      networkErrorDetail: '暂时无法读取网络速率',
      networkUnavailableDetail: '当前平台暂不支持网络速率采样',
      refreshNote: '实时 · 每 {seconds} 秒刷新',
      statusWarmup: '观察趋势中…',
      statusOk: '运行正常',
      statusCpuHigh: 'CPU 连续高占用 {duration}',
      statusMemoryHigh: '内存连续高占用 {duration}',
      statusGpuHigh: 'GPU 连续高负载 {duration}',
      statusDiskLow: '磁盘 {id} 剩余空间不足（已用 {percent}）',
      statusPartial: '部分指标不可用',
      statusActiveWarning: '注意 {count} 项',
      statusActiveCritical: '风险 {count} 项',
      statusActiveMixed: '风险 {critical} 项 · 注意 {warning} 项',
      severityWarning: '注意',
      severityCritical: '风险',
      alertCpu: 'CPU 持续高占用：{value}（阈值 {threshold}）',
      alertMemory: '内存压力偏高：{value}（阈值 {threshold}）',
      alertDisk: '磁盘 {scope} 已用 {value}（阈值 {threshold}）',
      alertGpu: 'GPU 持续高占用：{value}（阈值 {threshold}）',
      alertGpuTemp: 'GPU 温度偏高：{value}（阈值 {threshold}）',
      alertGpuPower: 'GPU 功耗接近上限：{value}（阈值 {threshold}）',
      alertProcessCpu: '进程 {name} 持续占用 CPU：{value}（阈值 {threshold}）',
      alertProcessMemory: '进程 {name} 持续占用内存：{value}（阈值 {threshold}）',
      alertElectricityBudget: '估算电费达到预算的 {percent}%：{value} / 预算 {threshold}',
      alertDiskSaturation: '磁盘 {scope} 延迟与队列同时偏高：{value}（阈值 {threshold}，队列 {queue}）',
      alertEvidenceDiskLatency: '读延迟 {read} · 写延迟 {write} · 队列 {queue}',
      eventMetaActive: '峰值 {peak} · 已持续 {duration}',
      eventMetaEnded: '峰值 {peak} · 结束于 {time}',
      dailyReportTitle: '最近 24 小时日报',
      dailyReportLoading: '正在生成日报…',
      dailyReportFailed: '日报暂时不可用',
      dailyReportCoverage: '样本 {count} · 覆盖 {duration}',
      dailyReportEventCounts: '事件 {total} · 风险 {critical} · 注意 {warning} · 活动 {active}',
      dailyReportEventDuration: '告警累计 {duration}',
      dailyReportEventSpan: '告警时段：{first} – {last}',
      dailyReportPeakCpu: 'CPU 峰值 {value}（{time}）',
      dailyReportPeakMemory: '内存压力峰值 {value}（{time}）',
      dailyReportPeakGpu: 'GPU 峰值 {value}（{time}）',
      dailyReportPeakGpuTemp: 'GPU 温度峰值 {value}（{time}）',
      dailyReportPeakNetwork: '网络峰值 {value}（{time}）',
      dailyReportPeakDisk: '磁盘最高占用：{value}',
      dailyReportGenerated: '生成于 {time}',
      exportCsv: '导出 CSV',
      exportMetricsCsv: '导出指标 CSV',
      exportMetricsHint: '导出当前趋势范围的全部本地样本（原始数值）',
      exportJson: '导出 JSON',
      exportReport: '导出日报',
      copyReport: '复制日报',
      reportCopied: '已复制',
      trendRangeLabel: '趋势范围',
      range60s: '60 秒',
      range5m: '5 分钟',
      range15m: '15 分钟',
      range1h: '1 小时',
      range6h: '6 小时',
      range24h: '24 小时',
      historyLoading: '正在读取历史…',
      historyFailed: '历史暂不可用',
      eventsToggle: '事件记录',
      eventsHistoryTitle: '近期事件',
      eventsEmpty: '暂无事件',
      trendStats: '趋势平均 {avg} · 峰值 {peak} · 最低 {min}',
      trendCollecting: '正在收集趋势…',
      networkTrendAvg: '趋势平均 ↑ {up} ↓ {down}',
      networkTrendPeak: '趋势峰值 ↑ {up} ↓ {down}',
      durationSeconds: '{seconds} 秒',
      durationMinutes: '{minutes} 分 {seconds} 秒',
      durationHours: '{hours} 小时 {minutes} 分 {seconds} 秒',
      perCore: '每核占用',
      coreLabel: '核心 {index} · {percent}',
      memoryAvailable: '可用 {available}',
      memoryCache: '缓存 {cache}',
      memoryCommitted: '提交 {committed} / {limit}',
      diskFree: '剩余 {free}',
      diskIo: '读 {read} · 写 {write}',
      diskLatencyLine: '平均延迟：读 {read} · 写 {write} · 队列 {queue}',
      diskLatencyUnavailable: '延迟 / 队列不可用',
      networkDefaultSuffix: '（默认）',
      networkInterface: '{name} · ↑ {up} ↓ {down}',
      networkInterfacePending: '{name} · 采样中…',
      networkMoreInterfaces: '另有 {count} 个接口',
      gpuTempHigh: '{name} 温度偏高（{temp}°C）',
      gpuPowerHigh: '{name} 功耗接近或达到上限（{draw} W / {limit} W）',
      statusMoreAlerts: '另有 {count} 项告警',
      hudAria: '系统监控：{text}。点击打开',
      snoozeLabel: '稍后提醒',
      snooze15m: '15 分钟',
      snooze1h: '1 小时',
      snoozeClear: '恢复提醒',
      snoozed: '已静音',
      snoozedUntil: '已静音至 {time}',
      alertEvidenceProcess: '相关进程：{name}（PID {pid}） · CPU {cpu} · 内存 {memory}',
      alertEvidenceDisk: '磁盘可用 {free} / {total}',
      alertEvidenceGpu: 'GPU：{name}',
      diskForecastCollecting: '写满预测：样本不足（至少需要 10 分钟）',
      diskForecastStable: '写满预测：可用空间没有下降',
      diskForecastEta: '写满预测：约 {eta} 后写满',
      diskForecastOverWeek: '写满预测：7 天以上',
      memoryTrendCollecting: '内存压力趋势：样本不足（至少需要 10 分钟）',
      memoryTrendStable: '内存压力趋势：平稳',
      memoryTrendChange: '内存压力趋势：{value}/小时',
      memoryTrendEta: '按当前趋势，约 {eta} 后达到压力阈值 {threshold}',
      forecastLowConfidence: '低置信度',
      perCoreUnavailable: '每核占用暂不可用',
      memoryExtendedUnavailable: '缓存 / 提交量暂不可用',
      diskIoUnavailable: '读写速度暂不可用',
      gpuDetailUnavailable: '温度 / 功耗读数不可用',
      networkInterfacesUnavailable: '网卡明细暂不可用',
      topCpuTitle: 'CPU 占用前 3（占全部逻辑核心）',
      topMemoryTitle: '内存占用前 3（工作集）',
      topCpuProcess: '#{rank} {name}（{pid}） · CPU {cpu} · {memory}',
      topMemoryProcess: '#{rank} {name}（{pid}） · {memory} · CPU {cpu}',
      processUnavailable: '进程排行仅支持 Windows',
      processCpuCollecting: '正在采样 CPU 进程…',
      processMemoryCollecting: '正在采样内存进程…',
      energy: '能耗（非整机）',
      energyCombined: 'CPU+GPU 能耗（非整机）',
      energyCpuOnly: 'CPU 能耗（非整机）',
      energyGpuOnly: 'GPU 能耗（非整机）',
      energyScope: 'CPU 封装（RAPL）+ NVIDIA GPU（NVML）实测合计；不是整机功耗（不含内存、主板、硬盘、风扇与电源损耗）；重置基线只在本次 DSH 运行中保留',
      energyTotalShort: '累计 {value}',
      energyResetShort: '自重置 {value}',
      energyCpuLine: 'CPU 封装（自开机）{value}',
      energyGpuLine: 'GPU（自驱动加载）{value}',
      energyCombinedLine: 'CPU+GPU 合计 {value}',
      energySinceReset: '自上次重置 {value}',
      energyPower: '当前 CPU 封装功率 {value}',
      energyResetAt: '重置时间：{time}',
      energyMonitoringSince: '本次监测开始于 {time}，已持续 {duration}',
      energyBootAt: '系统开机约 {time}；CPU 能量自开机累计',
      energyGpuBaseline: 'GPU 能量自驱动加载（通常接近本次开机；精确时间由 NVIDIA 驱动决定）',
      energyResetElapsed: '重置后已持续 {duration}',
      energyUnavailable: '未检测到 CPU / GPU 累计能量计数器',
      energyCpuUnavailable: 'CPU 封装能量计数器不可用',
      energyGpuUnavailable: 'GPU 累计能量不可用（需要 NVIDIA Volta 或更新）',
      energyGpuPartial: 'GPU 能量只覆盖 {supported}/{total} 块显卡',
      energyPriceLine: '电价 {value} / kWh',
      energyCostSinceBoot: '自开机估算电费 {value}',
      energyCostSinceReset: '自上次重置估算电费 {value}',
      energyBudgetLine: '电费预算：{value} / {budget}（{percent}%）',
      energyBudgetCycleLine: '账期：{start} 起；下一账期从 {end} 开始',
      energyBudgetCumulativeLine: '预算口径：自上次重置累计（跨重启保留）',
      powerTrendsTitle: '功耗 / 耗电趋势',
      powerTrendEnergy: '累计耗电',
      powerTrendTotal: '总功耗（CPU+GPU）',
      powerTrendCpu: 'CPU 实时功耗',
      powerTrendGpu: 'GPU 实时功耗',
      settingsNav: '系统监控',
      settingsTitle: '系统监控设置',
      settingsDescription: '按分组修改电价、采样、提醒、预算、HUD 与显示指标；设置保存在本机。',
      settingsGroupBasic: '电价与采样',
      settingsGroupAlerts: '提醒规则',
      settingsGroupBudget: '电费预算',
      settingsGroupDisplay: '显示与 HUD',
      settingsPriceLabel: '电价（元 / kWh）',
      settingsPriceUnit: '元 / kWh',
      settingsDefaultHint: '电价只用于把 CPU+GPU 累计耗电换算成费用；不代表整机墙插费用。默认 0.50 元/kWh。',
      settingsCurrent: '当前生效：{value}',
      settingsLoading: '正在读取设置…',
      settingsUnavailable: '当前部署未提供可编辑的插件设置。',
      settingsReadOnly: '当前配置文件为只读，无法保存。',
      settingsInvalid: '请检查数值：阈值 1–100，持续 30–900 秒，采样 1–60 秒，电价 0–100 元/kWh，预算 0–100000 元。',
      settingsSave: '保存设置',
      settingsSaving: '保存中…',
      settingsSaved: '已保存',
      settingsSaveFailed: '保存失败，请重试',
      settingsSamplingLabel: '采样间隔',
      settingsSamplingUnit: '秒',
      settingsSamplingHint: '默认 2 秒。修改后，历史和提醒按新的采样间隔继续积累。',
      settingsAlertsTitle: '提醒阈值',
      settingsAlertsHint: '以下提醒规则默认全部关闭；请只勾选需要的事件。CPU、内存、GPU 看时间窗平均值，达到阈值并持续到设定时长后提醒；超过阈值 5 个百分点为风险。磁盘空间立即判断；GPU 温度 ≥85°C、功耗达到上限的 95% 的保护提醒跟随 GPU 开关。',
      settingsTemplatesTitle: '阈值模板',
      settingsTemplatesHint: '只套用阈值和持续时间到当前草稿，不会自动勾选任何提醒规则；点击保存后生效。',
      settingsTemplateRelaxed: '宽松',
      settingsTemplateBalanced: '均衡',
      settingsTemplateStrict: '严格',
      settingsScheduleTitle: '提醒日程',
      settingsScheduleHint: '启用后只在本地时间窗口内评估和生成提醒；跨夜（如 22–6）受支持；开始与结束小时相同表示全天；仅工作日时周一至周五生效。日程外活动事件会结束，重新进入日程时按现有历史窗口重新评估。',
      settingsScheduleEnabled: '仅按日程启用提醒',
      settingsScheduleWeekdaysOnly: '仅工作日',
      settingsScheduleStartHour: '开始小时（0–23）',
      settingsScheduleEndHour: '结束小时（0–23）',
      settingsAlertCpu: 'CPU 持续高占用',
      settingsAlertMemory: '内存压力',
      settingsAlertDisk: '磁盘空间不足',
      settingsAlertGpu: 'GPU 高占用 / 温度 / 功耗',
      settingsAlertProcess: '长时间占用进程',
      settingsDiskSaturation: '磁盘延迟 / 队列饱和',
      settingsDiskLatencyLabel: '延迟阈值（ms）',
      settingsDiskQueueLabel: '队列阈值',
      settingsDiskSaturationHint: '读写平均延迟与当前队列长度同时达到阈值时提醒；只在 Windows 的磁盘性能计数器可用时判断。',
      settingsProcessHint: '同一进程（PID + 启动时间）持续留在 Top 3 且平均值超过阈值时提醒。CPU 以全部逻辑核心为 100%；内存以物理内存为 100%。只在 Windows 上采集进程。',
      settingsProcessCpuLabel: 'CPU 阈值（%）',
      settingsProcessMemoryLabel: '内存阈值（%）',
      settingsAlertEnabled: '启用',
      settingsThresholdLabel: '阈值（%）',
      settingsDurationLabel: '持续（秒）',
      settingsDisplayTitle: '显示指标',
      settingsDisplayHint: '只影响监控面板与 HUD 的显示，不会停止采样、历史或提醒。',
      settingsShowProcesses: 'Top 进程',
      settingsShowEnergy: '能耗 / 电费',
      settingsBudgetEnabled: '启用累计电费预算提醒',
      settingsBudgetLabel: '预算（元）',
      settingsBudgetHint: '默认按自然月账期累计：达到 80% 为注意，100% 为风险，低于 75% 后结束。账期用量在本地持久化，跨 DSH 重启保留；重置统计会把本账期已记用量归零。',
      settingsBudgetMonthly: '按自然月账期计算',
      settingsBudgetStartDay: '账期起始日（每月 1–28）',
      settingsBudgetMonthlyHint: '关闭后使用自上次重置口径的累计电量；开启后按本地时间从每月起始日重新记账。切换口径或起始日会开始新的账期。',
      settingsHudTitle: 'HUD 徽标',
      settingsHudHint: '在会话顶栏或侧栏底部显示活动事件；默认只在注意或风险时出现，点击打开右侧系统监控。',
      settingsHudTopbar: '会话顶栏',
      settingsHudSidebar: '侧栏底部',
      settingsHudActions: '会话标题旁（默认关闭）',
      settingsNotifyTitle: '桌面通知',
      settingsNotifyHint: '默认关闭。开启后，仅在提醒规则启用且出现新的警告 / 风险事件时调用系统通知；不增加后台采样。',
      settingsNotifyEnabled: '启用桌面通知（需要权限）',
      settingsNotifyQuietEnabled: '启用免打扰时段',
      settingsNotifyQuietStart: '开始小时（0–23）',
      settingsNotifyQuietEnd: '结束小时（0–23）',
      settingsNotifyQuietHint: '按本地时间；开始晚于结束时跨夜生效（例如 22–7），相同时不生效。免打扰期间不发送新通知。',
      settingsNotifyPermission_granted: '系统通知权限：已允许',
      settingsNotifyPermission_denied: '系统通知权限：已拒绝，请在系统设置中重新允许',
      settingsNotifyPermission_default: '系统通知权限：尚未请求，勾选启用时会请求',
      settingsNotifyPermission_unsupported: '当前环境不支持桌面通知',
      notifyTitle: '系统监控提醒',
      settingsRestoreDefaults: '恢复默认值',
      settingsDefaultsRestored: '已恢复默认值',
      reset: '重置统计',
      resetting: '重置中…',
      resetDone: '已重置',
      resetFailed: '重置失败，请重试',
      resetTitle: '清空趋势历史并重置 CPU 封装能耗基线；当前窗口内所有会话共享；不会清零硬件计数器',
    }

    const en = {
      title: 'System monitor',
      groupAria: 'System monitor, updates every {seconds} seconds',
      loading: 'Reading system stats…',
      error: 'System stats are temporarily unavailable. Retrying…',
      stale: 'Not updated. Retrying…',
      cpu: 'CPU',
      memory: 'Memory',
      disk: 'Disk',
      diskNamed: 'Disk {id}',
      gpu: 'GPU',
      gpuIndexed: 'GPU {index}',
      network: 'Network',
      sampling: 'Sampling…',
      unavailable: 'Unavailable',
      gpuLoading: 'Checking GPU…',
      gpuReadFailed: 'Live GPU readings are temporarily unavailable',
      gpuNoUsage: 'real-time usage unavailable',
      cpuUnknown: 'Unknown processor',
      coresDetail: '{cores} logical cores',
      memoryDetail: '{used} used of {total}',
      diskDetail: '{used} used of {total}',
      noDisk: 'No disk detected',
      vram: 'VRAM {percent} · {used} / {total}',
      noGpu: 'No GPU detected',
      networkValue: '↑ {up} ↓ {down}',
      networkSubtitle: 'All network interfaces combined',
      networkErrorDetail: 'Network speed is temporarily unavailable',
      networkUnavailableDetail: 'Network speed is not available on this platform',
      refreshNote: 'Live · updates every {seconds} seconds',
      statusWarmup: 'Watching trend…',
      statusOk: 'Running normally',
      statusCpuHigh: 'CPU busy for {duration}',
      statusMemoryHigh: 'Memory high for {duration}',
      statusGpuHigh: 'GPU busy for {duration}',
      statusDiskLow: 'Disk {id} is low on free space ({percent} used)',
      statusPartial: 'Some metrics unavailable',
      statusActiveWarning: 'Warning: {count}',
      statusActiveCritical: 'Critical: {count}',
      statusActiveMixed: 'Critical: {critical} · Warning: {warning}',
      severityWarning: 'Warning',
      severityCritical: 'Critical',
      alertCpu: 'CPU sustained high usage: {value} (threshold {threshold})',
      alertMemory: 'High memory pressure: {value} (threshold {threshold})',
      alertDisk: 'Disk {scope} is filling up: {value} used (threshold {threshold})',
      alertGpu: 'GPU sustained high usage: {value} (threshold {threshold})',
      alertGpuTemp: 'GPU temperature is high: {value} (threshold {threshold})',
      alertGpuPower: 'GPU power is near its limit: {value} (threshold {threshold})',
      alertProcessCpu: 'Process {name} sustained CPU use: {value} (threshold {threshold})',
      alertProcessMemory: 'Process {name} sustained memory use: {value} (threshold {threshold})',
      alertElectricityBudget: 'Estimated electricity cost reached {percent}% of budget: {value} / {threshold}',
      alertDiskSaturation: 'Disk {scope} latency and queue are both high: {value} (threshold {threshold}, queue {queue})',
      alertEvidenceDiskLatency: 'Read latency {read} · write latency {write} · queue {queue}',
      eventMetaActive: 'Peak {peak} · active for {duration}',
      eventMetaEnded: 'Peak {peak} · ended at {time}',
      dailyReportTitle: 'Last 24 hours report',
      dailyReportLoading: 'Building daily report…',
      dailyReportFailed: 'Daily report unavailable',
      dailyReportCoverage: 'Samples {count} · covers {duration}',
      dailyReportEventCounts: 'Events {total} · critical {critical} · warning {warning} · active {active}',
      dailyReportEventDuration: 'Total alert time {duration}',
      dailyReportEventSpan: 'Alert span: {first} – {last}',
      dailyReportPeakCpu: 'CPU peak {value} ({time})',
      dailyReportPeakMemory: 'Memory pressure peak {value} ({time})',
      dailyReportPeakGpu: 'GPU peak {value} ({time})',
      dailyReportPeakGpuTemp: 'GPU temperature peak {value} ({time})',
      dailyReportPeakNetwork: 'Network peak {value} ({time})',
      dailyReportPeakDisk: 'Highest disk usage: {value}',
      dailyReportGenerated: 'Generated at {time}',
      exportCsv: 'Export CSV',
      exportMetricsCsv: 'Export metrics CSV',
      exportMetricsHint: 'Export all local samples in the current trend range as raw numeric values',
      exportJson: 'Export JSON',
      exportReport: 'Export report',
      copyReport: 'Copy report',
      reportCopied: 'Copied',
      trendRangeLabel: 'Trend range',
      range60s: '60s',
      range5m: '5m',
      range15m: '15m',
      range1h: '1h',
      range6h: '6h',
      range24h: '24h',
      historyLoading: 'Loading history…',
      historyFailed: 'History unavailable',
      eventsToggle: 'Events',
      eventsHistoryTitle: 'Recent events',
      eventsEmpty: 'No events yet',
      trendStats: 'Trend avg {avg} · peak {peak} · min {min}',
      trendCollecting: 'Collecting trend…',
      networkTrendAvg: 'Trend avg ↑ {up} ↓ {down}',
      networkTrendPeak: 'Trend peak ↑ {up} ↓ {down}',
      durationSeconds: '{seconds}s',
      durationMinutes: '{minutes}m {seconds}s',
      durationHours: '{hours}h {minutes}m {seconds}s',
      perCore: 'Per-core usage',
      coreLabel: 'Core {index}: {percent}',
      memoryAvailable: 'Available {available}',
      memoryCache: 'Cached {cache}',
      memoryCommitted: 'Committed {committed} / {limit}',
      diskFree: 'Free {free}',
      diskIo: 'Read {read} · write {write}',
      diskLatencyLine: 'Average latency: read {read} · write {write} · queue {queue}',
      diskLatencyUnavailable: 'Latency / queue unavailable',
      networkDefaultSuffix: ' (default)',
      networkInterface: '{name}: ↑ {up} ↓ {down}',
      networkInterfacePending: '{name}: sampling…',
      networkMoreInterfaces: '{count} more interfaces',
      gpuTempHigh: '{name} temperature high ({temp}°C)',
      gpuPowerHigh: '{name} power near or at limit ({draw} W / {limit} W)',
      statusMoreAlerts: '{count} more',
      hudAria: 'System monitor: {text}. Open monitor',
      snoozeLabel: 'Notify later',
      snooze15m: '15 min',
      snooze1h: '1 hour',
      snoozeClear: 'Resume alerts',
      snoozed: 'Muted',
      snoozedUntil: 'Muted until {time}',
      alertEvidenceProcess: 'Related process: {name} (PID {pid}) · CPU {cpu} · memory {memory}',
      alertEvidenceDisk: 'Disk free {free} / {total}',
      alertEvidenceGpu: 'GPU: {name}',
      diskForecastCollecting: 'Fill forecast: not enough samples (needs at least 10 minutes)',
      diskForecastStable: 'Fill forecast: free space is not shrinking',
      diskForecastEta: 'Fill forecast: full in about {eta}',
      diskForecastOverWeek: 'Fill forecast: more than 7 days',
      memoryTrendCollecting: 'Memory pressure trend: not enough samples (needs at least 10 minutes)',
      memoryTrendStable: 'Memory pressure trend: stable',
      memoryTrendChange: 'Memory pressure trend: {value}/h',
      memoryTrendEta: 'At this trend, about {eta} to the {threshold} pressure threshold',
      forecastLowConfidence: 'low confidence',
      perCoreUnavailable: 'Per-core usage unavailable',
      memoryExtendedUnavailable: 'Cache / commit details unavailable',
      diskIoUnavailable: 'Read / write speed unavailable',
      gpuDetailUnavailable: 'Temperature / power readings unavailable',
      networkInterfacesUnavailable: 'Per-interface details unavailable',
      topCpuTitle: 'Top 3 CPU (% of all logical cores)',
      topMemoryTitle: 'Top 3 memory (working set)',
      topCpuProcess: '#{rank} {name} ({pid}) · CPU {cpu} · {memory}',
      topMemoryProcess: '#{rank} {name} ({pid}) · {memory} · CPU {cpu}',
      processUnavailable: 'Process ranking is only available on Windows',
      processCpuCollecting: 'Sampling CPU processes…',
      processMemoryCollecting: 'Sampling memory processes…',
      energy: 'Energy (not whole PC)',
      energyCombined: 'CPU+GPU energy (not whole PC)',
      energyCpuOnly: 'CPU energy (not whole PC)',
      energyGpuOnly: 'GPU energy (not whole PC)',
      energyScope: 'Measured CPU package (RAPL) + NVIDIA GPU (NVML) combined energy; not whole-machine power (excludes RAM, board, storage, fans and PSU losses); the reset baseline lasts only for this DSH run',
      energyTotalShort: 'Total {value}',
      energyResetShort: 'Reset {value}',
      energyCpuLine: 'CPU package (since boot) {value}',
      energyGpuLine: 'GPU (since driver load) {value}',
      energyCombinedLine: 'CPU+GPU combined {value}',
      energySinceReset: 'Since last reset {value}',
      energyPower: 'Current CPU package power {value}',
      energyResetAt: 'Reset at {time}',
      energyMonitoringSince: 'Monitoring started {time} · {duration} elapsed',
      energyBootAt: 'System booted around {time}; CPU energy counts from boot',
      energyGpuBaseline: 'GPU energy counts from driver load (usually close to this boot; the exact time is controlled by the NVIDIA driver)',
      energyResetElapsed: 'Elapsed since reset {duration}',
      energyUnavailable: 'No CPU or GPU cumulative energy counter detected',
      energyCpuUnavailable: 'CPU package energy counter unavailable',
      energyGpuUnavailable: 'GPU cumulative energy unavailable (requires NVIDIA Volta or newer)',
      energyGpuPartial: 'GPU energy covers {supported}/{total} GPUs',
      energyPriceLine: 'Electricity price {value} / kWh',
      energyCostSinceBoot: 'Estimated cost since boot {value}',
      energyCostSinceReset: 'Estimated cost since reset {value}',
      energyBudgetLine: 'Electricity budget: {value} / {budget} ({percent}%)',
      energyBudgetCycleLine: 'Billing cycle: starts {start}; the next cycle starts {end}',
      energyBudgetCumulativeLine: 'Budget basis: cumulative since last reset (persisted across restarts)',
      powerTrendsTitle: 'Power / energy trends',
      powerTrendEnergy: 'Cumulative energy',
      powerTrendTotal: 'Total power (CPU+GPU)',
      powerTrendCpu: 'CPU power',
      powerTrendGpu: 'GPU power',
      settingsNav: 'System monitor',
      settingsTitle: 'System monitor settings',
      settingsDescription: 'Grouped settings for price, sampling, alerts, budget, HUD, and visible metrics; saved locally.',
      settingsGroupBasic: 'Price & sampling',
      settingsGroupAlerts: 'Alert rules',
      settingsGroupBudget: 'Electricity budget',
      settingsGroupDisplay: 'Display & HUD',
      settingsPriceLabel: 'Electricity price (CNY / kWh)',
      settingsPriceUnit: 'CNY / kWh',
      settingsDefaultHint: 'The price only turns combined CPU+GPU energy into an estimated cost, not whole-machine wall power. Default 0.50 CNY/kWh.',
      settingsCurrent: 'Current: {value}',
      settingsLoading: 'Loading settings…',
      settingsUnavailable: 'This deployment does not provide editable plugin settings.',
      settingsReadOnly: 'This configuration document is read-only.',
      settingsInvalid: 'Check the numbers: threshold 1–100, duration 30–900s, sampling 1–60s, price 0–100 CNY/kWh, budget 0–100000 CNY.',
      settingsSave: 'Save settings',
      settingsSaving: 'Saving…',
      settingsSaved: 'Saved',
      settingsSaveFailed: 'Could not save; try again',
      settingsSamplingLabel: 'Sampling interval',
      settingsSamplingUnit: 'seconds',
      settingsSamplingHint: 'Default 2 seconds. History and alerts continue at the new interval after saving.',
      settingsAlertsTitle: 'Alert thresholds',
      settingsAlertsHint: 'All alert rules are off by default; enable only the events you want. CPU, memory and GPU use a window average and alert once the value stays above the threshold for the duration; 5 points above it is critical. Disk space is checked immediately; GPU temperature ≥85°C and GPU power at 95% of its limit follow the GPU switch.',
      settingsTemplatesTitle: 'Threshold templates',
      settingsTemplatesHint: 'Only applies thresholds and durations to the current draft; it never enables an alert rule. Click Save to apply.',
      settingsTemplateRelaxed: 'Relaxed',
      settingsTemplateBalanced: 'Balanced',
      settingsTemplateStrict: 'Strict',
      settingsScheduleTitle: 'Alert schedule',
      settingsScheduleHint: 'When enabled, alerts are evaluated and created only inside the local-time window. Overnight windows (for example 22–6) work; equal start and end hours mean all day; Weekdays only limits it to Monday–Friday. Active events end outside the schedule and are evaluated again from existing history when the window reopens.',
      settingsScheduleEnabled: 'Enable alerts only on schedule',
      settingsScheduleWeekdaysOnly: 'Weekdays only',
      settingsScheduleStartHour: 'Start hour (0–23)',
      settingsScheduleEndHour: 'End hour (0–23)',
      settingsAlertCpu: 'Sustained CPU usage',
      settingsAlertMemory: 'Memory pressure',
      settingsAlertDisk: 'Low disk space',
      settingsAlertGpu: 'GPU usage / temperature / power',
      settingsAlertProcess: 'Long-running process use',
      settingsDiskSaturation: 'Disk latency / queue saturation',
      settingsDiskLatencyLabel: 'Latency threshold (ms)',
      settingsDiskQueueLabel: 'Queue threshold',
      settingsDiskSaturationHint: 'Alerts when average read/write latency and current queue length are both at their thresholds. Only available from Windows disk performance counters.',
      settingsProcessHint: 'Alerts when the same process (PID + start time) stays in Top 3 and its average exceeds a threshold. CPU is relative to all logical cores; memory is relative to physical memory. Process sampling is Windows-only.',
      settingsProcessCpuLabel: 'CPU threshold (%)',
      settingsProcessMemoryLabel: 'Memory threshold (%)',
      settingsAlertEnabled: 'Enable',
      settingsThresholdLabel: 'Threshold (%)',
      settingsDurationLabel: 'Duration (s)',
      settingsDisplayTitle: 'Visible metrics',
      settingsDisplayHint: 'Only affects what the monitor panel and HUD display; sampling, history, and alerts continue.',
      settingsShowProcesses: 'Top processes',
      settingsShowEnergy: 'Energy / cost',
      settingsBudgetEnabled: 'Enable cumulative electricity budget alerts',
      settingsBudgetLabel: 'Budget (CNY)',
      settingsBudgetHint: 'Defaults to a calendar-month billing cycle: 80% warns, 100% is critical, and it ends below 75%. Cycle usage is stored locally and survives DSH restarts; Reset stats zeroes the recorded usage for the current cycle.',
      settingsBudgetMonthly: 'Use a calendar-month billing cycle',
      settingsBudgetStartDay: 'Cycle start day (1–28 each month)',
      settingsBudgetMonthlyHint: 'Off uses the cumulative energy basis since the last reset; on starts a new cycle on the configured local-time day each month. Changing the basis or start day starts a new cycle.',
      settingsHudTitle: 'HUD badges',
      settingsHudHint: 'Show active alerts in the conversation header or at the sidebar foot. Shown only for warning or critical alerts; click to open System monitor on the right.',
      settingsHudTopbar: 'Conversation header',
      settingsHudSidebar: 'Sidebar footer',
      settingsHudActions: 'Beside the conversation title (off by default)',
      settingsNotifyTitle: 'Desktop notifications',
      settingsNotifyHint: 'Off by default. When enabled, system notifications are sent only for new warning / critical events from enabled alert rules; no extra background sampling is added.',
      settingsNotifyEnabled: 'Enable desktop notifications (permission required)',
      settingsNotifyQuietEnabled: 'Enable quiet hours',
      settingsNotifyQuietStart: 'Start hour (0–23)',
      settingsNotifyQuietEnd: 'End hour (0–23)',
      settingsNotifyQuietHint: 'Uses local time. Start later than end crosses midnight (for example 22–7); equal hours disable the quiet window. No new notifications are sent during quiet hours.',
      settingsNotifyPermission_granted: 'System notification permission: granted',
      settingsNotifyPermission_denied: 'System notification permission: denied; allow it again in system settings',
      settingsNotifyPermission_default: 'System notification permission: not requested yet; enabling asks for it',
      settingsNotifyPermission_unsupported: 'Desktop notifications are not supported in this environment',
      notifyTitle: 'System monitor alert',
      settingsRestoreDefaults: 'Restore defaults',
      settingsDefaultsRestored: 'Defaults restored',
      reset: 'Reset stats',
      resetting: 'Resetting…',
      resetDone: 'Stats reset',
      resetFailed: 'Reset failed, retry',
      resetTitle: 'Clear trend history and reset the CPU package energy baseline; all sessions in this window share it; the hardware counter is not cleared',
    }

    const ja = {
      ...en,
      title: 'システムモニター',
      loading: 'システム統計を読み込み中…',
      error: '現在の統計を取得できません',
      stale: '更新されていません。再試行中…',
      cpu: 'CPU',
      memory: 'メモリ',
      disk: 'ディスク',
      gpu: 'GPU',
      network: 'ネットワーク',
      energy: '電力',
      statusWarmup: '傾向を監視中…',
      statusOk: '正常に動作中',
      statusPartial: '一部の指標を利用できません',
      severityWarning: '注意',
      severityCritical: 'リスク',
      eventsToggle: 'イベント',
      trendRangeLabel: 'トレンド範囲',
      exportCsv: 'CSV をエクスポート',
      exportMetricsCsv: '指標 CSV をエクスポート',
      exportMetricsHint: '現在のトレンド範囲のローカルサンプルを元の数値でエクスポート',
      settingsNav: 'システムモニター',
      settingsTitle: 'システムモニター設定',
      settingsGroupBasic: '価格とサンプリング',
      settingsGroupAlerts: 'アラートルール',
      settingsGroupBudget: '電力予算',
      settingsGroupDisplay: '表示と HUD',
      settingsAlertsTitle: 'アラートしきい値',
      settingsTemplatesTitle: 'しきい値テンプレート',
      settingsTemplateRelaxed: 'ゆるやか',
      settingsTemplateBalanced: 'バランス',
      settingsTemplateStrict: '厳格',
      settingsScheduleTitle: 'アラートスケジュール',
      settingsScheduleEnabled: 'スケジュールでのみアラートを有効化',
      settingsScheduleWeekdaysOnly: '平日のみ',
      settingsScheduleStartHour: '開始時刻（0–23）',
      settingsScheduleEndHour: '終了時刻（0–23）',
      settingsBudgetEnabled: '累積電力予算のアラートを有効にする',
      settingsBudgetLabel: '予算（元）',
      settingsBudgetMonthly: 'カレンダー月ごとに計算',
      settingsBudgetStartDay: '期間開始日（毎月 1–28 日）',
      settingsHudTitle: 'HUD バッジ',
      settingsHudTopbar: '会話ヘッダー',
      settingsHudSidebar: 'サイドバー下部',
      settingsHudActions: '会話タイトル横（既定はオフ）',
      settingsNotifyTitle: 'デスクトップ通知',
      settingsNotifyEnabled: 'デスクトップ通知を有効にする（権限が必要）',
      settingsNotifyQuietEnabled: 'おやすみ時間を有効にする',
      settingsNotifyPermission_granted: 'システム通知の権限：許可済み',
      settingsNotifyPermission_denied: 'システム通知の権限：拒否されています。システム設定で再許可してください',
      settingsNotifyPermission_default: 'システム通知の権限：未要求。有効化すると要求します',
      settingsNotifyPermission_unsupported: 'この環境ではデスクトップ通知を利用できません',
      notifyTitle: 'システムモニターのアラート',
      settingsSave: '保存',
      settingsSaving: '保存中…',
      settingsSaved: '保存しました',
      settingsRestoreDefaults: '既定値に戻す',
    }

    const STYLE = `
.dsh-sysmon {
  display: flex;
  flex-direction: column;
  gap: 2px;
  box-sizing: border-box;
  min-width: 0;
  padding: 2px 0;
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 20px;
  font-variant-numeric: tabular-nums;
}
.dsh-sysmon--notice {
  gap: 0;
  padding: 4px 6px 2px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-sysmon__summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: center;
  gap: 4px 6px;
  min-width: 0;
  padding: 0 6px 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-sysmon__summaryMain {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.dsh-sysmon__summaryText {
  min-width: 0;
  overflow-wrap: anywhere;
}
.dsh-sysmon__rangeSelect {
  justify-self: center;
  min-height: 22px;
  max-width: 96px;
  margin: 0;
  padding: 2px 4px;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: inherit;
  font: inherit;
  line-height: 16px;
  text-align: center;
  text-align-last: center;
  cursor: pointer;
}
.dsh-sysmon__rangeSelect:hover {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.dsh-sysmon__eventsButton {
  justify-self: end;
  min-height: 22px;
  margin: 0;
  padding: 2px 4px;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: inherit;
  font: inherit;
  line-height: 16px;
  white-space: nowrap;
  cursor: pointer;
}
.dsh-sysmon__eventsButton:hover {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.dsh-sysmon__rangeSelect:focus-visible,
.dsh-sysmon__eventsButton:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-sysmon__alerts {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 0 6px 4px;
}
.dsh-sysmon__alert {
  display: flex;
  flex-direction: column;
  gap: 2px;
  box-sizing: border-box;
  min-width: 0;
  padding: 5px 7px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-left: 3px solid var(--dsw-alias-state-warn-primary);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
}
.dsh-sysmon__alert--critical {
  border-left-color: var(--dsw-alias-state-error-primary);
}
.dsh-sysmon__alertHead {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  min-width: 0;
}
.dsh-sysmon__alertLevel {
  flex: none;
  color: var(--dsw-alias-state-warn-primary);
  font-size: 11px;
  font-weight: 600;
  line-height: 17px;
}
.dsh-sysmon__alertLevel--critical {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-sysmon__alertText {
  min-width: 0;
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 17px;
  overflow-wrap: anywhere;
}
.dsh-sysmon__alertMeta {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
  overflow-wrap: anywhere;
}
.dsh-sysmon__alertEvidence {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
  overflow-wrap: anywhere;
}
.dsh-sysmon__alertActions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 4px;
  margin-top: 2px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
}
.dsh-sysmon__alertActionLabel,
.dsh-sysmon__alertMuted {
  margin-right: 2px;
}
.dsh-sysmon__alertAction {
  margin: 0;
  padding: 2px 4px;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: inherit;
  font: inherit;
  line-height: 16px;
  cursor: pointer;
}
.dsh-sysmon__alertAction:hover {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.dsh-sysmon__alertAction:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-sysmon__alert--muted {
  opacity: .72;
}
.dsh-sysmon__events {
  display: flex;
  flex-direction: column;
  gap: 4px;
  box-sizing: border-box;
  margin: 0 6px 4px;
  padding: 6px 7px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
}
.dsh-sysmon__eventsTitle {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  font-weight: 500;
  line-height: 17px;
}
.dsh-sysmon__eventsEmpty {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
}
.dsh-sysmon__eventsHead {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 6px;
}
.dsh-sysmon__reportActions {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  margin-left: auto;
}
.dsh-sysmon__exportButton {
  margin: 0;
  padding: 2px 4px;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 11px;
  line-height: 16px;
  cursor: pointer;
}
.dsh-sysmon__exportButton:hover {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.dsh-sysmon__exportButton:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-sysmon__exportButton:disabled {
  cursor: default;
  opacity: .5;
}
.dsh-sysmon__report {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px 5px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
}
.dsh-sysmon__reportTitle {
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  font-weight: 600;
  line-height: 17px;
}
.dsh-sysmon__reportLine {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
  overflow-wrap: anywhere;
}
.dsh-sysmon__dot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--dsw-alias-state-success-primary);
}
.dsh-sysmon__summary--idle .dsh-sysmon__dot {
  background: var(--dsw-alias-label-secondary);
}
.dsh-sysmon__summary--warn {
  color: var(--dsw-alias-state-warn-primary);
}
.dsh-sysmon__summary--warn .dsh-sysmon__dot {
  background: var(--dsw-alias-state-warn-primary);
}
.dsh-sysmon__summary--error {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-sysmon__summary--error .dsh-sysmon__dot {
  background: var(--dsw-alias-state-error-primary);
}
.dsh-sysmon__hud {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  box-sizing: border-box;
  min-width: 24px;
  height: 24px;
  margin: 0;
  padding: 0 7px;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: var(--dsw-alias-state-warn-primary);
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  line-height: 16px;
  white-space: nowrap;
  cursor: pointer;
}
.dsh-sysmon__hud--error {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-sysmon__hud:hover {
  background: var(--dsw-alias-bg-layer-2);
}
.dsh-sysmon__hud:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-sysmon__hudDot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: currentColor;
}
.dsh-sysmon__hud--sidebar {
  width: 100%;
  height: 32px;
  justify-content: flex-start;
  padding: 0 10px;
  border-radius: var(--dsw-radius-sm);
}
.dsh-sysmon__hud--sidebar.dsh-sysmon__hud--rail {
  width: 32px;
  justify-content: center;
  padding: 0;
}
.dsh-sysmon__metric {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.dsh-sysmon__row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  align-items: center;
  column-gap: 6px;
  row-gap: 2px;
  box-sizing: border-box;
  width: 100%;
  min-height: 27px;
  margin: 0;
  padding: 3px 6px;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: inherit;
  font: inherit;
  line-height: 20px;
  text-align: start;
  cursor: pointer;
}
.dsh-sysmon__row:hover {
  background: var(--dsw-alias-bg-layer-2);
}
.dsh-sysmon__row[aria-expanded='true'] {
  border-radius: var(--dsw-radius-sm) var(--dsw-radius-sm) 0 0;
  background: var(--dsw-alias-bg-layer-2);
  box-shadow: inset 3px 0 0 var(--dsw-alias-brand-primary), inset 0 0 0 1px var(--dsw-alias-border-l2);
}
.dsh-sysmon__row[aria-expanded='true'] .dsh-sysmon__label {
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
}
.dsh-sysmon__row[aria-expanded='true'] .dsh-sysmon__chevron {
  color: var(--dsw-alias-brand-primary);
}
.dsh-sysmon__row:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
}
.dsh-sysmon__label {
  min-width: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
  text-wrap: balance;
  white-space: normal;
}
.dsh-sysmon__value {
  display: flex;
  flex-wrap: wrap;
  align-content: center;
  align-items: center;
  justify-content: center;
  gap: 0 4px;
  min-width: 0;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
  text-align: center;
  text-wrap: balance;
  white-space: normal;
}
.dsh-sysmon__valuePart {
  display: inline-block;
  white-space: nowrap;
}
.dsh-sysmon__value--warn {
  color: var(--dsw-alias-state-warn-primary);
}
.dsh-sysmon__value--error {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-sysmon__spark {
  display: block;
  flex: none;
  align-self: center;
  justify-self: center;
  width: 48px;
  height: 18px;
  overflow: visible;
  color: var(--dsw-alias-brand-primary);
}
.dsh-sysmon__spark--warn {
  color: var(--dsw-alias-state-warn-primary);
}
.dsh-sysmon__spark--error {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-sysmon__spark--empty {
  opacity: .35;
}
.dsh-sysmon__trail {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  min-width: 0;
}
.dsh-sysmon__sparkline {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 1.5;
}
.dsh-sysmon__chevron {
  flex: none;
  width: 12px;
  height: 12px;
  color: var(--dsw-alias-label-secondary);
}
.dsh-sysmon__body {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  margin: 0 0 2px;
  padding: 6px 8px 7px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-top-color: var(--dsw-alias-border-l2);
  border-radius: 0 0 var(--dsw-radius-sm) var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
}
.dsh-sysmon__bar {
  height: 4px;
  overflow: hidden;
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2);
}
.dsh-sysmon__fill {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--dsw-alias-brand-primary);
  transition: width 280ms ease;
}
.dsh-sysmon__fill--warn {
  background: var(--dsw-alias-state-warn-primary);
}
.dsh-sysmon__fill--error {
  background: var(--dsw-alias-state-error-primary);
}
.dsh-sysmon__detail {
  min-width: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 17px;
  overflow-wrap: anywhere;
  white-space: normal;
}
.dsh-sysmon__detail--warn {
  color: var(--dsw-alias-state-warn-primary);
}
.dsh-sysmon__detail--error {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-sysmon__detail--heading {
  margin-top: 2px;
  color: var(--dsw-alias-label-secondary);
  font-weight: 500;
}
.dsh-sysmon__powerTrends {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  margin-top: 2px;
  padding-top: 2px;
}
.dsh-sysmon__powerTitle {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  font-weight: 500;
  line-height: 17px;
}
.dsh-sysmon__powerTrend {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}
.dsh-sysmon__powerHead {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.dsh-sysmon__powerName {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-sysmon__powerValue {
  flex: none;
  margin-left: auto;
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}
.dsh-sysmon__powerStats {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
}
.dsh-sysmon__cores {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.dsh-sysmon__coreTitle {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 17px;
}
.dsh-sysmon__coreGrid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(8px, 1fr));
  grid-auto-rows: 18px;
  gap: 2px;
  align-items: end;
  min-width: 0;
}
.dsh-sysmon__core {
  display: flex;
  align-items: flex-end;
  height: 18px;
  min-width: 0;
  overflow: hidden;
  border-radius: 2px;
  background: var(--dsw-alias-bg-layer-2);
}
.dsh-sysmon__coreFill {
  display: block;
  width: 100%;
  border-radius: 2px 2px 0 0;
  background: var(--dsw-alias-brand-primary);
}
.dsh-sysmon__footer {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 6px 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
}
.dsh-sysmon__resetError {
  color: var(--dsw-alias-state-error-primary);
  font-size: 11px;
  line-height: 16px;
}
.dsh-sysmon__resetDone {
  color: var(--dsw-alias-state-success-primary);
  font-size: 11px;
  line-height: 16px;
}
.dsh-sysmon__resetButton {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 24px;
  margin: 0 0 0 auto;
  padding: 3px 5px;
  border: 0;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 11px;
  line-height: 16px;
  cursor: pointer;
}
.dsh-sysmon__resetButton:hover {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}
.dsh-sysmon__resetButton:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-sysmon__resetButton:disabled {
  cursor: default;
  opacity: .55;
}
.dsh-sysmonSettings {
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-sizing: border-box;
  max-width: 560px;
  padding: 2px 2px 12px;
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 20px;
}
.dsh-sysmonSettings__heading {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  line-height: 22px;
}
.dsh-sysmonSettings__hint {
  margin: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
}
.dsh-sysmonSettings__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.dsh-sysmonSettings__label {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-sysmonSettings__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.dsh-sysmonSettings__input {
  box-sizing: border-box;
  width: 120px;
  min-height: 30px;
  padding: 4px 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
}
.dsh-sysmonSettings__input:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-sysmonSettings__input:disabled {
  opacity: .6;
}
.dsh-sysmonSettings__input--number {
  width: 88px;
}
.dsh-sysmonSettings__select {
  width: 116px;
  cursor: pointer;
}
.dsh-sysmonSettings__section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 10px;
  border-top: 1px solid var(--dsw-alias-border-l1);
}
.dsh-sysmonSettings__sectionTitle {
  margin: 0;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  font-weight: 600;
  line-height: 20px;
}
.dsh-sysmonSettings__group {
  padding-top: 8px;
  border-top: 1px solid var(--dsw-alias-border-l1);
}
.dsh-sysmonSettings__groupSummary {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  font-weight: 600;
  line-height: 20px;
  cursor: pointer;
  list-style: none;
}
.dsh-sysmonSettings__groupSummary::-webkit-details-marker {
  display: none;
}
.dsh-sysmonSettings__groupSummary::before {
  content: '▸';
  flex: none;
  width: 12px;
  color: var(--dsw-alias-label-secondary);
  font-size: 10px;
  line-height: 1;
}
.dsh-sysmonSettings__group[open] > .dsh-sysmonSettings__groupSummary::before {
  content: '▾';
}
.dsh-sysmonSettings__groupSummary:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
}
.dsh-sysmonSettings__groupBody {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 0 2px 2px;
}
.dsh-sysmonSettings__groupBody > .dsh-sysmonSettings__section:first-child {
  padding-top: 0;
  border-top: 0;
}
.dsh-sysmonSettings__rule {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
}
.dsh-sysmonSettings__ruleName {
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsh-sysmonSettings__ruleFields {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.dsh-sysmonSettings__check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
}
.dsh-sysmonSettings__check input[type='checkbox'] {
  margin: 0;
  accent-color: var(--dsw-alias-brand-primary);
}
.dsh-sysmonSettings__check input[type='checkbox']:disabled {
  opacity: .6;
}
.dsh-sysmonSettings__checks {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
}
.dsh-sysmonSettings__unit {
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
}
.dsh-sysmonSettings__button {
  min-height: 30px;
  padding: 4px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  cursor: pointer;
}
.dsh-sysmonSettings__button:hover {
  border-color: var(--dsw-alias-brand-primary);
}
.dsh-sysmonSettings__button:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dsh-sysmonSettings__button:disabled {
  cursor: default;
  opacity: .55;
}
.dsh-sysmonSettings__button--secondary {
  background: transparent;
}
.dsh-sysmonSettings__status {
  min-height: 18px;
  margin: 0;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-sysmonSettings__status--error {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-sysmonSettings__status--success {
  color: var(--dsw-alias-state-success-primary);
}
@media (prefers-reduced-motion: reduce) {
  .dsh-sysmon__fill {
    transition: none;
  }
}
`

    function trimFixed(value, digits) {
      return value.toFixed(digits).replace(/\.0+$|(\.\d*?)0+$/, '$1')
    }

    function formatBytes(bytes) {
      if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '—'
      if (bytes < 1024) return `${Math.round(bytes)} B`
      const units = ['KB', 'MB', 'GB', 'TB']
      let value = bytes
      let unit = -1
      while (value >= 1024 && unit < units.length - 1) {
        value /= 1024
        unit += 1
      }
      const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2
      return `${trimFixed(value, digits)} ${units[unit]}`
    }

    function formatRate(bytesPerSecond) {
      if (typeof bytesPerSecond !== 'number' || !Number.isFinite(bytesPerSecond)) return '—'
      const units = ['B/s', 'KB/s', 'MB/s', 'GB/s', 'TB/s']
      let value = Math.max(0, bytesPerSecond)
      let unit = 0
      while (value >= 1024 && unit < units.length - 1) {
        value /= 1024
        unit += 1
      }
      const digits = unit === 0 ? 0 : value >= 100 ? 0 : value >= 10 ? 1 : 2
      return `${trimFixed(value, digits)} ${units[unit]}`
    }

    function formatLatencyMs(value) {
      if (!isFiniteNumber(value)) return '—'
      return `${trimFixed(value, 1)} ms`
    }

    function formatPercent(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      return `${Math.round(value)}%`
    }

    function formatProcessCpu(value) {
      if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
      return `${trimFixed(value, 1)}%`
    }

    function formatEnergy(wattHours) {
      if (typeof wattHours !== 'number' || !Number.isFinite(wattHours) || wattHours < 0) return '—'
      if (wattHours < 1000) {
        const digits = wattHours >= 100 ? 0 : wattHours >= 10 ? 1 : 2
        return `${trimFixed(wattHours, digits)} Wh`
      }
      return `${trimFixed(wattHours / 1000, 2)} kWh`
    }

    function formatYuan(value) {
      if (!isFiniteNumber(value) || value < 0) return '—'
      return `¥${value.toFixed(2)}`
    }

    function formatCost(value) {
      if (!isFiniteNumber(value) || value < 0) return '—'
      if (value === 0) return '¥0.00'
      if (value < 0.01) return '<¥0.01'
      return `¥${value.toFixed(2)}`
    }

    function formatPriceInput(value) {
      if (!isFiniteNumber(value)) return ''
      return trimFixed(value, 2)
    }

    function parsePriceInput(value) {
      const trimmed = String(value ?? '').trim()
      if (trimmed === '') return null
      const price = Number(trimmed)
      if (!Number.isFinite(price) || price < 0 || price > MAX_ELECTRICITY_PRICE) return null
      return Math.round(price * 100) / 100
    }

    function formatWatts(watts) {
      if (typeof watts !== 'number' || !Number.isFinite(watts) || watts < 0) return '—'
      const digits = watts >= 100 ? 0 : 1
      return `${trimFixed(watts, digits)} W`
    }

    function formatResetTime(timestamp) {
      if (typeof timestamp !== 'number' || !Number.isFinite(timestamp)) return '—'
      const date = new Date(timestamp)
      if (Number.isNaN(date.getTime())) return '—'
      return date.toLocaleString()
    }

    function formatBudgetDate(timestamp) {
      if (typeof timestamp !== 'number' || !Number.isFinite(timestamp)) return '—'
      const date = new Date(timestamp)
      if (Number.isNaN(date.getTime())) return '—'
      const month = String(date.getMonth() + 1).padStart(2, '0')
      const day = String(date.getDate()).padStart(2, '0')
      return `${date.getFullYear()}-${month}-${day}`
    }

    function isFiniteNumber(value) {
      return typeof value === 'number' && Number.isFinite(value)
    }

    function finiteNumberOrNull(value) {
      return isFiniteNumber(value) ? value : null
    }

    function sumGpuPowerW(gpus) {
      let total = null
      for (const gpu of Array.isArray(gpus) ? gpus : []) {
        const power = finiteNumberOrNull(gpu?.powerW)
        if (power !== null) total = (total ?? 0) + power
      }
      return total
    }

    function alertTone(value, threshold) {
      if (!isFiniteNumber(value)) return ''
      if (value >= threshold + 5) return 'error'
      if (value >= threshold) return 'warn'
      return ''
    }

    function formatDuration(ms, t) {
      const totalSeconds = Math.max(0, Math.floor(ms / 1000))
      const hours = Math.floor(totalSeconds / 3600)
      const minutes = Math.floor((totalSeconds % 3600) / 60)
      const seconds = totalSeconds % 60
      if (hours > 0) return t('durationHours', { hours, minutes, seconds })
      if (minutes > 0) return t('durationMinutes', { minutes, seconds })
      return t('durationSeconds', { seconds })
    }

    function memoryPressurePercent(memory) {
      let pressure = null
      const total = finiteNumberOrNull(memory?.totalBytes)
      const available = finiteNumberOrNull(memory?.availableBytes)
      if (total !== null && total > 0 && available !== null) {
        pressure = (1 - Math.max(0, Math.min(total, available)) / total) * 100
      }
      const committed = finiteNumberOrNull(memory?.committedBytes)
      const limit = finiteNumberOrNull(memory?.commitLimitBytes)
      if (committed !== null && limit !== null && limit > 0) {
        const commitPressure = (committed / limit) * 100
        pressure = pressure === null ? commitPressure : Math.max(pressure, commitPressure)
      }
      return pressure === null ? null : trimFixed(pressure, 1) * 1
    }

    function alertEventValue(event, key, formatter) {
      return formatter ? formatter(event[key]) : String(event[key])
    }

    function alertEventFormatter(event) {
      if (event.ruleId === 'gpuTemp') {
        return value => `${trimFixed(value, 1)}°C`
      }
      if (event.ruleId === 'electricityBudget') return formatYuan
      if (event.ruleId === 'diskSaturation') return value => `${trimFixed(value, 1)} ms`
      return formatPercent
    }

    function alertEventText(event, t) {
      const formatter = alertEventFormatter(event)
      const value = alertEventValue(event, 'lastValue', formatter)
      const threshold = alertEventValue(event, 'threshold', formatter)
      if (event.ruleId === 'cpu') return t('alertCpu', { value, threshold })
      if (event.ruleId === 'memory') return t('alertMemory', { value, threshold })
      if (event.ruleId === 'disk') return t('alertDisk', { scope: event.scope || '—', value, threshold })
      if (event.ruleId === 'gpu') return t('alertGpu', { value, threshold })
      if (event.ruleId === 'gpuTemp') return t('alertGpuTemp', { value, threshold })
      if (event.ruleId === 'gpuPower') return t('alertGpuPower', { value, threshold })
      if (event.ruleId === 'processCpu' || event.ruleId === 'processMemory') {
        const name = typeof event.evidence?.processName === 'string' && event.evidence.processName
          ? event.evidence.processName
          : (event.scope || '—')
        return t(event.ruleId === 'processCpu' ? 'alertProcessCpu' : 'alertProcessMemory', {
          name,
          value,
          threshold,
        })
      }
      if (event.ruleId === 'electricityBudget') {
        const percent = isFiniteNumber(event.lastValue) && isFiniteNumber(event.threshold) && event.threshold > 0
          ? Math.round((event.lastValue / event.threshold) * 100)
          : '—'
        return t('alertElectricityBudget', { percent, value, threshold })
      }
      if (event.ruleId === 'diskSaturation') {
        const queue = isFiniteNumber(event.evidence?.queueLength)
          ? trimFixed(event.evidence.queueLength, 1)
          : '—'
        return t('alertDiskSaturation', {
          scope: event.scope || '—',
          value,
          threshold,
          queue,
        })
      }
      return event.ruleId
    }

    function alertEventMeta(event, t) {
      const formatter = alertEventFormatter(event)
      const peak = alertEventValue(event, 'peak', formatter)
      if (event.endedAt !== null) {
        return t('eventMetaEnded', { peak, time: formatResetTime(event.endedAt) })
      }
      return t('eventMetaActive', {
        peak,
        duration: formatDuration(Math.max(0, event.lastSeenAt - event.startedAt), t),
      })
    }

    function alertEvidenceLine(event, t) {
      const evidence = event && typeof event.evidence === 'object' ? event.evidence : null
      if (evidence === null) return null
      if (typeof evidence.processName === 'string' && evidence.processName) {
        return t('alertEvidenceProcess', {
          name: evidence.processName,
          pid: isFiniteNumber(evidence.processPid) ? evidence.processPid : '—',
          cpu: formatProcessCpu(evidence.processCpuPercent),
          memory: formatBytes(evidence.processMemoryBytes),
        })
      }
      if (isFiniteNumber(evidence.readLatencyMs) || isFiniteNumber(evidence.writeLatencyMs)
        || isFiniteNumber(evidence.queueLength)) {
        const ms = value => isFiniteNumber(value) ? `${trimFixed(value, 1)} ms` : '—'
        return t('alertEvidenceDiskLatency', {
          read: ms(evidence.readLatencyMs),
          write: ms(evidence.writeLatencyMs),
          queue: isFiniteNumber(evidence.queueLength) ? trimFixed(evidence.queueLength, 1) : '—',
        })
      }
      if (isFiniteNumber(evidence.freeBytes)) {
        return t('alertEvidenceDisk', {
          free: formatBytes(evidence.freeBytes),
          total: isFiniteNumber(evidence.totalBytes) ? formatBytes(evidence.totalBytes) : '—',
        })
      }
      if (typeof evidence.gpuName === 'string' && evidence.gpuName) {
        return t('alertEvidenceGpu', { name: evidence.gpuName })
      }
      return null
    }

    function readStoredSnoozes() {
      try {
        const storage = globalThis.localStorage
        if (storage === undefined || typeof storage.getItem !== 'function') return {}
        const raw = storage.getItem(SNOOZE_STORAGE_KEY)
        if (!raw) return {}
        const parsed = JSON.parse(raw)
        const now = Date.now()
        const result = {}
        if (parsed && typeof parsed === 'object') {
          for (const [key, until] of Object.entries(parsed)) {
            if (typeof key === 'string' && key && isFiniteNumber(until) && until > now) result[key] = until
          }
        }
        return result
      } catch {
        return {}
      }
    }

    function writeStoredSnoozes(snoozes) {
      try {
        const storage = globalThis.localStorage
        if (storage === undefined || typeof storage.setItem !== 'function') return
        const compact = {}
        for (const [key, until] of Object.entries(snoozes ?? {})) {
          if (isFiniteNumber(until)) compact[key] = until
        }
        storage.setItem(SNOOZE_STORAGE_KEY, JSON.stringify(compact))
      } catch {
        // Storage may be unavailable in embedded contexts; snoozes stay in memory.
      }
    }

    const desktopNotifiedAlerts = new Map()

    function notificationPermissionState() {
      try {
        if (typeof Notification !== 'function') return 'unsupported'
        if (Notification.permission === 'granted') return 'granted'
        if (Notification.permission === 'denied') return 'denied'
        return 'default'
      } catch {
        return 'unsupported'
      }
    }

    function requestDesktopNotificationPermission() {
      try {
        if (typeof Notification !== 'function') return
        if (Notification.permission !== 'default' || typeof Notification.requestPermission !== 'function') return
        const pending = Notification.requestPermission()
        if (pending && typeof pending.catch === 'function') pending.catch(() => {})
      } catch {
        // Permission APIs vary between hosts; notifications simply stay disabled.
      }
    }

    function isQuietHour(nowMs, startHour, endHour) {
      const start = Math.max(0, Math.min(23, Math.round(Number(startHour))))
      const end = Math.max(0, Math.min(23, Math.round(Number(endHour))))
      if (!Number.isFinite(start) || !Number.isFinite(end) || start === end) return false
      const hour = new Date(nowMs).getHours()
      return start < end ? hour >= start && hour < end : hour >= start || hour < end
    }

    function alertSnoozeKey(event) {
      return typeof event?.conditionKey === 'string' && event.conditionKey
        ? event.conditionKey
        : String(event?.ruleId ?? '')
    }

    function alertSnoozeUntil(snoozes, event) {
      const until = snoozes?.[alertSnoozeKey(event)]
      return isFiniteNumber(until) ? until : 0
    }

    function alertSummaryText(critical, warning, t) {
      if (critical > 0) {
        return warning > 0
          ? t('statusActiveMixed', { critical, warning })
          : t('statusActiveCritical', { count: critical })
      }
      return t('statusActiveWarning', { count: warning })
    }

    function hudSummary(activeAlerts, snoozes, t, now = Date.now()) {
      const visible = activeAlerts.filter(event => alertSnoozeUntil(snoozes, event) <= now)
      if (visible.length === 0) return null
      const critical = visible.filter(event => event.severity === 'critical').length
      const warning = visible.length - critical
      return {
        tone: critical > 0 ? 'error' : 'warn',
        critical,
        warning,
        total: visible.length,
        text: alertSummaryText(critical, warning, t),
      }
    }

    function forecastConfidenceSuffix(forecast, t) {
      return forecast?.confidence === 'low' ? ` · ${t('forecastLowConfidence')}` : ''
    }

    function diskForecastLine(forecast, t) {
      if (!forecast || typeof forecast !== 'object') return null
      if (forecast.state === 'collecting') return t('diskForecastCollecting')
      if (forecast.state === 'stable') return t('diskForecastStable')
      if (forecast.state !== 'forecast') return null
      let text
      if (forecast.beyondHorizon === true) text = t('diskForecastOverWeek')
      else if (isFiniteNumber(forecast.etaMs)) {
        text = t('diskForecastEta', { eta: formatDuration(Math.max(0, forecast.etaMs), t) })
      } else return null
      return text + forecastConfidenceSuffix(forecast, t)
    }

    function memoryTrendLine(forecast, t) {
      if (!forecast || typeof forecast !== 'object') return null
      if (forecast.state === 'collecting') return t('memoryTrendCollecting')
      if (forecast.state === 'stable') return t('memoryTrendStable')
      if (!isFiniteNumber(forecast.slopePercentPerHour)) return null
      const value = `${forecast.slopePercentPerHour > 0 ? '+' : '-'}${trimFixed(Math.abs(forecast.slopePercentPerHour), 1)}%`
      let text = t('memoryTrendChange', { value })
      if (forecast.state === 'rising' && isFiniteNumber(forecast.etaMs)) {
        text += ` · ${t('memoryTrendEta', {
          eta: formatDuration(Math.max(0, forecast.etaMs), t),
          threshold: formatPercent(forecast.thresholdPercent),
        })}`
      }
      return text + forecastConfidenceSuffix(forecast, t)
    }

    function dailyReportLines(report, t) {
      if (!report || typeof report !== 'object') return []
      const lines = [t('dailyReportGenerated', { time: formatResetTime(report.generatedAt) })]
      const first = finiteNumberOrNull(report.firstSampleAt)
      const last = finiteNumberOrNull(report.lastSampleAt)
      const coveredMs = first !== null && last !== null && last >= first ? last - first : 0
      lines.push(t('dailyReportCoverage', {
        count: isFiniteNumber(report.sampleCount) ? report.sampleCount : 0,
        duration: formatDuration(coveredMs, t),
      }))
      const summary = report.eventSummary ?? {}
      lines.push(t('dailyReportEventCounts', {
        total: isFiniteNumber(summary.total) ? summary.total : 0,
        critical: isFiniteNumber(summary.critical) ? summary.critical : 0,
        warning: isFiniteNumber(summary.warning) ? summary.warning : 0,
        active: isFiniteNumber(summary.active) ? summary.active : 0,
      }))
      if (isFiniteNumber(summary.durationMs) && summary.durationMs > 0) {
        lines.push(t('dailyReportEventDuration', {
          duration: formatDuration(summary.durationMs, t),
        }))
      }
      if (isFiniteNumber(summary.firstAt) && isFiniteNumber(summary.lastAt)) {
        lines.push(t('dailyReportEventSpan', {
          first: formatResetTime(summary.firstAt),
          last: formatResetTime(summary.lastAt),
        }))
      }
      const peaks = report.peaks ?? {}
      const addPeak = (key, labelKey, format) => {
        const peak = peaks[key]
        if (peak && isFiniteNumber(peak.value)) {
          lines.push(t(labelKey, {
            value: format(peak.value),
            time: formatResetTime(peak.t),
          }))
        }
      }
      addPeak('cpu', 'dailyReportPeakCpu', formatPercent)
      addPeak('memoryPressure', 'dailyReportPeakMemory', formatPercent)
      addPeak('gpuMax', 'dailyReportPeakGpu', formatPercent)
      addPeak('gpuTemperatureC', 'dailyReportPeakGpuTemp', value => `${trimFixed(value, 1)}°C`)
      addPeak('networkTotal', 'dailyReportPeakNetwork', formatRate)
      const diskPeaks = Object.entries(peaks.disks ?? {})
        .filter(([, peak]) => peak && isFiniteNumber(peak.value))
        .sort((left, right) => right[1].value - left[1].value)
        .slice(0, 3)
      if (diskPeaks.length > 0) {
        lines.push(t('dailyReportPeakDisk', {
          value: diskPeaks.map(([id, peak]) => `${id} ${formatPercent(peak.value)}`).join(' · '),
        }))
      }
      return lines
    }

    function dailyReportText(report, t) {
      return [t('dailyReportTitle'), ...dailyReportLines(report, t)].join('\n')
    }

    function csvCell(value) {
      const text = value === null || value === undefined ? '' : String(value)
      return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
    }

    function eventCsv(events, t) {
      const columns = [
        'id', 'ruleId', 'severity', 'scope', 'startedAt', 'startedAtMs', 'endedAt', 'endedAtMs',
        'durationSeconds', 'peak', 'lastValue', 'threshold', 'windowSeconds', 'message', 'evidence',
      ]
      const lines = [columns.join(',')]
      for (const event of Array.isArray(events) ? events : []) {
        const startedAt = isFiniteNumber(event.startedAt) ? new Date(event.startedAt).toISOString() : ''
        const endedAt = isFiniteNumber(event.endedAt) ? new Date(event.endedAt).toISOString() : ''
        const duration = isFiniteNumber(event.endedAt) && isFiniteNumber(event.startedAt)
          ? Math.max(0, Math.round((event.endedAt - event.startedAt) / 100) / 10)
          : ''
        const row = [
          event.id,
          event.ruleId,
          event.severity,
          event.scope,
          startedAt,
          event.startedAt,
          endedAt,
          event.endedAt,
          duration,
          event.peak,
          event.lastValue,
          event.threshold,
          event.windowSeconds,
          alertEventText(event, t),
          JSON.stringify(event.evidence ?? null),
        ]
        lines.push(row.map(csvCell).join(','))
      }
      return lines.join('\r\n')
    }

    function metricsCsv(samples) {
      const list = (Array.isArray(samples) ? samples : [])
        .filter(sample => sample && Number.isFinite(sample.t))
        .slice()
        .sort((left, right) => left.t - right.t)
      const diskIds = [...new Set(list.flatMap(sample => Object.keys(sample.disks ?? {})))].sort()
      const gpuCount = list.reduce((max, sample) => (
        Math.max(max, Array.isArray(sample.gpus) ? sample.gpus.length : 0)
      ), 0)
      const columns = [
        'timestamp', 'iso_time', 'cpu_percent', 'memory_percent', 'memory_pressure_percent',
        'gpu_max_percent', 'gpu_temperature_c', 'gpu_power_percent', 'network_down_bps',
        'network_up_bps', 'network_total_bps', 'cpu_power_w', 'gpu_power_w', 'total_power_w', 'energy_wh',
        ...diskIds.flatMap(id => [`disk[${id}]_percent`, `disk[${id}]_free_bytes`]),
        ...Array.from({ length: gpuCount }, (_, index) => `gpu_${index}_percent`),
      ]
      const lines = [columns.map(csvCell).join(',')]
      for (const sample of list) {
        const row = [
          sample.t,
          new Date(sample.t).toISOString(),
          sample.cpu,
          sample.memory,
          sample.memoryPressure,
          sample.gpuMax,
          sample.gpuTemperatureC,
          sample.gpuPowerPercent,
          sample.down,
          sample.up,
          sample.networkTotal,
          sample.cpuPowerW,
          sample.gpuPowerW,
          sample.totalPowerW,
          sample.energyWh,
        ]
        for (const id of diskIds) {
          row.push(sample.disks?.[id] ?? null, sample.diskFreeBytes?.[id] ?? null)
        }
        for (let index = 0; index < gpuCount; index += 1) {
          row.push(Array.isArray(sample.gpus) ? sample.gpus[index] ?? null : null)
        }
        lines.push(row.map(csvCell).join(','))
      }
      return lines.join('\r\n')
    }

    function eventsJson(events) {
      return JSON.stringify({
        exportedAt: new Date().toISOString(),
        events: Array.isArray(events) ? events : [],
      }, null, 2)
    }

    function fileTimeStamp(ms = Date.now()) {
      const date = new Date(ms)
      const pad = value => String(value).padStart(2, '0')
      return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`
    }

    function downloadTextFile(filename, text, mime) {
      try {
        if (typeof document === 'undefined' || typeof URL === 'undefined'
          || typeof URL.createObjectURL !== 'function') return false
        const blob = new Blob([text], { type: mime })
        const url = URL.createObjectURL(blob)
        const anchor = document.createElement('a')
        anchor.href = url
        anchor.download = filename
        document.body?.appendChild(anchor)
        anchor.click()
        anchor.remove()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        return true
      } catch {
        return false
      }
    }

    function sampleFromSnapshot(payload, t) {
      const diskPercents = {}
      for (const disk of Array.isArray(payload.disks) ? payload.disks : []) {
        if (disk && typeof disk.id === 'string' && isFiniteNumber(disk.percent)) {
          diskPercents[disk.id] = disk.percent
        }
      }
      const gpuPercents = []
      let gpuMax = null
      let gpuPowerW = null
      for (const gpu of Array.isArray(payload.gpu?.gpus) ? payload.gpu.gpus : []) {
        const value = finiteNumberOrNull(gpu?.percent)
        gpuPercents.push(value)
        if (value !== null) gpuMax = gpuMax === null ? value : Math.max(gpuMax, value)
        const power = finiteNumberOrNull(gpu?.powerW)
        if (power !== null) gpuPowerW = (gpuPowerW ?? 0) + power
      }
      const cpuPowerW = finiteNumberOrNull(payload.energy?.cpuPowerW)
      const totalPowerW = cpuPowerW !== null && gpuPowerW !== null ? cpuPowerW + gpuPowerW : null
      const energyWh = finiteNumberOrNull(payload.energy?.sinceResetWh)
        ?? finiteNumberOrNull(payload.energy?.combinedSinceBootWh)
      const down = finiteNumberOrNull(payload.network?.downBps)
      const up = finiteNumberOrNull(payload.network?.upBps)
      const networkTotal = down === null && up === null ? null : (down ?? 0) + (up ?? 0)
      return {
        ts: payload.ts,
        t,
        cpu: finiteNumberOrNull(payload.cpu?.percent),
        memory: finiteNumberOrNull(payload.memory?.percent),
        gpus: gpuPercents,
        gpuMax,
        down,
        up,
        networkTotal,
        disks: diskPercents,
        cpuPowerW,
        gpuPowerW,
        totalPowerW,
        energyWh,
      }
    }

    function appendHistory(history, payload, t) {
      let next = history.filter(sample => sample.t >= t - STREAK_WINDOW_MS)
      const last = next[next.length - 1]
      if (last && t - last.t > HISTORY_GAP_MS) next = []
      const previous = next[next.length - 1]
      if (payload.stale !== true && (previous === undefined || payload.ts > previous.ts)) {
        next.push(sampleFromSnapshot(payload, t))
        if (next.length > HISTORY_LIMIT) next = next.slice(-HISTORY_LIMIT)
      }
      return next
    }

    function seriesFor(history, read) {
      const points = []
      for (const sample of history) {
        const value = read(sample)
        if (isFiniteNumber(value)) points.push({ t: sample.t, v: value })
      }
      return points
    }

    function meanAndPeak(points) {
      if (points.length === 0) return null
      let sum = 0
      let peak = -Infinity
      let min = Infinity
      for (const point of points) {
        sum += point.v
        if (point.v > peak) peak = point.v
        if (point.v < min) min = point.v
      }
      return { avg: sum / points.length, peak, min }
    }

    function trendStatsFor(points, formatter, t) {
      if (points.length < 2) return t('trendCollecting')
      const stats = meanAndPeak(points)
      return t('trendStats', {
        avg: formatter(stats.avg),
        peak: formatter(stats.peak),
        min: formatter(stats.min),
      })
    }

    function sustainedFor(history, read, threshold) {
      if (history.length === 0) return 0
      let start = null
      for (const sample of history) {
        const value = read(sample)
        if (isFiniteNumber(value) && value >= threshold) {
          if (start === null) start = sample.t
        } else {
          start = null
        }
      }
      if (start === null) return 0
      return Math.max(0, history[history.length - 1].t - start)
    }

    function Sparkline({ points, tone = '', windowMs = TREND_WINDOW_MS }) {
      const className = 'dsh-sysmon__spark' + (tone ? ` dsh-sysmon__spark--${tone}` : '')
      if (!Array.isArray(points) || points.length < 2) {
        return h('span', {
          className: className + ' dsh-sysmon__spark--empty',
          'aria-hidden': 'true',
        })
      }
      const width = 48
      const height = 18
      const padX = 1.5
      const padY = 2
      let min = Infinity
      let max = -Infinity
      for (const point of points) {
        if (point.v < min) min = point.v
        if (point.v > max) max = point.v
      }
      if (max - min < 1) {
        const pad = Math.max(0.5, Math.abs(max) * 0.05)
        min -= pad
        max += pad
      }
      const end = points[points.length - 1].t
      const window = windowMs > 0 ? windowMs : TREND_WINDOW_MS
      const windowStart = end - window
      const range = max - min
      const coords = points.map(point => {
        const progress = Math.max(0, Math.min(1, (point.t - windowStart) / window))
        const x = padX + progress * (width - padX * 2)
        const y = height - padY - ((point.v - min) / range) * (height - padY * 2)
        return `${x.toFixed(2)},${y.toFixed(2)}`
      }).join(' ')
      return h('svg', {
        className,
        viewBox: `0 0 ${width} ${height}`,
        width,
        height,
        'aria-hidden': 'true',
      }, h('polyline', {
        className: 'dsh-sysmon__sparkline',
        points: coords,
        vectorEffect: 'non-scaling-stroke',
      }))
    }

    function CoreBars({ values, t }) {
      if (!Array.isArray(values) || values.length === 0) return null
      return h('div', { className: 'dsh-sysmon__cores' },
        h('div', { className: 'dsh-sysmon__coreTitle' }, t('perCore')),
        h('div', { className: 'dsh-sysmon__coreGrid' }, values.map((value, index) => {
          const percent = isFiniteNumber(value) ? Math.max(0, Math.min(100, value)) : 0
          const label = t('coreLabel', { index: index + 1, percent: formatPercent(value) })
          return h('span', {
            key: index,
            className: 'dsh-sysmon__core',
            role: 'img',
            title: label,
            'aria-label': label,
          }, h('span', {
            className: 'dsh-sysmon__coreFill',
            style: { height: `${percent > 0 ? Math.max(percent, 1) : 0}%` },
          }))
        })))
    }

    function networkInterfaceDetails(interfaces, defaultName, t) {
      if (!Array.isArray(interfaces) || interfaces.length === 0) return []
      const rows = interfaces
        .filter(iface => iface && typeof iface.name === 'string' && iface.name.trim())
        .filter(iface => (
          iface.name === defaultName
          || isFiniteNumber(iface.downBps)
          || isFiniteNumber(iface.upBps)
        ))
        .map(iface => ({
          ...iface,
          isDefault: iface.name === defaultName,
          total: (isFiniteNumber(iface.downBps) ? iface.downBps : 0)
            + (isFiniteNumber(iface.upBps) ? iface.upBps : 0),
        }))
        .sort((left, right) => (
          Number(right.isDefault) - Number(left.isDefault)
          || right.total - left.total
          || left.name.localeCompare(right.name)
        ))
      const visible = rows.slice(0, 6)
      const lines = visible.map(iface => {
        const name = iface.name + (iface.isDefault ? t('networkDefaultSuffix') : '')
        if (isFiniteNumber(iface.downBps) && isFiniteNumber(iface.upBps)) {
          return t('networkInterface', {
            name,
            down: formatRate(iface.downBps),
            up: formatRate(iface.upBps),
          })
        }
        return t('networkInterfacePending', { name })
      })
      if (rows.length > visible.length) {
        lines.push(t('networkMoreInterfaces', { count: rows.length - visible.length }))
      }
      return lines
    }

    function processDetails(entries, mode, t) {
      if (!Array.isArray(entries)) return []
      return entries.slice(0, 3).map((proc, index) => {
        const name = typeof proc?.name === 'string' && proc.name ? proc.name : '—'
        const pid = isFiniteNumber(proc?.pid) ? proc.pid : '—'
        const cpu = formatProcessCpu(proc?.cpuPercent)
        const memory = formatBytes(proc?.memoryBytes)
        return mode === 'cpu'
          ? t('topCpuProcess', { rank: index + 1, name, pid, cpu, memory })
          : t('topMemoryProcess', { rank: index + 1, name, pid, memory, cpu })
      })
    }

    function PowerTrends({ title, rows, windowMs = TREND_WINDOW_MS }) {
      if (!Array.isArray(rows) || rows.length === 0) return null
      return h('div', { className: 'dsh-sysmon__powerTrends' },
        h('div', { className: 'dsh-sysmon__powerTitle' }, title),
        rows.map(row => h('div', { key: row.key, className: 'dsh-sysmon__powerTrend' },
          h('div', { className: 'dsh-sysmon__powerHead' },
            h('span', { className: 'dsh-sysmon__powerName' }, row.label),
            h('span', { className: 'dsh-sysmon__powerValue' }, row.value),
            h(Sparkline, { points: row.points, windowMs })),
          row.stats ? h('div', { className: 'dsh-sysmon__powerStats' }, row.stats) : null)))
    }

    function AlertCard({ event, t, active = false, snoozeUntil = 0, onSnooze = null, onClearSnooze = null }) {
      const severity = event.severity === 'critical' ? 'critical' : 'warning'
      const muted = active && isFiniteNumber(snoozeUntil) && snoozeUntil > Date.now()
      const evidence = alertEvidenceLine(event, t)
      const canSnooze = active && typeof onSnooze === 'function'
      return h('div', {
        className: `dsh-sysmon__alert dsh-sysmon__alert--${severity}${muted ? ' dsh-sysmon__alert--muted' : ''}`,
        'data-rule': event.ruleId,
        'data-severity': severity,
        'data-snoozed': muted ? '' : undefined,
      },
      h('div', { className: 'dsh-sysmon__alertHead' },
        h('span', { className: `dsh-sysmon__alertLevel dsh-sysmon__alertLevel--${severity}` },
          t(severity === 'critical' ? 'severityCritical' : 'severityWarning')),
        h('span', { className: 'dsh-sysmon__alertText' }, alertEventText(event, t))),
      h('div', { className: 'dsh-sysmon__alertMeta' }, alertEventMeta(event, t)),
      evidence === null ? null : h('div', { className: 'dsh-sysmon__alertEvidence' }, evidence),
      canSnooze
        ? h('div', { className: 'dsh-sysmon__alertActions' },
          muted
            ? h('span', {
              className: 'dsh-sysmon__alertMuted',
              title: t('snoozedUntil', { time: formatResetTime(snoozeUntil) }),
            }, t('snoozed'))
            : h('span', { className: 'dsh-sysmon__alertActionLabel' }, t('snoozeLabel')),
          muted
            ? h('button', {
              type: 'button',
              className: 'dsh-sysmon__alertAction',
              'data-action': 'clear-snooze',
              onClick: () => onClearSnooze(event),
            }, t('snoozeClear'))
            : h(React.Fragment, null,
              h('button', {
                type: 'button',
                className: 'dsh-sysmon__alertAction',
                'data-action': 'snooze-15m',
                onClick: () => onSnooze(event, SNOOZE_SHORT_MS),
              }, t('snooze15m')),
              h('button', {
                type: 'button',
                className: 'dsh-sysmon__alertAction',
                'data-action': 'snooze-1h',
                onClick: () => onSnooze(event, SNOOZE_LONG_MS),
              }, t('snooze1h'))))
        : null)
    }

    function Metric({
      metricKey,
      label,
      value,
      percent,
      tone,
      points,
      details,
      extra,
      after,
      open,
      onToggle,
      windowMs = TREND_WINDOW_MS,
    }) {
      const numeric = isFiniteNumber(percent)
      const width = numeric ? Math.max(0, Math.min(100, percent)) : null
      const valueClass = 'dsh-sysmon__value' + (tone ? ` dsh-sysmon__value--${tone}` : '')
      const expanded = open === true
      const bodyChildren = []
      if (width !== null) {
        bodyChildren.push(h('div', {
          key: 'bar',
          className: 'dsh-sysmon__bar',
          'aria-hidden': 'true',
        }, h('span', {
          className: 'dsh-sysmon__fill' + (tone ? ` dsh-sysmon__fill--${tone}` : ''),
          style: { width: `${width}%` },
        })))
      }
      if (extra !== null && extra !== undefined) {
        bodyChildren.push(h('div', { key: 'extra', className: 'dsh-sysmon__extra' }, extra))
      }
      details.forEach((entry, index) => {
        const text = typeof entry === 'string' ? entry : entry.text
        const detailTone = typeof entry === 'string' ? '' : entry.tone
        const heading = typeof entry === 'string' ? false : entry.heading === true
        bodyChildren.push(h('div', {
          key: `detail-${index}`,
          className: 'dsh-sysmon__detail'
            + (detailTone ? ` dsh-sysmon__detail--${detailTone}` : '')
            + (heading ? ' dsh-sysmon__detail--heading' : ''),
          title: text,
        }, text))
      })
      if (after !== null && after !== undefined) {
        bodyChildren.push(h('div', { key: 'after', className: 'dsh-sysmon__after' }, after))
      }
      return h('div', { className: 'dsh-sysmon__metric' },
        h('button', {
          type: 'button',
          className: 'dsh-sysmon__row',
          'data-metric': metricKey,
          'aria-expanded': expanded,
          onClick: onToggle,
        },
        h('span', { className: 'dsh-sysmon__label' }, label),
        h('span', { className: valueClass }, value),
        h('span', { className: 'dsh-sysmon__trail' },
          points === null || points === undefined
            ? h('span', { className: 'dsh-sysmon__spark dsh-sysmon__spark--empty', 'aria-hidden': 'true' })
            : h(Sparkline, { points, tone, windowMs }),
          h('svg', {
            className: 'dsh-sysmon__chevron',
            viewBox: '0 0 12 12',
            width: 12,
            height: 12,
            'aria-hidden': 'true',
          }, h('path', {
            d: expanded ? 'M3 7.5 6 4.5 9 7.5' : 'M3 4.5 6 7.5 9 4.5',
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.4,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
          })))),
        expanded
          ? h('div', { className: 'dsh-sysmon__body' }, bodyChildren)
          : null)
    }

    function createSnapshotStore() {
      let state = {
        data: null,
        error: false,
        loading: true,
        history: [],
        expanded: {},
        resetting: false,
        resetDone: false,
        resetError: false,
        statsResetAt: 0,
        trendRange: DEFAULT_TREND_RANGE,
        hostSamples: [],
        historyWindow: null,
        events: [],
        eventsOpen: false,
        historyLoading: false,
        historyError: false,
        historyFetchedAt: 0,
        report: null,
        reportLoading: false,
        reportError: false,
        reportFetchedAt: 0,
        snoozes: readStoredSnoozes(),
      }
      const listeners = new Set()
      let started = false
      let stopped = false
      let timer = null
      let polling = false
      let visibilityListener = null
      let controller = null
      let resetting = false
      let resetController = null
      let historyController = null
      let historyRequestId = 0
      let reportController = null
      let reportRequestId = 0

      function update(updater) {
        const next = typeof updater === 'function' ? updater(state) : updater
        if (next === state) return
        state = next
        for (const listener of [...listeners]) listener()
      }

      function toggleExpanded(key) {
        update(previous => ({
          ...previous,
          expanded: { ...previous.expanded, [key]: !previous.expanded[key] },
        }))
      }

      function setTrendRange(range) {
        if (!TREND_RANGES.some(item => item.id === range) || range === state.trendRange) return
        update(previous => ({
          ...previous,
          trendRange: range,
          hostSamples: [],
          historyWindow: null,
          historyLoading: true,
          historyError: false,
        }))
        void fetchHistory(range)
      }

      function toggleEvents() {
        const open = !state.eventsOpen
        update(previous => ({ ...previous, eventsOpen: open }))
        if (open) {
          void fetchHistory(state.trendRange)
          void fetchReport()
        }
      }

      function snoozeAlert(conditionKey, durationMs) {
        if (typeof conditionKey !== 'string' || conditionKey.length === 0 || !isFiniteNumber(durationMs)) return
        const until = Date.now() + Math.max(0, durationMs)
        update(previous => {
          const next = { ...previous, snoozes: { ...(previous.snoozes ?? {}), [conditionKey]: until } }
          writeStoredSnoozes(next.snoozes)
          return next
        })
      }

      function clearSnooze(conditionKey) {
        if (typeof conditionKey !== 'string' || !(conditionKey in (state.snoozes ?? {}))) return
        update(previous => {
          const nextSnoozes = { ...(previous.snoozes ?? {}) }
          delete nextSnoozes[conditionKey]
          writeStoredSnoozes(nextSnoozes)
          return { ...previous, snoozes: nextSnoozes }
        })
      }

      async function fetchHistory(range = state.trendRange) {
        if (stopped) return
        historyController?.abort()
        const controller = new AbortController()
        historyController = controller
        const requestId = ++historyRequestId
        const abortTimer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
        update(previous => ({ ...previous, historyLoading: true, historyError: false }))
        try {
          const response = await fetch(`${HISTORY_ROUTE}?window=${encodeURIComponent(range)}`, {
            headers: { accept: 'application/json' },
            cache: 'no-store',
            signal: controller.signal,
          })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const payload = await response.json()
          if (!payload || !Array.isArray(payload.samples) || !Array.isArray(payload.events)) {
            throw new Error('Invalid history')
          }
          if (stopped || requestId !== historyRequestId) return
          update(previous => ({
            ...previous,
            hostSamples: payload.samples,
            events: payload.events,
            historyWindow: range,
            historyLoading: false,
            historyError: false,
            historyFetchedAt: Date.now(),
          }))
        } catch {
          if (!stopped && requestId === historyRequestId) {
            update(previous => ({ ...previous, historyLoading: false, historyError: true }))
          }
        } finally {
          clearTimeout(abortTimer)
          if (historyController === controller) historyController = null
        }
      }

      function maybeRefreshHistory() {
        if (stopped || listeners.size === 0 || state.historyLoading) return
        if (state.historyFetchedAt === 0 || Date.now() - state.historyFetchedAt >= HISTORY_REFRESH_MS) {
          void fetchHistory(state.trendRange)
        }
      }

      async function fetchReport() {
        if (stopped) return false
        reportController?.abort()
        const controller = new AbortController()
        reportController = controller
        const requestId = ++reportRequestId
        const abortTimer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
        update(previous => ({ ...previous, reportLoading: true, reportError: false }))
        try {
          const response = await fetch(REPORT_ROUTE, {
            headers: { accept: 'application/json' },
            cache: 'no-store',
            signal: controller.signal,
          })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const payload = await response.json()
          if (!payload || typeof payload.generatedAt !== 'number' || !Array.isArray(payload.events)) {
            throw new Error('Invalid report')
          }
          if (stopped || requestId !== reportRequestId) return false
          update(previous => ({
            ...previous,
            report: payload,
            reportLoading: false,
            reportError: false,
            reportFetchedAt: Date.now(),
          }))
          return true
        } catch {
          if (!stopped && requestId === reportRequestId) {
            update(previous => ({ ...previous, reportLoading: false, reportError: true }))
          }
          return false
        } finally {
          clearTimeout(abortTimer)
          if (reportController === controller) reportController = null
        }
      }

      async function resetStatistics() {
        if (resetting || stopped) return false
        resetting = true
        update(previous => ({ ...previous, resetting: true, resetDone: false, resetError: false }))
        resetController = new AbortController()
        const abortTimer = setTimeout(() => resetController.abort(), FETCH_TIMEOUT_MS)
        try {
          const response = await fetch(RESET_ROUTE, {
            method: 'POST',
            headers: { accept: 'application/json', 'x-dsh-system-monitor': 'reset' },
            cache: 'no-store',
            signal: resetController.signal,
          })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          let result = null
          try { result = await response.json() } catch {}
          const resetAt = result && typeof result.resetAt === 'number' ? result.resetAt : Date.now()
          resetting = false
          resetController = null
          if (stopped) return true
          writeStoredSnoozes({})
          update(previous => {
            const hasEnergy = previous.data && previous.data.energy && previous.data.energy.supported === true
            let data = hasEnergy
              ? { ...previous.data, energy: { ...previous.data.energy, sinceResetWh: 0, resetAt } }
              : previous.data
            if (data?.alerts) {
              data = {
                ...data,
                alerts: { ...data.alerts, active: [], activeCount: 0, level: 'normal' },
              }
            }
            return {
              ...previous,
              resetting: false,
              resetDone: true,
              resetError: false,
              statsResetAt: resetAt,
              history: [],
              hostSamples: [],
              historyWindow: null,
              historyLoading: false,
              historyError: false,
              historyFetchedAt: 0,
              report: null,
              reportLoading: false,
              reportError: false,
              reportFetchedAt: 0,
              data,
              snoozes: {},
            }
          })
          if (!stopped) {
            void fetchHistory(state.trendRange)
            if (state.eventsOpen) void fetchReport()
          }
          return true
        } catch {
          resetting = false
          resetController = null
          if (!stopped) update(previous => ({ ...previous, resetting: false, resetDone: false, resetError: true }))
          return false
        } finally {
          clearTimeout(abortTimer)
        }
      }

      function pollDelayMs() {
        try {
          if (typeof document !== 'undefined') {
            if (document.visibilityState === 'hidden') return HIDDEN_POLL_MS
            if (typeof document.hasFocus === 'function' && !document.hasFocus()) return HIDDEN_POLL_MS
          }
        } catch {
          // Fall back to the foreground cadence when visibility is unavailable.
        }
        return POLL_MS
      }

      function scheduleNextPoll() {
        if (stopped) return
        if (timer !== null) clearTimeout(timer)
        timer = setTimeout(() => {
          timer = null
          void poll()
        }, pollDelayMs())
      }

      function handleVisibilityChange() {
        if (stopped) return
        if (pollDelayMs() === POLL_MS && !polling) {
          if (timer !== null) {
            clearTimeout(timer)
            timer = null
          }
          void poll()
          return
        }
        if (timer !== null) scheduleNextPoll()
      }

      async function poll() {
        if (stopped || polling) return
        polling = true
        controller = new AbortController()
        const abortTimer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
        try {
          const response = await fetch(SNAPSHOT_ROUTE, {
            headers: {
              accept: 'application/json',
              'x-dsh-system-monitor-ui': pollDelayMs() === POLL_MS ? 'active' : 'idle',
            },
            cache: 'no-store',
            signal: controller.signal,
          })
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          const payload = await response.json()
          if (!payload || typeof payload !== 'object' || typeof payload.ts !== 'number'
            || typeof payload.ready !== 'boolean') {
            throw new Error('Invalid snapshot')
          }
          if (!stopped) {
            if (payload.ready) {
              const receivedAt = Date.now()
              update(previous => {
                const resetAt = previous.statsResetAt ?? 0
                const history = payload.ts > resetAt
                  ? appendHistory(previous.history ?? [], payload, receivedAt)
                  : []
                return { ...previous, data: payload, error: false, loading: false, history }
              })
            } else {
              update(previous => ({ ...previous, error: false, loading: true }))
            }
          }
        } catch {
          if (!stopped) update(previous => ({ ...previous, error: true, loading: false }))
        } finally {
          clearTimeout(abortTimer)
          polling = false
          if (!stopped) {
            maybeRefreshHistory()
            scheduleNextPoll()
          }
        }
      }

      function start() {
        if (started || stopped) return
        started = true
        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
          visibilityListener = handleVisibilityChange
          for (const eventName of ['visibilitychange', 'focus', 'blur']) {
            document.addEventListener(eventName, visibilityListener)
          }
        }
        void poll()
      }

      function subscribe(listener) {
        listeners.add(listener)
        start()
        return () => { listeners.delete(listener) }
      }

      function stop() {
        if (stopped) return
        stopped = true
        listeners.clear()
        if (timer !== null) {
          clearTimeout(timer)
          timer = null
        }
        if (visibilityListener !== null && typeof document !== 'undefined') {
          for (const eventName of ['visibilitychange', 'focus', 'blur']) {
            document.removeEventListener?.(eventName, visibilityListener)
          }
          visibilityListener = null
        }
        controller?.abort()
        resetController?.abort()
        resetController = null
        historyController?.abort()
        historyController = null
        reportController?.abort()
        reportController = null
      }

      return {
        getState: () => state,
        subscribe,
        toggleExpanded,
        setTrendRange,
        toggleEvents,
        snoozeAlert,
        clearSnooze,
        resetStatistics,
        fetchReport,
        stop,
      }
    }

    function useSystemSnapshot(snapshotStore) {
      const [state, setState] = React.useState(() => snapshotStore.getState())
      React.useEffect(() => {
        setState(snapshotStore.getState())
        return snapshotStore.subscribe(() => setState(snapshotStore.getState()))
      }, [snapshotStore])
      return state
    }

    function SystemMonitorPanel({ t, snapshotStore }) {
      const state = useSystemSnapshot(snapshotStore)
      const [reportCopied, setReportCopied] = React.useState(false)
      const expanded = state.expanded ?? {}
      const toggleMetric = key => snapshotStore.toggleExpanded(key)
      const isOpen = key => expanded[key] === true

      if (state.data === null) {
        const text = state.error ? t('error') : t('loading')
        return h(React.Fragment, null,
          h('style', null, STYLE),
          h('div', {
            className: 'dsh-sysmon dsh-sysmon--notice',
            role: 'status',
            'data-dsh-system-monitor': '',
          }, text))
      }

      const data = state.data
      const history = Array.isArray(state.history) ? state.history : []
      const trendEnd = history.length > 0 ? history[history.length - 1].t : 0
      const trendHistory = history.filter(sample => sample.t >= trendEnd - TREND_WINDOW_MS)
      const trendRange = TREND_RANGES.find(item => item.id === state.trendRange) ?? TREND_RANGES[0]
      const rangeMs = trendRange.ms
      const hostSamples = Array.isArray(state.hostSamples) ? state.hostSamples : []
      const hostHistoryReady = state.historyWindow === trendRange.id && hostSamples.length > 0
      const chartHistory = hostHistoryReady
        ? hostSamples
        : trendRange.id === DEFAULT_TREND_RANGE ? trendHistory : []
      const chartReady = hostHistoryReady || trendRange.id === DEFAULT_TREND_RANGE
      const stale = state.error || data.stale === true
      const preferences = data.preferences ?? {}
      const visiblePrefs = preferences.visible ?? {}
      const showCpu = visiblePrefs.cpu !== false
      const showMemory = visiblePrefs.memory !== false
      const showDisks = visiblePrefs.disks !== false
      const showGpu = visiblePrefs.gpu !== false
      const showNetwork = visiblePrefs.network !== false
      const showProcesses = visiblePrefs.processes !== false
      const showEnergy = visiblePrefs.energy !== false
      const thresholds = {
        cpu: finiteNumberOrNull(preferences.thresholds?.cpu) ?? HIGH_CPU,
        memory: finiteNumberOrNull(preferences.thresholds?.memory) ?? HIGH_MEMORY,
        disk: finiteNumberOrNull(preferences.thresholds?.disk) ?? HIGH_DISK,
        gpu: finiteNumberOrNull(preferences.thresholds?.gpu) ?? HIGH_GPU,
        gpuTemp: finiteNumberOrNull(preferences.thresholds?.gpuTemp) ?? GPU_TEMP_WARN,
        gpuPower: finiteNumberOrNull(preferences.thresholds?.gpuPower) ?? GPU_POWER_WARN,
      }
      const activeAlerts = Array.isArray(data.alerts?.active) ? data.alerts.active : []
      const cpu = data.cpu ?? {}
      const memory = data.memory ?? {}
      const memoryPressure = memoryPressurePercent(memory)
      const disks = Array.isArray(data.disks) ? data.disks : []
      const gpuState = data.gpu ?? {}
      const gpus = Array.isArray(gpuState.gpus) ? gpuState.gpus : []
      const gpuLoading = gpuState.source === 'loading'
      const network = data.network ?? {}
      const supportedNetwork = network.supported === true
      const networkError = network.error === true
      const hasNetworkReading = typeof network.downBps === 'number' || typeof network.upBps === 'number'
      const processes = data.processes ?? {}
      const processSupported = processes.supported === true
      const topCpuProcesses = Array.isArray(processes.topCpu) ? processes.topCpu.slice(0, 3) : []
      const topMemoryProcesses = Array.isArray(processes.topMemory) ? processes.topMemory.slice(0, 3) : []
      const energy = data.energy ?? {}
      const energyCpuWh = energy.supported === true && isFiniteNumber(energy.cpuSinceBootWh)
        ? energy.cpuSinceBootWh
        : null
      const energyGpuWh = energy.supported === true && isFiniteNumber(energy.gpuSinceDriverWh)
        ? energy.gpuSinceDriverWh
        : null
      const energyCombinedWh = energy.supported === true && isFiniteNumber(energy.combinedSinceBootWh)
        ? energy.combinedSinceBootWh
        : null
      const energySupported = energyCombinedWh !== null
      const energyCpuSupported = energyCpuWh !== null
      const energyGpuSupported = energyGpuWh !== null
      const energySinceResetWh = energySupported && isFiniteNumber(energy.sinceResetWh)
        ? energy.sinceResetWh
        : null
      const energyValueWh = energySupported ? (energySinceResetWh ?? energyCombinedWh) : null
      const electricityPrice = isFiniteNumber(energy.priceYuanPerKwh)
        ? Math.max(0, Math.min(MAX_ELECTRICITY_PRICE, energy.priceYuanPerKwh))
        : DEFAULT_ELECTRICITY_PRICE
      const energyCostSinceBoot = energySupported ? (energyCombinedWh / 1000) * electricityPrice : null
      const energyCostSinceReset = energySinceResetWh !== null
        ? (energySinceResetWh / 1000) * electricityPrice
        : null
      const energyCost = energyCostSinceReset ?? energyCostSinceBoot
      const budgetPreferences = preferences.budget ?? {}
      const budgetEnabled = budgetPreferences.enabled === true
      const budgetYuan = finiteNumberOrNull(budgetPreferences.limitYuan)
      const budgetLedger = data.budgetLedger ?? null
      const budgetPeriodWh = finiteNumberOrNull(budgetLedger?.periodWh)
      const budgetCost = budgetPeriodWh !== null
        ? (budgetPeriodWh / 1000) * electricityPrice
        : energyCost
      const energyMonitoringStartedAt = finiteNumberOrNull(energy.monitorStartedAt)
      const energyObservedMs = finiteNumberOrNull(energy.observedMs)
      const energyCpuBootAt = finiteNumberOrNull(energy.cpuBootAt)
      const gpuPowerW = sumGpuPowerW(gpus)
      const cpuPowerW = finiteNumberOrNull(energy.cpuPowerW)
      const totalPowerW = cpuPowerW !== null && gpuPowerW !== null ? cpuPowerW + gpuPowerW : null
      const hasGpuUsage = gpus.some(gpu => isFiniteNumber(gpu.percent))
      const hasPerCore = Array.isArray(cpu.perCore) && cpu.perCore.some(isFiniteNumber)
      const hasMemoryDetails = isFiniteNumber(memory.availableBytes)
        && isFiniteNumber(memory.cacheBytes)
        && isFiniteNumber(memory.committedBytes)
        && isFiniteNumber(memory.commitLimitBytes)
      const hasDiskDetails = disks.length > 0
        && disks.every(disk => isFiniteNumber(disk.readBps) && isFiniteNumber(disk.writeBps))
      const hasGpuDetails = gpus.length > 0 && gpus.every(gpu => (
        isFiniteNumber(gpu.temperatureC)
        && isFiniteNumber(gpu.powerW)
        && isFiniteNumber(gpu.powerLimitW)
      ))
      const hasNetworkDetails = Array.isArray(network.interfaces) && network.interfaces.length > 0
        && network.interfaces.some(iface => isFiniteNumber(iface.downBps) || isFiniteNumber(iface.upBps))
      const hasProcesses = processSupported
        && topCpuProcesses.length > 0
        && topMemoryProcesses.length > 0
      const hasEnergy = energySupported && energyCpuSupported && energyGpuSupported
      const hasUnavailable = (showCpu && (!isFiniteNumber(cpu.percent) || !hasPerCore))
        || (showMemory && (!isFiniteNumber(memory.percent) || !hasMemoryDetails))
        || (showDisks && (disks.length === 0 || !hasDiskDetails))
        || (showGpu && (gpuLoading || !hasGpuUsage || !hasGpuDetails))
        || (showNetwork && (!supportedNetwork || networkError || !hasNetworkReading || !hasNetworkDetails))
        || (showProcesses && !hasProcesses)
        || (showEnergy && !hasEnergy)

      const cpuPoints = seriesFor(chartHistory, sample => sample.cpu)
      const memoryPoints = seriesFor(chartHistory, sample => sample.memory)
      const networkTotalPoints = seriesFor(chartHistory, sample => sample.networkTotal)
      const downPoints = seriesFor(chartHistory, sample => sample.down)
      const upPoints = seriesFor(chartHistory, sample => sample.up)
      const energyPoints = seriesFor(chartHistory, sample => sample.energyWh)
      const totalPowerPoints = seriesFor(chartHistory, sample => sample.totalPowerW)
      const cpuPowerPoints = seriesFor(chartHistory, sample => sample.cpuPowerW)
      const gpuPowerPoints = seriesFor(chartHistory, sample => sample.gpuPowerW)
      const historySpan = chartHistory.length > 1 ? chartHistory[chartHistory.length - 1].t - chartHistory[0].t : 0

      const activeAlertList = activeAlerts.filter(event => (
        event !== null && typeof event === 'object' && typeof event.ruleId === 'string'
      ))
      const criticalAlertCount = activeAlertList.filter(event => event.severity === 'critical').length
      const warningAlertCount = activeAlertList.length - criticalAlertCount
      const snoozes = state.snoozes ?? {}
      const predictions = data.predictions ?? {}
      const diskForecasts = predictions.disk ?? {}

      let summary
      if (stale) {
        summary = { tone: 'warn', text: t('stale') }
      } else if (activeAlertList.length > 0) {
        const text = alertSummaryText(criticalAlertCount, warningAlertCount, t)
        summary = { tone: criticalAlertCount > 0 ? 'error' : 'warn', text }
      } else if (historySpan < SUSTAINED_MS) {
        summary = { tone: 'idle', text: t('statusWarmup') }
      } else if (hasUnavailable) {
        summary = { tone: 'idle', text: t('statusPartial') }
      } else {
        summary = { tone: 'ok', text: t('statusOk') }
      }

      const cpuValue = formatPercent(cpu.percent)
      const cpuModel = cpu.model || t('cpuUnknown')
      const cpuCores = t('coresDetail', { cores: cpu.cores ?? 0 })
      const cpuPerCore = Array.isArray(cpu.perCore) ? cpu.perCore : []
      const cpuDetails = [cpuModel, cpuCores]
      if (!hasPerCore) cpuDetails.push(t('perCoreUnavailable'))
      if (showProcesses) {
        if (processSupported) {
          if (topCpuProcesses.length > 0) {
            cpuDetails.push({ text: t('topCpuTitle'), heading: true })
            cpuDetails.push(...processDetails(topCpuProcesses, 'cpu', t))
          } else {
            cpuDetails.push(t('processCpuCollecting'))
          }
        } else {
          cpuDetails.push(t('processUnavailable'))
        }
      }
      if (cpuPoints.length >= 2) {
        const stats = meanAndPeak(cpuPoints)
        cpuDetails.push(t('trendStats', {
          avg: formatPercent(stats.avg), peak: formatPercent(stats.peak), min: formatPercent(stats.min),
        }))
      } else if (isFiniteNumber(cpu.percent)) {
        cpuDetails.push(chartReady ? t('trendCollecting') : t('historyLoading'))
      }
      const memoryValue = formatPercent(memory.percent)
      const memoryDetail = t('memoryDetail', {
        used: formatBytes(memory.usedBytes),
        total: formatBytes(memory.totalBytes),
      })
      const memoryDetails = [memoryDetail]
      if (isFiniteNumber(memory.availableBytes)) {
        memoryDetails.push(t('memoryAvailable', { available: formatBytes(memory.availableBytes) }))
      }
      if (isFiniteNumber(memory.cacheBytes)) {
        memoryDetails.push(t('memoryCache', { cache: formatBytes(memory.cacheBytes) }))
      }
      if (isFiniteNumber(memory.committedBytes) && isFiniteNumber(memory.commitLimitBytes)) {
        memoryDetails.push(t('memoryCommitted', {
          committed: formatBytes(memory.committedBytes),
          limit: formatBytes(memory.commitLimitBytes),
        }))
      }
      if (!isFiniteNumber(memory.cacheBytes)
        || !isFiniteNumber(memory.committedBytes)
        || !isFiniteNumber(memory.commitLimitBytes)) {
        memoryDetails.push(t('memoryExtendedUnavailable'))
      }
      const memoryTrendText = memoryTrendLine(predictions.memory, t)
      if (memoryTrendText !== null) memoryDetails.push(memoryTrendText)
      if (showProcesses) {
        if (processSupported) {
          if (topMemoryProcesses.length > 0) {
            memoryDetails.push({ text: t('topMemoryTitle'), heading: true })
            memoryDetails.push(...processDetails(topMemoryProcesses, 'memory', t))
          } else {
            memoryDetails.push(t('processMemoryCollecting'))
          }
        } else {
          memoryDetails.push(t('processUnavailable'))
        }
      }
      if (memoryPoints.length >= 2) {
        const stats = meanAndPeak(memoryPoints)
        memoryDetails.push(t('trendStats', {
          avg: formatPercent(stats.avg), peak: formatPercent(stats.peak), min: formatPercent(stats.min),
        }))
      } else if (isFiniteNumber(memory.percent)) {
        memoryDetails.push(chartReady ? t('trendCollecting') : t('historyLoading'))
      }

      const sections = []

      sections.push(h('div', {
        key: 'summary',
        className: 'dsh-sysmon__summary dsh-sysmon__summary--' + summary.tone,
      },
      h('span', { className: 'dsh-sysmon__summaryMain' },
        h('span', { className: 'dsh-sysmon__dot', 'aria-hidden': 'true' }),
        h('span', { className: 'dsh-sysmon__summaryText', role: 'status' }, summary.text)),
      h('select', {
        className: 'dsh-sysmon__rangeSelect',
        'data-action': 'trend-range',
        'aria-label': t('trendRangeLabel'),
        title: t('trendRangeLabel'),
        value: trendRange.id,
        onChange: event => snapshotStore.setTrendRange(event.target.value),
      }, TREND_RANGES.map(item => h('option', { key: item.id, value: item.id }, t(item.labelKey)))),
      h('button', {
        type: 'button',
        className: 'dsh-sysmon__eventsButton',
        'data-action': 'export-metrics-csv',
        disabled: chartHistory.length === 0,
        title: t('exportMetricsHint'),
        onClick: () => {
          downloadTextFile(
            `system-monitor-metrics-${trendRange.id}-${fileTimeStamp(Date.now())}.csv`,
            `\ufeff${metricsCsv(chartHistory)}`,
            'text/csv;charset=utf-8',
          )
        },
      }, t('exportMetricsCsv')),
      h('button', {
        type: 'button',
        className: 'dsh-sysmon__eventsButton',
        'data-action': 'toggle-events',
        'aria-expanded': state.eventsOpen === true,
        onClick: () => snapshotStore.toggleEvents(),
      }, t('eventsToggle'))))

      if (activeAlertList.length > 0) {
        const onSnooze = (event, durationMs) => snapshotStore.snoozeAlert(alertSnoozeKey(event), durationMs)
        const onClearSnooze = event => snapshotStore.clearSnooze(alertSnoozeKey(event))
        sections.push(h('div', {
          key: 'active-alerts',
          className: 'dsh-sysmon__alerts',
          role: 'region',
          'aria-label': t('eventsHistoryTitle'),
        }, activeAlertList.map(event => h(AlertCard, {
          key: event.id,
          event,
          t,
          active: true,
          snoozeUntil: alertSnoozeUntil(snoozes, event),
          onSnooze,
          onClearSnooze,
        }))))
      }

      if (state.eventsOpen === true) {
        const eventItems = Array.isArray(state.events) ? state.events.slice(0, EVENT_HISTORY_LIMIT) : []
        const report = state.report
        const reportEvents = Array.isArray(report?.events) ? report.events : []
        const reportStamp = fileTimeStamp(report?.generatedAt ?? Date.now())
        const reportLines = dailyReportLines(report, t)
        sections.push(h('div', { key: 'events-history', className: 'dsh-sysmon__events' },
          h('div', { className: 'dsh-sysmon__eventsHead' },
            h('span', { className: 'dsh-sysmon__eventsTitle' }, t('eventsHistoryTitle')),
            h('div', { className: 'dsh-sysmon__reportActions' },
              h('button', {
                type: 'button',
                className: 'dsh-sysmon__exportButton',
                'data-action': 'export-csv',
                disabled: state.reportLoading || report === null || reportEvents.length === 0,
                onClick: () => {
                  if (report !== null) {
                    downloadTextFile(
                      `system-monitor-events-${reportStamp}.csv`,
                      `\ufeff${eventCsv(reportEvents, t)}`,
                      'text/csv;charset=utf-8',
                    )
                  }
                },
              }, t('exportCsv')),
              h('button', {
                type: 'button',
                className: 'dsh-sysmon__exportButton',
                'data-action': 'export-json',
                disabled: state.reportLoading || report === null || reportEvents.length === 0,
                onClick: () => {
                  if (report !== null) {
                    downloadTextFile(
                      `system-monitor-events-${reportStamp}.json`,
                      eventsJson(reportEvents),
                      'application/json;charset=utf-8',
                    )
                  }
                },
              }, t('exportJson')),
              h('button', {
                type: 'button',
                className: 'dsh-sysmon__exportButton',
                'data-action': 'export-report',
                disabled: state.reportLoading || report === null,
                onClick: () => {
                  if (report !== null) {
                    downloadTextFile(
                      `system-monitor-report-${reportStamp}.txt`,
                      dailyReportText(report, t),
                      'text/plain;charset=utf-8',
                    )
                  }
                },
              }, t('exportReport')),
              h('button', {
                type: 'button',
                className: 'dsh-sysmon__exportButton',
                'data-action': 'copy-report',
                disabled: state.reportLoading || report === null,
                onClick: () => {
                  const clipboard = globalThis.navigator?.clipboard
                  if (report === null || !clipboard || typeof clipboard.writeText !== 'function') return
                  void clipboard.writeText(dailyReportText(report, t)).then(() => {
                    setReportCopied(true)
                    setTimeout(() => setReportCopied(false), 1500)
                  }).catch(() => {})
                },
              }, t(reportCopied ? 'reportCopied' : 'copyReport')))),
          h('div', {
            className: 'dsh-sysmon__report',
            'data-report-state': state.reportError ? 'error' : report === null ? 'loading' : 'ready',
          },
          report === null
            ? h('div', { className: 'dsh-sysmon__eventsEmpty' },
              t(state.reportError ? 'dailyReportFailed' : 'dailyReportLoading'))
            : h(React.Fragment, null,
              h('div', { className: 'dsh-sysmon__reportTitle' }, t('dailyReportTitle')),
              reportLines.map((line, index) => h('div', {
                key: `report-line-${index}`,
                className: 'dsh-sysmon__reportLine',
              }, line)))),
          eventItems.length === 0
            ? h('div', { className: 'dsh-sysmon__eventsEmpty' },
              t(state.historyError ? 'historyFailed' : state.historyLoading ? 'historyLoading' : 'eventsEmpty'))
            : eventItems.map(event => h(AlertCard, { key: event.id, event, t }))))
      }

      if (showCpu) {
        sections.push(h(Metric, {
          key: 'cpu',
          metricKey: 'cpu',
          label: t('cpu'),
          value: cpuValue,
          percent: cpu.percent,
          details: cpuDetails,
          points: cpuPoints,
          windowMs: rangeMs,
          extra: cpuPerCore.length > 0 ? h(CoreBars, { values: cpuPerCore, t }) : undefined,
          tone: alertTone(cpu.percent, thresholds.cpu),
          open: isOpen('cpu'),
          onToggle: () => toggleMetric('cpu'),
        }))
      }
      if (showMemory) {
        sections.push(h(Metric, {
          key: 'memory',
          metricKey: 'memory',
          label: t('memory'),
          value: memoryValue,
          percent: memory.percent,
          details: memoryDetails,
          points: memoryPoints,
          windowMs: rangeMs,
          tone: alertTone(memoryPressure, thresholds.memory),
          open: isOpen('memory'),
          onToggle: () => toggleMetric('memory'),
        }))
      }

      if (showDisks && disks.length === 0) {
        sections.push(h(Metric, {
          key: 'disk-empty',
          metricKey: 'disk-empty',
          label: t('disk'),
          value: '—',
          details: [t('noDisk')],
          points: [],
          open: isOpen('disk-empty'),
          onToggle: () => toggleMetric('disk-empty'),
        }))
      } else if (showDisks) {
        disks.forEach((disk, index) => {
          const diskDetail = t('diskDetail', {
            used: formatBytes(disk.usedBytes),
            total: formatBytes(disk.totalBytes),
          })
          const diskPoints = seriesFor(chartHistory, sample => sample.disks?.[disk.id])
          const diskDetails = disk.label ? [disk.label, diskDetail] : [diskDetail]
          if (isFiniteNumber(disk.freeBytes)) {
            diskDetails.push(t('diskFree', { free: formatBytes(disk.freeBytes) }))
          }
          if (isFiniteNumber(disk.readBps) && isFiniteNumber(disk.writeBps)) {
            diskDetails.push(t('diskIo', {
              read: formatRate(disk.readBps),
              write: formatRate(disk.writeBps),
            }))
          } else {
            diskDetails.push(t('diskIoUnavailable'))
          }
          if (isFiniteNumber(disk.readLatencyMs) || isFiniteNumber(disk.writeLatencyMs)
            || isFiniteNumber(disk.queueLength)) {
            diskDetails.push(t('diskLatencyLine', {
              read: formatLatencyMs(disk.readLatencyMs),
              write: formatLatencyMs(disk.writeLatencyMs),
              queue: isFiniteNumber(disk.queueLength) ? trimFixed(disk.queueLength, 1) : '—',
            }))
          } else {
            diskDetails.push(t('diskLatencyUnavailable'))
          }
          if (diskPoints.length >= 2) {
            const stats = meanAndPeak(diskPoints)
            diskDetails.push(t('trendStats', {
              avg: formatPercent(stats.avg),
              peak: formatPercent(stats.peak),
              min: formatPercent(stats.min),
            }))
          } else if (isFiniteNumber(disk.percent)) {
            diskDetails.push(chartReady ? t('trendCollecting') : t('historyLoading'))
          }
          const diskForecastText = diskForecastLine(diskForecasts[disk.id], t)
          if (diskForecastText !== null) diskDetails.push(diskForecastText)
          sections.push(h(Metric, {
            key: `disk-${index}`,
            metricKey: `disk-${index}`,
            label: t('diskNamed', { id: disk.id || '—' }),
            value: formatPercent(disk.percent),
            percent: disk.percent,
            details: diskDetails,
            points: diskPoints,
            windowMs: rangeMs,
            tone: alertTone(disk.percent, thresholds.disk),
            open: isOpen(`disk-${index}`),
            onToggle: () => toggleMetric(`disk-${index}`),
          }))
        })
      }

      if (showGpu && gpus.length === 0) {
        sections.push(h(Metric, {
          key: 'gpu-empty',
          metricKey: 'gpu-empty',
          label: t('gpu'),
          value: '—',
          details: [gpuLoading ? t('gpuLoading') : t('noGpu')],
          points: [],
          open: isOpen('gpu-empty'),
          onToggle: () => toggleMetric('gpu-empty'),
        }))
      } else if (showGpu) {
        gpus.forEach((gpu, index) => {
          const gpuLabel = gpus.length > 1 ? t('gpuIndexed', { index: index + 1 }) : t('gpu')
          const details = [gpu.name || t('gpu')]
          const parts = []
          if (!isFiniteNumber(gpu.percent)) {
            if (gpuState.error !== true) parts.push(t('gpuNoUsage'))
          }
          if (isFiniteNumber(gpu.memoryUsedBytes) && isFiniteNumber(gpu.memoryTotalBytes)) {
            const vramPercent = gpu.memoryTotalBytes > 0
              ? (gpu.memoryUsedBytes / gpu.memoryTotalBytes) * 100
              : null
            parts.push(t('vram', {
              percent: formatPercent(vramPercent),
              used: formatBytes(gpu.memoryUsedBytes),
              total: formatBytes(gpu.memoryTotalBytes),
            }))
          }
          if (isFiniteNumber(gpu.temperatureC)) {
            parts.push(`${trimFixed(gpu.temperatureC, 1)}°C`)
          }
          if (isFiniteNumber(gpu.powerW)) {
            parts.push(`${trimFixed(gpu.powerW, 1)} W`)
          }
          if (parts.length > 0) details.push(parts.join(' · '))
          if (isFiniteNumber(gpu.temperatureC) && gpu.temperatureC >= thresholds.gpuTemp) {
            details.push({
              text: t('gpuTempHigh', { name: gpuLabel, temp: trimFixed(gpu.temperatureC, 1) }),
              tone: alertTone(gpu.temperatureC, thresholds.gpuTemp) || 'warn',
            })
          }
          if (isFiniteNumber(gpu.powerW) && isFiniteNumber(gpu.powerLimitW) && gpu.powerLimitW > 0) {
            const powerPercent = (gpu.powerW / gpu.powerLimitW) * 100
            if (powerPercent >= thresholds.gpuPower) {
              details.push({
                text: t('gpuPowerHigh', {
                  name: gpuLabel,
                  draw: trimFixed(gpu.powerW, 1),
                  limit: trimFixed(gpu.powerLimitW, 1),
                }),
                tone: alertTone(powerPercent, thresholds.gpuPower) || 'warn',
              })
            }
          }
          if (gpuState.error === true) details.push(t('gpuReadFailed'))
          if (isFiniteNumber(gpu.percent)
            && (!isFiniteNumber(gpu.temperatureC)
              || !isFiniteNumber(gpu.powerW)
              || !isFiniteNumber(gpu.powerLimitW))) {
            details.push(t('gpuDetailUnavailable'))
          }
          const gpuPoints = seriesFor(chartHistory, sample => sample.gpus?.[index])
          if (gpuPoints.length >= 2) {
            const stats = meanAndPeak(gpuPoints)
            details.push(t('trendStats', {
              avg: formatPercent(stats.avg),
              peak: formatPercent(stats.peak),
              min: formatPercent(stats.min),
            }))
          } else if (isFiniteNumber(gpu.percent)) {
            details.push(chartReady ? t('trendCollecting') : t('historyLoading'))
          }
          sections.push(h(Metric, {
            key: `gpu-${index}`,
            metricKey: `gpu-${index}`,
            label: gpuLabel,
            value: formatPercent(gpu.percent),
            percent: gpu.percent,
            details,
            points: gpuPoints,
            windowMs: rangeMs,
            tone: alertTone(gpu.percent, thresholds.gpu),
            open: isOpen(`gpu-${index}`),
            onToggle: () => toggleMetric(`gpu-${index}`),
          }))
        })
      }

      let networkValue
      let networkDetails
      if (!supportedNetwork) {
        networkValue = t('unavailable')
        networkDetails = [t('networkUnavailableDetail')]
      } else if (networkError) {
        networkValue = t('unavailable')
        networkDetails = [t('networkErrorDetail')]
      } else if (hasNetworkReading) {
        networkValue = h(React.Fragment, null,
          h('span', { className: 'dsh-sysmon__valuePart' }, `↑ ${formatRate(network.upBps)}`),
          h('span', { className: 'dsh-sysmon__valuePart' }, `↓ ${formatRate(network.downBps)}`))
        networkDetails = [t('networkSubtitle')]
      } else {
        networkValue = t('sampling')
        networkDetails = [t('networkSubtitle')]
      }
      if (supportedNetwork && !networkError) {
        const interfaceDetails = networkInterfaceDetails(network.interfaces, network.defaultInterface, t)
        if (interfaceDetails.length === 0) networkDetails.push(t('networkInterfacesUnavailable'))
        else networkDetails.push(...interfaceDetails)
      }
      if (supportedNetwork && !networkError && hasNetworkReading) {
        const downStats = downPoints.length >= 2 ? meanAndPeak(downPoints) : null
        const upStats = upPoints.length >= 2 ? meanAndPeak(upPoints) : null
        if (downStats !== null || upStats !== null) {
          networkDetails.push(t('networkTrendAvg', {
            down: downStats === null ? '—' : formatRate(downStats.avg),
            up: upStats === null ? '—' : formatRate(upStats.avg),
          }))
          networkDetails.push(t('networkTrendPeak', {
            down: downStats === null ? '—' : formatRate(downStats.peak),
            up: upStats === null ? '—' : formatRate(upStats.peak),
          }))
        } else {
          networkDetails.push(chartReady ? t('trendCollecting') : t('historyLoading'))
        }
      }
      if (showNetwork) {
        sections.push(h(Metric, {
          key: 'network',
          metricKey: 'network',
          label: t('network'),
          value: networkValue,
          details: networkDetails,
          points: networkTotalPoints,
          windowMs: rangeMs,
          open: isOpen('network'),
          onToggle: () => toggleMetric('network'),
        }))
      }

      const energyDetails = [t('energyScope')]
      if (energySupported) {
        if (energyMonitoringStartedAt !== null && energyObservedMs !== null) {
          energyDetails.push(t('energyMonitoringSince', {
            time: formatResetTime(energyMonitoringStartedAt),
            duration: formatDuration(energyObservedMs, t),
          }))
        }
        if (energyCpuBootAt !== null) {
          energyDetails.push(t('energyBootAt', { time: formatResetTime(energyCpuBootAt) }))
        }
        if (energyGpuSupported) energyDetails.push(t('energyGpuBaseline'))
        energyDetails.push(t('energyPriceLine', { value: formatYuan(electricityPrice) }))
        if (energyCpuSupported) {
          energyDetails.push(t('energyCpuLine', { value: formatEnergy(energyCpuWh) }))
        } else {
          energyDetails.push(t('energyCpuUnavailable'))
        }
        if (energyGpuSupported) {
          energyDetails.push(t('energyGpuLine', { value: formatEnergy(energyGpuWh) }))
        } else {
          energyDetails.push(t('energyGpuUnavailable'))
        }
        if (energyCpuSupported && energyGpuSupported) {
          energyDetails.push(t('energyCombinedLine', { value: formatEnergy(energyCombinedWh) }))
        }
        if (energyCostSinceBoot !== null) {
          energyDetails.push(t('energyCostSinceBoot', { value: formatCost(energyCostSinceBoot) }))
        }
        if (energySinceResetWh !== null) {
          energyDetails.push(t('energySinceReset', { value: formatEnergy(energySinceResetWh) }))
        }
        if (energyCostSinceReset !== null) {
          energyDetails.push(t('energyCostSinceReset', { value: formatCost(energyCostSinceReset) }))
        }
        if (isFiniteNumber(energy.resetAt)) {
          energyDetails.push(t('energyResetAt', { time: formatResetTime(energy.resetAt) }))
          if (isFiniteNumber(data.ts) && data.ts >= energy.resetAt) {
            energyDetails.push(t('energyResetElapsed', {
              duration: formatDuration(data.ts - energy.resetAt, t),
            }))
          }
        }
        if (budgetEnabled && budgetYuan !== null && budgetYuan > 0 && budgetCost !== null) {
          energyDetails.push(t('energyBudgetLine', {
            value: formatCost(budgetCost),
            budget: formatYuan(budgetYuan),
            percent: Math.round((budgetCost / budgetYuan) * 100),
          }))
          if (budgetLedger?.mode === 'monthly'
            && isFiniteNumber(budgetLedger.cycleStartAt)
            && isFiniteNumber(budgetLedger.cycleEndAt)) {
            energyDetails.push(t('energyBudgetCycleLine', {
              start: formatBudgetDate(budgetLedger.cycleStartAt),
              end: formatBudgetDate(budgetLedger.cycleEndAt),
            }))
          } else if (budgetLedger?.mode === 'cumulative') {
            energyDetails.push(t('energyBudgetCumulativeLine'))
          }
        }
        if (energyGpuSupported
          && isFiniteNumber(energy.gpuTotalDevices)
          && isFiniteNumber(energy.gpuSupportedDevices)
          && energy.gpuTotalDevices > energy.gpuSupportedDevices) {
          energyDetails.push(t('energyGpuPartial', {
            supported: energy.gpuSupportedDevices,
            total: energy.gpuTotalDevices,
          }))
        }
      } else {
        energyDetails.push(t('energyUnavailable'))
      }
      const energyLabel = t('energy')
      const energyValueText = energySupported
        ? t(energySinceResetWh !== null ? 'energyResetShort' : 'energyTotalShort', {
          value: formatEnergy(energyValueWh),
        }) + ` · ${formatCost(energyCost)}`
        : '—'
      const powerTrendRows = []
      if (energySupported || energyPoints.length > 0) {
        powerTrendRows.push({
          key: 'energy',
          label: t('powerTrendEnergy'),
          value: formatEnergy(energyValueWh),
          points: energyPoints,
          stats: trendStatsFor(energyPoints, formatEnergy, t),
        })
      }
      if (totalPowerW !== null || totalPowerPoints.length > 0) {
        powerTrendRows.push({
          key: 'totalPower',
          label: t('powerTrendTotal'),
          value: formatWatts(totalPowerW),
          points: totalPowerPoints,
          stats: trendStatsFor(totalPowerPoints, formatWatts, t),
        })
      }
      if (cpuPowerW !== null || cpuPowerPoints.length > 0) {
        powerTrendRows.push({
          key: 'cpuPower',
          label: t('powerTrendCpu'),
          value: formatWatts(cpuPowerW),
          points: cpuPowerPoints,
          stats: trendStatsFor(cpuPowerPoints, formatWatts, t),
        })
      }
      if (gpuPowerW !== null || gpuPowerPoints.length > 0) {
        powerTrendRows.push({
          key: 'gpuPower',
          label: t('powerTrendGpu'),
          value: formatWatts(gpuPowerW),
          points: gpuPowerPoints,
          stats: trendStatsFor(gpuPowerPoints, formatWatts, t),
        })
      }
      if (showEnergy) {
        sections.push(h(Metric, {
          key: 'energy',
          metricKey: 'energy',
          label: energyLabel,
          value: energyValueText,
          details: energyDetails,
          points: energyPoints,
          windowMs: rangeMs,
          after: powerTrendRows.length > 0
            ? h(PowerTrends, { title: t('powerTrendsTitle'), rows: powerTrendRows, windowMs: rangeMs })
            : undefined,
          open: isOpen('energy'),
          onToggle: () => toggleMetric('energy'),
        }))
      }

      const resetting = state.resetting === true
      if (!stale) {
        sections.push(h('div', {
          key: 'footer',
          className: 'dsh-sysmon__footer',
        },
        h('span', { className: 'dsh-sysmon__dot', 'aria-hidden': 'true' }),
        h('span', null, t('refreshNote', { seconds: POLL_MS / 1000 })),
        state.resetError === true
          ? h('span', { className: 'dsh-sysmon__resetError', role: 'alert' }, t('resetFailed'))
          : state.resetDone === true
            ? h('span', { className: 'dsh-sysmon__resetDone', role: 'status' }, t('resetDone'))
            : null,
        h('button', {
          type: 'button',
          className: 'dsh-sysmon__resetButton',
          'data-action': 'reset',
          disabled: resetting,
          title: t('resetTitle'),
          onClick: () => { void snapshotStore.resetStatistics() },
        }, resetting ? t('resetting') : t('reset'))))
      }

      return h(React.Fragment, null,
        h('style', null, STYLE),
        h('div', {
          className: 'dsh-sysmon',
          role: 'group',
          'aria-label': t('groupAria', { seconds: POLL_MS / 1000 }),
          'data-dsh-system-monitor': '',
          'data-stale': stale ? '' : undefined,
        }, sections))
    }

    function SystemMonitorHud({ t, snapshotStore, variant, wide = true, open = null }) {
      const state = useSystemSnapshot(snapshotStore)
      const data = state.data
      React.useEffect(() => {
        if (variant !== 'topbar' || !data) return
        const active = Array.isArray(data.alerts?.active) ? data.alerts.active : []
        const activeIds = new Set(active.map(event => event?.id).filter(id => typeof id === 'string'))
        for (const id of [...desktopNotifiedAlerts.keys()]) {
          if (!activeIds.has(id)) desktopNotifiedAlerts.delete(id)
        }
        const preferences = data.preferences?.notifications
        if (preferences?.enabled !== true) return
        if (typeof Notification !== 'function' || Notification.permission !== 'granted') return
        const now = Date.now()
        const quiet = preferences.quietEnabled === true
          && isQuietHour(now, preferences.quietStartHour, preferences.quietEndHour)
        for (const event of active) {
          if (typeof event?.id !== 'string') continue
          if (desktopNotifiedAlerts.get(event.id) === event.severity) continue
          if (alertSnoozeUntil(state.snoozes, event) > now) continue
          if (quiet) {
            desktopNotifiedAlerts.set(event.id, event.severity)
            continue
          }
          try {
            const notification = new Notification(t('notifyTitle'), {
              body: alertEventText(event, t),
              tag: `dsh-system-monitor:${event.id}`,
            })
            desktopNotifiedAlerts.set(event.id, event.severity)
            notification.onclick = () => {
              try { globalThis.window?.focus?.() } catch {}
              try { if (typeof open === 'function') open() } catch {}
              try { notification.close?.() } catch {}
            }
          } catch {
            // A blocked or unsupported Notification constructor must not break the HUD.
          }
        }
      }, [variant, data?.alerts?.active, data?.preferences?.notifications, state.snoozes, t, open])
      if (!data) return null
      const hudPreferences = data.preferences?.hud ?? {}
      const enabled = variant === 'topbar'
        ? hudPreferences.topbar !== false
        : variant === 'actions'
          ? hudPreferences.actions === true
        : hudPreferences.sidebar !== false
      if (!enabled) return null
      const active = Array.isArray(data.alerts?.active) ? data.alerts.active : []
      const model = hudSummary(active, state.snoozes ?? {}, t)
      if (model === null) return null
      const rail = variant === 'sidebar' && wide === false
      const styleVariant = variant === 'actions' ? 'topbar' : variant
      const aria = t('hudAria', { text: model.text })
      return h('button', {
        type: 'button',
        className: `dsh-sysmon__hud dsh-sysmon__hud--${styleVariant} dsh-sysmon__hud--${model.tone}${rail ? ' dsh-sysmon__hud--rail' : ''}`,
        'data-hud': variant,
        'data-severity': model.critical > 0 ? 'critical' : 'warning',
        'aria-label': aria,
        title: aria,
        onClick: typeof open === 'function' ? open : undefined,
      },
      h('span', { className: 'dsh-sysmon__hudDot', 'aria-hidden': 'true' }),
      rail
        ? h('span', { className: 'dsh-sysmon__hudCount' }, String(model.total))
        : h('span', { className: 'dsh-sysmon__hudText' }, model.text))
    }

    function parseBoundedNumber(value, min, max, digits = 0) {
      const trimmed = String(value ?? '').trim()
      if (trimmed === '') return null
      const number = Number(trimmed)
      if (!Number.isFinite(number) || number < min || number > max) return null
      const scale = 10 ** digits
      return Math.round(number * scale) / scale
    }

    function settingsDraftFromSnapshot(snapshot) {
      const value = snapshot?.value ?? {}
      const text = field => formatPriceInput(
        isFiniteNumber(value[field]) ? value[field] : SETTINGS_DEFAULTS[field],
      )
      const bool = field => (
        typeof value[field] === 'boolean' ? value[field] : SETTINGS_DEFAULTS[field]
      )
      return {
        electricityPriceYuanPerKwh: text('electricityPriceYuanPerKwh'),
        electricityBudgetEnabled: bool('electricityBudgetEnabled'),
        electricityBudgetYuan: text('electricityBudgetYuan'),
        electricityBudgetMonthly: bool('electricityBudgetMonthly'),
        electricityBudgetStartDay: text('electricityBudgetStartDay'),
        samplingIntervalSeconds: text('samplingIntervalSeconds'),
        alertCpuEnabled: bool('alertCpuEnabled'),
        cpuThresholdPercent: text('cpuThresholdPercent'),
        cpuDurationSeconds: text('cpuDurationSeconds'),
        alertMemoryEnabled: bool('alertMemoryEnabled'),
        memoryPressureThresholdPercent: text('memoryPressureThresholdPercent'),
        memoryDurationSeconds: text('memoryDurationSeconds'),
        alertDiskEnabled: bool('alertDiskEnabled'),
        diskThresholdPercent: text('diskThresholdPercent'),
        alertDiskSaturationEnabled: bool('alertDiskSaturationEnabled'),
        diskLatencyThresholdMs: text('diskLatencyThresholdMs'),
        diskQueueThreshold: text('diskQueueThreshold'),
        alertGpuEnabled: bool('alertGpuEnabled'),
        gpuThresholdPercent: text('gpuThresholdPercent'),
        gpuDurationSeconds: text('gpuDurationSeconds'),
        alertProcessEnabled: bool('alertProcessEnabled'),
        processCpuThresholdPercent: text('processCpuThresholdPercent'),
        processMemoryThresholdPercent: text('processMemoryThresholdPercent'),
        processDurationSeconds: text('processDurationSeconds'),
        alertScheduleEnabled: bool('alertScheduleEnabled'),
        alertScheduleStartHour: text('alertScheduleStartHour'),
        alertScheduleEndHour: text('alertScheduleEndHour'),
        alertScheduleWeekdaysOnly: bool('alertScheduleWeekdaysOnly'),
        showCpu: bool('showCpu'),
        showMemory: bool('showMemory'),
        showDisks: bool('showDisks'),
        showGpu: bool('showGpu'),
        showNetwork: bool('showNetwork'),
        showProcesses: bool('showProcesses'),
        showEnergy: bool('showEnergy'),
        hudTopbarEnabled: bool('hudTopbarEnabled'),
        hudSidebarEnabled: bool('hudSidebarEnabled'),
        hudActionsEnabled: bool('hudActionsEnabled'),
        notifyEnabled: bool('notifyEnabled'),
        notifyQuietEnabled: bool('notifyQuietEnabled'),
        notifyQuietStartHour: text('notifyQuietStartHour'),
        notifyQuietEndHour: text('notifyQuietEndHour'),
      }
    }

    function settingsPayloadFromDraft(draft) {
      const price = parsePriceInput(draft.electricityPriceYuanPerKwh)
      const sampling = parseBoundedNumber(draft.samplingIntervalSeconds, 1, 60)
      const cpuThreshold = parseBoundedNumber(draft.cpuThresholdPercent, 1, 100, 1)
      const cpuDuration = parseBoundedNumber(draft.cpuDurationSeconds, 30, 900)
      const memoryThreshold = parseBoundedNumber(draft.memoryPressureThresholdPercent, 1, 100, 1)
      const memoryDuration = parseBoundedNumber(draft.memoryDurationSeconds, 30, 900)
      const diskThreshold = parseBoundedNumber(draft.diskThresholdPercent, 1, 100, 1)
      const diskLatencyThreshold = parseBoundedNumber(draft.diskLatencyThresholdMs, 1, 5000)
      const diskQueueThreshold = parseBoundedNumber(draft.diskQueueThreshold, 1, 1000)
      const gpuThreshold = parseBoundedNumber(draft.gpuThresholdPercent, 1, 100, 1)
      const gpuDuration = parseBoundedNumber(draft.gpuDurationSeconds, 30, 900)
      const processCpuThreshold = parseBoundedNumber(draft.processCpuThresholdPercent, 1, 100, 1)
      const processMemoryThreshold = parseBoundedNumber(draft.processMemoryThresholdPercent, 1, 100, 1)
      const processDuration = parseBoundedNumber(draft.processDurationSeconds, 30, 900)
      const budget = parseBoundedNumber(draft.electricityBudgetYuan, 0, 100000, 2)
      const budgetStartDay = parseBoundedNumber(draft.electricityBudgetStartDay, 1, 28)
      const quietStart = parseBoundedNumber(draft.notifyQuietStartHour, 0, 23)
      const quietEnd = parseBoundedNumber(draft.notifyQuietEndHour, 0, 23)
      const scheduleStart = parseBoundedNumber(draft.alertScheduleStartHour, 0, 23)
      const scheduleEnd = parseBoundedNumber(draft.alertScheduleEndHour, 0, 23)
      if (price === null || sampling === null || cpuThreshold === null || cpuDuration === null
        || memoryThreshold === null || memoryDuration === null || diskThreshold === null
        || diskLatencyThreshold === null || diskQueueThreshold === null
        || gpuThreshold === null || gpuDuration === null
        || processCpuThreshold === null || processMemoryThreshold === null
        || processDuration === null || budget === null || quietStart === null || quietEnd === null
        || budgetStartDay === null || scheduleStart === null || scheduleEnd === null) return null
      return {
        electricityPriceYuanPerKwh: price,
        electricityBudgetEnabled: draft.electricityBudgetEnabled === true,
        electricityBudgetYuan: budget,
        electricityBudgetMonthly: draft.electricityBudgetMonthly === true,
        electricityBudgetStartDay: budgetStartDay,
        samplingIntervalSeconds: sampling,
        alertCpuEnabled: draft.alertCpuEnabled === true,
        cpuThresholdPercent: cpuThreshold,
        cpuDurationSeconds: cpuDuration,
        alertMemoryEnabled: draft.alertMemoryEnabled === true,
        memoryPressureThresholdPercent: memoryThreshold,
        memoryDurationSeconds: memoryDuration,
        alertDiskEnabled: draft.alertDiskEnabled === true,
        diskThresholdPercent: diskThreshold,
        alertDiskSaturationEnabled: draft.alertDiskSaturationEnabled === true,
        diskLatencyThresholdMs: diskLatencyThreshold,
        diskQueueThreshold,
        alertGpuEnabled: draft.alertGpuEnabled === true,
        gpuThresholdPercent: gpuThreshold,
        gpuDurationSeconds: gpuDuration,
        alertProcessEnabled: draft.alertProcessEnabled === true,
        processCpuThresholdPercent: processCpuThreshold,
        processMemoryThresholdPercent: processMemoryThreshold,
        processDurationSeconds: processDuration,
        alertScheduleEnabled: draft.alertScheduleEnabled === true,
        alertScheduleStartHour: scheduleStart,
        alertScheduleEndHour: scheduleEnd,
        alertScheduleWeekdaysOnly: draft.alertScheduleWeekdaysOnly === true,
        showCpu: draft.showCpu === true,
        showMemory: draft.showMemory === true,
        showDisks: draft.showDisks === true,
        showGpu: draft.showGpu === true,
        showNetwork: draft.showNetwork === true,
        showProcesses: draft.showProcesses === true,
        showEnergy: draft.showEnergy === true,
        hudTopbarEnabled: draft.hudTopbarEnabled === true,
        hudSidebarEnabled: draft.hudSidebarEnabled === true,
        hudActionsEnabled: draft.hudActionsEnabled === true,
        notifyEnabled: draft.notifyEnabled === true,
        notifyQuietEnabled: draft.notifyQuietEnabled === true,
        notifyQuietStartHour: quietStart,
        notifyQuietEndHour: quietEnd,
      }
    }

    function SystemMonitorSettings({ t, configForm }) {
      const initialSnapshot = configForm.getSnapshot()
      const [snapshot, setSnapshot] = React.useState(initialSnapshot)
      const [draft, setDraft] = React.useState(() => settingsDraftFromSnapshot(initialSnapshot))
      const [saving, setSaving] = React.useState(false)
      const [notice, setNotice] = React.useState(null)
      const [openGroups, setOpenGroups] = React.useState({
        basic: true,
        alerts: false,
        budget: false,
        display: false,
      })

      React.useEffect(() => {
        const sync = () => setSnapshot(configForm.getSnapshot())
        sync()
        return configForm.subscribe(sync)
      }, [configForm])

      React.useEffect(() => {
        setDraft(settingsDraftFromSnapshot(snapshot))
      }, [snapshot.revision])

      const status = snapshot?.status
      if (status !== 'ready') {
        return h(React.Fragment, null,
          h('style', null, STYLE),
          h('div', { className: 'dsh-sysmonSettings' },
            h('div', { className: 'dsh-sysmonSettings__heading' }, t('settingsNav')),
            h('p', { className: 'dsh-sysmonSettings__status' },
              t(status === 'unavailable' ? 'settingsUnavailable' : 'settingsLoading'))))
      }

      const writable = snapshot.writable !== false
      const serverPrice = isFiniteNumber(snapshot.value?.electricityPriceYuanPerKwh)
        ? snapshot.value.electricityPriceYuanPerKwh
        : DEFAULT_ELECTRICITY_PRICE
      const updateDraft = (field, value) => {
        setDraft(previous => ({ ...previous, [field]: value }))
        if (notice !== null) setNotice(null)
      }
      const applyAlertTemplate = template => {
        setDraft(previous => {
          const next = { ...previous }
          for (const [field, value] of Object.entries(template.values)) next[field] = String(value)
          return next
        })
        if (notice !== null) setNotice(null)
      }

      const save = async () => {
        const payload = settingsPayloadFromDraft(draft)
        if (payload === null) {
          setNotice({ kind: 'error', text: t('settingsInvalid') })
          return
        }
        const operations = []
        for (const [field, value] of Object.entries(payload)) {
          const current = snapshot.value?.[field] ?? SETTINGS_DEFAULTS[field]
          if (!Object.is(current, value)) operations.push({ op: 'set', path: [field], value })
        }
        if (operations.length === 0) {
          setNotice({ kind: 'success', text: t('settingsSaved') })
          return
        }
        setSaving(true)
        setNotice(null)
        try {
          const accepted = await configForm.mutate(operations, snapshot.revision)
          setNotice(accepted
            ? { kind: 'success', text: t('settingsSaved') }
            : { kind: 'error', text: t('settingsSaveFailed') })
        } catch {
          setNotice({ kind: 'error', text: t('settingsSaveFailed') })
        } finally {
          setSaving(false)
        }
      }

      const restoreDefaults = async () => {
        setSaving(true)
        setNotice(null)
        try {
          const operations = Object.keys(SETTINGS_DEFAULTS).map(field => ({ op: 'unset', path: [field] }))
          const accepted = await configForm.mutate(operations, snapshot.revision)
          setNotice(accepted
            ? { kind: 'success', text: t('settingsDefaultsRestored') }
            : { kind: 'error', text: t('settingsSaveFailed') })
        } catch {
          setNotice({ kind: 'error', text: t('settingsSaveFailed') })
        } finally {
          setSaving(false)
        }
      }

      const numberField = (field, visibleLabel, ariaLabel, min, max, step) => h('label', {
        className: 'dsh-sysmonSettings__field',
      },
      h('span', { className: 'dsh-sysmonSettings__label' }, visibleLabel),
      h('input', {
        type: 'number',
        min,
        max,
        step,
        inputMode: step < 1 ? 'decimal' : 'numeric',
        className: 'dsh-sysmonSettings__input dsh-sysmonSettings__input--number',
        'data-field': field,
        'aria-label': ariaLabel,
        'aria-invalid': notice?.kind === 'error' ? 'true' : undefined,
        value: draft[field],
        disabled: saving || !writable,
        onChange: event => updateDraft(field, event.target.value),
      }))

      const alertRule = ({ key, enabledField, labelKey, thresholdField, durationField }) => {
        const label = t(labelKey)
        return h('div', { key, className: 'dsh-sysmonSettings__rule' },
          h('label', { className: 'dsh-sysmonSettings__check' },
            h('input', {
              type: 'checkbox',
              'data-field': enabledField,
              checked: draft[enabledField] === true,
              disabled: saving || !writable,
              onChange: event => updateDraft(enabledField, event.target.checked),
            }),
            h('span', { className: 'dsh-sysmonSettings__ruleName' }, label)),
          h('div', { className: 'dsh-sysmonSettings__ruleFields' },
            numberField(
              thresholdField,
              t('settingsThresholdLabel'),
              `${label} ${t('settingsThresholdLabel')}`,
              1,
              100,
              1,
            ),
            durationField === null
              ? null
              : numberField(
                durationField,
                t('settingsDurationLabel'),
                `${label} ${t('settingsDurationLabel')}`,
                30,
                900,
                1,
              )))
      }

      const displayToggle = (field, labelKey, onChecked = null) => h('label', {
        key: field,
        className: 'dsh-sysmonSettings__check',
      },
      h('input', {
        type: 'checkbox',
        'data-field': field,
        checked: draft[field] === true,
        disabled: saving || !writable,
        onChange: event => {
          const checked = event.target.checked
          updateDraft(field, checked)
          if (checked && typeof onChecked === 'function') onChecked()
        },
      }),
      h('span', null, t(labelKey)))

      const samplingValue = Number(draft.samplingIntervalSeconds)
      const samplingOptions = Number.isInteger(samplingValue) && !SAMPLING_INTERVALS.includes(samplingValue)
        ? [...SAMPLING_INTERVALS, samplingValue].sort((left, right) => left - right)
        : SAMPLING_INTERVALS

      const settingsGroup = (key, title, children) => h('details', {
        key,
        className: 'dsh-sysmonSettings__group',
        'data-settings-group': key,
        open: openGroups[key] === true,
        onToggle: event => {
          const open = event.currentTarget.open === true
          setOpenGroups(previous => previous[key] === open ? previous : { ...previous, [key]: open })
        },
      },
      h('summary', { className: 'dsh-sysmonSettings__groupSummary' }, title),
      h('div', { className: 'dsh-sysmonSettings__groupBody' }, children))

      return h(React.Fragment, null,
        h('style', null, STYLE),
        h('div', {
          className: 'dsh-sysmonSettings',
          role: 'group',
          'aria-label': t('settingsNav'),
          'data-dsh-system-monitor-settings': '',
        },
        h('div', { className: 'dsh-sysmonSettings__heading' }, t('settingsTitle')),
        h('p', { className: 'dsh-sysmonSettings__hint' }, t('settingsDescription')),

        settingsGroup('basic', t('settingsGroupBasic'), [
          h('label', { key: 'price', className: 'dsh-sysmonSettings__field' },
            h('span', { className: 'dsh-sysmonSettings__label' }, t('settingsPriceLabel')),
            h('span', { className: 'dsh-sysmonSettings__row' },
              h('input', {
                type: 'number',
                min: 0,
                max: MAX_ELECTRICITY_PRICE,
                step: 0.01,
                inputMode: 'decimal',
                className: 'dsh-sysmonSettings__input',
                'data-field': SETTINGS_FIELD,
                'aria-invalid': notice?.kind === 'error' ? 'true' : undefined,
                value: draft.electricityPriceYuanPerKwh,
                disabled: saving || !writable,
                onChange: event => updateDraft('electricityPriceYuanPerKwh', event.target.value),
              }),
              h('span', { className: 'dsh-sysmonSettings__unit' }, t('settingsPriceUnit')))),
          h('p', { key: 'current', className: 'dsh-sysmonSettings__hint' }, t('settingsCurrent', {
            value: `${formatYuan(serverPrice)} / kWh`,
          })),
          h('p', { key: 'priceHint', className: 'dsh-sysmonSettings__hint' }, t('settingsDefaultHint')),
          h('div', { key: 'sampling', className: 'dsh-sysmonSettings__section' },
            h('div', { className: 'dsh-sysmonSettings__sectionTitle' }, t('settingsSamplingLabel')),
            h('div', { className: 'dsh-sysmonSettings__row' },
              h('select', {
                className: 'dsh-sysmonSettings__input dsh-sysmonSettings__select',
                'data-field': 'samplingIntervalSeconds',
                'aria-label': t('settingsSamplingLabel'),
                value: draft.samplingIntervalSeconds,
                disabled: saving || !writable,
                onChange: event => updateDraft('samplingIntervalSeconds', event.target.value),
              }, samplingOptions.map(seconds => h('option', { key: seconds, value: String(seconds) }, `${seconds} ${t('settingsSamplingUnit')}`))),
              h('span', { className: 'dsh-sysmonSettings__unit' }, t('settingsSamplingUnit'))),
            h('p', { className: 'dsh-sysmonSettings__hint' }, t('settingsSamplingHint'))),
        ]),

        settingsGroup('alerts', t('settingsGroupAlerts'), [
          h('p', { key: 'alertsHint', className: 'dsh-sysmonSettings__hint' }, t('settingsAlertsHint')),
          h('div', { key: 'alertTemplates', className: 'dsh-sysmonSettings__section' },
            h('div', { className: 'dsh-sysmonSettings__sectionTitle' }, t('settingsTemplatesTitle')),
            h('p', { className: 'dsh-sysmonSettings__hint' }, t('settingsTemplatesHint')),
            h('div', { className: 'dsh-sysmonSettings__row' },
              ALERT_TEMPLATES.map(template => h('button', {
                key: template.id,
                type: 'button',
                className: 'dsh-sysmonSettings__button dsh-sysmonSettings__button--secondary',
                'data-template': template.id,
                onClick: () => applyAlertTemplate(template),
              }, t(template.labelKey))))),
          h('div', { key: 'alertSchedule', className: 'dsh-sysmonSettings__section' },
            h('div', { className: 'dsh-sysmonSettings__sectionTitle' }, t('settingsScheduleTitle')),
            h('p', { className: 'dsh-sysmonSettings__hint' }, t('settingsScheduleHint')),
            h('div', { className: 'dsh-sysmonSettings__checks' },
              displayToggle('alertScheduleEnabled', 'settingsScheduleEnabled'),
              displayToggle('alertScheduleWeekdaysOnly', 'settingsScheduleWeekdaysOnly')),
            h('div', null,
              numberField(
                'alertScheduleStartHour',
                t('settingsScheduleStartHour'),
                t('settingsScheduleStartHour'),
                0,
                23,
                1,
              ),
              numberField(
                'alertScheduleEndHour',
                t('settingsScheduleEndHour'),
                t('settingsScheduleEndHour'),
                0,
                23,
                1,
              ))),
          [
            {
              key: 'cpu',
              enabledField: 'alertCpuEnabled',
              labelKey: 'settingsAlertCpu',
              thresholdField: 'cpuThresholdPercent',
              durationField: 'cpuDurationSeconds',
            },
            {
              key: 'memory',
              enabledField: 'alertMemoryEnabled',
              labelKey: 'settingsAlertMemory',
              thresholdField: 'memoryPressureThresholdPercent',
              durationField: 'memoryDurationSeconds',
            },
            {
              key: 'disk',
              enabledField: 'alertDiskEnabled',
              labelKey: 'settingsAlertDisk',
              thresholdField: 'diskThresholdPercent',
              durationField: null,
            },
            {
              key: 'gpu',
              enabledField: 'alertGpuEnabled',
              labelKey: 'settingsAlertGpu',
              thresholdField: 'gpuThresholdPercent',
              durationField: 'gpuDurationSeconds',
            },
          ].map(alertRule),
          h('div', { key: 'diskSaturation', className: 'dsh-sysmonSettings__rule' },
            h('label', { className: 'dsh-sysmonSettings__check' },
              h('input', {
                type: 'checkbox',
                'data-field': 'alertDiskSaturationEnabled',
                checked: draft.alertDiskSaturationEnabled === true,
                disabled: saving || !writable,
                onChange: event => updateDraft('alertDiskSaturationEnabled', event.target.checked),
              }),
              h('span', { className: 'dsh-sysmonSettings__ruleName' }, t('settingsDiskSaturation'))),
            h('div', { className: 'dsh-sysmonSettings__ruleFields' },
              numberField(
                'diskLatencyThresholdMs',
                t('settingsDiskLatencyLabel'),
                `${t('settingsDiskSaturation')} ${t('settingsDiskLatencyLabel')}`,
                1,
                5000,
                1,
              ),
              numberField(
                'diskQueueThreshold',
                t('settingsDiskQueueLabel'),
                `${t('settingsDiskSaturation')} ${t('settingsDiskQueueLabel')}`,
                1,
                1000,
                1,
              )),
            h('p', { className: 'dsh-sysmonSettings__hint' }, t('settingsDiskSaturationHint'))),
          h('p', { key: 'processHint', className: 'dsh-sysmonSettings__hint' }, t('settingsProcessHint')),
          h('div', { key: 'process', className: 'dsh-sysmonSettings__rule' },
            h('label', { className: 'dsh-sysmonSettings__check' },
              h('input', {
                type: 'checkbox',
                'data-field': 'alertProcessEnabled',
                checked: draft.alertProcessEnabled === true,
                disabled: saving || !writable,
                onChange: event => updateDraft('alertProcessEnabled', event.target.checked),
              }),
              h('span', { className: 'dsh-sysmonSettings__ruleName' }, t('settingsAlertProcess'))),
            h('div', { className: 'dsh-sysmonSettings__ruleFields' },
              numberField(
                'processCpuThresholdPercent',
                t('settingsProcessCpuLabel'),
                `${t('settingsAlertProcess')} ${t('settingsProcessCpuLabel')}`,
                1,
                100,
                1,
              ),
              numberField(
                'processMemoryThresholdPercent',
                t('settingsProcessMemoryLabel'),
                `${t('settingsAlertProcess')} ${t('settingsProcessMemoryLabel')}`,
                1,
                100,
                1,
              ),
              numberField(
                'processDurationSeconds',
                t('settingsDurationLabel'),
                `${t('settingsAlertProcess')} ${t('settingsDurationLabel')}`,
                30,
                900,
                1,
              ))),
        ]),

        settingsGroup('budget', t('settingsGroupBudget'), [
          h('p', { key: 'budgetHint', className: 'dsh-sysmonSettings__hint' }, t('settingsBudgetHint')),
          h('div', { key: 'budgetEnabled', className: 'dsh-sysmonSettings__checks' },
            displayToggle('electricityBudgetEnabled', 'settingsBudgetEnabled')),
          h('div', { key: 'budgetField' },
            numberField(
              'electricityBudgetYuan',
              t('settingsBudgetLabel'),
              t('settingsBudgetLabel'),
              0,
              100000,
              0.01,
            )),
          h('div', { key: 'budgetMonthly', className: 'dsh-sysmonSettings__checks' },
            displayToggle('electricityBudgetMonthly', 'settingsBudgetMonthly')),
          h('div', { key: 'budgetStartDay' },
            numberField(
              'electricityBudgetStartDay',
              t('settingsBudgetStartDay'),
              t('settingsBudgetStartDay'),
              1,
              28,
              1,
            )),
          h('p', { key: 'budgetMonthlyHint', className: 'dsh-sysmonSettings__hint' }, t('settingsBudgetMonthlyHint')),
        ]),

        settingsGroup('display', t('settingsGroupDisplay'), [
          h('div', { key: 'displayMetrics', className: 'dsh-sysmonSettings__section' },
            h('div', { className: 'dsh-sysmonSettings__sectionTitle' }, t('settingsDisplayTitle')),
            h('p', { className: 'dsh-sysmonSettings__hint' }, t('settingsDisplayHint')),
            h('div', { className: 'dsh-sysmonSettings__checks' },
              [
                ['showCpu', 'cpu'],
                ['showMemory', 'memory'],
                ['showDisks', 'disk'],
                ['showGpu', 'gpu'],
                ['showNetwork', 'network'],
                ['showProcesses', 'settingsShowProcesses'],
                ['showEnergy', 'settingsShowEnergy'],
              ].map(([field, labelKey]) => displayToggle(field, labelKey)))),
          h('div', { key: 'hudOptions', className: 'dsh-sysmonSettings__section' },
            h('div', { className: 'dsh-sysmonSettings__sectionTitle' }, t('settingsHudTitle')),
            h('p', { className: 'dsh-sysmonSettings__hint' }, t('settingsHudHint')),
            h('div', { className: 'dsh-sysmonSettings__checks' },
              [
                ['hudTopbarEnabled', 'settingsHudTopbar'],
                ['hudSidebarEnabled', 'settingsHudSidebar'],
                ['hudActionsEnabled', 'settingsHudActions'],
              ].map(([field, labelKey]) => displayToggle(field, labelKey)))),
          h('div', { key: 'notifyOptions', className: 'dsh-sysmonSettings__section' },
            h('div', { className: 'dsh-sysmonSettings__sectionTitle' }, t('settingsNotifyTitle')),
            h('p', { className: 'dsh-sysmonSettings__hint' }, t('settingsNotifyHint')),
            h('div', { className: 'dsh-sysmonSettings__checks' },
              displayToggle('notifyEnabled', 'settingsNotifyEnabled', requestDesktopNotificationPermission),
              displayToggle('notifyQuietEnabled', 'settingsNotifyQuietEnabled')),
            h('p', { className: 'dsh-sysmonSettings__hint' },
              t(`settingsNotifyPermission_${notificationPermissionState()}`)),
            h('div', null,
              numberField(
                'notifyQuietStartHour',
                t('settingsNotifyQuietStart'),
                t('settingsNotifyQuietStart'),
                0,
                23,
                1,
              ),
              numberField(
                'notifyQuietEndHour',
                t('settingsNotifyQuietEnd'),
                t('settingsNotifyQuietEnd'),
                0,
                23,
                1,
              )),
            h('p', { className: 'dsh-sysmonSettings__hint' }, t('settingsNotifyQuietHint'))),
        ]),

        h('div', { className: 'dsh-sysmonSettings__row' },
          h('button', {
            type: 'button',
            className: 'dsh-sysmonSettings__button',
            'data-action': 'save-settings',
            disabled: saving || !writable,
            onClick: () => { void save() },
          }, saving ? t('settingsSaving') : t('settingsSave')),
          h('button', {
            type: 'button',
            className: 'dsh-sysmonSettings__button dsh-sysmonSettings__button--secondary',
            'data-action': 'restore-defaults',
            disabled: saving || !writable,
            onClick: () => { void restoreDefaults() },
          }, t('settingsRestoreDefaults'))),
        notice !== null
          ? h('p', {
            className: `dsh-sysmonSettings__status dsh-sysmonSettings__status--${notice.kind}`,
            role: notice.kind === 'error' ? 'alert' : 'status',
          }, notice.text)
          : null,
        writable
          ? null
          : h('p', { className: 'dsh-sysmonSettings__status dsh-sysmonSettings__status--error' }, t('settingsReadOnly'))))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        desktopNotifiedAlerts.clear()
        const snapshotStore = createSnapshotStore()
        ctx.effect(() => () => snapshotStore.stop(), 'system-monitor: shared snapshot sampler')
        ctx.effect(() => ctx.locale.register(NS, { zh, en, ja }), 'system-monitor: dictionaries')
        if (typeof ctx.locale.addLanguage === 'function') {
          ctx.effect(() => {
            try {
              return ctx.locale.addLanguage({ id: 'ja', label: '日本語', fallback: 'en' })
            } catch {
              // The host may already provide Japanese; the namespace dictionary still applies.
              return () => {}
            }
          }, 'system-monitor: Japanese language')
        }
        const labelText = ctx.locale.bind(NS)
        let openHudMonitor = () => {}
        function SystemMonitorPanelWithStore(props) {
          return SystemMonitorPanel({ ...props, snapshotStore })
        }
        function SystemMonitorTopbarHud(props) {
          return SystemMonitorHud({
            ...props,
            snapshotStore,
            variant: 'topbar',
            open: () => openHudMonitor(),
          })
        }
        function SystemMonitorActionsHud(props) {
          return SystemMonitorHud({
            ...props,
            snapshotStore,
            variant: 'actions',
            open: () => openHudMonitor(),
          })
        }
        function SystemMonitorSidebarHud(props) {
          return SystemMonitorHud({
            ...props,
            snapshotStore,
            variant: 'sidebar',
            open: () => openHudMonitor(),
          })
        }
        ctx.slots.inject('conversation.session.panel.section', () => ctx.slots.register({
          name: 'conversation.session.panel.section',
          id: 'system-monitor',
          order: 50,
          label: () => labelText('title'),
          locale: NS,
        }, SystemMonitorPanelWithStore))
        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: 'system-monitor-hud',
          order: -4,
          locale: NS,
        }, SystemMonitorTopbarHud))
        ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
          name: 'conversation.session.header.actions',
          id: 'system-monitor-hud',
          order: 4,
          label: () => labelText('title'),
          locale: NS,
        }, SystemMonitorActionsHud))
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'system-monitor-hud',
          order: 2,
          label: () => labelText('title'),
          locale: NS,
        }, SystemMonitorSidebarHud))
        if (typeof ctx.inject === 'function') {
          ctx.inject(['sidebarRight', 'sidebarRightTabs'], scope => {
            scope.effect(() => scope.sidebarRightTabs.register({
              id: HUD_TAB_ID,
              kind: HUD_TAB_KIND,
              priority: 'extension',
              title: () => labelText('title'),
            }), 'system-monitor: HUD tab type')
            scope.slots.inject('sidebar.right.pane.tab', () => scope.slots.register({
              name: 'sidebar.right.pane.tab',
              key: HUD_TAB_ID,
              locale: NS,
            }, SystemMonitorPanelWithStore))
            openHudMonitor = () => {
              try {
                scope.sidebarRight.openTab(HUD_TAB_KIND)
              } catch {
                // The right sidebar may not be available without an on-screen Session.
              }
            }
          })
          ctx.inject(['configForms'], scope => {
            const configForm = scope.configForms.get(SETTINGS_NAMESPACE)
            scope.slots.inject('settings.section', () => scope.slots.register({
              name: 'settings.section',
              id: 'system-monitor',
              order: 30,
              label: () => labelText('settingsNav'),
              locale: NS,
              inject: () => ({ configForm }),
            }, SystemMonitorSettings))
          })
        }
      },
    }
  },
})
