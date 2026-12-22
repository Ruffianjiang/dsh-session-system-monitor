# dsh-session-system-monitor

[English](README.en.md) | **中文**

[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)

为 DeepSeek Harness 的右侧会话面板增加一个 **系统监控** 分区。它和“环境”“子智能体”“后台任务”（Environment / Subagents / Background jobs）在同一个面板里，默认排在“环境”之后。

A System monitor section for the DeepSeek Harness Session panel, showing live CPU, memory, fixed disks, GPU, network speed, top processes, combined CPU+GPU energy, and an estimated electricity cost (not whole-machine power), with durable 60s/5m/15m/1h/6h/24h histories, configurable threshold alerts, sustained process alerts, electricity budgets, HUD badges, alert snoozing, disk/memory forecasts, a rolling 24-hour daily report with event CSV/JSON export, and Windows disk latency / queue saturation monitoring.

## 功能

- CPU 使用率、处理器型号、逻辑核心数与每核占用迷你柱状图
- Windows 上的 CPU / 内存占用 Top 3 进程（内存按工作集统计）
- 内存使用率、已用 / 总容量，以及 Windows 上的可用、缓存和提交量
- 每个固定盘的盘符、卷标、使用率、已用 / 总容量、剩余空间，以及 Windows 上的读写速度和读写平均延迟 / 当前队列长度
- 每块 GPU 的使用率、名称、显存占比、显存、温度、功耗与功耗上限；高温或接近功耗上限时提示
- 实时上传 / 下载速度（上传在上、下载在下），标明所有网络接口合计，并显示默认接口与各接口速率（Windows / Linux）
- CPU 封装 + NVIDIA GPU 累计耗电合计（Windows RAPL / NVML）；**不是整机功耗**（见下文）
- 按累计耗电估算电费：`电费 =（耗电 Wh ÷ 1000）× 电价`；可在 **设置 → 系统监控** 中修改电价，默认 **0.50 元/kWh**
- 能耗详情显示“本次监测开始时间 / 已持续时长”、估计的系统开机时间；CPU 能量自开机累计，GPU 能量自驱动加载累计（精确加载时间由驱动决定）
- 默认每 2 秒自动刷新，带加载、不可用与数据过期提示；采样间隔可在设置中改为 1–60 秒
- CPU / 内存 / 磁盘 / GPU / 网络每项带趋势 sparkline；展开后可切换 `60 秒 / 5 分钟 / 15 分钟 / 1 小时 / 6 小时 / 24 小时`，并显示趋势平均值、最低值和峰值。6 小时按 5 分钟、24 小时按小时汇总，最多保留约 24 小时分钟样本
- **界面语言**：中文、English、日本語；日本語は一部の未翻訳キーが英語にフォールバックします。按当前趋势范围导出全部本地样本的原始数值 CSV（ISO 时间、CPU / 内存 / 内存压力、GPU、网络、CPU / GPU / 总功耗、能量、各盘使用率与可用空间、每 GPU 使用率列）；无样本时按钮禁用；不重新采样，也不上传
- **高风险能力评估**：v1.9 不实现进程级网络 / GPU 归因或 SMART 硬件健康；无特权的候选查询耗时过高、缺少真实每进程利用率或详细健康数据。见 [风险评估](RISK-ASSESSMENT.md)
- 能耗展开后有 4 条趋势：累计耗电、CPU+GPU 总功耗、CPU 实时功耗、GPU 实时功耗；都带平均值和峰值，并跟随所选时间范围
- **阈值事件默认全部关闭**：CPU 持续高占用、内存压力、GPU 持续高占用、磁盘空间、Windows 磁盘延迟 / 队列饱和、GPU 温度 / 功耗保护和进程持续占用都要在设置中逐项勾选后才会生成提醒；默认不报告警、不显示 HUD。事件记录开始、结束、持续时长、当前值与峰值，最近 7 天保存在本机
- **提醒模板与日程**：设置中可套用“宽松 / 均衡 / 严格”阈值模板，只修改阈值与持续时间，不会自动启用规则。还可启用本地时间日程（支持跨夜和“仅工作日”）；日程外不生成提醒并结束活动事件，重新进入日程时按现有历史窗口重新评估。日程外且界面失焦时，与无活动规则一样可降低采样
- **磁盘延迟 / 队列饱和**：Windows 下读取 LogicalDisk 的 `Avg. Disk sec/Read`、`Avg. Disk sec/Write` 与 `Current Disk Queue Length`；读写延迟最大值和队列长度同时达到阈值（默认 `50 ms` / `2`）时生成 `diskSaturation` 事件，可在设置中关闭或调整阈值
- **长时间占用进程**：按 PID + 启动时间跟踪 Top 3 进程；同一进程持续留在 Top 3 且平均 CPU 或工作集占比超过阈值后生成进程事件。CPU / 内存阈值默认 `25% / 20%`，持续 `300 秒`，可在设置中修改
- **原始历史恢复**：最近约 16 分钟原始样本会周期性写入本机存储；重启 DSH 后恢复 `60 秒 / 5 分钟 / 15 分钟` 曲线，并继续用于滚动告警预热（最多回退约 60 秒未落盘的样本）
- **长时间历史**：分钟历史保留约 24 小时并持久化；`1 小时` 直接返回分钟样本，`6 小时` 聚合为 5 分钟桶，`24 小时` 聚合为 1 小时桶。重置统计会清空这些样本
- **电费预算与账期**：默认按自然月账期（每月起始日可设 1–28，默认 1）累计本地电费；达到 `80%` 为注意、`100%` 为风险、低于 `75%` 后结束。可切换为“累计（自上次重置）”口径。账本基线保存在本地，跨 DSH 重启保留
- **HUD 徽标**：会话顶栏、会话标题旁操作区（默认关闭）和/或侧栏底部显示活动提醒的注意 / 风险数量；点击打开右侧“系统监控”标签。可在设置中分别开关，默认只在有活动提醒时出现
- **桌面通知（默认关闭）**：在设置中启用并授予系统通知权限后，只为新出现的注意 / 风险事件发送桌面通知；同一页面会话内按事件和严重级别去重。点击通知会聚焦 DSH 并打开系统监控标签。免打扰时段按本地时间，支持跨夜（例如 22–7），起止小时相同时不生效；期间不发送新通知也不补发。页面刷新或插件重载后仍活动的事件可能再次通知。不新增后台采样；未授权或环境不支持时不发送
- **提醒降噪**：每个活动事件可稍后提醒 `15 分钟 / 1 小时`，或恢复提醒；静音期间 HUD 隐藏，但活动事件和事件记录仍保留
- **事件证据**：事件附带当时的主要进程（名称 / PID / CPU / 内存）、磁盘可用空间或 GPU 名称，并随事件历史保留
- **事件导出 / 日报**：展开“事件记录”后显示最近 24 小时滚动日报（样本覆盖、事件数量、告警累计 / 时段、主要指标峰值）；可下载事件 CSV、事件 JSON 和日报文本，或复制日报摘要到剪贴板；CSV 包含事件时间、持续秒数、阈值、当前值、峰值、消息与证据
- **趋势预测**：磁盘写满时间 ETA 与内存压力趋势；至少约 10 分钟样本才显示，超过 7 天显示“7 天以上”，波动大时标注低置信度
- 顶部状态结论显示正常 / 观察趋势中 / 部分指标不可用，或活动事件的注意 / 风险数量；监控区顶部显示活动事件，并可展开“事件记录”、日报与导出
- **设置 → 系统监控**：按可折叠分组显示电价与采样、提醒规则（含磁盘延迟 / 队列阈值）、电费预算、显示与 HUD；可恢复默认值，布局更紧凑
- 默认紧凑显示，点击任意指标行展开使用率条、详细数据和趋势统计
- 展开的行头使用高亮背景、左侧强调条和分隔线，详情面板作为独立表面呈现；同时展开多项时也能看清各行头属于哪一块
- 指标行固定为左中右三列的网格：左侧标签、中间居中数值、右侧趋势与展开箭头；网络速率的两行和能耗行也使用同样的三列结构
- 同一 DSH 窗口内跨会话共享：轮询、趋势历史与展开状态只维护一份，切换会话不会重新开始
- 底部（与实时刷新提示同一行）“重置统计”：清空趋势与持续判断历史、清除本窗口的稍后提醒，并重置 CPU+GPU 能耗基线和“自上次重置”累计

## 安装

需要 DeepSeek Harness 0.3.x（`engines.dsh: ^0.3.0-rc.3`）。

### 从插件市场（发布后）

在 DSH 的 **插件 → 发现**（**Plugins → Discover**）搜索 `dsh-session-system-monitor`，打开详情后点 **安装**。

### 通过命令行

```sh
dsh plugin add dsh-session-system-monitor
```

安装到指定 profile：

```sh
dsh plugin --profile <profile> add dsh-session-system-monitor
```

也可以直接从 GitHub 安装：

```sh
dsh plugin add github:Ruffianjiang/dsh-session-system-monitor
```

### 从本地目录

在 DSH 的 **插件 → 添加插件** 里选择本目录，或者在这个目录的上一级运行：

```sh
dsh plugin add ./dsh-session-system-monitor
```

## 使用

1. 打开一个会话。
2. 点击会话标题栏中的会话面板按钮，展开右侧面板。
3. 找到 **系统监控** 分区（位于“环境”之后，与“子智能体”“后台任务”同列）。
4. 每个指标默认只显示一行（标签、居中的当前值、所选时间范围的趋势和展开箭头）；点这一行可展开 / 收起详情。
5. 可以点击分区标题行折叠或展开整个分区；分区也支持拖拽调整顺序。
6. 面板顶部的下拉框可切换趋势范围 `60 秒 / 5 分钟 / 15 分钟 / 1 小时 / 6 小时 / 24 小时`；“事件记录”用于查看最近事件、最近 24 小时日报，以及导出事件 CSV / JSON、日报文本或复制日报摘要。
7. 有活动提醒时，会话顶栏和侧栏底部会出现 `注意 N` / `风险 N` 徽标；点击徽标会在右侧打开“系统监控”标签。设置中可以分别关闭顶栏或侧栏 HUD。
8. 在活动事件卡片上可点 **稍后提醒** 的 `15 分钟` 或 `1 小时`；静音期间 HUD 不计数，但活动事件仍留在面板里，可点 **恢复提醒**。静音状态保存在当前页面的本地存储中；重置统计会一并清除。
9. 打开 DSH 的 **设置 → 系统监控**，可修改电价、采样间隔、提醒规则（含进程持续占用、磁盘延迟 / 队列阈值）、电费预算、HUD 开关和显示指标。**提醒规则默认全部不勾选**，需要时再逐项启用；设置页按可折叠分组显示，常用组默认展开；默认电价为 `0.50 元/kWh`，保存后约 2 秒内生效。

系统监控的入口仍由每个会话的会话面板承载（DSH 的 `conversation.session.panel.section` 槽位是 session 作用域）。但在同一 DSH 窗口内，后台轮询、趋势历史和展开状态是共享的：切换会话不会重新累计。历史记录移到 Host 后，刷新页面也不会丢失最近的历史；只有“重置统计”会清空趋势。

展开 CPU 可看到每核占用与 CPU 占用前 3 的进程；展开内存可看到内存占用前 3 的进程。底部与“实时 · 每 2 秒刷新”同一行的 **重置统计** 会清空趋势历史、结束当前活动事件、清除本窗口的稍后提醒，并把 CPU+GPU 合计能耗设为新的“自上次重置”基线；已完成的事件记录仍保留。窗口内所有会话立即共享这个重置。

能耗行会同时显示当前累计耗电和估算电费（例如 `7.55 kWh · ¥3.77`）。重置后，主值使用“自上次重置”的累计；展开能耗行可看到当前电价、自开机电费、自上次重置电费与趋势。

## 关于电费估算

- 计算公式：`估算电费（元）= 累计耗电（Wh）÷ 1000 × 电价（元/kWh）`
- 默认电价为 **0.50 元/kWh**，保存在 DSH 的插件设置中；通过 **设置 → 系统监控** 修改，重启后仍然生效。
- 电费只按插件已经测到的 **CPU 封装 + NVIDIA GPU** 累计耗电计算，不含未测量的整机其他器件；因此它是已测部分的估算，不是墙插功耗，也不是电费账单的实际费用。
- 未重置时显示自开机电费（CPU 自开机、GPU 自驱动加载）；重置后主值改为“自上次重置”的电费，详情中同时保留两个口径的估算。

## HUD 与提醒降噪

- HUD 有三个可选位置：会话顶栏工具区、会话标题旁操作区（默认关闭）和侧栏底部。`设置 → 系统监控 → HUD 徽标` 中可分别开关。各位置只在有活动提醒时出现；侧栏收窄成图标栏时只显示圆点和数量。
- HUD 显示 `注意 N` / `风险 N`（混合时显示两者）。点击任一 HUD 徽标，会打开右侧栏里的 **系统监控** 标签；标签与面板中的分区共享同一份 Host 快照。
- 活动事件卡片上的“稍后提醒”支持 15 分钟 / 1 小时，按具体条件静音（例如仅静音磁盘 C:）。静音只从 HUD 计数里排除；面板顶部的活动汇总和事件记录仍保留该事件，卡片会显示“已静音”和“恢复提醒”。
- 静音截止时间保存在当前 origin 的浏览器 `localStorage`（`dsh.systemMonitor.snoozes.v1`）；同一窗口内所有会话和右侧监控标签共享。重置统计会清除本窗口的静音计时。HUD 开关和电价等设置则保存在 DSH 插件配置中。

## 长期历史、提醒与设置

- **提醒默认关闭**：首次使用或“恢复默认值”后，CPU、内存、磁盘空间、GPU / 温度 / 功耗、进程持续占用、磁盘延迟 / 队列饱和等提醒规则全部不勾选；不会生成提醒事件，也不会显示 HUD。到设置中逐项勾选后才启用；下方阈值均为启用后的默认值。
- **历史在 Host 侧**：Host 保留最近约 16 分钟的原始采样，覆盖 `60 秒 / 5 分钟 / 15 分钟` 范围；每分钟保存一个采样点，最多保留约 24 小时。`1 小时` 直接返回分钟样本，`6 小时` 聚合为 5 分钟桶，`24 小时` 聚合为 1 小时桶。分钟历史与事件写入 DSH 本地存储域 `session_system_monitor`，原始采样环约每 60 秒写入 `raw/ring`。刷新页面或切换会话不会丢历史；重启 DSH 后会恢复分钟历史和最近约 15 分钟原始环（最多回退约 60 秒未落盘样本）。
- **CPU / GPU 持续高占用**：启用后，对最近一段时间的平均值判断，默认 CPU 达到 `85%`、GPU 达到 `90%`，持续 `300 秒` 后触发。阈值和持续时间可在设置中修改（持续 30–900 秒，采样 1–60 秒）。
- **内存压力**：启用后，取“可用内存不足比例”和“提交量 / 提交上限”中较高者，默认达到 `85%` 并持续 `300 秒` 后触发；不是只看已用内存百分比。
- **磁盘空间**：启用后，每个固定盘分别判断，默认已用达到 `90%` 立即触发，不等待持续时间。达到阈值 + 5 个百分点（默认 `95%`）为风险级别。
- **磁盘延迟 / 队列饱和**：Windows 下读取每块 `LogicalDisk` 的读写平均延迟和当前队列长度；读写延迟最大值 `≥ 50 ms` 且队列长度 `≥ 2` 时生成 `diskSaturation` 事件，需同时满足。可在设置中关闭该规则或修改两个阈值；非 Windows 或计数器不可用时显示“延迟 / 队列不可用”，不会猜测。
- **GPU 保护**：由同一个 GPU 提醒开关控制。启用后，GPU 温度 `≥ 85°C`、GPU 功耗达到上限的 `95%` 为固定安全提醒（`90°C` / `100%` 为风险级别）；它们也进入事件记录。
- **事件与日报**：每项条件只保留一个活动事件，并记录当前值、峰值、阈值、持续时间和结束时间。退出有滞后，避免在阈值附近反复开关；最近的已结束事件保留约 7 天。顶部的活动事件是 Host 判断结果，`事件记录` 列出最近事件，并可下载事件 CSV / JSON 与最近 24 小时滚动日报文本或复制摘要；日报统计样本覆盖、事件数量、告警累计 / 时段与主要指标峰值，不是自然日账单。
- **事件证据**：事件开始时附带当前相关进程（名称、PID、CPU、内存）、磁盘可用 / 总容量或 GPU 名称，供事件卡片和事件记录查看；这些证据随事件写入本地存储。
- **长时间占用进程**：Windows 的 Top 3 CPU / 内存样本按 `PID + 启动时间` 跟踪，进程必须连续留在相应 Top 3 列表，平均 CPU（占全部逻辑核心）或工作集（占物理内存）达到阈值且满足持续时间后才触发 `processCpu` / `processMemory` 事件。默认阈值为 CPU `25%` / 内存 `20%`，持续 `300 秒`；离开 Top 3 或低于退出阈值后事件结束，不会结束进程。
- **电费预算**：开启后按账期账本判断：默认自然月（起始日可设 1–28），也可切换为累计（自上次重置）；达到 80% 开始注意、100% 升风险，低于 75% 结束。账本记录周期累计电量，跨重启保留；计数器回落时自动按新计数继续，已记用量不丢失。
- **趋势预测**：用分钟级历史对磁盘可用空间做线性趋势，给出写满预计时间；对内存压力做趋势方向和达到阈值所需时间。两种预测都至少需要约 10 分钟且覆盖率足够的样本；磁盘超过 7 天显示“7 天以上”，拟合波动大时标注“低置信度”。预测只作为参考，不替代阈值事件。
- **设置**：`设置 → 系统监控` 使用可折叠分组：电价与采样、提醒规则（含进程持续占用、磁盘延迟 / 队列阈值）、电费预算、显示与 HUD；常用组默认展开，滚动位置更短。“恢复默认值”会清除这些覆盖并回到上述默认值。显示指标只影响界面，采集和提醒仍继续。
- **重置统计**：清空原始和分钟趋势、结束活动事件、清除本窗口的稍后提醒、清空进程跟踪窗口并重新建立能耗基线；已结束的事件记录保留。能耗详情的“自上次重置”基线只保存在当前 DSH 进程内；电费账本跨重启保留。
- v1.8 新增 6 / 24 小时汇总历史、最近 24 小时日报、事件 CSV / JSON 导出和 Windows 磁盘延迟 / 队列饱和提醒；v1.8.1 将所有提醒规则默认关闭；v1.8.2 补齐完整英文 README / SECURITY 文档，并将许可迁移为 MITNC-1.0。 v1.9 新增低开销自适应采样、可选桌面通知与免打扰、自然月电费账本、阈值模板与提醒日程、趋势最低值与指标 CSV、日语界面和会话标题旁 HUD；高风险归因和硬件健康仅评估不启用。

## 关于整机功耗

Windows 不提供墙插 / 电源（PSU）整机功耗的公共传感器接口；本插件**不能**读取完整整机功耗，也不会用 CPU + GPU 拼出一个假的“整机”数字。

插件显示的是两个实测来源的合计：

- **CPU 封装**：Windows Energy Meter 的 RAPL 能量计数器（`RAPL_Package*_PKG`），自开机累计；当前 CPU 封装功率来自同组 `Power` 计数器
- **GPU**：NVIDIA NVML 的 `nvmlDeviceGetTotalEnergyConsumption`，自驱动加载以来的累计能量（需要 Volta 或更新的受支持显卡）；多块显卡求和
- **合计**：CPU 封装 + GPU；两者都有时相加，只有一种时只能显示该来源。CPU 基准是自开机，GPU 基准是自驱动加载，两者通常都接近本次启动以来
- 不含内存、主板、硬盘、风扇、电源转换损耗等；不是整机墙插功耗
- 部分 NVIDIA GPU 不提供累计能量计数器，或 Windows 不暴露 RAPL 时，对应来源显示不可用
- 需要准确的整机累计耗电时，请使用外接智能插座或支持的主板 / PSU 传感器

“重置统计”不会清零硬件计数器：它建立新的基线，让“自上次重置”的能耗与电费从 0 开始，同时保留 CPU 自开机与 GPU 自驱动加载的累计值及对应的自开机电费。重置基线只保存在本次 DSH 进程内，重启 DSH 后会失去这个基线；展开状态会随页面刷新重置。分钟历史、最近约 15 分钟原始采样环和事件会持久化并在重启后恢复（原始环最多回退约 60 秒未落盘样本）。电价、采样、阈值、预算和显示设置与重置基线不同，它们保存在 profile 配置中，重启后仍然生效。

### English quick start

Open a session and find the **System monitor** section in the Session panel. The **HUD** badge appears in the conversation header and sidebar footer while alerts are active; click it to open System monitor in the right sidebar. Use the range selector for **60s / 5m / 15m / 1h / 6h / 24h** trends and **Events** for recent threshold history with evidence. **All alert rules are off by default**; enable only the rules you want in settings. Each active alert can be snoozed for **15 minutes or 1 hour**. Opening **Events** also loads a rolling 24-hour report, with buttons to download event CSV, event JSON, and a report text file. **Settings → System monitor** is split into collapsible groups for price & sampling, alert rules (including sustained process use and disk latency / queue thresholds), a cumulative electricity budget (80% warning, 100% critical), and display & HUD. The latest ~15 minutes of raw samples and about 24 hours of minute history are persisted and restored after a DSH restart. Disk fill ETA and memory pressure trends appear after about ten minutes of samples. To install after publishing, search for `dsh-session-system-monitor` under **Plugins → Discover**, or run `dsh plugin add dsh-session-system-monitor`.

## 数据来源

- Host 默认每 2 秒在本机采样一次（可在设置中改为 1–60 秒）；DSH 窗口可见且有焦点时界面每 2 秒读取最新快照，窗口不可见或失去焦点时降为每 30 秒，重新回到前台时立即刷新。当界面失焦 / 隐藏且所有提醒规则与电费预算都关闭时，Host 采样也会在约 10 秒宽限后自动放慢到 30 秒；启用任一规则后恢复设置的采样间隔。采样与界面轮询相互独立，采样间隔较长时界面可能读到同一份快照。Windows 采样辅助进程的循环跟随采样间隔，Top 3 进程枚举约为采样间隔的 2 倍（默认约 4 秒）。
- CPU 与内存来自 `node:os`；磁盘容量来自 Node 的 `statfs`。每核使用率由 `os.cpus()` 的逐核 tick 差值计算。
- Windows 上通过 `nvidia-smi` 读取 GPU 的使用率、显存、温度、功耗与功耗上限；没有 `nvidia-smi` 时只显示通过 WMI 检测到的显卡名称。
- Windows 的内存缓存 / 提交量、每盘读写速度以及读写平均延迟 / 队列长度来自固定的 .NET 性能计数器（`Memory`、`LogicalDisk`）；其他平台不显示这些字段。延迟计数器为 `Avg. Disk sec/Read` / `Avg. Disk sec/Write`，转换为毫秒；队列为 `Current Disk Queue Length`。
- Windows 网速来自 `Get-NetAdapterStatistics` 的每网卡累计收发字节；默认接口通过 `Get-NetRoute` 的 IPv4 默认路由确定。Linux 读取 `/proc/net/dev` 与 `/proc/net/route`。其他平台暂无网络速率数据。
- CPU / 内存 Top 3 进程仅在 Windows 上采样：使用 .NET `Process.GetProcesses()`，默认约每 4 秒比较一次 `TotalProcessorTime` 与 `WorkingSet64`（进程扫描间隔为采样间隔的 2 倍，最低 2 秒），并读取 `StartTime` 作为 `startedAt`（读取失败时为 `null`）。CPU 百分比按全部逻辑核心容量计算，与任务管理器口径近似；已排除 Idle 与采样辅助进程自身。
- CPU 封装能耗来自 Windows `Energy Meter` 性能计数器中实例名以 `PKG` 结尾的 RAPL 通道（`Energy` 原始单位为 picowatt-hour，`Power` 单位为 milliwatt）；没有该计数器时显示不可用。
- GPU 累计能量在同一个 Windows 采样辅助进程中通过 `nvml.dll` 的 `nvmlDeviceGetTotalEnergyConsumption` 读取，单位 millijoule（mJ），换算为 Wh 后与 CPU 封装相加；`nvidia-smi` 只提供瞬时功耗，不能替代这个累计计数器。
- 电价来自 Host 插件的 Schemastery `Config`（`electricityPriceYuanPerKwh`，volatile 字段，默认 `0.5`，范围 `0..100` 元/kWh）；通过 DSH 设置表单保存到 profile 配置。快照中的 `energy.priceYuanPerKwh` 来自该配置，客户端只做 `Wh / 1000 × price` 的电费换算。
- Host 在每次采样后生成紧凑历史样本（CPU、内存压力、磁盘、GPU、网络、功耗、能耗），原始样本保留约 16 分钟；每到新的一分钟把上一分钟的样本写入 `session_system_monitor/minutes`，并在下次启动时恢复最近约 24 小时。原始样本环约每 60 秒写入 `session_system_monitor/raw/ring`，重启后恢复最近约 15 分钟；上次刷盘之后的样本最多丢失约 60 秒。重置统计会清空原始环和分钟样本。
- CPU / GPU / 内存的阈值事件使用滚动时间窗平均值，磁盘 / GPU 温度 / GPU 功耗使用当前样本；每次采样的中间值不写入事件，只有状态变化、严重级别变化和活动期间的周期性持久化会更新 `session_system_monitor/events`。未完成的事件会在重启后按最后看到的时间结束，避免重新打开旧的活动提示。
- 事件证据来自事件开始时的同一次 Host 快照：CPU 事件取 `processes.topCpu[0]`，内存事件取 `processes.topMemory[0]`，磁盘空间事件取对应盘的可用 / 总容量，GPU 相关事件取相关读数最高的 GPU 名称；磁盘饱和事件另存读写延迟和队列长度。证据随事件保存，因此 CPU / 内存事件会保存进程名和 PID；它们仍只在本机存储，不会上传。
- 进程持续占用判断只使用当前仍在 `topCpu` / `topMemory` 的 Top 3；同一 `PID + startedAt` 必须连续出现在同一列表。平均值超过 CPU 或内存阈值（均为百分比）并满足持续时间、样本覆盖后触发对应事件；离开 Top 3 或低于退出阈值后结束。这个检查不会结束、暂停或修改任何进程。
- 电费预算读取 Host 的 `electricityPriceYuanPerKwh` 与当前累计能量（已重置用 `sinceResetWh`，否则用 `combinedSinceBootWh`），再乘以电价与预算配置生成预算条件；它只生成提醒事件，不改变电价或硬件计数器。
- 写满预测和内存趋势从最近 1 小时分钟样本做线性回归；至少约 10 分钟且覆盖率足够的样本才返回结果。样本不足返回 `collecting`，可用空间不下降 / 内存压力平稳返回 `stable`；低拟合度或低覆盖率返回低置信度，不用缺失数据虚构预测。
- 磁盘列表在 Windows 上仅包含固定盘（`DriveType=3`）；其他平台显示 `/`。
- 所有采样都在本机完成，不发送到网络。快照接口要求已认证的 owner 会话，其他访问者会收到 403。

## 状态与限制

- 首个真实快照准备好之前分区显示“正在读取”；GPU 检测在后台进行，不阻塞 CPU、内存和磁盘首次显示。
- 网络或 GPU 子采样失败时会清除旧读数并显示“不可用” / “—”，下个采样周期自动重试。
- Windows 采样辅助进程启动超过 15 秒仍无输出，或首条数据后超过 6 秒没有新输出，会被判为卡住；插件会清除旧值并自动重启它。
- 正常时分区底部显示“实时 · 每 2 秒刷新”；快照过期或请求失败时顶部状态行改为“数据未更新，正在重试”，底部刷新提示隐藏。
- 顶部状态行在历史不足约 30 秒时显示“观察趋势中…”；有活动事件时显示“注意 N 项 / 风险 N 项”，否则显示“运行正常”或“部分指标不可用”。活动事件列表在状态行下方。
- HUD 默认只在活动提醒存在时显示；静音只隐藏 HUD 计数，不会改变面板顶部汇总或事件记录。桌面通知需在设置中单独启用（默认关闭）；HUD 点击打开右侧栏的系统监控标签。静音保存在浏览器本地存储，不写入 Host 事件域；在另一个已打开的窗口里不会立即同步。
- 磁盘写满 ETA 和内存趋势是线性外推，只在样本足够时出现，不是保证。样本不足显示“样本不足”，超过 7 天显示“7 天以上”，低拟合度会标注低置信度；内存趋势不叫“内存泄漏诊断”，也不默认触发告警。
- 若任何指标或扩展细项（每核占用、内存缓存 / 提交、磁盘读写 / 延迟 / 队列、GPU 温度 / 功耗、网卡明细）尚无读数，状态行会显示“部分指标不可用”，相应展开项也会显示“暂不可用”，不会宣称全部正常。系统刚启动时这些 Windows 扩展字段可能在首条快照后几秒内补齐。
- 全部提醒规则默认关闭。启用 CPU / 内存压力 / GPU 后，默认阈值为 85% / 85% / 90%，各持续 300 秒后触发；启用磁盘空间后，已用 ≥ 90% 立即触发。阈值与持续秒数可在设置中修改。达到阈值为注意，达到阈值 + 5 个百分点为风险。没有足够历史时不会为了凑告警而提前触发。
- 启用磁盘延迟 / 队列饱和后，默认阈值为读写最大平均延迟 `50 ms` 且队列 `2`；两者同时满足才会开始事件，队列降到阈值以下或延迟持续低于退出阈值会结束。只在 Windows 且对应性能计数器有读数时判断；浏览器和设置中会显示不可用状态，不会用磁盘使用率代替延迟。
- 启用进程持续占用后，默认阈值为 CPU 25% / 内存 20%，持续 300 秒；只在 Windows 的 Top 3 中判断，同一 `PID + 启动时间` 必须连续出现。进程离开 Top 3 或平均值低于退出阈值后会结束事件。`startedAt` 读取失败时只能用 PID 作为身份，可能无法识别极少数 PID 复用情况；不会结束进程。
- 电费预算默认关闭；开启后默认按自然月账期（起始日默认 1）计算，也可改为累计口径。账本持久化在 `session_system_monitor` 的 `budget` 表中，跨重启保留；达到 80% 为注意，100% 为风险，低于 75% 结束；电价或预算修改后当前预算事件按新值重算。重置统计会把本账期已记用量清零。
- 启用 GPU 提醒后，GPU 温度 ≥ 85°C 时提示，≥ 90°C 时为风险；功耗达到功耗上限的 95% 时提示，≥ 100% 时为风险。这两项由 GPU 开关一并控制；没有实时 NVIDIA 读数的显卡不会显示这些提示。
- 趋势范围可选 `60 秒 / 5 分钟 / 15 分钟 / 1 小时 / 6 小时 / 24 小时`。Host 原始采样保留约 16 分钟并约每 60 秒持久化，重启 DSH 后会恢复（最多回退 60 秒未落盘）；分钟级历史保留约 24 小时并持久化，`6 小时` / `24 小时` 分别用 5 分钟 / 1 小时汇总桶返回；已结束的事件记录保留约 7 天并持久化。Host 采样只实例化一份，页面轮询、历史和展开状态在同一 DSH 窗口内跨会话共享。展开状态、趋势数据和重置基线不写入 DSH profile 配置；电价、采样、阈值、进程、预算和显示设置写入插件配置。
- 每块磁盘 / 每块 GPU 分别绘制趋势；网络趋势线使用上传 + 下载合计速率，展开后可看到上传与下载各自的均值 / 峰值。
- Top 3 进程仅支持 Windows；CPU 百分比是单个进程占总逻辑核心容量的比例，不会把多核使用率相加成 100%。内存排行使用工作集（WorkingSet64），不是私有提交内存。
- CPU+GPU 能耗与整机功耗的边界见上方“关于整机功耗”；电费边界见“关于电费估算”。重置只建立新的能耗与电费基线，不写硬件计数器；能耗详情的“自上次重置”基线只保存在本次 DSH 进程内，电费预算账本则持久化到本地 `budget` 表并跨重启保留。设置通过 Schemastery `Config` 持久化；百分比阈值范围 1–100%，持续时间 30–900 秒，采样 1–60 秒，电价 0–100 元/kWh，电费预算 0–100000 元，磁盘延迟阈值 1–5000 ms，队列阈值 1–1000。日报和导出来自最近 7 天事件与最近 24 小时分钟样本，非自然日账单，也不包含磁盘硬件原始计数器之外的推断数据。
- 非 NVIDIA 显卡没有实时利用率，只显示名称。
- 网速是所有网卡（含虚拟网卡）的合计值，因此隧道或虚拟交换机流量可能被重复计入。
- 当前版本在 Windows 11、NVIDIA RTX 3070 Ti 上实际调用过 Host 采样器；Linux 网速解析有单元测试，其他平台未实机运行。
- 禁用或卸载插件会停止采样、移除路由，并移除会话面板中的系统监控分区。

## 数据接口

`GET /system-monitor/snapshot` 返回 JSON 快照，包含：

```json
{
  "ts": 0,
  "ready": true,
  "stale": false,
  "cpu": { "model": "", "cores": 16, "percent": 12.3, "perCore": [] },
  "memory": {
    "totalBytes": 0, "usedBytes": 0, "freeBytes": 0, "percent": 0,
    "availableBytes": 0, "cacheBytes": null, "committedBytes": null, "commitLimitBytes": null
  },
  "disks": [{
    "id": "C:", "readBps": null, "writeBps": null,
    "readLatencyMs": null, "writeLatencyMs": null, "queueLength": null
  }],
  "gpu": { "source": "nvidia-smi", "gpus": [{ "powerLimitW": null }], "error": false },
  "network": {
    "downBps": null, "upBps": null, "supported": true, "error": false,
    "defaultInterface": null, "interfaces": []
  },
  "processes": { "supported": true, "topCpu": [], "topMemory": [] },
  "energy": {
    "supported": false, "cpuSupported": false, "gpuSupported": false,
    "cpuSinceBootWh": null, "gpuSinceDriverWh": null, "combinedSinceBootWh": null,
    "sinceResetWh": null, "cpuPowerW": null,
    "gpuSupportedDevices": null, "gpuTotalDevices": null,
    "priceYuanPerKwh": 0.5, "monitorStartedAt": null,
    "observedMs": null, "cpuBootAt": null, "resetAt": null
  },
  "alerts": { "level": "normal", "activeCount": 0, "active": [] },
  "predictions": {
    "disk": {
      "C:": {
        "state": "forecast", "freeBytes": 0, "slopeBytesPerHour": 0,
        "etaMs": null, "beyondHorizon": false, "confidence": "high",
        "sampleCount": 11, "spanMs": 600000
      }
    },
    "memory": {
      "state": "rising", "currentPressure": 0, "thresholdPercent": 85,
      "slopePercentPerHour": 0, "etaMs": null, "confidence": "low",
      "sampleCount": 11, "spanMs": 600000
    }
  },
  "preferences": {
    "samplingIntervalSeconds": 2,
    "hud": { "topbar": true, "sidebar": true, "actions": false },
    "budget": { "enabled": false, "limitYuan": 10, "monthly": true, "startDay": 1 },
    "visible": {
      "cpu": true, "memory": true, "disks": true, "gpu": true,
      "network": true, "processes": true, "energy": true
    },
    "thresholds": {
      "cpu": 85, "memory": 85, "disk": 90, "gpu": 90,
      "gpuTemp": 85, "gpuPower": 95, "diskLatencyMs": 50, "diskQueue": 2
    }
  }
}
```

`disks[]` 还包含标签、容量与使用率；`gpu.gpus[]` 还包含名称、使用率、显存、温度与功耗；`network.interfaces[]` 每项为 `{ "name", "downBps", "upBps" }`。`readBps` / `writeBps`、`readLatencyMs` / `writeLatencyMs` / `queueLength`、`cacheBytes`、`committedBytes`、`commitLimitBytes` 与 `powerLimitW` 在不支持的平台上为 `null`。磁盘延迟单位毫秒，队列是当前队列长度。`processes.topCpu` / `processes.topMemory` 每项为 `{ "name", "pid", "cpuPercent", "memoryBytes", "startedAt" }`；`startedAt` 是进程启动时间（epoch 毫秒），Windows 读取失败时为 `null`。

`energy.cpuSinceBootWh` 是 CPU 封装自开机的累计耗电（Wh）；`gpuSinceDriverWh` 是 GPU 自驱动加载的累计耗电；`combinedSinceBootWh` 是可用来源的合计；`sinceResetWh` 仅在调用过重置后非空；`cpuPowerW` 是当前 CPU 封装功率；`gpuSupportedDevices` / `gpuTotalDevices` 表示多少块 GPU 提供了累计能量；`priceYuanPerKwh` 是当前生效电价（默认 `0.5`）；`monitorStartedAt` / `observedMs` 是本次 Host 监测开始时间和已经历的毫秒数；`cpuBootAt` 是根据系统 uptime 估算的开机时间；`resetAt` 是最近一次重置时间。它们都不代表整机功耗。电费由客户端按当前显示口径换算，不改变这些能量字段。

`budgetLedger` 是电费预算的本地账本：`mode`（`monthly` / `cumulative`）、`cycleStartAt`、`cycleEndAt`（自然月账期的下一账期起点）、`periodWh`（本账期已累计电量）、`updatedAt` 与 `resetAt`。账本只会写 `session_system_monitor` 的 `budget` 表，不读取系统账单，也不改变硬件计数器。

`alerts.active` 是当前活动事件；每个事件包含 `id`、`ruleId`（CPU / 内存 / 磁盘 / GPU / GPU 温度 / GPU 功耗 / 进程 CPU / 进程内存 / 电费预算 / 磁盘饱和）、`scope`、`severity`、`startedAt`、`lastSeenAt`、`endedAt`、`peak`、`lastValue`、`threshold` 和 `windowSeconds`，以及可选的 `evidence`。`evidence` 可能出现 `processName`、`processPid`、`processCpuPercent`、`processMemoryBytes`（CPU / 内存 / 进程事件）、`freeBytes`、`totalBytes`（磁盘事件）、`readLatencyMs`、`writeLatencyMs`、`queueLength`（`diskSaturation`）或 `gpuName`（GPU 相关事件）。

`predictions.disk` 按盘符返回 `state`（`collecting` / `stable` / `forecast`）、`freeBytes`、`slopeBytesPerHour`、`etaMs`、`beyondHorizon`、`confidence`（`high` / `medium` / `low`）、`sampleCount` 和 `spanMs`。`predictions.memory` 返回 `state`（`collecting` / `stable` / `rising` / `falling`）、`currentPressure`、`thresholdPercent`、`slopePercentPerHour`、`etaMs`、`confidence`、`sampleCount` 和 `spanMs`。预测由最近 1 小时分钟样本算出；样本不足时为 `collecting` 且 `etaMs` 为 `null`。

`preferences` 是当前生效的采样、显示、HUD、预算和阈值配置。`hud.topbar` / `hud.sidebar` / `hud.actions` 分别对应 Config 的 `hudTopbarEnabled` / `hudSidebarEnabled` / `hudActionsEnabled`；`budget.enabled` / `budget.limitYuan` / `budget.monthly` / `budget.startDay` 对应 `electricityBudgetEnabled` / `electricityBudgetYuan` / `electricityBudgetMonthly` / `electricityBudgetStartDay`；`thresholds.diskLatencyMs` / `thresholds.diskQueue` 对应 `diskLatencyThresholdMs` / `diskQueueThreshold`。进程阈值通过配置表单保存，并驱动 Host 的 `processCpu` / `processMemory` / `diskSaturation` 事件。

`GET /system-monitor/history?window=60s|5m|15m|1h|6h|24h`（owner 认证）返回：

```json
{
  "now": 0,
  "window": "15m",
  "samples": [
    {
      "t": 0, "cpu": 0, "memory": 0, "memoryPressure": 0,
      "gpus": [0], "gpuMax": 0, "gpuTemperatureC": 0, "gpuPowerPercent": 0,
      "down": 0, "up": 0, "networkTotal": 0,
      "disks": { "C:": 0 }, "diskFreeBytes": { "C:": 0 },
      "cpuPowerW": 0, "gpuPowerW": 0, "totalPowerW": 0, "energyWh": 0
    }
  ],
  "events": []
}
```

`samples` 为按时间升序的紧凑历史。`60s` / `5m` / `15m` 返回 Host 原始采样；`1h` 返回分钟级样本；`6h` 返回 5 分钟汇总桶，`24h` 返回 1 小时汇总桶（均为平均值，`energyWh` 取桶末值）。`events` 返回最近的事件（包含活动与已结束；默认最多 100 条）。无效的 `window` 返回 `400` 和 `invalid-window`。

`GET /system-monitor/report`（owner 认证，GET）返回最近 24 小时滚动日报和保留的全部事件（最多 5000 条，供 CSV / JSON 导出）：

- `generatedAt`、`windowSeconds`（86400）、`sampleCount`、`firstSampleAt`、`lastSampleAt`
- `eventSummary`：`total`、`warning`、`critical`、`active`、`byRule`、`durationMs`、`firstAt`、`lastAt`（告警累计时长与时段）
- `peaks`：`cpu`、`memoryPressure`、`gpuMax`、`gpuTemperatureC`、`gpuPowerPercent`、`networkTotal`、`disks`，每项为 `{ "value", "t" }` 或 `null`
- `events[]`：事件对象，与历史接口结构相同

日报按滚动 24 小时窗口统计，不是自然日账单；`peaks` 来自分钟级样本，`events` 包含最近 7 天的已结束与活动事件。接口失败返回 `500` 和 `report-failed`。

`POST /system-monitor/reset` 与快照接口一样要求 owner 认证，并需要 `x-dsh-system-monitor: reset` 请求头；成功后返回 `{ "ok": true, "resetAt": 123 }`。它清空 Host 的原始与分钟趋势、结束当前活动事件、清空进程持续跟踪窗口并把 CPU+GPU 合计能耗基线设为当前读数；已结束事件记录保留。客户端收到成功后还会清除本窗口的稍后提醒和日报缓存。

## 开发与测试

先安装运行时依赖（`@deepseek-ai/schemastery` 用于 `Config` 设置 Schema，`zod` 用于历史 / 事件记录的持久化校验）；在 Node.js 24 上验证过：

```sh
npm install
node --test test/monitor.test.mjs
```

## 提交到 DSH.SO 插件市场（维护者）

1. 将本目录推送到公开 GitHub 仓库 `Ruffianjiang/dsh-session-system-monitor`，并给仓库添加 `dsh-plugin` 话题。
2. 在 <https://www.dsh.so/zh/submit/> 粘贴仓库地址或 npm 包名 `dsh-session-system-monitor`，完成检查后提交。
3. npm 发布（可选）：`npm publish --registry=https://registry.npmjs.org`。包名 `dsh-session-system-monitor` 已在 `package.json`、`README.md`、`cordis.patch.yml` 与 `client.js` 中统一。

仓库已包含公开包名、`LicenseRef-MITNC-1.0` SPDX 标识、`dsh` 清单与 `engines.dsh`、README 安装说明和 `dsh-plugin` 关键词。

## License

[MITNC-1.0](LICENSE) © 2026 Ruffianjiang

这是 [MIT + NO CLAUDE License（MITNC-1.0）](https://github.com/the-shop/mitnc)：对除 Anthropic, PBC 及其关联方之外的所有人提供 MIT 风格的宽松许可；Anthropic / Claude 不获得任何访问或使用权。它是 source-available 许可，不是 OSI 开源许可。第三方组件仍遵循各自的许可。许可变更前已分发的版本仍适用当时的许可。

[English README](README.en.md) · [安全策略](SECURITY.md) · [English security policy](SECURITY.en.md) · [性能与合规门禁](PERFORMANCE.md) · [高风险能力评估](RISK-ASSESSMENT.md)
