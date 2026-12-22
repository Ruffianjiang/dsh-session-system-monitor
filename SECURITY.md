# Security

[English](SECURITY.en.md) | **中文**

## 关于安全扫描中的 child_process 警告

DSH.SO 的静态扫描器可能报告一条 Warning：

> `lib/monitor.js` 使用 child_process 子进程模块（Node.js）

这是预期结果，不是数据外传或任意命令执行漏洞。该插件只在 Windows 上通过 Node 的 `child_process` 读取本地系统指标。

### 实际执行的命令

- **Windows 性能采样**：`lib/monitor.js` 开头的 `WINDOWS_NETWORK_SCRIPT` 是固定脚本，调用 `Get-NetAdapterStatistics` 读取每块网卡的累计收发字节，调用 `Get-NetRoute` 读取默认接口，并通过 .NET `PerformanceCounter` 读取 `Memory` 的可用 / 缓存 / 提交指标、`LogicalDisk` 的每盘读写速度、读写平均延迟和当前队列长度、`Energy Meter` 的 CPU 封装能量 / 功率；它还用 .NET `Process.GetProcesses()` 读取进程名、PID、CPU 时间差值、工作集和 `StartTime`，生成 Top 3 进程。它通过 `spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })` 启动。`encoded` 只是这个固定脚本的 UTF-16LE/base64 编码形式，脚本原文就在同一文件中。
- **GPU 累计能量**：同一固定 PowerShell 脚本用内嵌的固定 C# 代码（`Add-Type`）P/Invoke 本机 `nvml.dll` 的 `nvmlDeviceGetTotalEnergyConsumption`（只读），把各 GPU 自驱动加载以来的累计能量相加；不加载外部源码，不写系统。
- **GPU 瞬时读数**：`execFile('nvidia-smi', ['--query-gpu=...', '--format=csv,noheader,nounits'])` 读取使用率、显存、温度、功耗与功耗上限。
- **磁盘与显卡名称**：使用参数固定的 PowerShell/CIM 查询；没有 `nvidia-smi` 时用固定查询检测显卡名称。

### 边界与防护

- 不接收任意浏览器参数，不拼接外部输入，不启用 shell；重置接口只接受固定的 `x-dsh-system-monitor: reset` 意图头。快照接口可选读取 `x-dsh-system-monitor-ui: active|idle`，它只用于降低空闲采样频率，不参与权限判断或命令构造。
- 运行时依赖只有 `@deepseek-ai/schemastery`（配置 Schema）和 `zod`（本地历史 / 事件记录校验）；不使用远程脚本。
- 所有采样只在本机进行；插件本身不向外发送数据。
- 只有四个 HTTP 接口：`GET /system-monitor/snapshot`、`GET /system-monitor/history`、`GET /system-monitor/report` 与 `POST /system-monitor/reset`；都要求已认证的 owner 会话，非 owner 返回 403。重置接口还需要固定的 `x-dsh-system-monitor: reset` 请求头，它只修改插件自己的累计基线、历史与活动事件，不写硬件计数器、不执行命令。日报接口只读本地事件和分钟样本，返回最多 5000 条本人可见的事件，供界面本地导出。
- 阈值事件、分钟级紧凑样本（最多约 24 小时）、最近约 15 分钟的原始采样环和电费账本写入 DSH 自己的本地存储域 `session_system_monitor`（通过 `ctx.storageDomain`）。样本保存时间、百分比、字节速率、延迟 / 队列、功耗、能量等数值；事件还会保存证据：相关进程的名称 / PID / CPU / 内存、磁盘可用 / 总容量、磁盘读写延迟 / 队列或 GPU 名称。预算账本只保存周期模式 / 起止时间、周期累计电量、上次计数器值及更新时间。原始环约每 60 秒写入一次。不保存路径、命令行参数或窗口标题，也不发送到网络。
- 进程持续占用、电费预算和磁盘延迟 / 队列饱和都是基于同一批本地快照计算并写入同一个事件域的提醒规则：进程规则按 PID + 启动时间跟踪 Top 3，预算规则按当前电价和累计电量计算，磁盘饱和规则只读 Windows `LogicalDisk` 延迟和队列。它们不会关闭、暂停或修改任何进程，也不修改电价、预算、磁盘队列或硬件计数器。
- HUD、稍后提醒和右侧监控标签只读取同一份 owner-only 快照。稍后提醒保存在当前 origin 的浏览器 `localStorage`（`dsh.systemMonitor.snoozes.v1`），不写入 Host 存储；HUD 关闭状态和阈值来自 DSH 插件设置。HUD 点击仅注册并打开本地右侧栏标签，不打开外部 URL。
- 桌面通知默认关闭；启用并授予权限后，警报文本（可能包含磁盘盘符、GPU 名称或进程名称等事件证据对应的名称）会交给浏览器 / 操作系统通知中心显示。插件不借此发起网络请求，也不额外持久化通知内容；同一页面会话内按事件和严重级别去重。
- 写满预测和内存趋势是 Host 从分钟样本做的本地线性外推，不会上传或改动系统状态；样本不足时不产生预测。
- 日报和 CSV / JSON / 文本导出由客户端按需生成并只通过浏览器下载到本机；不会静默上传到插件或第三方。CSV 中的事件消息使用界面语言，原始时间、阈值、峰值与证据另存为字段。
- Windows 采样辅助进程在插件停用时结束；启动超过 15 秒仍无输出，或首条数据后超过 `max(6 秒, 3 × 采样间隔 + 1 秒)` 没有新输出，会被看门狗终止并自动重启。GPU/网速子采样失败时会清空旧值并显示不可用。

### 如何核对

- [`lib/monitor.js`](lib/monitor.js)：Windows 采样脚本在文件开头，子进程调用在 `startWindowsNetwork` 中，`nvidia-smi` 与 PowerShell 的 `execFile` 调用也在该文件内。
- [`index.js`](index.js)：owner 鉴权、快照 / 历史 / 日报路由与带意图头的重置路由。
- [`lib/history.js`](lib/history.js)：紧凑历史样本、滚动窗口阈值判断、事件状态与本地存储 Schema。
- [`lib/forecast.js`](lib/forecast.js)：基于分钟历史的磁盘 / 内存趋势分析。
- [`lib/process.js`](lib/process.js)：Top 3 进程的 PID + 启动时间持续占用跟踪。
- [`lib/budget.js`](lib/budget.js)：累计电费预算条件。
- [`lib/report.js`](lib/report.js)：最近 24 小时日报统计与峰值汇总。
- [`test/monitor.test.mjs`](test/monitor.test.mjs)：覆盖路由鉴权、实时采样与清理。

如果发现安全问题，请先通过 GitHub 仓库的私有渠道联系维护者；不要在公开 Issue 中粘贴凭据或敏感细节。
