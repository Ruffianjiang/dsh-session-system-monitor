# Security

## 关于安全扫描中的 child_process 警告

DSH.SO 的静态扫描器可能报告一条 Warning：

> `lib/monitor.js` 使用 child_process 子进程模块（Node.js）

这是预期结果，不是数据外传或任意命令执行漏洞。该插件只在 Windows 上通过 Node 的 `child_process` 读取本地系统指标。

### 实际执行的命令

- **Windows 性能采样**：`lib/monitor.js` 开头的 `WINDOWS_NETWORK_SCRIPT` 是固定脚本，调用 `Get-NetAdapterStatistics` 读取每块网卡的累计收发字节，调用 `Get-NetRoute` 读取默认接口，并通过 .NET `PerformanceCounter` 读取 `Memory` 的可用 / 缓存 / 提交指标和 `LogicalDisk` 的每盘读写速度。它通过 `spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })` 启动。`encoded` 只是这个固定脚本的 UTF-16LE/base64 编码形式，脚本原文就在同一文件中。
- **GPU**：`execFile('nvidia-smi', ['--query-gpu=...', '--format=csv,noheader,nounits'])` 读取使用率、显存、温度、功耗与功耗上限。
- **磁盘与显卡名称**：使用参数固定的 PowerShell/CIM 查询；没有 `nvidia-smi` 时用固定查询检测显卡名称。

### 边界与防护

- 不接收浏览器请求参数，不拼接外部输入，不启用 shell。
- 没有第三方依赖；不使用远程脚本。
- 所有采样只在本机进行；插件本身不向外发送数据。
- 唯一的 HTTP 接口是 `GET /system-monitor/snapshot`，要求已认证的 owner 会话，非 owner 返回 403。
- Windows 采样辅助进程在插件停用时结束；启动超过 15 秒仍无输出，或首条数据后超过 6 秒没有新输出，会被看门狗终止并自动重启。GPU/网速子采样失败时会清空旧值并显示不可用。

### 如何核对

- [`lib/monitor.js`](lib/monitor.js)：Windows 采样脚本在文件开头，子进程调用在 `startWindowsNetwork` 中，`nvidia-smi` 与 PowerShell 的 `execFile` 调用也在该文件内。
- [`index.js`](index.js)：owner 鉴权与只读快照路由。
- [`test/monitor.test.mjs`](test/monitor.test.mjs)：覆盖路由鉴权、实时采样与清理。

如果发现安全问题，请先通过 GitHub 仓库的私有渠道联系维护者；不要在公开 Issue 中粘贴凭据或敏感细节。
