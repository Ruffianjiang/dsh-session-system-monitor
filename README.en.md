# dsh-session-system-monitor

[中文](README.md) | **English**

[![License: MITNC-1.0](https://img.shields.io/badge/License-MITNC--1.0-red.svg)](LICENSE)

Adds a **System monitor** section to the right-side Session panel of DeepSeek Harness, beside Environment, Subagents, and Background jobs.

## Features

- Live CPU usage, processor name, logical cores, and per-core mini bars.
- Top 3 CPU and memory processes on Windows (memory is working set).
- Memory usage, used / total, and Windows available, cache, and commit details.
- Every fixed disk with drive letter, label, usage, used / total, free space, and — on Windows — read/write throughput, average read/write latency, and current queue length.
- Every GPU with name, usage, VRAM usage, VRAM amount, temperature, power draw, and power limit.
- Live upload / download speed (upload first), explicitly labeled as the sum of all network interfaces; the default interface and per-interface rates are shown too.
- Combined CPU-package + NVIDIA GPU cumulative energy on Windows (RAPL / NVML); it is **not whole-machine power**.
- Estimated electricity cost from accumulated energy: `cost = (Wh / 1000) × price`. The default price is **0.50 CNY/kWh** and is configurable in **Settings → System monitor**.
- Energy details show when this monitoring session started, how long it has run, and an estimated boot time. CPU energy is cumulative since boot; GPU energy is cumulative since driver load.
- A compact sparkline for CPU, memory, disks, GPU, and network. Open a metric to switch its range between `60s / 5m / 15m / 1h / 6h / 24h` and see average, minimum, and peak values. The 6-hour range uses 5-minute buckets; the 24-hour range uses hourly buckets and up to about 24 hours of minute history.
- Four energy sparklines (cumulative energy, combined CPU + GPU power, CPU power, and GPU power), each with average, minimum, and peak values, following the selected range.
- **UI languages**: Chinese, English, and Japanese; untranslated Japanese keys fall back to English. export every local sample in the selected trend range as raw numeric CSV (ISO time, CPU / memory / memory pressure, GPU, network, CPU / GPU / total power, energy, per-disk usage and free space, and one usage column per GPU). The button is disabled with no samples; export does not resample or upload anything.
- **High-risk capability assessment**: v1.9 does not implement per-process network / GPU attribution or SMART hardware health. Non-privileged candidate queries are too slow, lack true per-process utilization, or lack detailed health data. See [risk assessment](RISK-ASSESSMENT.md).
- **Threshold events**: CPU high usage, memory pressure, sustained GPU usage, disk space, Windows disk latency / queue saturation, GPU temperature, and GPU power protection. Each event records start, end, duration, current value, and peak, and is kept locally for about seven days.
- **All alert rules are off by default.** No alert events are generated and no HUD is shown until you explicitly enable rules in Settings. The defaults below are the values used after a rule is enabled.
- **Alert templates and schedule**: settings offer Relaxed / Balanced / Strict threshold templates that only change thresholds and durations, never enable rules. An optional local-time schedule supports overnight windows and weekdays only. Outside the schedule no alerts are created and active events end; when the window reopens, alerts are evaluated again from existing history. When outside the schedule and the UI is inactive, sampling can slow down as if no rules were active.
- **Long-running processes**: the Windows Top 3 are tracked by PID plus start time. A process must stay in the Top 3 and exceed its average CPU or working-set threshold for the configured duration. Defaults: CPU `25%`, memory `20%`, duration `300s`. The rule is off by default.
- **Durable raw history**: the latest ~16 minutes of raw samples are written to local storage roughly every 60 seconds. After a DSH restart, the 60-second / 5-minute / 15-minute data is restored (up to about 60 seconds before the last flush may be lost).
- **Durable minute history**: minute samples are kept for about 24 hours and persisted for the 1-hour / 6-hour / 24-hour views.
- **Disk latency / queue saturation**: on Windows, read/write average latency and current queue length are sampled for each fixed disk. When the higher of read/write latency reaches `50 ms` and the queue length reaches `2` at the same time, a `diskSaturation` event is generated. You can disable the rule or change both thresholds in Settings.
- **Electricity budget and billing cycle**: defaults to a local calendar-month cycle (start day 1–28, default 1); 80% is warning, 100% is critical, and the event ends below 75%. You can switch to the cumulative basis since the last reset. The ledger baseline is stored locally and survives DSH restarts. The budget is off by default.
- **HUD badges**: warning / critical counts in the conversation header, the title-adjacent actions area (off by default), and/or the sidebar footer; click a badge to open System monitor in the right sidebar. HUD is shown only while active alerts exist. Each position can be toggled in Settings.
- **Desktop notifications (off by default)**: after enabling the setting and granting system notification permission, the plugin notifies only for new warning / critical events. The current page session deduplicates by event and severity. Clicking a notification focuses DSH and opens the System monitor tab. Quiet hours use local time and support crossing midnight (for example 22–7); equal start and end hours disable the quiet window. No new notifications are sent or replayed during quiet hours. Events still active after a page refresh or plugin reload may notify again. No background sampling is added; unsupported or denied environments send nothing.
- **Alert snoozing**: an active event can be snoozed for `15 minutes` or `1 hour`, then resumed. Snoozing only hides the HUD count; active events and the event history remain.
- **Event evidence**: the process name / PID / CPU / memory, disk free / total, or GPU name associated with an event is stored with the event history. Disk saturation events also store read/write latency and queue length.
- **Daily report and export**: opening **Events** also loads a rolling 24-hour report with sample coverage, event counts, total alert time and span, and major peaks with their times. You can download event CSV, event JSON, and the report as text, or copy the report summary to the clipboard.
- **Forecasts**: disk fill ETA and memory-pressure trend. They appear only after about 10 minutes of samples, show “7 days or more” beyond the horizon, and mark low-confidence fits.
- The status line shows normal / collecting trend / some metrics unavailable, or warning / critical counts from active events.
- **Settings → System monitor** uses collapsible groups: Price & sampling, Alert rules, Electricity budget, and Display & HUD. A Restore defaults action resets all of these.
- A shared **Reset stats** action (at the bottom, beside the live-refresh label) clears trend history, ends active events, clears this window's snoozes and process-tracking window, and starts a new CPU + GPU energy baseline. Completed event history is retained.

## Installation

Requires DeepSeek Harness 0.3.x (`engines.dsh: ^0.3.0-rc.3`).

### From the plugin market

Search for `dsh-session-system-monitor` under **Plugins → Discover**, open the detail page, and install it.

### From the command line

```sh
dsh plugin add dsh-session-system-monitor
```

For a specific profile:

```sh
dsh plugin --profile <profile> add dsh-session-system-monitor
```

Or directly from GitHub:

```sh
dsh plugin add github:Ruffianjiang/dsh-session-system-monitor
```

### From a local directory

Choose this directory under **Plugins → Add plugin**, or run this from the parent directory:

```sh
dsh plugin add ./dsh-session-system-monitor
```

## Usage

1. Open a session.
2. Open the Session panel with the button in the session title bar.
3. Find **System monitor** after Environment.
4. Each metric is one compact row: label, centered value, sparkline, and expand arrow. Click the row to expand or collapse its details.
5. Click a section heading to collapse or expand the whole section; sections can also be reordered by dragging.
6. Use the top selector to switch the ranges `60s / 5m / 15m / 1h / 6h / 24h`. **Events** shows recent events and the 24-hour daily report, with CSV/JSON/report export actions.
7. When active alerts exist, warning / critical HUD badges appear in the conversation header and sidebar footer. Click a badge to open System monitor in the right sidebar. HUD positions can be toggled in Settings.
8. On an active event card, use **Notify later** to snooze it for `15 minutes` or `1 hour`; use **Resume alerts** to un-snooze. Snoozing is stored in this window's local storage; Reset stats clears it.
9. In **Settings → System monitor**, configure the electricity price, sampling interval, alert rules (including sustained process use and disk latency / queue thresholds), electricity budget, HUD, and visible metrics. Every alert rule starts unchecked. The default electricity price is `0.50 CNY/kWh`; settings take effect within about two seconds.

The entry point is mounted in the per-session panel slot, but polling, trend history, and expanded state are shared across sessions in the same DSH window. History lives on the Host, so refreshing the page does not lose recent history; only **Reset stats** clears the trends. Completed alert history remains.

Reset does not clear hardware counters. It creates a new “since last reset” baseline for energy and cost while keeping the CPU since-boot and GPU since-driver-load readings. The energy-display reset baseline exists only in this DSH process and is lost on a DSH restart; the electricity budget ledger is persisted locally and survives restarts. Expanded state also resets on page reload. Minute history, the latest ~15-minute raw ring, and events are persisted and restored after a restart.

## About the electricity estimate

- Formula: `estimated cost (CNY) = accumulated energy (Wh) ÷ 1000 × price (CNY/kWh)`.
- Default price: **0.50 CNY/kWh**, stored in the DSH plugin settings and editable in **Settings → System monitor**. It survives restarts.
- The estimate uses only CPU-package + NVIDIA GPU energy measured by this plugin. It does not include other machine components and is not a utility bill or whole-machine wall power.
- Before reset, cost is since boot (CPU since boot, GPU since driver load). After reset, the main value is since the last reset; both bases remain visible in the energy details.

## HUD and alert snoozing

- HUD has three optional positions: conversation header utilities, title-adjacent actions (off by default), and sidebar footer. They appear only when an alert is active. Each position can be toggled in **Settings → System monitor → HUD**.
- HUD shows `Warning N` / `Critical N` (both when mixed). Clicking either badge opens the System monitor tab in the right sidebar.
- Snoozing is per condition (for example only disk C:), for 15 minutes or 1 hour. It excludes the event from HUD counts only; the active event list and event history keep it, and cards show a muted state and **Resume alerts**.
- Snooze deadlines use this origin's browser `localStorage` (`dsh.systemMonitor.snoozes.v1`) and are shared across sessions in this window. Reset stats clears them. HUD switches, prices, and thresholds come from DSH plugin settings.

## Long-term history, alerts, and settings

- **Alerts are off by default.** After installation or **Restore defaults**, CPU, memory, disk space, GPU usage / temperature / power, sustained process use, and disk latency / queue saturation are all unchecked. No alert events or HUD appear until you enable them. The thresholds below are defaults used after enabling.
- **History on the Host**: raw samples cover approximately the latest 16 minutes for `60s / 5m / 15m`. Minute samples cover up to about 24 hours: `1h` returns minute samples, `6h` returns 5-minute average buckets, and `24h` returns hourly average buckets (`energyWh` takes the last value in the bucket). Minute history and events are stored in the DSH local storage domain `session_system_monitor`; the raw ring is written to `raw/ring` about every 60 seconds. A refresh or session switch does not lose history. After DSH restart, minute history and the latest raw ring are restored (up to ~60 seconds before the last flush may be lost).
- **CPU / GPU sustained usage**: after enabling, a rolling-window average triggers after CPU `85%` / GPU `90%` for `300 seconds`. Thresholds and durations are configurable (duration 30–900s, sampling 1–60s).
- **Memory pressure**: after enabling, the higher of insufficient-available-memory and commit/commit-limit pressure triggers at `85%` for `300 seconds`. It is not just used-memory percent.
- **Disk space**: after enabling, each fixed disk is checked immediately at `90%` used. Threshold + 5 percentage points (`95%` default) is critical.
- **Disk latency / queue saturation**: after enabling, the higher of read/write average latency must be at least `50 ms` and current queue length at least `2` at the same time before an event starts. The event ends when the queue drops or latency falls below the exit threshold. On non-Windows platforms or when the counters are unavailable, details show “Latency / queue unavailable” rather than guessing.
- **GPU protection**: controlled by the same GPU alert switch. After enabling, GPU temperature `≥ 85°C` and GPU power at `95%` of its limit are protection alerts (`90°C` / `100%` are critical); they enter event history too.
- **Long-running process**: after enabling, Windows Top 3 CPU / memory samples are tracked by `PID + start time`; the process must remain in the corresponding Top 3 and the average CPU (of all logical cores) or working set (of physical memory) must reach the threshold for the configured time. Defaults: CPU `25%` / memory `20%`, duration `300 seconds`. Leaving the Top 3 or dropping below the exit threshold ends the event. This never ends a process. If `startedAt` cannot be read, only the PID is available, so a rare PID reuse may be misidentified.
- **Electricity budget**: off by default. When enabled, it evaluates the billing ledger: by default a calendar-month cycle (start day 1–28), or cumulative since the last reset. Warning at 80%, critical at 100%, resolution below 75%. The ledger persists energy across restarts; if the hardware counter drops it continues from the new counter without losing recorded usage.
- **Events**: one active event per condition, recording current value, peak, threshold, duration, and end time. Hysteresis avoids flapping around a threshold. Completed events are retained for about seven days. Active events come from Host evaluation; the client does not re-run old thresholds.
- **Event evidence**: taken from the same Host snapshot when the event starts. CPU events use `processes.topCpu[0]`, memory events use `processes.topMemory[0]`, disk events use the disk's free / total, GPU events use the highest relevant GPU name, and disk saturation stores read/write latency and queue length. Evidence is stored locally and never uploaded.
- **Daily report**: when Events is expanded, the latest 24 hours (rolling) are summarized from minute samples and events: sample coverage, event counts, total alert time and span, and peak values with times. The report is not a calendar-day bill. Export includes all retained events (up to 5,000 from the Host), while the summary counts events in the rolling 24-hour window. Copying the report only uses the local clipboard.
- **Forecasts**: linear regression over the latest hour of minute samples for disk free space and memory pressure. They need about 10 minutes and sufficient coverage; disk forecasts beyond seven days show “7 days or more”; weak fits are marked low confidence. Forecasts are informational and do not replace threshold events.
- **Settings safety**: all rules are off after **Restore defaults**. Show/hide options only change the interface; sampling and alert processing continue. Fields use Schemastery `Config` ranges: percentages 1–100%, duration 30–900s, sampling 1–60s, price 0–100 CNY/kWh, budget 0–100000 CNY, disk latency 1–5000 ms, queue 1–1000.
- **Reset**: clears raw and minute trends, ends active events, clears this window's snoozes, clears the process-tracking window, and starts a new energy baseline. Completed event history remains. The energy-display reset baseline is in-memory only; the electricity budget ledger persists across restarts.
- Version 1.8 adds 6h / 24h aggregated history, the 24-hour daily report and CSV/JSON export, and Windows disk latency / queue saturation. Version 1.8.1 makes all alert rules off by default; 1.8.2 adds full English documentation and the MITNC-1.0 license. Version 1.9 adds adaptive low-overhead sampling, opt-in desktop notifications and quiet hours, a calendar-month electricity ledger, threshold templates and schedules, trend minimums and metrics CSV, a Japanese UI, and a title-adjacent HUD; high-risk attribution and hardware health remain assessment-only.

## About whole-machine power

Windows does not expose a general wall-socket / PSU power sensor. This plugin **cannot** read whole-machine power and does not fabricate a whole-machine number by adding CPU and GPU figures.

It sums two measured sources:

- **CPU package**: Windows Energy Meter RAPL counters (`RAPL_Package*_PKG`), cumulative since boot; current package power comes from the paired `Power` counter.
- **GPU**: NVIDIA NVML `nvmlDeviceGetTotalEnergyConsumption`, cumulative since the driver loaded (supported Volta or newer GPUs); multiple GPUs are summed.
- **Total**: CPU package + GPU. With both sources, they are added; with one, only that source is available. The CPU baseline is since boot, the GPU baseline since driver load; both are close to the current session but are not identical.
- Excludes memory, motherboard, drives, fans, PSU conversion losses, and other components; it is not wall power.
- Some NVIDIA GPUs do not expose cumulative energy, or Windows does not expose RAPL; that source is shown as unavailable.
- For accurate whole-machine energy, use a smart plug or supported motherboard / PSU sensors.

Reset does not clear hardware counters; it establishes a new baseline so “since last reset” energy and cost start at zero while preserving the since-boot CPU and since-driver-load GPU values and their corresponding costs. The energy-display reset baseline lives only in this DSH process and is lost after a restart, while the electricity budget ledger persists across restarts; expanded state also resets on refresh. Minute history, the recent raw ring, and events persist and are restored after restart (raw data may lose up to ~60 seconds before the last flush). Prices, sampling, thresholds, budget, process settings, and display settings are stored in profile configuration.

## Data sources

- The Host samples locally every 2 seconds by default (configurable 1–60s); when the DSH window is visible and focused the UI reads the latest snapshot every 2 seconds, and when the window is hidden or loses focus it slows to every 30 seconds with an immediate refresh on return. When the UI is inactive and every alert rule and the electricity budget are off, Host sampling also slows to 30 seconds after a grace period of about 10 seconds; enabling any rule restores the configured interval. Sampling and UI polling are independent. The Windows sampler loop follows the sampling interval; Top 3 process enumeration runs at about twice that interval (about 4 seconds by default).
- CPU and memory come from `node:os`; disk capacity comes from Node's `statfs`. Per-core usage comes from `os.cpus()` tick deltas.
- Windows GPU usage, VRAM, temperature, power, and power limit come from `nvidia-smi`; without it, only the GPU name detected via WMI is shown.
- Windows memory cache / commit and per-disk read/write throughput, average read/write latency, and queue length come from fixed .NET performance counters (`Memory`, `LogicalDisk`). Read/write latency uses `Avg. Disk sec/Read` and `Avg. Disk sec/Write` converted to milliseconds; queue length uses `Current Disk Queue Length`.
- Windows network rates come from `Get-NetAdapterStatistics`; the default interface comes from a `Get-NetRoute` IPv4 default route. Linux reads `/proc/net/dev` and `/proc/net/route`. Other platforms have no network-rate data.
- Windows Top 3 CPU / memory processes use .NET `Process.GetProcesses()`, comparing `TotalProcessorTime` and `WorkingSet64` roughly every 4 seconds by default (twice the sampling interval, at least 2 seconds), and reading `StartTime` as `startedAt` (null if unreadable). CPU percent is relative to all logical cores; Idle and the sampler helper are excluded.
- CPU package energy comes from Windows `Energy Meter` performance counters whose instance name ends in `PKG` (`Energy` raw unit picowatt-hour, `Power` milliwatt). Without the counters it is unavailable.
- GPU cumulative energy is read in the same Windows helper via `nvml.dll` / `nvmlDeviceGetTotalEnergyConsumption`, in millijoules (mJ), converted to Wh and added to CPU package.
- The electricity price comes from the Host plugin Schemastery `Config` (`electricityPriceYuanPerKwh`, volatile, default 0.5, range 0–100 CNY/kWh), saved to profile config via the DSH settings form. The snapshot field `priceYuanPerKwh` comes from config; the client only multiplies `Wh / 1000 × price`.
- Each sample produces a compact history sample (CPU, memory pressure, disks, GPU, network, power, energy). Raw samples cover ~16 minutes. Minute samples are written to `session_system_monitor/minutes` and restored for up to ~24 hours after restart. The raw ring is written to `session_system_monitor/raw/ring` about every 60 seconds; raw samples may lose up to ~60 seconds after the last flush. Reset clears both rings.
- CPU / GPU / memory threshold events use rolling window averages; disk / GPU temperature / GPU power use current samples. Only state changes, severity changes, and periodic persistence of active events write `session_system_monitor/events`. Active events left on restart are resolved at their last-seen time.
- The `diskSaturation` rule uses the current snapshot's disk latency / queue and only starts when both thresholds are met. It never changes disk settings or interrupts I/O.
- The electricity budget reads the Host price and its persisted period ledger and emits an event; it never changes the price or hardware counters.
- All sampling happens locally and is never sent to the network. The snapshot endpoint requires an authenticated owner session; other visitors receive 403.

## Limits

- Before the first real snapshot the section shows a loading state. GPU detection runs in the background and does not block CPU, memory, or disk display.
- On a network or GPU subsampling failure, old readings are cleared and shown as unavailable / —; the next sample retries.
- The Windows sampling helper is restarted if it produces no output for 15 seconds, or no new output for 6 seconds after its first output. Old values are cleared.
- Normally the footer says “Live · updates every 2 seconds”. A stale or failed request changes the top status line to “Not updated. Retrying…”.
- The status line shows “Collecting trend…” when history is shorter than about 30 seconds; with active events it shows warning / critical counts, otherwise normal or partially unavailable.
- HUD badges appear only while active alerts exist. Snoozing hides only HUD counts. Desktop notifications are separate and off by default; clicking HUD opens the right-side System monitor tab. Snoozes do not immediately synchronize to another open window.
- Disk fill ETA and memory trend are linear extrapolations, shown only with enough samples, not guarantees. Insufficient samples show “not enough samples”; beyond seven days shows “7 days or more”; weak fits are low confidence. Memory trend is not a “memory leak diagnosis”.
- Missing metrics or extended fields (per-core, cache / commit, disk I/O / latency / queue, GPU temperature / power, network interfaces) appear as partially unavailable, never as all normal.
- All alert rules default off. After enabling: CPU 85%, memory pressure 85%, GPU 90% for 300 seconds; disk used ≥90% is immediate. Warning at threshold, critical at threshold + 5 points. No history means no alert is invented early.
- After enabling disk saturation: higher average read/write latency must be at least 50 ms and queue length at least 2 at the same time. It ends when the queue drops below the threshold or latency falls below the exit threshold. Only Windows with readable counters is evaluated; unsupported UI shows unavailable and never substitutes disk usage for latency.
- After enabling process rules: defaults CPU 25% / memory 20% for 300 seconds; only Windows Top 3, requiring continuous `PID + start time`. If `startedAt` is unavailable, only PID identifies the process, so rare PID reuse can be misidentified. It never ends a process.
- Electricity budget is off by default. It defaults to a calendar-month cycle (start day defaults to 1), or can use the cumulative basis since the last reset. The ledger is stored in the `budget` table of `session_system_monitor` and survives restarts. Warning 80%, critical 100%, ends below 75%. Price or budget changes recompute the current event. Reset stats zeroes the recorded usage for the current cycle.
- After enabling GPU alert, GPU temperature ≥85°C is warning and ≥90°C critical; power at 95% of limit is warning and ≥100% critical. These follow the GPU switch; cards without live NVIDIA readings do not show them.
- Trend ranges: `60s / 5m / 15m / 1h / 6h / 24h`. Raw history covers ~16 minutes and is persisted about every 60 seconds; after restart up to 60 seconds before the last flush may be lost. Minute history covers ~24 hours and is persisted; 6h / 24h use 5-minute / hourly buckets. Events cover ~7 days and persist. One Host sampler is shared by the window; expanded state and reset baselines are not profile config. Prices, sampling, thresholds, process, budget, and display settings are settings.
- Disk / GPU charts are separate. Network trend sums upload + download; expanded details show separate upload/download averages and peaks.
- Top 3 processes are Windows-only; CPU percent is a share of all logical cores, not a sum of multi-core use to 100%. Memory ranking uses working set (WorkingSet64), not private commit.
- CPU+GPU energy limits are in the whole-machine power section above; price limits are in the electricity section. Reset creates a new energy / cost baseline without writing hardware counters; the energy-display reset baseline is not persisted, while the electricity budget ledger is persisted across restarts. Config persists: percentage thresholds 1–100%, duration 30–900s, sampling 1–60s, price 0–100 CNY/kWh, budget 0–100000 CNY, disk latency 1–5000 ms, queue 1–1000.
- The 24-hour report and exports derive from retained events and minute samples; they are not natural-day bills or external hardware telemetry.
- Non-NVIDIA GPUs show only their name, without live utilization.
- Network speed sums all interfaces including virtual adapters, so tunnel / virtual-switch traffic may be double-counted.
- The sampler has been exercised on Windows 11 with an NVIDIA RTX 3070 Ti; Linux network parsing has unit tests; other platforms are not live-tested.
- Disabling or removing the plugin stops sampling, removes routes, and removes the System monitor section from sessions.

## Data interface

`GET /system-monitor/snapshot` returns JSON including:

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

`disks[]` also includes label, capacity, and usage. `gpu.gpus[]` also includes name, usage, VRAM, temperature, and power. `network.interfaces[]` entries are `{ "name", "downBps", "upBps" }`. `readBps`, `writeBps`, `readLatencyMs`, `writeLatencyMs`, `queueLength`, `cacheBytes`, `committedBytes`, `commitLimitBytes`, and `powerLimitW` are `null` when unsupported. Disk latency is milliseconds; queue is the current queue length. `processes.topCpu` / `processes.topMemory` entries are `{ "name", "pid", "cpuPercent", "memoryBytes", "startedAt" }`; `startedAt` is the process start time in epoch milliseconds, or `null` on Windows if unreadable.

`energy.cpuSinceBootWh` is CPU-package energy since boot; `gpuSinceDriverWh` is GPU energy since driver load; `combinedSinceBootWh` sums available sources; `sinceResetWh` is non-null only after reset; `cpuPowerW` is current CPU package power; `gpuSupportedDevices` / `gpuTotalDevices` show cumulative-energy coverage; `priceYuanPerKwh` is the active price (default 0.5); `monitorStartedAt` / `observedMs` are this Host monitoring start and elapsed milliseconds; `cpuBootAt` is an uptime-derived boot time; `resetAt` is the latest reset time. None is whole-machine power. Cost is derived client-side from the selected basis.

`budgetLedger` is the local electricity ledger: `mode` (`monthly` / `cumulative`), `cycleStartAt`, `cycleEndAt` (next cycle start; exclusive), `periodWh` (energy accumulated in this cycle), `updatedAt`, and `resetAt`. The ledger writes only to the `budget` table of `session_system_monitor`; it does not read a utility bill or change hardware counters.

`alerts.active` contains current events. Each event includes `id`, `ruleId` (CPU / memory / disk / GPU / GPU temperature / GPU power / process CPU / process memory / electricity budget / disk saturation), `scope`, `severity`, `startedAt`, `lastSeenAt`, `endedAt`, `peak`, `lastValue`, `threshold`, `windowSeconds`, and optional `evidence`. Evidence may include `processName`, `processPid`, `processCpuPercent`, `processMemoryBytes`, `freeBytes`, `totalBytes`, `readLatencyMs`, `writeLatencyMs`, `queueLength`, or `gpuName`.

`predictions.disk` is keyed by drive letter and contains `state` (`collecting` / `stable` / `forecast`), `freeBytes`, `slopeBytesPerHour`, `etaMs`, `beyondHorizon`, `confidence` (`high` / `medium` / `low`), `sampleCount`, and `spanMs`. `predictions.memory` has `state` (`collecting` / `stable` / `rising` / `falling`), `currentPressure`, `thresholdPercent`, `slopePercentPerHour`, `etaMs`, `confidence`, `sampleCount`, and `spanMs`. Forecasts use the latest hour of minute samples.

`preferences` contains effective sampling, display, HUD, budget, and threshold settings. `hud.topbar` / `hud.sidebar` / `hud.actions` map to `hudTopbarEnabled` / `hudSidebarEnabled` / `hudActionsEnabled`; `budget.enabled` / `budget.limitYuan` / `budget.monthly` / `budget.startDay` map to `electricityBudgetEnabled` / `electricityBudgetYuan` / `electricityBudgetMonthly` / `electricityBudgetStartDay`; `thresholds.diskLatencyMs` / `thresholds.diskQueue` map to `diskLatencyThresholdMs` / `diskQueueThreshold`.

`GET /system-monitor/history?window=60s|5m|15m|1h|6h|24h` (owner only) returns:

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

`samples` is ascending compact history. `60s` / `5m` / `15m` return Host raw samples; `1h` returns minute samples; `6h` returns 5-minute average buckets and `24h` hourly average buckets (`energyWh` is the last value in a bucket). `events` holds recent events (active and ended, default up to 100). An invalid `window` returns `400` and `invalid-window`.

`GET /system-monitor/report` (owner only, GET) returns the rolling 24-hour report and up to 5,000 retained events for CSV/JSON export: `generatedAt`, `windowSeconds` (86400), `sampleCount`, `firstSampleAt`, `lastSampleAt`; `eventSummary` with `total`, `warning`, `critical`, `active`, `byRule`, `durationMs`, `firstAt`, `lastAt`; `peaks` for CPU, memory pressure, GPU, GPU temperature, GPU power, network, and disks as `{ "value", "t" }` or `null`; and `events[]` in the same shape as history events. The report is rolling, not a calendar-day bill; peaks use minute samples. Failure returns `500` and `report-failed`.

`POST /system-monitor/reset` requires owner auth and the `x-dsh-system-monitor: reset` header; success is `{ "ok": true, "resetAt": 123 }`. It clears Host raw and minute trends, ends active events, clears the process-tracking window, and starts a new CPU + GPU baseline. Completed events remain. The client also clears this window's snoozes and report cache.

## Development and tests

Install runtime dependencies (`@deepseek-ai/schemastery` for Config schema and `zod` for persisted history / event validation) and run on Node.js 24:

```sh
npm install
node --test test/monitor.test.mjs
```

## Submitting to the DSH.SO plugin market (maintainers)

1. Push this directory to the public GitHub repository `Ruffianjiang/dsh-session-system-monitor` and add the `dsh-plugin` topic.
2. Paste the repository URL or npm package name `dsh-session-system-monitor` at <https://www.dsh.so/zh/submit/>, complete checks, and submit.
3. Optional npm publish: `npm publish --registry=https://registry.npmjs.org`. The package name is consistent in `package.json`, README, `cordis.patch.yml`, and `client.js`.

The repository includes the public package name, `LicenseRef-MITNC-1.0` SPDX identifier, dsh manifest and `engines.dsh`, install instructions, and the `dsh-plugin` keyword.

## License

[MITNC-1.0](LICENSE) © 2026 Ruffianjiang

This is the [MIT + NO CLAUDE License (MITNC-1.0)](https://github.com/the-shop/mitnc): permissive MIT-style terms for everyone except Anthropic, PBC and its affiliates, who receive no license or right to access or use the work. It is a source-available license, not OSI open source. Third-party components remain under their own licenses. Releases distributed before the license change remain under the license they were distributed with.

[简体中文文档](README.md) · [Security policy](SECURITY.en.md) · [Performance & compliance gates](PERFORMANCE.md) · [High-risk capability assessment](RISK-ASSESSMENT.md)
