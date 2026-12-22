import { execFile, spawn } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { statfs } from 'node:fs/promises'
import os from 'node:os'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

const MIB = 1024 * 1024
const GPU_QUERY = 'name,utilization.gpu,memory.used,memory.total,temperature.gpu,power.draw,power.limit'
const GPU_ARGS = [`--query-gpu=${GPU_QUERY}`, '--format=csv,noheader,nounits']
const SNAPSHOT_TIMEOUT_MS = 5000
const WINDOWS_NETWORK_RETRY_MS = 5000
const WINDOWS_NETWORK_STALL_MS = 6000
const WINDOWS_NETWORK_STARTUP_MS = 15000

const WINDOWS_NVML_SOURCE = [
  'using System;',
  'using System.Runtime.InteropServices;',
  'public static class DshNvmlEnergy {',
  '  [DllImport("nvml.dll", CallingConvention = CallingConvention.Cdecl)]',
  '  private static extern int nvmlInit_v2();',
  '  [DllImport("nvml.dll", CallingConvention = CallingConvention.Cdecl)]',
  '  private static extern int nvmlShutdown();',
  '  [DllImport("nvml.dll", CallingConvention = CallingConvention.Cdecl)]',
  '  private static extern int nvmlDeviceGetCount_v2(out uint count);',
  '  [DllImport("nvml.dll", CallingConvention = CallingConvention.Cdecl)]',
  '  private static extern int nvmlDeviceGetHandleByIndex_v2(uint index, out IntPtr device);',
  '  [DllImport("nvml.dll", CallingConvention = CallingConvention.Cdecl)]',
  '  private static extern int nvmlDeviceGetTotalEnergyConsumption(IntPtr device, out ulong energy);',
  '  public static bool TryGetTotal(out ulong millijoules, out int supportedDevices, out int totalDevices) {',
  '    millijoules = 0; supportedDevices = 0; totalDevices = 0;',
  '    if (nvmlInit_v2() != 0) return false;',
  '    try {',
  '      uint count;',
  '      if (nvmlDeviceGetCount_v2(out count) != 0) return false;',
  '      totalDevices = (int)count;',
  '      for (uint i = 0; i < count; i++) {',
  '        IntPtr device;',
  '        if (nvmlDeviceGetHandleByIndex_v2(i, out device) != 0) continue;',
  '        ulong energy;',
  '        if (nvmlDeviceGetTotalEnergyConsumption(device, out energy) == 0) {',
  '          millijoules += energy; supportedDevices++;',
  '        }',
  '      }',
  '      return supportedDevices > 0;',
  '    } finally { nvmlShutdown(); }',
  '  }',
  '}',
].join('\n')

const WINDOWS_NETWORK_SCRIPT = [
  "$ErrorActionPreference = 'Continue'",
  '[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)',
  '$interval = 1000',
  '$processSampleInterval = [Math]::Max(2000, [int]($interval * 2))',
  '$driveIds = @()',
  'try { $driveIds = @([System.IO.DriveInfo]::GetDrives() | Where-Object { $_.DriveType -eq [System.IO.DriveType]::Fixed } | ForEach-Object { $_.Name.Substring(0, 2) }) } catch {}',
  '$diskCounters = @()',
  'foreach ($driveId in $driveIds) {',
  '  try {',
  "    $readCounter = [System.Diagnostics.PerformanceCounter]::new('LogicalDisk', 'Disk Read Bytes/sec', $driveId)",
  "    $writeCounter = [System.Diagnostics.PerformanceCounter]::new('LogicalDisk', 'Disk Write Bytes/sec', $driveId)",
  "    $readLatencyCounter = [System.Diagnostics.PerformanceCounter]::new('LogicalDisk', 'Avg. Disk sec/Read', $driveId)",
  "    $writeLatencyCounter = [System.Diagnostics.PerformanceCounter]::new('LogicalDisk', 'Avg. Disk sec/Write', $driveId)",
  "    $queueCounter = [System.Diagnostics.PerformanceCounter]::new('LogicalDisk', 'Current Disk Queue Length', $driveId)",
  '    $null = $readCounter.NextValue()',
  '    $null = $writeCounter.NextValue()',
  '    $null = $readLatencyCounter.NextValue()',
  '    $null = $writeLatencyCounter.NextValue()',
  '    $null = $queueCounter.NextValue()',
  '    $diskCounters += [pscustomobject]@{ id = $driveId; read = $readCounter; write = $writeCounter; readLatency = $readLatencyCounter; writeLatency = $writeLatencyCounter; queue = $queueCounter }',
  '  } catch {}',
  '}',
  '$memAvailable = $null',
  '$memCache = $null',
  '$memCommitted = $null',
  '$memLimit = $null',
  'try {',
  "  $memAvailable = [System.Diagnostics.PerformanceCounter]::new('Memory', 'Available MBytes')",
  "  $memCache = [System.Diagnostics.PerformanceCounter]::new('Memory', 'Cache Bytes')",
  "  $memCommitted = [System.Diagnostics.PerformanceCounter]::new('Memory', 'Committed Bytes')",
  "  $memLimit = [System.Diagnostics.PerformanceCounter]::new('Memory', 'Commit Limit')",
  '  $null = $memAvailable.NextValue()',
  '  $null = $memCache.NextValue()',
  '  $null = $memCommitted.NextValue()',
  '  $null = $memLimit.NextValue()',
  '} catch { $memAvailable = $null; $memCache = $null; $memCommitted = $null; $memLimit = $null }',
  '$defaultInterface = $null',
  "try { $route = @(Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Sort-Object { $_.RouteMetric + $_.InterfaceMetric }) | Select-Object -First 1; if ($route) { $defaultInterface = [string]$route.InterfaceAlias } } catch {}",
  '$energyCounters = @()',
  'try {',
  "  $energyCategory = [System.Diagnostics.PerformanceCounterCategory]::new('Energy Meter')",
  "  foreach ($energyInstance in @($energyCategory.GetInstanceNames() | Where-Object { $_ -match 'PKG$' })) {",
  '    try {',
  "      $energyCounter = [System.Diagnostics.PerformanceCounter]::new('Energy Meter', 'Energy', $energyInstance)",
  "      $powerCounter = [System.Diagnostics.PerformanceCounter]::new('Energy Meter', 'Power', $energyInstance)",
  '      $null = $energyCounter.NextValue()',
  '      $null = $powerCounter.NextValue()',
  '      $energyCounters += [pscustomobject]@{ energy = $energyCounter; power = $powerCounter }',
  '    } catch {}',
  '  }',
  '} catch {}',
  "try { Add-Type -TypeDefinition @'",
  ...WINDOWS_NVML_SOURCE.split('\n'),
  "'@ -Language CSharp; $gpuEnergyAvailable = $true } catch { $gpuEnergyAvailable = $false }",
  '$processPreviousCpu = @{}',
  '$processPreviousAt = 0',
  '$processLastSampleAt = 0',
  '$processTopCpu = @()',
  '$processTopMemory = @()',
  'while ($true) {',
  '  $started = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()',
  '  try {',
  '    $adapters = @(Get-NetAdapterStatistics -ErrorAction Stop | ForEach-Object { [pscustomobject]@{ n = [string]$_.Name; r = [double]$_.ReceivedBytes; s = [double]$_.SentBytes } })',
  '    $disks = @()',
  '    foreach ($counter in $diskCounters) {',
  '      try {',
  '        $readValue = [double]$counter.read.NextValue()',
  '        $writeValue = [double]$counter.write.NextValue()',
  '        $readLatencyValue = [math]::Round([double]$counter.readLatency.NextValue() * 1000.0, 2)',
  '        $writeLatencyValue = [math]::Round([double]$counter.writeLatency.NextValue() * 1000.0, 2)',
  '        $queueValue = [math]::Round([double]$counter.queue.NextValue(), 2)',
  '        $disks += [pscustomobject]@{ n = $counter.id; r = $readValue; w = $writeValue; rl = $readLatencyValue; wl = $writeLatencyValue; q = $queueValue }',
  '      } catch {}',
  '    }',
  '    $payload = [ordered]@{ t = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(); i = $adapters; d = $disks }',
  '    if ($null -ne $memAvailable -and $null -ne $memCache -and $null -ne $memCommitted -and $null -ne $memLimit) {',
  '      try {',
  "        $payload['m'] = [pscustomobject]@{ availableBytes = [double]$memAvailable.NextValue() * 1048576; cacheBytes = [double]$memCache.NextValue(); committedBytes = [double]$memCommitted.NextValue(); commitLimitBytes = [double]$memLimit.NextValue() }",
  '      } catch {}',
  '    }',
  "    if ($defaultInterface) { $payload['default'] = $defaultInterface }",
  '    if ($energyCounters.Count -gt 0) {',
  '      $energyPwh = [double]0',
  '      $powerMw = [double]0',
  '      $energyOk = $false',
  '      foreach ($energyItem in $energyCounters) {',
  '        try {',
  '          $energyPwh += [double]$energyItem.energy.NextValue()',
  '          $powerMw += [double]$energyItem.power.NextValue()',
  '          $energyOk = $true',
  '        } catch {}',
  '      }',
  '      if ($energyOk) { $payload["em"] = [pscustomobject]@{ e = [double]($energyPwh / 1e12); p = $powerMw } }',
  '    }',
  '    if ($gpuEnergyAvailable) {',
  '      try {',
  '        [UInt64]$gpuEnergyMillijoules = 0',
  '        [int]$gpuEnergySupportedDevices = 0',
  '        [int]$gpuEnergyTotalDevices = 0',
  '        if ([DshNvmlEnergy]::TryGetTotal([ref]$gpuEnergyMillijoules, [ref]$gpuEnergySupportedDevices, [ref]$gpuEnergyTotalDevices)) {',
  "          $payload['ge'] = [double]($gpuEnergyMillijoules / 3600000.0)",
  "          $payload['gdc'] = $gpuEnergySupportedDevices",
  "          $payload['gdt'] = $gpuEnergyTotalDevices",
  '        }',
  '      } catch {}',
  '    }',
  '    $nowProcess = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()',
  '    if (($nowProcess - $processLastSampleAt) -ge $processSampleInterval) {',
  '      $processRows = @()',
  '      $nextProcessCpu = @{}',
  '      try {',
  '        $liveProcesses = @([System.Diagnostics.Process]::GetProcesses())',
  '        foreach ($liveProcess in $liveProcesses) {',
  '          try {',
  "            if ($liveProcess.Id -eq $PID -or $liveProcess.ProcessName -eq 'Idle') { continue }",
  '            $rawCpu = $null',
  '            try { $rawCpu = [double]$liveProcess.TotalProcessorTime.TotalSeconds } catch {}',
  '            $workingSet = [double]0',
  '            try { $workingSet = [double]$liveProcess.WorkingSet64 } catch {}',
  '            $startedAt = [long]0',
  '            try { $startedAt = ([DateTimeOffset]$liveProcess.StartTime).ToUnixTimeMilliseconds() } catch {}',
  '            $cpuPercent = [double]0',
  '            if ($null -ne $rawCpu) {',
  '              if ($processPreviousAt -gt 0 -and $processPreviousCpu.ContainsKey($liveProcess.Id) -and $nowProcess -gt $processPreviousAt) {',
  '                $deltaSeconds = [double]($nowProcess - $processPreviousAt) / 1000.0',
  '                $capacity = $deltaSeconds * [Environment]::ProcessorCount',
  '                if ($capacity -gt 0) {',
  '                  $cpuDelta = $rawCpu - $processPreviousCpu[$liveProcess.Id]',
  '                  if ($cpuDelta -lt 0) { $cpuDelta = 0 }',
  '                  $cpuPercent = [math]::Min(100.0, [math]::Max(0.0, ($cpuDelta / $capacity) * 100.0))',
  '                }',
  '              }',
  '              $nextProcessCpu[$liveProcess.Id] = $rawCpu',
  '            }',
  '            $processRows += [pscustomobject]@{ n = [string]$liveProcess.ProcessName; p = [int]$liveProcess.Id; c = [math]::Round($cpuPercent, 1); m = [long]$workingSet; s = [long]$startedAt }',
  '          } catch {} finally { try { $liveProcess.Dispose() } catch {} }',
  '        }',
  '      } catch {}',
  '      if ($processPreviousAt -gt 0) { $processTopCpu = @($processRows | Sort-Object c -Descending | Select-Object -First 3) }',
  '      $processTopMemory = @($processRows | Sort-Object m -Descending | Select-Object -First 3)',
  '      $processPreviousCpu = $nextProcessCpu',
  '      $processPreviousAt = $nowProcess',
  '      $processLastSampleAt = $nowProcess',
  '    }',
  "    $payload['pc'] = $processTopCpu",
  "    $payload['pm'] = $processTopMemory",
  '    [Console]::Out.WriteLine((ConvertTo-Json -InputObject $payload -Compress -Depth 5))',
  '  } catch {',
  '    $payload = @{ t = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds(); error = [string]$_.Exception.Message }',
  '    [Console]::Out.WriteLine((ConvertTo-Json -InputObject $payload -Compress))',
  '  }',
  '  [Console]::Out.Flush()',
  '  $elapsed = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds() - $started',
  '  $wait = $interval - $elapsed',
  '  if ($wait -lt 50) { $wait = 50 }',
  '  Start-Sleep -Milliseconds $wait',
  '}',
].join('\n')

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value))
}

function roundMetric(value, digits = 1) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function numberOrNull(value) {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  if (text === '') return null
  const number = Number(text)
  return Number.isFinite(number) ? number : null
}

function nonNegativeRoundedOrNull(value) {
  return Number.isFinite(value) ? Math.round(Math.max(0, value)) : null
}

function cleanText(value) {
  return String(value ?? '').trim().replace(/\s+/g, ' ')
}

function stripBom(text) {
  return String(text ?? '').replace(/^\uFEFF/, '')
}

/** Convert one `os.cpus()` snapshot into total and idle tick counts. */
export function cpuTimes(cpus = os.cpus()) {
  let idle = 0
  let total = 0
  for (const cpu of cpus) {
    const times = cpu.times
    const cpuTotal = times.user + times.nice + times.sys + times.irq + times.idle
    total += cpuTotal
    idle += times.idle
  }
  return { idle, total }
}

/** Percent busy between two cumulative CPU tick snapshots. */
export function cpuUsage(previous, current) {
  const idleDelta = current.idle - previous.idle
  const totalDelta = current.total - previous.total
  if (!(totalDelta > 0) || !Number.isFinite(idleDelta) || !Number.isFinite(totalDelta)) return null
  return clamp(100 * (1 - idleDelta / totalDelta), 0, 100)
}

/** Per-logical-core tick counters, in the same shape as `cpuTimes()`. */
export function cpuCoreTimes(cpus = os.cpus()) {
  return cpus.map(cpu => {
    const times = cpu.times ?? {}
    return {
      idle: Number(times.idle) || 0,
      total: (Number(times.user) || 0) + (Number(times.nice) || 0)
        + (Number(times.sys) || 0) + (Number(times.irq) || 0) + (Number(times.idle) || 0),
    }
  })
}

/** Per-core busy percentage between two `cpuCoreTimes()` snapshots. */
export function perCoreCpuUsage(previous, current) {
  if (!Array.isArray(previous) || !Array.isArray(current)) return null
  const count = Math.min(previous.length, current.length)
  if (count === 0) return null
  const usage = []
  for (let index = 0; index < count; index += 1) {
    usage.push(cpuUsage(previous[index], current[index]))
  }
  return usage
}

/** Parse `nvidia-smi --query-gpu=... --format=csv,noheader,nounits` output. */
export function parseNvidiaSmi(stdout) {
  const gpus = []
  for (const rawLine of String(stdout ?? '').split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    const parts = line.split(',').map(part => part.trim())
    const gpuName = cleanText(parts[0])
    if (!gpuName) continue
    const utilization = numberOrNull(parts[1])
    const memoryUsed = numberOrNull(parts[2])
    const memoryTotal = numberOrNull(parts[3])
    const temperature = numberOrNull(parts[4])
    const power = numberOrNull(parts[5])
    const powerLimit = numberOrNull(parts[6])
    gpus.push({
      name: gpuName,
      percent: utilization === null ? null : roundMetric(clamp(utilization, 0, 100), 1),
      memoryUsedBytes: memoryUsed === null ? null : Math.round(memoryUsed * MIB),
      memoryTotalBytes: memoryTotal === null ? null : Math.round(memoryTotal * MIB),
      temperatureC: temperature === null ? null : roundMetric(temperature, 1),
      powerW: power === null ? null : roundMetric(power, 1),
      powerLimitW: powerLimit === null ? null : roundMetric(powerLimit, 1),
    })
  }
  return gpus
}

/** Per-interface Linux receive/transmit byte counters, skipping loopback. */
export function parseProcNetDevInterfaces(text) {
  const interfaces = []
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const separator = rawLine.indexOf(':')
    if (separator < 0) continue
    const name = rawLine.slice(0, separator).trim()
    if (!name || name === 'lo') continue
    const fields = rawLine.slice(separator + 1).trim().split(/\s+/).map(Number)
    if (fields.length < 16 || !Number.isFinite(fields[0]) || !Number.isFinite(fields[8])) continue
    interfaces.push({ name, rx: fields[0], tx: fields[8] })
  }
  return interfaces
}

/** Sum receive/transmit byte counters from Linux `/proc/net/dev`, skipping loopback. */
export function parseProcNetDev(text) {
  let rx = 0
  let tx = 0
  for (const iface of parseProcNetDevInterfaces(text)) {
    rx += iface.rx
    tx += iface.tx
  }
  return { rx, tx }
}

/** Pick the IPv4 default interface from Linux `/proc/net/route` (lowest metric). */
export function parseProcNetRoute(text) {
  let best = null
  for (const rawLine of String(text ?? '').split(/\r?\n/)) {
    const fields = rawLine.trim().split(/\s+/)
    if (fields.length < 8 || fields[1] !== '00000000' || fields[7] !== '00000000') continue
    if ((Number.parseInt(fields[3], 16) & 1) === 0) continue
    const metric = Number(fields[6])
    if (!Number.isFinite(metric)) continue
    if (best === null || metric < best.metric) best = { name: fields[0], metric }
  }
  return best === null ? null : best.name
}

async function queryNvidiaGpus() {
  try {
    const { stdout } = await execFileAsync('nvidia-smi', GPU_ARGS, {
      timeout: 4000,
      windowsHide: true,
      encoding: 'utf8',
      maxBuffer: 1024 * 1024,
    })
    const gpus = parseNvidiaSmi(stdout)
    return gpus.length > 0 ? gpus : null
  } catch {
    return null
  }
}

async function queryWindowsGpuNames() {
  try {
    const { stdout } = await execFileAsync('powershell.exe', [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-Command',
      '[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false); Get-CimInstance Win32_VideoController | Select-Object Name | ConvertTo-Json -Compress',
    ], {
      timeout: 6000,
      windowsHide: true,
      encoding: 'utf8',
      maxBuffer: 256 * 1024,
    })
    const raw = stripBom(stdout).trim()
    if (!raw) return []
    const parsed = JSON.parse(raw)
    const rows = Array.isArray(parsed) ? parsed : [parsed]
    const names = rows.map(row => cleanText(row?.Name)).filter(Boolean)
    const physical = names.filter(name => !/virtual|remote|basic display|oray|todesk|gameviewer|parsec|displaylink|iddriver/i.test(name))
    return physical.length > 0 ? physical : names
  } catch {
    return []
  }
}

async function detectGpu(platform) {
  const nvidia = await queryNvidiaGpus()
  if (nvidia !== null) return { source: 'nvidia-smi', gpus: nvidia }
  if (platform === 'win32') {
    const names = await queryWindowsGpuNames()
    if (names.length > 0) {
      return {
        source: 'name-only',
        gpus: names.map(gpuName => ({
          name: gpuName,
          percent: null,
          memoryUsedBytes: null,
          memoryTotalBytes: null,
          temperatureC: null,
          powerW: null,
          powerLimitW: null,
        })),
      }
    }
  }
  return { source: 'unavailable', gpus: [] }
}

function windowsFallbackRoots() {
  const systemDrive = String(process.env.SystemDrive || 'C:').toUpperCase()
  const id = /^[A-Z]:$/.test(systemDrive) ? systemDrive : 'C:'
  return [{ id, root: `${id}\\`, label: '' }]
}

/** Find fixed local disks and their labels. Only called once per monitor start. */
export async function discoverDiskRoots(platform = process.platform) {
  if (platform !== 'win32') {
    return [{ id: '/', root: '/', label: '' }]
  }

  try {
    const { stdout } = await execFileAsync('powershell.exe', [
      '-NoLogo', '-NoProfile', '-NonInteractive', '-Command',
      '[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false); Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | Select-Object DeviceID,VolumeName | ConvertTo-Json -Compress',
    ], {
      timeout: 6000,
      windowsHide: true,
      encoding: 'utf8',
      maxBuffer: 256 * 1024,
    })
    const raw = stripBom(stdout).trim()
    const parsed = raw ? JSON.parse(raw) : []
    const rows = Array.isArray(parsed) ? parsed : [parsed]
    const seen = new Set()
    const roots = []
    for (const row of rows) {
      const id = String(row?.DeviceID ?? '').trim().toUpperCase()
      if (!/^[A-Z]:$/.test(id) || seen.has(id)) continue
      seen.add(id)
      roots.push({
        id,
        root: `${id}\\`,
        label: typeof row?.VolumeName === 'string' ? row.VolumeName.trim() : '',
      })
    }
    if (roots.length > 0) {
      const systemDrive = String(process.env.SystemDrive || 'C:').toUpperCase()
      roots.sort((left, right) => (
        Number(right.id === systemDrive) - Number(left.id === systemDrive)
        || left.id.localeCompare(right.id)
      ))
      return roots
    }
  } catch {
    // Fall through to the always-present system-drive fallback.
  }
  return windowsFallbackRoots()
}

/** Read current usage for each discovered disk. */
export async function sampleDisks(roots) {
  const disks = []
  for (const entry of roots) {
    try {
      const stats = await statfs(entry.root)
      const totalBytes = Number(stats.blocks) * Number(stats.bsize)
      const freeBytes = Number(stats.bfree) * Number(stats.bsize)
      if (!Number.isFinite(totalBytes) || totalBytes <= 0) continue
      const boundedFree = clamp(Number.isFinite(freeBytes) ? freeBytes : 0, 0, totalBytes)
      const usedBytes = totalBytes - boundedFree
      disks.push({
        id: entry.id,
        label: entry.label || null,
        totalBytes: Math.round(totalBytes),
        usedBytes: Math.round(usedBytes),
        freeBytes: Math.round(boundedFree),
        percent: roundMetric((usedBytes / totalBytes) * 100, 1),
      })
    } catch {
      // A drive can disappear between discovery and a later sample; omit it.
    }
  }
  return disks
}

function normalizeWindowsAdapters(rows) {
  if (!Array.isArray(rows)) return null
  const adapters = []
  const seen = new Set()
  for (const row of rows) {
    const name = cleanText(row?.n)
    const rx = numberOrNull(row?.r)
    const tx = numberOrNull(row?.s)
    if (!name || rx === null || tx === null || seen.has(name)) continue
    seen.add(name)
    adapters.push({ name, rx, tx })
  }
  return adapters
}

export function parseWindowsDiskIo(rows) {
  const diskIo = new Map()
  if (!Array.isArray(rows)) return diskIo
  for (const row of rows) {
    const id = String(row?.n ?? '').trim().toUpperCase()
    const read = numberOrNull(row?.r)
    const write = numberOrNull(row?.w)
    const readLatencyMs = numberOrNull(row?.rl)
    const writeLatencyMs = numberOrNull(row?.wl)
    const queueLength = numberOrNull(row?.q)
    if (!/^[A-Z]:$/.test(id) || read === null || write === null) continue
    diskIo.set(id, {
      readBps: Math.max(0, read),
      writeBps: Math.max(0, write),
      readLatencyMs: readLatencyMs === null ? null : Math.max(0, readLatencyMs),
      writeLatencyMs: writeLatencyMs === null ? null : Math.max(0, writeLatencyMs),
      queueLength: queueLength === null ? null : Math.max(0, queueLength),
    })
  }
  return diskIo
}

function parseWindowsMemory(raw) {
  if (!raw || typeof raw !== 'object') return null
  const available = numberOrNull(raw.availableBytes)
  const cache = numberOrNull(raw.cacheBytes)
  const committed = numberOrNull(raw.committedBytes)
  const limit = numberOrNull(raw.commitLimitBytes)
  if (available === null && cache === null && committed === null && limit === null) return null
  return {
    availableBytes: available === null ? null : Math.max(0, available),
    cacheBytes: cache === null ? null : Math.max(0, cache),
    committedBytes: committed === null ? null : Math.max(0, committed),
    commitLimitBytes: limit === null ? null : Math.max(0, limit),
  }
}

function normalizeWindowsProcesses(rows) {
  if (!Array.isArray(rows)) return []
  const processes = []
  for (const row of rows) {
    const name = cleanText(row?.n)
    const pid = numberOrNull(row?.p)
    const cpu = numberOrNull(row?.c)
    const memory = numberOrNull(row?.m)
    const startedAt = numberOrNull(row?.s)
    if (!name || pid === null || !Number.isInteger(pid) || pid < 0) continue
    processes.push({
      name,
      pid,
      cpuPercent: cpu === null ? null : roundMetric(clamp(cpu, 0, 100), 1),
      memoryBytes: memory === null ? null : Math.round(Math.max(0, memory)),
      startedAt: startedAt === null || startedAt <= 0 ? null : Math.round(startedAt),
    })
    if (processes.length >= 3) break
  }
  return processes
}

function parseWindowsEnergy(raw, gpuEnergyWh, gpuSupportedDevices, gpuTotalDevices) {
  const cpu = raw && typeof raw === 'object' ? raw : null
  const cpuWh = cpu === null ? null : numberOrNull(cpu.e)
  const powerMw = cpu === null ? null : numberOrNull(cpu.p)
  const gpuWh = numberOrNull(gpuEnergyWh)
  const validCpu = cpuWh !== null && cpuWh >= 0
  const validGpu = gpuWh !== null && gpuWh >= 0
  if (!validCpu && !validGpu) return null
  const supported = numberOrNull(gpuSupportedDevices)
  const total = numberOrNull(gpuTotalDevices)
  return {
    energyWh: validCpu ? cpuWh : null,
    powerW: powerMw === null ? null : Math.max(0, powerMw / 1000),
    gpuEnergyWh: validGpu ? gpuWh : null,
    gpuSupportedDevices: supported === null ? null : Math.max(0, Math.round(supported)),
    gpuTotalDevices: total === null ? null : Math.max(0, Math.round(total)),
  }
}

function combinedEnergyWh(energy) {
  if (!energy) return null
  const parts = [energy.energyWh, energy.gpuEnergyWh].filter(value => Number.isFinite(value))
  if (parts.length === 0) return null
  return parts.reduce((sum, value) => sum + value, 0)
}

export function buildWindowsNetworkScript(intervalMs = 1000) {
  const safeInterval = Math.min(60_000, Math.max(1000, Math.round(Number(intervalMs) || 1000)))
  return WINDOWS_NETWORK_SCRIPT.replace('$interval = 1000', `$interval = ${safeInterval}`)
}

function startWindowsNetwork({ onSample, onError, intervalMs = 1000 }) {
  let child = null
  let stopped = false
  let retryTimer = null
  let buffer = ''
  let last = null
  let cancelWatchdog = null
  const helperIntervalMs = Math.min(60_000, Math.max(1000, Math.round(Number(intervalMs) || 1000)))
  const stallTimeoutMs = Math.max(WINDOWS_NETWORK_STALL_MS, helperIntervalMs * 3 + 1000)
  const encoded = Buffer.from(buildWindowsNetworkScript(helperIntervalMs), 'utf16le').toString('base64')

  function scheduleRetry() {
    if (stopped || retryTimer !== null) return
    retryTimer = setTimeout(() => {
      retryTimer = null
      launch()
    }, WINDOWS_NETWORK_RETRY_MS)
  }

  function feed(line) {
    const text = line.trim()
    if (!text) return
    let message
    try {
      message = JSON.parse(text)
    } catch {
      onError(new Error('Windows network sampler returned invalid JSON'))
      return
    }
    if (!message || typeof message !== 'object') return
    if (typeof message.error === 'string') {
      onError(new Error(`Windows network sampler: ${message.error}`))
      return
    }
    const time = Number(message.t)
    if (!Number.isFinite(time)) return
    const adapters = normalizeWindowsAdapters(message.i)
    if (adapters === null) return
    let rx = 0
    let tx = 0
    for (const adapter of adapters) {
      rx += adapter.rx
      tx += adapter.tx
    }
    let sample = {
      downBps: null,
      upBps: null,
      interfaces: adapters.map(adapter => ({ name: adapter.name, downBps: null, upBps: null })),
    }
    if (last !== null && time > last.time) {
      const elapsedSeconds = (time - last.time) / 1000
      const down = (rx - last.rx) / elapsedSeconds
      const up = (tx - last.tx) / elapsedSeconds
      if (Number.isFinite(down) && Number.isFinite(up) && down >= 0 && up >= 0) {
        sample.downBps = down
        sample.upBps = up
      }
      sample.interfaces = adapters.map(adapter => {
        const previous = last.interfaces.get(adapter.name)
        if (!previous) return { name: adapter.name, downBps: null, upBps: null }
        const interfaceDown = (adapter.rx - previous.rx) / elapsedSeconds
        const interfaceUp = (adapter.tx - previous.tx) / elapsedSeconds
        if (!Number.isFinite(interfaceDown) || !Number.isFinite(interfaceUp)
          || interfaceDown < 0 || interfaceUp < 0) {
          return { name: adapter.name, downBps: null, upBps: null }
        }
        return { name: adapter.name, downBps: interfaceDown, upBps: interfaceUp }
      })
    }
    if (Array.isArray(message.d)) sample.disks = parseWindowsDiskIo(message.d)
    const memory = parseWindowsMemory(message.m)
    if (memory !== null) sample.memory = memory
    if (Array.isArray(message.pc) || Array.isArray(message.pm)) {
      sample.processes = {
        topCpu: normalizeWindowsProcesses(message.pc),
        topMemory: normalizeWindowsProcesses(message.pm),
      }
    }
    const energy = parseWindowsEnergy(message.em, message.ge, message.gdc, message.gdt)
    if (energy !== null) sample.energy = energy
    if (typeof message.default === 'string' && message.default.trim()) {
      sample.defaultInterface = cleanText(message.default)
    }
    last = {
      time,
      rx,
      tx,
      interfaces: new Map(adapters.map(adapter => [adapter.name, adapter])),
    }
    onSample(sample)
  }

  function launch() {
    if (stopped) return
    buffer = ''
    last = null
    let proc
    try {
      proc = spawn('powershell.exe', [
        '-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', encoded,
      ], {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
    } catch (error) {
      onError(error)
      scheduleRetry()
      return
    }

    child = proc
    let finished = false
    let watchdog = null

    function cancelTimer() {
      if (watchdog !== null) {
        clearTimeout(watchdog)
        watchdog = null
      }
      if (cancelWatchdog === cancelTimer) cancelWatchdog = null
    }

    function finish(error) {
      if (finished) return
      finished = true
      cancelTimer()
      if (child === proc) child = null
      if (!stopped) {
        onError(error ?? new Error('Windows network sampler stopped'))
        scheduleRetry()
      }
    }

    function armWatchdog(timeoutMs = WINDOWS_NETWORK_STALL_MS) {
      if (finished) return
      if (watchdog !== null) clearTimeout(watchdog)
      watchdog = setTimeout(() => {
        watchdog = null
        finish(new Error('Windows network sampler stopped responding'))
        try {
          proc.kill()
        } catch {
          // The helper already exited.
        }
      }, timeoutMs)
    }

    cancelWatchdog = cancelTimer
    proc.stdout.setEncoding('utf8')
    proc.stdout.on('data', chunk => {
      if (finished) return
      armWatchdog(stallTimeoutMs)
      buffer += chunk
      let newline = buffer.indexOf('\n')
      while (newline >= 0) {
        const line = buffer.slice(0, newline)
        buffer = buffer.slice(newline + 1)
        feed(line)
        newline = buffer.indexOf('\n')
      }
    })
    proc.stderr.on('data', () => {})

    proc.once('error', finish)
    proc.once('exit', () => {
      if (finished) return
      if (buffer.trim()) feed(buffer)
      buffer = ''
      finish()
    })
    armWatchdog(WINDOWS_NETWORK_STARTUP_MS)
  }

  launch()
  return {
    stop() {
      stopped = true
      cancelWatchdog?.()
      cancelWatchdog = null
      if (retryTimer !== null) {
        clearTimeout(retryTimer)
        retryTimer = null
      }
      const proc = child
      child = null
      if (proc !== null) {
        try {
          proc.kill()
        } catch {
          // The helper already exited.
        }
      }
    },
  }
}

/** Minimal, JSON-safe snapshot used before the first sample completes. */
export function emptySnapshot(platform = process.platform) {
  return {
    ts: 0,
    ready: false,
    stale: false,
    cpu: { model: '', cores: os.cpus().length, percent: null, perCore: null },
    memory: {
      totalBytes: os.totalmem(),
      usedBytes: null,
      freeBytes: null,
      percent: null,
      availableBytes: null,
      cacheBytes: null,
      committedBytes: null,
      commitLimitBytes: null,
    },
    disks: [],
    gpu: { source: 'loading', gpus: [] },
    network: {
      downBps: null,
      upBps: null,
      supported: platform === 'win32' || platform === 'linux',
      error: false,
      defaultInterface: null,
      interfaces: [],
    },
    processes: { supported: platform === 'win32', topCpu: [], topMemory: [] },
    energy: {
      supported: false,
      cpuSupported: false,
      gpuSupported: false,
      cpuSinceBootWh: null,
      gpuSinceDriverWh: null,
      combinedSinceBootWh: null,
      sinceResetWh: null,
      cpuPowerW: null,
      gpuSupportedDevices: null,
      gpuTotalDevices: null,
      priceYuanPerKwh: 0.5,
      monitorStartedAt: null,
      observedMs: null,
      cpuBootAt: null,
      resetAt: null,
    },
  }
}

export class SystemMonitor {
  constructor({
    platform = process.platform,
    intervalMs = 2000,
    firstDelayMs = 400,
    logger = console,
    getElectricityPrice = null,
    getSamplingIntervalMs = null,
    onSample = null,
  } = {}) {
    this.platform = platform
    this.intervalMs = intervalMs
    this.firstDelayMs = firstDelayMs
    this.logger = logger
    this.getElectricityPrice = getElectricityPrice
    this.getSamplingIntervalMs = getSamplingIntervalMs
    this.onSample = onSample

    this.started = false
    this.stopped = false
    this.collecting = false
    this.warned = false
    this.latest = null
    this.ready = null
    this.resolveReady = null
    this.timer = null
    this.interval = null
    this.networkHelper = null
    this.networkHelperIntervalMs = 0
    this.launchWindowsHelper = null
    this.diskRoots = null
    this.gpu = null
    this.gpuUpdatedAt = 0
    this.gpuReady = null
    this.cpuSnapshot = null
    this.cpuCoreSnapshot = null
    this.extendedMemory = null
    this.extendedDiskIo = new Map()
    this.processes = { supported: platform === 'win32', topCpu: [], topMemory: [] }
    this.energy = null
    this.energyBaselineWh = null
    this.energyResetAt = null
    this.startedAt = null
    this.bootAt = null
    this.linuxNetworkPrevious = null
    this.network = {
      downBps: null,
      upBps: null,
      supported: platform === 'win32' || platform === 'linux',
      error: false,
      defaultInterface: null,
      interfaces: [],
    }
  }

  warn(error) {
    if (this.warned) return
    this.warned = true
    try {
      this.logger?.warn?.('[system-monitor]', error?.message ?? error)
    } catch {
      // Logging must never break sampling.
    }
  }

  samplingIntervalMs() {
    if (typeof this.getSamplingIntervalMs === 'function') {
      try {
        const configured = Number(this.getSamplingIntervalMs())
        if (Number.isFinite(configured) && configured >= 250 && configured <= 60_000) {
          return Math.round(configured)
        }
      } catch {
        // Fall through to the startup interval.
      }
    }
    return this.intervalMs
  }

  scheduleNextSample(delayMs) {
    if (this.stopped) return
    this.interval = setTimeout(async () => {
      this.interval = null
      if (this.stopped) return
      await this.sample()
      if (!this.stopped) this.scheduleNextSample(this.samplingIntervalMs())
    }, Math.max(250, delayMs))
  }

  requestImmediateSample() {
    if (!this.started || this.stopped || this.collecting) return
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
    if (this.interval !== null) {
      clearTimeout(this.interval)
      this.interval = null
    }
    this.scheduleNextSample(0)
  }

  start() {
    if (this.started) return
    this.started = true
    this.stopped = false
    this.startedAt = Date.now()
    this.bootAt = Math.round(this.startedAt - os.uptime() * 1000)
    const cpus = os.cpus()
    this.cpuSnapshot = cpuTimes(cpus)
    this.cpuCoreSnapshot = cpuCoreTimes(cpus)
    this.ready = new Promise(resolve => { this.resolveReady = resolve })

    this.diskRoots = discoverDiskRoots(this.platform).catch(error => {
      this.warn(error)
      return this.platform === 'win32' ? windowsFallbackRoots() : [{ id: '/', root: '/', label: '' }]
    })

    this.gpuReady = detectGpu(this.platform).catch(error => {
      this.warn(error)
      return { source: 'unavailable', gpus: [] }
    })
    this.gpuReady.then(gpu => {
      if (this.gpu === null) {
        this.gpu = gpu
        this.gpuUpdatedAt = Date.now()
      }
    })

    if (this.platform === 'win32') {
      this.launchWindowsHelper = intervalMs => {
        this.networkHelper = startWindowsNetwork({
          intervalMs,
          onSample: sample => {
            this.network = {
              ...this.network,
              downBps: sample.downBps,
              upBps: sample.upBps,
              interfaces: sample.interfaces ?? this.network.interfaces,
              defaultInterface: sample.defaultInterface ?? this.network.defaultInterface ?? null,
              supported: true,
              error: false,
            }
            if (sample.memory !== undefined) this.extendedMemory = sample.memory
            if (sample.disks !== undefined) this.extendedDiskIo = sample.disks
            if (sample.processes !== undefined) {
              this.processes = {
                supported: true,
                topCpu: sample.processes.topCpu,
                topMemory: sample.processes.topMemory,
              }
            }
            if (sample.energy !== undefined) this.energy = sample.energy
          },
          onError: error => {
            this.network = {
              downBps: null,
              upBps: null,
              supported: this.network.supported,
              error: true,
              defaultInterface: null,
              interfaces: [],
            }
            this.extendedMemory = null
            this.extendedDiskIo = new Map()
            this.processes = { supported: this.platform === 'win32', topCpu: [], topMemory: [] }
            this.energy = null
            this.warn(error)
          },
        })
      }
      this.networkHelperIntervalMs = Math.max(1000, this.samplingIntervalMs())
      this.launchWindowsHelper(this.networkHelperIntervalMs)
    }

    this.timer = setTimeout(async () => {
      this.timer = null
      if (this.stopped) return
      await this.sample()
      if (!this.stopped) this.scheduleNextSample(this.samplingIntervalMs())
    }, this.firstDelayMs)
  }

  stop() {
    this.stopped = true
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
    if (this.interval !== null) {
      clearTimeout(this.interval)
      this.interval = null
    }
    if (this.networkHelper !== null) {
      this.networkHelper.stop()
      this.networkHelper = null
    }
  }

  /** Start a fresh energy baseline and let clients clear their trend history. */
  resetStatistics() {
    const resetAt = Date.now()
    this.energyBaselineWh = combinedEnergyWh(this.energy)
    this.energyResetAt = resetAt
    return { resetAt }
  }

  sampleLinuxNetwork(now) {
    try {
      const interfaces = parseProcNetDevInterfaces(readFileSync('/proc/net/dev', 'utf8'))
      if (this.network.defaultInterface === null) {
        try {
          this.network.defaultInterface = parseProcNetRoute(readFileSync('/proc/net/route', 'utf8'))
        } catch {
          // The route table is optional; per-interface rates still work without it.
        }
      }
      let rx = 0
      let tx = 0
      for (const iface of interfaces) {
        rx += iface.rx
        tx += iface.tx
      }
      const previous = this.linuxNetworkPrevious
      this.linuxNetworkPrevious = {
        rx,
        tx,
        at: now,
        byName: new Map(interfaces.map(iface => [iface.name, iface])),
      }
      this.network = {
        ...this.network,
        supported: true,
        error: false,
        interfaces: interfaces.map(iface => ({ name: iface.name, downBps: null, upBps: null })),
      }
      if (previous === null || !(now > previous.at)) return
      const elapsedSeconds = (now - previous.at) / 1000
      const down = (rx - previous.rx) / elapsedSeconds
      const up = (tx - previous.tx) / elapsedSeconds
      const interfaceRates = interfaces.map(iface => {
        const before = previous.byName.get(iface.name)
        if (!before) return { name: iface.name, downBps: null, upBps: null }
        const interfaceDown = (iface.rx - before.rx) / elapsedSeconds
        const interfaceUp = (iface.tx - before.tx) / elapsedSeconds
        if (!Number.isFinite(interfaceDown) || !Number.isFinite(interfaceUp)
          || interfaceDown < 0 || interfaceUp < 0) {
          return { name: iface.name, downBps: null, upBps: null }
        }
        return { name: iface.name, downBps: interfaceDown, upBps: interfaceUp }
      })
      this.network.interfaces = interfaceRates
      if (Number.isFinite(down) && Number.isFinite(up) && down >= 0 && up >= 0) {
        this.network = {
          downBps: down,
          upBps: up,
          supported: true,
          error: false,
          defaultInterface: this.network.defaultInterface,
          interfaces: interfaceRates,
        }
      } else {
        this.network = {
          downBps: null,
          upBps: null,
          supported: true,
          error: false,
          defaultInterface: this.network.defaultInterface,
          interfaces: interfaceRates,
        }
      }
    } catch (error) {
      this.network = {
        downBps: null,
        upBps: null,
        supported: true,
        error: true,
        defaultInterface: this.network.defaultInterface ?? null,
        interfaces: [],
      }
      this.warn(error)
    }
  }

  async sample() {
    if (this.collecting || this.stopped) return this.latest
    this.collecting = true
    try {
      if (this.platform === 'win32' && this.launchWindowsHelper !== null) {
        const desiredInterval = Math.max(1000, this.samplingIntervalMs())
        if (desiredInterval !== this.networkHelperIntervalMs) {
          this.networkHelper?.stop()
          this.networkHelper = null
          this.networkHelperIntervalMs = desiredInterval
          this.launchWindowsHelper(desiredInterval)
        }
      }
      const now = Date.now()
      const cpus = os.cpus()
      const currentCpu = cpuTimes(cpus)
      const currentCores = cpuCoreTimes(cpus)
      const cpuPercent = this.cpuSnapshot === null ? null : cpuUsage(this.cpuSnapshot, currentCpu)
      const cpuPerCore = this.cpuCoreSnapshot === null
        ? null
        : perCoreCpuUsage(this.cpuCoreSnapshot, currentCores)
      this.cpuSnapshot = currentCpu
      this.cpuCoreSnapshot = currentCores

      const totalMemory = os.totalmem()
      const platformMemory = this.extendedMemory ?? {}
      const availableMemory = clamp(
        Number.isFinite(platformMemory.availableBytes) ? platformMemory.availableBytes : os.freemem(),
        0,
        totalMemory,
      )
      const usedMemory = Math.max(0, totalMemory - availableMemory)
      const memory = {
        totalBytes: Math.round(totalMemory),
        usedBytes: Math.round(usedMemory),
        freeBytes: Math.round(availableMemory),
        availableBytes: Math.round(availableMemory),
        cacheBytes: nonNegativeRoundedOrNull(platformMemory.cacheBytes),
        committedBytes: nonNegativeRoundedOrNull(platformMemory.committedBytes),
        commitLimitBytes: nonNegativeRoundedOrNull(platformMemory.commitLimitBytes),
        percent: totalMemory > 0 ? roundMetric(clamp((usedMemory / totalMemory) * 100, 0, 100), 1) : 0,
      }

      const roots = await this.diskRoots
      const disks = await sampleDisks(roots)
      for (const disk of disks) {
        const io = this.extendedDiskIo.get(disk.id)
        disk.readBps = io ? nonNegativeRoundedOrNull(io.readBps) : null
        disk.writeBps = io ? nonNegativeRoundedOrNull(io.writeBps) : null
        disk.readLatencyMs = io ? nonNegativeRoundedOrNull(io.readLatencyMs) : null
        disk.writeLatencyMs = io ? nonNegativeRoundedOrNull(io.writeLatencyMs) : null
        disk.queueLength = io ? nonNegativeRoundedOrNull(io.queueLength) : null
      }

      let gpu = this.gpu ?? { source: 'loading', gpus: [] }
      if (gpu.source === 'nvidia-smi' && now - this.gpuUpdatedAt >= 700) {
        const refreshed = await queryNvidiaGpus()
        if (refreshed !== null) {
          gpu = { source: 'nvidia-smi', gpus: refreshed, error: false }
          this.gpu = gpu
          this.gpuUpdatedAt = Date.now()
        } else {
          gpu = {
            source: 'nvidia-smi',
            error: true,
            gpus: gpu.gpus.map(item => ({
              ...item,
              percent: null,
              memoryUsedBytes: null,
              memoryTotalBytes: null,
              temperatureC: null,
              powerW: null,
              powerLimitW: null,
            })),
          }
          this.gpu = gpu
        }
      }

      if (this.platform === 'linux') this.sampleLinuxNetwork(now)
      if (this.stopped) return this.latest

      const combinedWh = combinedEnergyWh(this.energy)
      if (combinedWh !== null && this.energyResetAt !== null && this.energyBaselineWh === null) {
        this.energyBaselineWh = combinedWh
      }
      if (combinedWh !== null && this.energyBaselineWh !== null && combinedWh < this.energyBaselineWh) {
        this.energyBaselineWh = combinedWh
      }
      const cpuEnergyWh = this.energy !== null && Number.isFinite(this.energy.energyWh)
        ? this.energy.energyWh
        : null
      const gpuEnergyWh = this.energy !== null && Number.isFinite(this.energy.gpuEnergyWh)
        ? this.energy.gpuEnergyWh
        : null
      let electricityPrice = 0.5
      if (typeof this.getElectricityPrice === 'function') {
        try {
          const candidate = Number(this.getElectricityPrice())
          if (Number.isFinite(candidate) && candidate >= 0 && candidate <= 100) {
            electricityPrice = Math.round(candidate * 100) / 100
          }
        } catch {
          // Keep the default price when configuration cannot be read.
        }
      }
      const energy = {
        supported: combinedWh !== null,
        cpuSupported: cpuEnergyWh !== null,
        gpuSupported: gpuEnergyWh !== null,
        cpuSinceBootWh: cpuEnergyWh === null ? null : roundMetric(cpuEnergyWh, 3),
        gpuSinceDriverWh: gpuEnergyWh === null ? null : roundMetric(gpuEnergyWh, 3),
        combinedSinceBootWh: combinedWh === null ? null : roundMetric(combinedWh, 3),
        sinceResetWh: combinedWh !== null && this.energyBaselineWh !== null
          ? roundMetric(Math.max(0, combinedWh - this.energyBaselineWh), 3)
          : null,
        cpuPowerW: this.energy !== null && this.energy.powerW !== null
          ? roundMetric(this.energy.powerW, 1)
          : null,
        gpuSupportedDevices: this.energy?.gpuSupportedDevices ?? null,
        gpuTotalDevices: this.energy?.gpuTotalDevices ?? null,
        priceYuanPerKwh: electricityPrice,
        monitorStartedAt: this.startedAt,
        observedMs: this.startedAt === null ? null : Math.max(0, now - this.startedAt),
        cpuBootAt: this.bootAt,
        resetAt: this.energyResetAt ?? null,
      }
      const processes = {
        supported: this.processes.supported === true,
        topCpu: Array.isArray(this.processes.topCpu) ? this.processes.topCpu.map(entry => ({ ...entry })) : [],
        topMemory: Array.isArray(this.processes.topMemory) ? this.processes.topMemory.map(entry => ({ ...entry })) : [],
      }

      this.latest = {
        ts: now,
        ready: true,
        stale: false,
        cpu: {
          model: cleanText(cpus[0]?.model),
          cores: cpus.length,
          percent: cpuPercent === null ? null : roundMetric(clamp(cpuPercent, 0, 100), 1),
          perCore: cpuPerCore === null ? null : cpuPerCore.map(value => (
            value === null ? null : roundMetric(clamp(value, 0, 100), 1)
          )),
        },
        memory,
        disks,
        gpu: gpu ?? { source: 'unavailable', gpus: [] },
        network: {
          downBps: this.network.downBps === null ? null : Math.max(0, Math.round(this.network.downBps)),
          upBps: this.network.upBps === null ? null : Math.max(0, Math.round(this.network.upBps)),
          supported: this.network.supported,
          error: this.network.error === true,
          defaultInterface: this.network.defaultInterface ?? null,
          interfaces: Array.isArray(this.network.interfaces)
            ? this.network.interfaces.map(iface => ({
              name: iface.name,
              downBps: iface.downBps === null || iface.downBps === undefined
                ? null
                : Math.max(0, Math.round(iface.downBps)),
              upBps: iface.upBps === null || iface.upBps === undefined
                ? null
                : Math.max(0, Math.round(iface.upBps)),
            }))
            : [],
        },
        processes,
      energy,
      }
      if (typeof this.onSample === 'function') {
        try {
          this.onSample(this.latest)
        } catch (error) {
          this.warn(error)
        }
      }
      return this.latest
    } catch (error) {
      if (this.latest !== null) this.latest = { ...this.latest, stale: true }
      this.warn(error)
      return this.latest
    } finally {
      this.collecting = false
      if (this.resolveReady !== null) {
        const resolve = this.resolveReady
        this.resolveReady = null
        resolve(this.latest ?? emptySnapshot(this.platform))
      }
    }
  }

  async waitForSnapshot(timeoutMs = SNAPSHOT_TIMEOUT_MS) {
    if (this.latest !== null) return this.latest
    if (this.ready === null) return emptySnapshot(this.platform)
    let timer = null
    const fallback = new Promise(resolve => {
      timer = setTimeout(() => resolve(emptySnapshot(this.platform)), timeoutMs)
    })
    try {
      return await Promise.race([this.ready, fallback])
    } finally {
      if (timer !== null) clearTimeout(timer)
    }
  }
}
