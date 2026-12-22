# Performance and compliance gates / 性能与合规门禁

The v1.9 development cycle treats resource use and compliance as release gates, not optional polish. New features must stay within these budgets, be opt-in where they consume noticeable resources or OS permissions, and be measurable before merge.

v1.9 将资源占用和合规作为发布门禁，不是可选的后续优化。新功能必须先测量，不能突破以下预算；会额外占用资源或需要系统权限的功能必须显式启用。

## Budgets / 预算

Reference baseline and first optimization measurements (Windows 11, 16 logical cores, 64 GB RAM, default 2s sampling):

| Item / 项目 | Before / 优化前 | After first pass / 第一轮优化 | Gate / 门禁 |
| --- | ---: | ---: | ---: |
| Monitor PowerShell helper CPU | ~8.5% of one core average; ~10.9% sample | ~4.4–5.2% of one core after warm-up | ≤6% of one logical core, 60s average |
| Helper working set | ~165–172 MB | ~168 MB steady; roughly 187–250 MB during startup warm-up | ≤190 MB steady after 60s, no upward trend |
| Raw ring write | ~163 KB every 30s (~20 MB/hour) | ~158 KB every 60s (~9.5 MB/hour) | ≤12 MB/hour in default state |
| UI polling | 2s visible / 2s hidden | 2s focused / 30s hidden or unfocused, immediate refresh on return | inactive poll ≤30s |
| Host sampling while UI inactive and all rules off | every 2s | every 30s after ~10s grace; wakes immediately on UI return | ≥30s when fully idle |
| Top-process enumeration | ~2s | ~4s default (2× sampling interval) | never faster than 2s unless explicitly requested |

These are engineering budgets for this reference machine, not a promise across every PC. Re-measure after any helper, sampling, storage, or UI polling change. If a feature exceeds a gate, optimize it before shipping or make it an explicitly opt-in mode.

`node --test test/monitor.test.mjs` and the live Windows monitor test cover functional behavior. The performance gate can be recorded with `pwsh -NoProfile -File scripts/measure-v19-performance.ps1` (default: 60s warm-up, 30s sample); it exits nonzero when CPU, steady RSS, or estimated raw-write budget is exceeded.

## Measurement procedure / 复测方法

1. Reload the plugin and wait at least 60 seconds after the helper starts.
2. Find the PowerShell process whose command line contains the encoded monitor helper. Sample `Win32_Process.UserModeTime + KernelModeTime` over 15–60 seconds for CPU, and `WorkingSetSize` for memory.
3. Check `%USERPROFILE%\.dsh\storages\session_system_monitor\raw\ring.json` size and modification time over at least 2 minutes.
4. Confirm background UI throttling (focused 2s, hidden/unfocused 30s, immediate refresh on return), Host idle sampling (30s after ~10s grace when all rules are off), and that no alerts are generated when rules are off.

Baseline recorded 2026-12-22:
- helper: average ~8.5% of one logical core, ~10.9% sample, RSS ~165–172 MB
- raw ring: ~163 KB every 30s (~20 MB/hour)
- minute history: 1,092 records, ~417 KB

## Compliance gates / 合规门禁

- Sampling is local and read-only. The plugin does not send telemetry or make external network requests.
- No file-content scanning, no shell expansion, no arbitrary browser parameters; only fixed read-only sampling scripts and plugin-owned storage writes.
- Default operation must not require administrator rights, ETW, event-log ingestion, or extra OS services. Any such feature is opt-in, documented and disabled by default.
- Desktop notifications are off by default, use the existing browser Notification API only after an explicit permission request, add no helper process, and send nothing unless an enabled alert rule creates a new warning / critical event outside quiet hours.
- New features that observe additional system data must expose an explicit enable switch and a clear unavailable state.
- Dependencies require a license review before adding; retain third-party notices. The repository is licensed under MITNC-1.0 (`LicenseRef-MITNC-1.0`), a source-available license, not OSI open source.
- Notifications, hardware health and per-process attribution are candidates only while they meet both this performance budget and the compliance boundary. If they cannot, they are documented as infeasible rather than silently running in the background.
