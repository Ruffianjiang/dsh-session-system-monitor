window.__ModuleLoader__.load({
  id: 'dsh-session-system-monitor',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'system-monitor'
    const SNAPSHOT_ROUTE = 'system-monitor/snapshot'
    const RESET_ROUTE = 'system-monitor/reset'
    const SETTINGS_NAMESPACE = 'system-monitor'
    const SETTINGS_FIELD = 'electricityPriceYuanPerKwh'
    const DEFAULT_ELECTRICITY_PRICE = 0.5
    const MAX_ELECTRICITY_PRICE = 100
    const POLL_MS = 2000
    const FETCH_TIMEOUT_MS = 8000
    const TREND_WINDOW_MS = 60_000
    const STREAK_WINDOW_MS = 10 * 60_000
    const HISTORY_GAP_MS = 6000
    const HISTORY_LIMIT = 360
    const SUSTAINED_MS = 30_000
    const HIGH_CPU = 85
    const HIGH_MEMORY = 90
    const HIGH_GPU = 90
    const HIGH_DISK = 90
    const GPU_TEMP_WARN = 85
    const GPU_POWER_WARN = 95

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
      networkValue: '↓ {down} ↑ {up}',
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
      trendStats: '趋势平均 {avg} · 峰值 {peak}',
      trendCollecting: '正在收集趋势…',
      networkTrendAvg: '趋势平均 ↓ {down} ↑ {up}',
      networkTrendPeak: '趋势峰值 ↓ {down} ↑ {up}',
      durationSeconds: '{seconds} 秒',
      durationMinutes: '{minutes} 分 {seconds} 秒',
      perCore: '每核占用',
      coreLabel: '核心 {index} · {percent}',
      memoryAvailable: '可用 {available}',
      memoryCache: '缓存 {cache}',
      memoryCommitted: '提交 {committed} / {limit}',
      diskFree: '剩余 {free}',
      diskIo: '读 {read} · 写 {write}',
      networkDefaultSuffix: '（默认）',
      networkInterface: '{name} · ↓ {down} ↑ {up}',
      networkInterfacePending: '{name} · 采样中…',
      networkMoreInterfaces: '另有 {count} 个接口',
      gpuTempHigh: '{name} 温度偏高（{temp}°C）',
      gpuPowerHigh: '{name} 功耗接近或达到上限（{draw} W / {limit} W）',
      statusMoreAlerts: '另有 {count} 项告警',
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
      energyUnavailable: '未检测到 CPU / GPU 累计能量计数器',
      energyCpuUnavailable: 'CPU 封装能量计数器不可用',
      energyGpuUnavailable: 'GPU 累计能量不可用（需要 NVIDIA Volta 或更新）',
      energyGpuPartial: 'GPU 能量只覆盖 {supported}/{total} 块显卡',
      energyPriceLine: '电价 {value} / kWh',
      energyCostSinceBoot: '自开机估算电费 {value}',
      energyCostSinceReset: '自上次重置估算电费 {value}',
      powerTrendsTitle: '60 秒功耗 / 耗电趋势',
      powerTrendEnergy: '累计耗电',
      powerTrendTotal: '总功耗（CPU+GPU）',
      powerTrendCpu: 'CPU 实时功耗',
      powerTrendGpu: 'GPU 实时功耗',
      settingsNav: '系统监控',
      settingsTitle: '电价设置',
      settingsDescription: '用于把 CPU+GPU 累计耗电换算成估算电费；只计 CPU 封装与 GPU，不代表整机墙插费用。',
      settingsPriceLabel: '电价（元 / kWh）',
      settingsPriceUnit: '元 / kWh',
      settingsDefaultHint: '默认 0.50 元/kWh；保存后约 2 秒内反映到监控面板。',
      settingsCurrent: '当前生效：{value}',
      settingsLoading: '正在读取设置…',
      settingsUnavailable: '当前部署未提供可编辑的插件设置。',
      settingsReadOnly: '当前配置文件为只读，无法保存。',
      settingsInvalid: '请输入 0 到 100 之间的数字。',
      settingsSave: '保存电价',
      settingsSaving: '保存中…',
      settingsSaved: '已保存',
      settingsSaveFailed: '保存失败，请重试',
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
      networkValue: '↓ {down} ↑ {up}',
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
      trendStats: 'Trend avg {avg} · peak {peak}',
      trendCollecting: 'Collecting trend…',
      networkTrendAvg: 'Trend avg ↓ {down} ↑ {up}',
      networkTrendPeak: 'Trend peak ↓ {down} ↑ {up}',
      durationSeconds: '{seconds}s',
      durationMinutes: '{minutes}m {seconds}s',
      perCore: 'Per-core usage',
      coreLabel: 'Core {index}: {percent}',
      memoryAvailable: 'Available {available}',
      memoryCache: 'Cached {cache}',
      memoryCommitted: 'Committed {committed} / {limit}',
      diskFree: 'Free {free}',
      diskIo: 'Read {read} · write {write}',
      networkDefaultSuffix: ' (default)',
      networkInterface: '{name}: ↓ {down} ↑ {up}',
      networkInterfacePending: '{name}: sampling…',
      networkMoreInterfaces: '{count} more interfaces',
      gpuTempHigh: '{name} temperature high ({temp}°C)',
      gpuPowerHigh: '{name} power near or at limit ({draw} W / {limit} W)',
      statusMoreAlerts: '{count} more',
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
      energyUnavailable: 'No CPU or GPU cumulative energy counter detected',
      energyCpuUnavailable: 'CPU package energy counter unavailable',
      energyGpuUnavailable: 'GPU cumulative energy unavailable (requires NVIDIA Volta or newer)',
      energyGpuPartial: 'GPU energy covers {supported}/{total} GPUs',
      energyPriceLine: 'Electricity price {value} / kWh',
      energyCostSinceBoot: 'Estimated cost since boot {value}',
      energyCostSinceReset: 'Estimated cost since reset {value}',
      powerTrendsTitle: '60s power / energy trends',
      powerTrendEnergy: 'Cumulative energy',
      powerTrendTotal: 'Total power (CPU+GPU)',
      powerTrendCpu: 'CPU power',
      powerTrendGpu: 'GPU power',
      settingsNav: 'System monitor',
      settingsTitle: 'Electricity price',
      settingsDescription: 'Used to turn combined CPU+GPU energy into an estimated cost. It covers only the CPU package and GPU, not whole-machine wall power.',
      settingsPriceLabel: 'Electricity price (CNY / kWh)',
      settingsPriceUnit: 'CNY / kWh',
      settingsDefaultHint: 'Default 0.50 CNY/kWh; the monitor reflects a save within about 2 seconds.',
      settingsCurrent: 'Current: {value}',
      settingsLoading: 'Loading settings…',
      settingsUnavailable: 'This deployment does not provide an editable plugin setting for the electricity price.',
      settingsReadOnly: 'This configuration document is read-only.',
      settingsInvalid: 'Enter a number between 0 and 100.',
      settingsSave: 'Save electricity price',
      settingsSaving: 'Saving…',
      settingsSaved: 'Saved',
      settingsSaveFailed: 'Could not save; try again',
      reset: 'Reset stats',
      resetting: 'Resetting…',
      resetDone: 'Stats reset',
      resetFailed: 'Reset failed, retry',
      resetTitle: 'Clear trend history and reset the CPU package energy baseline; all sessions in this window share it; the hardware counter is not cleared',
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
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 0 6px 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
}
.dsh-sysmon__summaryText {
  min-width: 0;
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
.dsh-sysmon__metric {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.dsh-sysmon__row {
  display: flex;
  align-items: center;
  gap: 6px;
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
.dsh-sysmon__row[data-metric='network'] {
  flex-wrap: wrap;
  row-gap: 2px;
}
.dsh-sysmon__row[data-metric='network'] .dsh-sysmon__spark {
  margin-left: auto;
}
.dsh-sysmon__row[data-metric='energy'] {
  flex-wrap: wrap;
  row-gap: 2px;
}
.dsh-sysmon__label {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsh-sysmon__value {
  flex: none;
  margin-left: auto;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  white-space: nowrap;
}
.dsh-sysmon__value--warn {
  color: var(--dsw-alias-state-warn-primary);
}
.dsh-sysmon__value--error {
  color: var(--dsw-alias-state-error-primary);
}
.dsh-sysmon__spark {
  flex: none;
  display: block;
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
  gap: 10px;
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
      const minutes = Math.floor(totalSeconds / 60)
      const seconds = totalSeconds % 60
      if (minutes > 0) return t('durationMinutes', { minutes, seconds })
      return t('durationSeconds', { seconds })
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
      for (const point of points) {
        sum += point.v
        if (point.v > peak) peak = point.v
      }
      return { avg: sum / points.length, peak }
    }

    function trendStatsFor(points, formatter, t) {
      if (points.length < 2) return t('trendCollecting')
      const stats = meanAndPeak(points)
      return t('trendStats', { avg: formatter(stats.avg), peak: formatter(stats.peak) })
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

    function Sparkline({ points, tone = '' }) {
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
      const windowStart = end - TREND_WINDOW_MS
      const range = max - min
      const coords = points.map(point => {
        const progress = Math.max(0, Math.min(1, (point.t - windowStart) / TREND_WINDOW_MS))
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

    function PowerTrends({ title, rows }) {
      if (!Array.isArray(rows) || rows.length === 0) return null
      return h('div', { className: 'dsh-sysmon__powerTrends' },
        h('div', { className: 'dsh-sysmon__powerTitle' }, title),
        rows.map(row => h('div', { key: row.key, className: 'dsh-sysmon__powerTrend' },
          h('div', { className: 'dsh-sysmon__powerHead' },
            h('span', { className: 'dsh-sysmon__powerName' }, row.label),
            h('span', { className: 'dsh-sysmon__powerValue' }, row.value),
            h(Sparkline, { points: row.points })),
          row.stats ? h('div', { className: 'dsh-sysmon__powerStats' }, row.stats) : null)))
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
        points === null || points === undefined ? null : h(Sparkline, { points, tone }),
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
        }))),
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
      }
      const listeners = new Set()
      let started = false
      let stopped = false
      let timer = null
      let controller = null
      let resetting = false
      let resetController = null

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
          update(previous => {
            const hasEnergy = previous.data && previous.data.energy && previous.data.energy.supported === true
            const data = hasEnergy
              ? { ...previous.data, energy: { ...previous.data.energy, sinceResetWh: 0, resetAt } }
              : previous.data
            return {
              ...previous,
              resetting: false,
              resetDone: true,
              resetError: false,
              statsResetAt: resetAt,
              history: [],
              data,
            }
          })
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

      async function poll() {
        if (stopped) return
        controller = new AbortController()
        const abortTimer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
        try {
          const response = await fetch(SNAPSHOT_ROUTE, {
            headers: { accept: 'application/json' },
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
          if (!stopped) timer = setTimeout(poll, POLL_MS)
        }
      }

      function start() {
        if (started || stopped) return
        started = true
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
        controller?.abort()
        resetController?.abort()
        resetController = null
      }

      return {
        getState: () => state,
        subscribe,
        toggleExpanded,
        resetStatistics,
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
      const stale = state.error || data.stale === true
      const cpu = data.cpu ?? {}
      const memory = data.memory ?? {}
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
      const hasUnavailable = !isFiniteNumber(cpu.percent)
        || !isFiniteNumber(memory.percent)
        || disks.length === 0
        || gpuLoading || !hasGpuUsage
        || !supportedNetwork || networkError || !hasNetworkReading
        || !hasPerCore || !hasMemoryDetails || !hasDiskDetails || !hasGpuDetails || !hasNetworkDetails
        || !hasProcesses || !hasEnergy

      const cpuPoints = seriesFor(trendHistory, sample => sample.cpu)
      const memoryPoints = seriesFor(trendHistory, sample => sample.memory)
      const networkTotalPoints = seriesFor(trendHistory, sample => sample.networkTotal)
      const downPoints = seriesFor(trendHistory, sample => sample.down)
      const upPoints = seriesFor(trendHistory, sample => sample.up)
      const energyPoints = seriesFor(trendHistory, sample => sample.energyWh)
      const totalPowerPoints = seriesFor(trendHistory, sample => sample.totalPowerW)
      const cpuPowerPoints = seriesFor(trendHistory, sample => sample.cpuPowerW)
      const gpuPowerPoints = seriesFor(trendHistory, sample => sample.gpuPowerW)

      const cpuStreak = sustainedFor(history, sample => sample.cpu, HIGH_CPU)
      const memoryStreak = sustainedFor(history, sample => sample.memory, HIGH_MEMORY)
      const gpuStreak = sustainedFor(history, sample => sample.gpuMax, HIGH_GPU)
      const lastSample = history.length > 0 ? history[history.length - 1] : null
      const lastGpuMax = lastSample === null ? null : lastSample.gpuMax
      const historySpan = history.length > 1 ? history[history.length - 1].t - history[0].t : 0

      let worstDisk = null
      for (const disk of disks) {
        if (isFiniteNumber(disk.percent) && (worstDisk === null || disk.percent > worstDisk.percent)) {
          worstDisk = disk
        }
      }
      const diskAlert = worstDisk !== null && worstDisk.percent >= HIGH_DISK

      let gpuTemperaturePeak = null
      let gpuPowerPeak = null
      gpus.forEach((gpu, index) => {
        const label = gpus.length > 1 ? t('gpuIndexed', { index: index + 1 }) : t('gpu')
        if (isFiniteNumber(gpu.temperatureC)
          && (gpuTemperaturePeak === null || gpu.temperatureC > gpuTemperaturePeak.value)) {
          gpuTemperaturePeak = { value: gpu.temperatureC, label }
        }
        if (isFiniteNumber(gpu.powerW) && isFiniteNumber(gpu.powerLimitW) && gpu.powerLimitW > 0) {
          const powerPercent = (gpu.powerW / gpu.powerLimitW) * 100
          if (gpuPowerPeak === null || powerPercent > gpuPowerPeak.percent) {
            gpuPowerPeak = {
              percent: powerPercent,
              powerW: gpu.powerW,
              limitW: gpu.powerLimitW,
              label,
            }
          }
        }
      })

      let summary
      if (stale) {
        summary = { tone: 'warn', text: t('stale') }
      } else {
        const alerts = []
        if (diskAlert) {
          alerts.push({
            tone: alertTone(worstDisk.percent, HIGH_DISK) || 'warn',
            text: t('statusDiskLow', {
              id: worstDisk.id || '—',
              percent: formatPercent(worstDisk.percent),
            }),
          })
        }
        if (gpuTemperaturePeak !== null && gpuTemperaturePeak.value >= GPU_TEMP_WARN) {
          alerts.push({
            tone: alertTone(gpuTemperaturePeak.value, GPU_TEMP_WARN) || 'warn',
            text: t('gpuTempHigh', {
              name: gpuTemperaturePeak.label,
              temp: trimFixed(gpuTemperaturePeak.value, 1),
            }),
          })
        }
        if (memoryStreak >= SUSTAINED_MS) {
          alerts.push({
            tone: alertTone(memory.percent, HIGH_MEMORY) || 'warn',
            text: t('statusMemoryHigh', { duration: formatDuration(memoryStreak, t) }),
          })
        }
        if (cpuStreak >= SUSTAINED_MS) {
          alerts.push({
            tone: alertTone(cpu.percent, HIGH_CPU) || 'warn',
            text: t('statusCpuHigh', { duration: formatDuration(cpuStreak, t) }),
          })
        }
        if (gpuStreak >= SUSTAINED_MS) {
          alerts.push({
            tone: alertTone(lastGpuMax, HIGH_GPU) || 'warn',
            text: t('statusGpuHigh', { duration: formatDuration(gpuStreak, t) }),
          })
        }
        if (gpuPowerPeak !== null && gpuPowerPeak.percent >= GPU_POWER_WARN) {
          alerts.push({
            tone: alertTone(gpuPowerPeak.percent, GPU_POWER_WARN) || 'warn',
            text: t('gpuPowerHigh', {
              name: gpuPowerPeak.label,
              draw: trimFixed(gpuPowerPeak.powerW, 1),
              limit: trimFixed(gpuPowerPeak.limitW, 1),
            }),
          })
        }
        const primary = alerts.find(item => item.tone === 'error') ?? alerts[0] ?? null
        if (primary !== null) {
          const more = alerts.length - 1
          summary = more > 0
            ? { ...primary, text: `${primary.text} · ${t('statusMoreAlerts', { count: more })}` }
            : primary
        } else if (historySpan < SUSTAINED_MS) summary = { tone: 'idle', text: t('statusWarmup') }
        else if (hasUnavailable) summary = { tone: 'idle', text: t('statusPartial') }
        else summary = { tone: 'ok', text: t('statusOk') }
      }

      const cpuValue = formatPercent(cpu.percent)
      const cpuModel = cpu.model || t('cpuUnknown')
      const cpuCores = t('coresDetail', { cores: cpu.cores ?? 0 })
      const cpuPerCore = Array.isArray(cpu.perCore) ? cpu.perCore : []
      const cpuDetails = [cpuModel, cpuCores]
      if (!hasPerCore) cpuDetails.push(t('perCoreUnavailable'))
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
      if (cpuPoints.length >= 2) {
        const stats = meanAndPeak(cpuPoints)
        cpuDetails.push(t('trendStats', { avg: formatPercent(stats.avg), peak: formatPercent(stats.peak) }))
      } else if (isFiniteNumber(cpu.percent)) {
        cpuDetails.push(t('trendCollecting'))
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
      if (memoryPoints.length >= 2) {
        const stats = meanAndPeak(memoryPoints)
        memoryDetails.push(t('trendStats', { avg: formatPercent(stats.avg), peak: formatPercent(stats.peak) }))
      } else if (isFiniteNumber(memory.percent)) {
        memoryDetails.push(t('trendCollecting'))
      }

      const sections = []

      sections.push(h('div', {
        key: 'summary',
        className: 'dsh-sysmon__summary dsh-sysmon__summary--' + summary.tone,
      },
      h('span', { className: 'dsh-sysmon__dot', 'aria-hidden': 'true' }),
      h('span', { className: 'dsh-sysmon__summaryText', role: 'status' }, summary.text)))

      sections.push(h(Metric, {
        key: 'cpu',
        metricKey: 'cpu',
        label: t('cpu'),
        value: cpuValue,
        percent: cpu.percent,
        details: cpuDetails,
        points: cpuPoints,
        extra: cpuPerCore.length > 0 ? h(CoreBars, { values: cpuPerCore, t }) : undefined,
        tone: alertTone(cpu.percent, HIGH_CPU),
        open: isOpen('cpu'),
        onToggle: () => toggleMetric('cpu'),
      }))
      sections.push(h(Metric, {
        key: 'memory',
        metricKey: 'memory',
        label: t('memory'),
        value: memoryValue,
        percent: memory.percent,
        details: memoryDetails,
        points: memoryPoints,
        tone: alertTone(memory.percent, HIGH_MEMORY),
        open: isOpen('memory'),
        onToggle: () => toggleMetric('memory'),
      }))

      if (disks.length === 0) {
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
      } else {
        disks.forEach((disk, index) => {
          const diskDetail = t('diskDetail', {
            used: formatBytes(disk.usedBytes),
            total: formatBytes(disk.totalBytes),
          })
          const diskPoints = seriesFor(trendHistory, sample => sample.disks?.[disk.id])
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
          if (diskPoints.length >= 2) {
            const stats = meanAndPeak(diskPoints)
            diskDetails.push(t('trendStats', {
              avg: formatPercent(stats.avg),
              peak: formatPercent(stats.peak),
            }))
          } else if (isFiniteNumber(disk.percent)) {
            diskDetails.push(t('trendCollecting'))
          }
          sections.push(h(Metric, {
            key: `disk-${index}`,
            metricKey: `disk-${index}`,
            label: t('diskNamed', { id: disk.id || '—' }),
            value: formatPercent(disk.percent),
            percent: disk.percent,
            details: diskDetails,
            points: diskPoints,
            tone: alertTone(disk.percent, HIGH_DISK),
            open: isOpen(`disk-${index}`),
            onToggle: () => toggleMetric(`disk-${index}`),
          }))
        })
      }

      if (gpus.length === 0) {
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
      } else {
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
          if (isFiniteNumber(gpu.temperatureC) && gpu.temperatureC >= GPU_TEMP_WARN) {
            details.push({
              text: t('gpuTempHigh', { name: gpuLabel, temp: trimFixed(gpu.temperatureC, 1) }),
              tone: alertTone(gpu.temperatureC, GPU_TEMP_WARN) || 'warn',
            })
          }
          if (isFiniteNumber(gpu.powerW) && isFiniteNumber(gpu.powerLimitW) && gpu.powerLimitW > 0) {
            const powerPercent = (gpu.powerW / gpu.powerLimitW) * 100
            if (powerPercent >= GPU_POWER_WARN) {
              details.push({
                text: t('gpuPowerHigh', {
                  name: gpuLabel,
                  draw: trimFixed(gpu.powerW, 1),
                  limit: trimFixed(gpu.powerLimitW, 1),
                }),
                tone: alertTone(powerPercent, GPU_POWER_WARN) || 'warn',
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
          const gpuPoints = seriesFor(trendHistory, sample => sample.gpus?.[index])
          if (gpuPoints.length >= 2) {
            const stats = meanAndPeak(gpuPoints)
            details.push(t('trendStats', {
              avg: formatPercent(stats.avg),
              peak: formatPercent(stats.peak),
            }))
          } else if (isFiniteNumber(gpu.percent)) {
            details.push(t('trendCollecting'))
          }
          sections.push(h(Metric, {
            key: `gpu-${index}`,
            metricKey: `gpu-${index}`,
            label: gpuLabel,
            value: formatPercent(gpu.percent),
            percent: gpu.percent,
            details,
            points: gpuPoints,
            tone: alertTone(gpu.percent, HIGH_GPU),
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
        networkValue = t('networkValue', {
          down: formatRate(network.downBps),
          up: formatRate(network.upBps),
        })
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
          networkDetails.push(t('trendCollecting'))
        }
      }
      sections.push(h(Metric, {
        key: 'network',
        metricKey: 'network',
        label: t('network'),
        value: networkValue,
        details: networkDetails,
        points: networkTotalPoints,
        open: isOpen('network'),
        onToggle: () => toggleMetric('network'),
      }))

      const energyDetails = [t('energyScope')]
      if (energySupported) {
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
      const energyLabel = energyCpuSupported && energyGpuSupported
        ? t('energyCombined')
        : energyCpuSupported
          ? t('energyCpuOnly')
          : energyGpuSupported
            ? t('energyGpuOnly')
            : t('energy')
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
      sections.push(h(Metric, {
        key: 'energy',
        metricKey: 'energy',
        label: energyLabel,
        value: energyValueText,
        details: energyDetails,
        points: null,
        after: powerTrendRows.length > 0
          ? h(PowerTrends, { title: t('powerTrendsTitle'), rows: powerTrendRows })
          : undefined,
        open: isOpen('energy'),
        onToggle: () => toggleMetric('energy'),
      }))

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

    function SystemMonitorSettings({ t, configForm }) {
      const initialSnapshot = configForm.getSnapshot()
      const initialPrice = initialSnapshot?.value?.electricityPriceYuanPerKwh
      const [snapshot, setSnapshot] = React.useState(initialSnapshot)
      const [draft, setDraft] = React.useState(() => formatPriceInput(
        isFiniteNumber(initialPrice) ? initialPrice : DEFAULT_ELECTRICITY_PRICE,
      ))
      const [saving, setSaving] = React.useState(false)
      const [notice, setNotice] = React.useState(null)

      React.useEffect(() => {
        const sync = () => setSnapshot(configForm.getSnapshot())
        sync()
        return configForm.subscribe(sync)
      }, [configForm])

      const configuredPrice = snapshot?.value?.electricityPriceYuanPerKwh
      const serverPrice = isFiniteNumber(configuredPrice) ? configuredPrice : DEFAULT_ELECTRICITY_PRICE
      React.useEffect(() => {
        setDraft(formatPriceInput(serverPrice))
      }, [serverPrice])

      const save = async () => {
        const price = parsePriceInput(draft)
        if (price === null) {
          setNotice({ kind: 'error', text: t('settingsInvalid') })
          return
        }
        setSaving(true)
        setNotice(null)
        try {
          const accepted = await configForm.set(SETTINGS_FIELD, price)
          if (accepted) {
            setNotice({ kind: 'success', text: t('settingsSaved') })
            setDraft(formatPriceInput(price))
          } else {
            setNotice({ kind: 'error', text: t('settingsSaveFailed') })
          }
        } catch {
          setNotice({ kind: 'error', text: t('settingsSaveFailed') })
        } finally {
          setSaving(false)
        }
      }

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
        h('label', { className: 'dsh-sysmonSettings__field' },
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
              value: draft,
              disabled: saving || !writable,
              onChange: event => {
                setDraft(event.target.value)
                if (notice !== null) setNotice(null)
              },
            }),
            h('span', { className: 'dsh-sysmonSettings__unit' }, t('settingsPriceUnit')))),
        h('p', { className: 'dsh-sysmonSettings__hint' }, t('settingsCurrent', {
          value: `${formatYuan(serverPrice)} / kWh`,
        })),
        h('p', { className: 'dsh-sysmonSettings__hint' }, t('settingsDefaultHint')),
        h('div', { className: 'dsh-sysmonSettings__row' },
          h('button', {
            type: 'button',
            className: 'dsh-sysmonSettings__button',
            'data-action': 'save-price',
            disabled: saving || !writable,
            onClick: () => { void save() },
          }, saving ? t('settingsSaving') : t('settingsSave'))),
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
        const snapshotStore = createSnapshotStore()
        ctx.effect(() => () => snapshotStore.stop(), 'system-monitor: shared snapshot sampler')
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'system-monitor: dictionaries')
        const labelText = ctx.locale.bind(NS)
        function SystemMonitorPanelWithStore(props) {
          return SystemMonitorPanel({ ...props, snapshotStore })
        }
        ctx.slots.inject('conversation.session.panel.section', () => ctx.slots.register({
          name: 'conversation.session.panel.section',
          id: 'system-monitor',
          order: 50,
          label: () => labelText('title'),
          locale: NS,
        }, SystemMonitorPanelWithStore))
        if (typeof ctx.inject === 'function') {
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
