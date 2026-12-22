# v1.9 high-risk feature assessment / 高风险能力评估

Decision: **do not implement process-level network attribution, process-level GPU attribution, or hardware-health telemetry in v1.9.** They fail the no-privilege / low-overhead gate. This document records the read-only checks behind that decision.

结论：**v1.9 不实现进程级网络归因、进程级 GPU 归因或硬件健康遥测**。它们未通过“无特权依赖、低开销”的门禁。以下为只读验证记录。

Environment: Windows 11, 16 logical cores, 64 GB RAM, non-administrator PowerShell session, 2026-12-22. Timings are single measurements on this machine and include PowerShell startup/query overhead.

## Gate / 门槛

- No administrator rights, ETW session, extra service, or new runtime dependency by default.
- No continuous polling that measurably raises the existing helper budget (≤6% of one logical core 60s average, steady RSS ≤190 MB).
- A feature must cover a useful per-process / health metric, not only a proxy, and must stay correct on unsupported hardware.

## Process-level network / 进程级网络

Candidates checked:

- `Get-NetTCPConnection`: 665 connections in 1,801 ms.
- `Get-NetUDPEndpoint`: 96 endpoints in 138 ms.
- Both expose ownership metadata (for example `OwningProcess`) but no per-connection byte counters. They cannot split the existing interface totals into per-process throughput.
- Per-process byte rates on Windows depend on ETW / resource-monitor style accounting, not on these read-only CIM calls. Enabling ETW or polling every connection at the 2-second sample cadence is outside the gate.

Decision: **not implemented.** The plugin continues to show truthful all-interface totals and Top-process CPU/memory only. No "network per process" placeholder is added.

## Process-level GPU / 进程级 GPU

Candidates checked:

- `nvidia-smi --query-compute-apps=pid,process_name,used_memory --format=csv,noheader,nounits`: 110–122 ms per process spawn, 26 rows in this test. It reports memory, not per-process utilization.
- `nvidia-smi pmon -c 1`: 316 ms, 28 lines. The `sm` / `mem` utilization columns were `-` for the sampled processes on this machine.
- NVML's compute-running-process APIs expose per-process memory; not per-process utilization. Continuous process spawning would also add a material cost to every sampling cycle.

Decision: **not implemented.** Existing device-level GPU utilization, memory, temperature and power remain. A future implementation would require an explicit opt-in, separate measured mode and real per-process utilization support.

## Hardware health / 硬件健康

Candidates checked:

- `Get-PhysicalDisk`: 3 disks in 2,894 ms; returns basic `HealthStatus` and media/bus fields.
- `Get-StorageReliabilityCounter`: failed after 2,034 ms in the non-administrator session (`无法从客户端中访问 CIM 资源`). Detailed reliability/SMART counters are not available through this path without elevated access.
- Querying these providers each sample is far above the existing helper budget; even an on-demand 2–3 second query would add a visible stall without covering detailed SMART attributes non-privileged.

Decision: **not implemented.** The plugin does not claim SMART, remaining-life, temperature, bad-sector or other hardware-health coverage. Disk capacity, latency and queue readings remain unchanged.

## Follow-up / 后续

These are assessment records, not disabled hidden code paths. Reconsidering one requires a new opt-in design that meets the same performance and permission gates, with measured CPU, memory and disk-write results before merge.
