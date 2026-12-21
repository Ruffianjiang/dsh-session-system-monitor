# dsh-session-system-monitor

为 DeepSeek Harness 的右侧会话面板增加一个 **系统监控** 分区。它和“环境”“子智能体”“后台任务”（Environment / Subagents / Background jobs）在同一个面板里，默认排在“环境”之后。

A System monitor section for the DeepSeek Harness Session panel, showing live CPU, memory, fixed disks, GPU, network speed, top processes, combined CPU+GPU energy, and an estimated electricity cost (not whole-machine power).

## 功能

- CPU 使用率、处理器型号、逻辑核心数与每核占用迷你柱状图
- Windows 上的 CPU / 内存占用 Top 3 进程（内存按工作集统计）
- 内存使用率、已用 / 总容量，以及 Windows 上的可用、缓存和提交量
- 每个固定盘的盘符、卷标、使用率、已用 / 总容量、剩余空间，以及 Windows 上的读写速度
- 每块 GPU 的使用率、名称、显存占比、显存、温度、功耗与功耗上限；高温或接近功耗上限时提示
- 实时下载 / 上传速度，标明所有网络接口合计，并显示默认接口与各接口速率（Windows / Linux）
- CPU 封装 + NVIDIA GPU 累计耗电合计（Windows RAPL / NVML）；**不是整机功耗**（见下文）
- 按累计耗电估算电费：`电费 =（耗电 Wh ÷ 1000）× 电价`；可在 **设置 → 系统监控** 中修改电价，默认 **0.50 元/kWh**
- 每 2 秒自动刷新，带加载、不可用与数据过期提示
- CPU / 内存 / 磁盘 / GPU / 网络每项带最近 60 秒的趋势 sparkline；展开后显示趋势平均值和峰值
- 能耗展开后有 4 条 60 秒趋势：累计耗电、CPU+GPU 总功耗、CPU 实时功耗、GPU 实时功耗；都带平均值和峰值
- 顶部状态结论：运行正常、观察趋势中，或持续高负载 / 磁盘空间不足提醒
- 默认紧凑显示，点击任意指标行展开使用率条、详细数据和趋势统计
- 展开的行头使用高亮背景、左侧强调条和分隔线，详情面板作为独立表面呈现；同时展开多项时也能看清各行头属于哪一块
- 同一 DSH 窗口内跨会话共享：轮询、趋势历史与展开状态只维护一份，切换会话不会重新开始
- 底部（与实时刷新提示同一行）“重置统计”：清空趋势与持续判断历史，并重置 CPU+GPU 能耗基线和“自上次重置”累计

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
4. 每个指标默认只显示一行（标签、当前值、60 秒趋势和展开箭头）；点这一行可展开 / 收起详情。
5. 可以点击分区标题行折叠或展开整个分区；分区也支持拖拽调整顺序。
6. 如需修改电价，打开 DSH 的 **设置 → 系统监控**，填写 `电价（元 / kWh）` 后点击 **保存电价**。默认值为 `0.50`；保存后约 2 秒内，监控面板会使用新电价。

系统监控的入口仍由每个会话的会话面板承载（DSH 的 `conversation.session.panel.section` 槽位是 session 作用域）。但在同一 DSH 窗口内，后台轮询、趋势历史和展开状态是共享的：切换会话不会重新累计；刷新页面或重启 DSH 才会重新开始。

展开 CPU 可看到每核占用与 CPU 占用前 3 的进程；展开内存可看到内存占用前 3 的进程。底部与“实时 · 每 2 秒刷新”同一行的 **重置统计** 会清空趋势历史并把 CPU+GPU 合计能耗设为新的“自上次重置”基线；窗口内所有会话立即共享这个重置。

能耗行会同时显示当前累计耗电和估算电费（例如 `7.55 kWh · ¥3.77`）。重置后，主值使用“自上次重置”的累计；展开能耗行可看到当前电价、自开机电费、自上次重置电费与趋势。

## 关于电费估算

- 计算公式：`估算电费（元）= 累计耗电（Wh）÷ 1000 × 电价（元/kWh）`
- 默认电价为 **0.50 元/kWh**，保存在 DSH 的插件设置中；通过 **设置 → 系统监控** 修改，重启后仍然生效。
- 电费只按插件已经测到的 **CPU 封装 + NVIDIA GPU** 累计耗电计算，不含未测量的整机其他器件；因此它是已测部分的估算，不是墙插功耗，也不是电费账单的实际费用。
- 未重置时显示自开机电费（CPU 自开机、GPU 自驱动加载）；重置后主值改为“自上次重置”的电费，详情中同时保留两个口径的估算。

## 关于整机功耗

Windows 不提供墙插 / 电源（PSU）整机功耗的公共传感器接口；本插件**不能**读取完整整机功耗，也不会用 CPU + GPU 拼出一个假的“整机”数字。

插件显示的是两个实测来源的合计：

- **CPU 封装**：Windows Energy Meter 的 RAPL 能量计数器（`RAPL_Package*_PKG`），自开机累计；当前 CPU 封装功率来自同组 `Power` 计数器
- **GPU**：NVIDIA NVML 的 `nvmlDeviceGetTotalEnergyConsumption`，自驱动加载以来的累计能量（需要 Volta 或更新的受支持显卡）；多块显卡求和
- **合计**：CPU 封装 + GPU；两者都有时相加，只有一种时只能显示该来源。CPU 基准是自开机，GPU 基准是自驱动加载，两者通常都接近本次启动以来
- 不含内存、主板、硬盘、风扇、电源转换损耗等；不是整机墙插功耗
- 部分 NVIDIA GPU 不提供累计能量计数器，或 Windows 不暴露 RAPL 时，对应来源显示不可用
- 需要准确的整机累计耗电时，请使用外接智能插座或支持的主板 / PSU 传感器

“重置统计”不会清零硬件计数器：它建立新的基线，让“自上次重置”的能耗与电费从 0 开始，同时保留 CPU 自开机与 GPU 自驱动加载的累计值及对应的自开机电费。重置基线只保存在本次 DSH 进程内，重启 DSH 后会失去这个基线；趋势与展开状态仍会随页面刷新清空。电价与重置基线不同，它保存在 profile 配置中，重启后仍然生效。

### English quick start

Open a session, click the Session panel button in the conversation header, and find the **System monitor** section. Open **Settings → System monitor** to change the electricity price; the default is **0.50 CNY/kWh**. To install after publishing, search for `dsh-session-system-monitor` under **Plugins → Discover**, or run `dsh plugin add dsh-session-system-monitor`.

## 数据来源

- Host 每 1.5 秒在本机采样一次；界面每 2 秒读取最新快照。
- CPU 与内存来自 `node:os`；磁盘容量来自 Node 的 `statfs`。每核使用率由 `os.cpus()` 的逐核 tick 差值计算。
- Windows 上通过 `nvidia-smi` 读取 GPU 的使用率、显存、温度、功耗与功耗上限；没有 `nvidia-smi` 时只显示通过 WMI 检测到的显卡名称。
- Windows 的内存缓存 / 提交量与每盘读写速度来自固定的 .NET 性能计数器（`Memory`、`LogicalDisk`）；其他平台不显示这些字段。
- Windows 网速来自 `Get-NetAdapterStatistics` 的每网卡累计收发字节；默认接口通过 `Get-NetRoute` 的 IPv4 默认路由确定。Linux 读取 `/proc/net/dev` 与 `/proc/net/route`。其他平台暂无网络速率数据。
- CPU / 内存 Top 3 进程仅在 Windows 上采样：使用 .NET `Process.GetProcesses()`，按约 2 秒间隔比较 `TotalProcessorTime` 与 `WorkingSet64`。CPU 百分比按全部逻辑核心容量计算，与任务管理器口径近似；已排除 Idle 与采样辅助进程自身。
- CPU 封装能耗来自 Windows `Energy Meter` 性能计数器中实例名以 `PKG` 结尾的 RAPL 通道（`Energy` 原始单位为 picowatt-hour，`Power` 单位为 milliwatt）；没有该计数器时显示不可用。
- GPU 累计能量在同一个 Windows 采样辅助进程中通过 `nvml.dll` 的 `nvmlDeviceGetTotalEnergyConsumption` 读取，单位 millijoule（mJ），换算为 Wh 后与 CPU 封装相加；`nvidia-smi` 只提供瞬时功耗，不能替代这个累计计数器。
- 电价来自 Host 插件的 Schemastery `Config`（`electricityPriceYuanPerKwh`，volatile 字段，默认 `0.5`，范围 `0..100` 元/kWh）；通过 DSH 设置表单保存到 profile 配置。快照中的 `energy.priceYuanPerKwh` 来自该配置，客户端只做 `Wh / 1000 × price` 的电费换算。
- 磁盘列表在 Windows 上仅包含固定盘（`DriveType=3`）；其他平台显示 `/`。
- 所有采样都在本机完成，不发送到网络。快照接口要求已认证的 owner 会话，其他访问者会收到 403。

## 状态与限制

- 首个真实快照准备好之前分区显示“正在读取”；GPU 检测在后台进行，不阻塞 CPU、内存和磁盘首次显示。
- 网络或 GPU 子采样失败时会清除旧读数并显示“不可用” / “—”，下个采样周期自动重试。
- Windows 采样辅助进程启动超过 15 秒仍无输出，或首条数据后超过 6 秒没有新输出，会被判为卡住；插件会清除旧值并自动重启它。
- 正常时分区底部显示“实时 · 每 2 秒刷新”；快照过期或请求失败时顶部状态行改为“数据未更新，正在重试”，底部刷新提示隐藏。
- 顶部状态行在刚打开面板、趋势不足约 30 秒时显示“观察趋势中…”；之后没有持续异常时显示“运行正常”。
- 若任何指标或扩展细项（每核占用、内存缓存 / 提交、磁盘读写、GPU 温度 / 功耗、网卡明细）尚无读数，状态行会显示“部分指标不可用”，相应展开项也会显示“暂不可用”，不会宣称全部正常。系统刚启动时这些 Windows 扩展字段可能在首条快照后几秒内补齐。
- 持续高负载阈值目前固定：CPU ≥ 85%、内存 ≥ 90%、GPU ≥ 90% 连续约 30 秒；磁盘已用 ≥ 90% 会立即提示。达到阈值的指标显示为警告色，达到阈值 + 5 个百分点时显示为错误色。
- GPU 温度 ≥ 85°C 时提示，≥ 90°C 时为错误色；功耗达到功耗上限的 95% 时提示，≥ 100% 时为错误色。没有实时 NVIDIA 读数的显卡不会显示这些提示。
- 趋势图取最近约 60 秒；用于判断持续告警时长的历史最多保留约 10 分钟。Host 采样只实例化一份，页面轮询、历史和展开状态在同一 DSH 窗口内跨会话共享；刷新页面或重启 DSH 后会重新开始。趋势、展开状态与重置基线不会写入磁盘；电价则通过 DSH 设置保存，详见“关于电费估算”。
- 每块磁盘 / 每块 GPU 分别绘制趋势；网络趋势线使用下载 + 上传合计速率，展开后可看到下载与上传各自的均值 / 峰值。
- Top 3 进程仅支持 Windows；CPU 百分比是单个进程占总逻辑核心容量的比例，不会把多核使用率相加成 100%。内存排行使用工作集（WorkingSet64），不是私有提交内存。
- CPU+GPU 能耗与整机功耗的边界见上方“关于整机功耗”；电费边界见“关于电费估算”。重置只建立新的能耗与电费基线，不写硬件计数器；重置后的基线不会持久化到磁盘。电价由设置 Schemastery `Config` 持久化，支持范围 `0..100` 元/kWh。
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
  "disks": [{ "id": "C:", "readBps": null, "writeBps": null }],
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
    "priceYuanPerKwh": 0.5, "resetAt": null
  }
}
```

`disks[]` 还包含标签、容量与使用率；`gpu.gpus[]` 还包含名称、使用率、显存、温度与功耗；`network.interfaces[]` 每项为 `{ "name", "downBps", "upBps" }`。`readBps` / `writeBps`、`cacheBytes`、`committedBytes`、`commitLimitBytes` 与 `powerLimitW` 在不支持的平台上为 `null`。`processes.topCpu` / `processes.topMemory` 每项为 `{ "name", "pid", "cpuPercent", "memoryBytes" }`。

`energy.cpuSinceBootWh` 是 CPU 封装自开机的累计耗电（Wh）；`gpuSinceDriverWh` 是 GPU 自驱动加载的累计耗电；`combinedSinceBootWh` 是可用来源的合计；`sinceResetWh` 仅在调用过重置后非空；`cpuPowerW` 是当前 CPU 封装功率；`gpuSupportedDevices` / `gpuTotalDevices` 表示多少块 GPU 提供了累计能量；`priceYuanPerKwh` 是当前生效电价（默认 `0.5`）；`resetAt` 是最近一次重置时间。它们都不代表整机功耗。电费由客户端按当前显示口径换算，不改变这些能量字段。

`POST /system-monitor/reset` 与快照接口一样要求 owner 认证，并需要 `x-dsh-system-monitor: reset` 请求头；成功后返回 `{ "ok": true, "resetAt": 123 }`。它把 Host 的 CPU+GPU 合计能耗基线设为当前读数；客户端收到成功响应后会清空趋势历史。

## 开发与测试

先安装唯一的运行时依赖（`@deepseek-ai/schemastery`，用于 `Config` 设置 Schema）；在 Node.js 24 上验证过：

```sh
npm install
node --test test/monitor.test.mjs
```

## 提交到 DSH.SO 插件市场（维护者）

1. 将本目录推送到公开 GitHub 仓库 `Ruffianjiang/dsh-session-system-monitor`，并给仓库添加 `dsh-plugin` 话题。
2. 在 <https://www.dsh.so/zh/submit/> 粘贴仓库地址或 npm 包名 `dsh-session-system-monitor`，完成检查后提交。
3. npm 发布（可选）：`npm publish --registry=https://registry.npmjs.org`。包名 `dsh-session-system-monitor` 已在 `package.json`、`README.md`、`cordis.patch.yml` 与 `client.js` 中统一。

仓库已包含公开包名、SPDX 许可证、`dsh` 清单与 `engines.dsh`、README 安装说明和 `dsh-plugin` 关键词。

## License

[MIT](LICENSE) © 2026 Ruffianjiang
