# Security

[中文](SECURITY.md) | **English**

## About the child_process warning in security scans

The DSH.SO static scanner may report a warning:

> `lib/monitor.js` uses the child_process module (Node.js)

This is expected and is not data exfiltration or an arbitrary-command execution vulnerability. The plugin uses `child_process` only on Windows to read local system metrics.

### Commands actually executed

- **Windows performance sampling**: `WINDOWS_NETWORK_SCRIPT` at the top of `lib/monitor.js` is a fixed script. It calls `Get-NetAdapterStatistics` for cumulative per-adapter byte counters and `Get-NetRoute` for the default interface; reads Memory available / cache / commit metrics, LogicalDisk per-disk read/write throughput, average read/write latency and current queue length, and Energy Meter CPU package energy / power through .NET `PerformanceCounter`; and reads process name, PID, CPU-time delta, working set and `StartTime` with .NET `Process.GetProcesses()` to produce the Top 3. It is started with `spawn('powershell.exe', ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })`. `encoded` is only the UTF-16LE/base64 form of this fixed script; the source is in the same file.
- **GPU cumulative energy**: the same fixed PowerShell script embeds fixed C# code (`Add-Type`) that P/Invokes the local `nvml.dll` function `nvmlDeviceGetTotalEnergyConsumption` (read-only) and sums each GPU's energy since driver load. It loads no external source and does not write to the system.
- **GPU live readings**: `execFile('nvidia-smi', ['--query-gpu=...', '--format=csv,noheader,nounits'])` reads usage, VRAM, temperature, power and power limit.
- **Disk and GPU names**: fixed-argument PowerShell/CIM queries; without `nvidia-smi`, a fixed query detects GPU names.

### Boundaries and protections

- Arbitrary browser parameters are not accepted, external inputs are not concatenated, and no shell is enabled. The reset endpoint accepts only the fixed `x-dsh-system-monitor: reset` intent header. The snapshot endpoint optionally reads `x-dsh-system-monitor-ui: active|idle`; it is used only to slow idle sampling and never for authorization or command construction.
- Runtime dependencies are only `@deepseek-ai/schemastery` (config schema) and `zod` (local history / event validation). The plugin does not use remote scripts.
- All sampling is local. The plugin itself sends no data out.
- There are four HTTP endpoints: `GET /system-monitor/snapshot`, `GET /system-monitor/history`, `GET /system-monitor/report` and `POST /system-monitor/reset`. All require an authenticated owner session; non-owners get 403. Reset also needs the fixed `x-dsh-system-monitor: reset` header and only modifies this plugin's own baselines, history and active events; it does not write hardware counters or execute commands. The report endpoint reads only local events and minute samples and returns up to 5,000 owner-visible events for local browser export.
- Threshold events, compact minute samples (about 24 hours max), the recent ~15-minute raw sample ring and the electricity ledger are written to DSH's local storage domain `session_system_monitor` through `ctx.storageDomain`. Stored values include time, percentages, byte rates, latency / queue, power and energy. Events also store evidence: related process name / PID / CPU / memory, disk free / total, disk read/write latency / queue, or GPU name. The budget ledger stores only the cycle mode / boundaries, accumulated cycle energy, last counter value and update time. The raw ring is written about every 60 seconds. Paths, command-line arguments and window titles are not stored, and nothing is sent over the network.
- Sustained process use, the electricity budget and disk latency / queue saturation are local alert rules computed from the same snapshots and written to the same event domain: process rules track the Top 3 by PID + start time, the budget rule uses the current electricity price and cumulative energy, and the disk saturation rule reads only Windows LogicalDisk latency and queue counters. They never stop, pause or modify a process, and never change electricity prices, budgets, disk queues or hardware counters.
- HUD, snoozing and the right-side monitor tab read the same owner-only snapshot. Snooze deadlines are stored in this origin's browser `localStorage` (`dsh.systemMonitor.snoozes.v1`), not in Host storage; HUD switches and thresholds come from DSH plugin settings. Clicking HUD only registers and opens a local right-sidebar tab and never opens an external URL.
- Desktop notifications are off by default. After the user enables them and grants permission, alert text (which may include disk letters, GPU names, or process names associated with the event evidence) is handed to the browser / operating-system notification center. The plugin makes no network request for this and does not persist notification content separately; within a page session it deduplicates by event and severity.
- Disk-fill ETA and memory trend are Host-side linear extrapolations from minute samples. They are not uploaded and do not change system state; insufficient samples produce no prediction.
- Daily reports and CSV / JSON / text exports are generated on demand by the client and only downloaded to the local machine through the browser. They are not silently uploaded to the plugin or a third party. CSV event messages use the UI language; raw times, thresholds, peaks and evidence remain as separate fields.
- The Windows sampling helper exits when the plugin is disabled. If it produces no output for 15 seconds, or no new output for `max(6 seconds, 3 × sampling interval + 1 second)` after the first data, a watchdog terminates and restarts it. Failed GPU/network subsampling clears old values and shows them as unavailable.

### How to verify

- [`lib/monitor.js`](lib/monitor.js): the Windows sampling script is at the top of the file; child-process calls are in `startWindowsNetwork`, with the `nvidia-smi` and PowerShell `execFile` calls in the same file.
- [`index.js`](index.js): owner authentication, snapshot / history / report routes, and the intent-header-protected reset route.
- [`lib/history.js`](lib/history.js): compact history samples, rolling-window thresholds, event state and persistent storage schemas.
- [`lib/forecast.js`](lib/forecast.js): disk / memory trend analysis from minute history.
- [`lib/process.js`](lib/process.js): sustained Top 3 process tracking by PID + start time.
- [`lib/budget.js`](lib/budget.js): cumulative electricity-budget condition.
- [`lib/report.js`](lib/report.js): rolling 24-hour daily-report statistics and peaks.
- [`test/monitor.test.mjs`](test/monitor.test.mjs): route auth, live sampling and cleanup coverage.

For a security report, contact the maintainer privately through the GitHub repository's private channel first; do not paste credentials or sensitive details in a public issue.
