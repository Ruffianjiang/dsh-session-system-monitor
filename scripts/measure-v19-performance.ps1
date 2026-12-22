param(
  [int]$WarmupSeconds = 60,
  [int]$SampleSeconds = 30,
  [double]$MaxCpuPercent = 6,
  [double]$MaxRssMB = 190,
  [double]$MaxWriteMBPerHour = 12
)

$ErrorActionPreference = 'Stop'
if ($WarmupSeconds -lt 0 -or $SampleSeconds -lt 5) { throw 'Use WarmupSeconds >= 0 and SampleSeconds >= 5.' }

function Find-MonitorHelper {
  $candidates = Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" | Where-Object {
    $_.CommandLine -match '-EncodedCommand\s+(\S+)'
  }
  foreach ($candidate in $candidates) {
    if ($candidate.CommandLine -notmatch '-EncodedCommand\s+(\S+)') { continue }
    try {
      $decoded = [Text.Encoding]::Unicode.GetString([Convert]::FromBase64String($Matches[1]))
      if ($decoded -match 'Get-NetAdapterStatistics' -and $decoded -match 'DshNvmlEnergy') { return $candidate }
    } catch {}
  }
  return $null
}

if ($WarmupSeconds -gt 0) { Start-Sleep -Seconds $WarmupSeconds }
$helper = Find-MonitorHelper
if ($null -eq $helper) { throw 'System monitor PowerShell helper was not found. Enable the plugin, then retry.' }

$before = Get-CimInstance Win32_Process -Filter ("ProcessId={0}" -f $helper.ProcessId)
$cpuBefore = [double]$before.UserModeTime + [double]$before.KernelModeTime
$startedAt = Get-Date
Start-Sleep -Seconds $SampleSeconds
$after = Get-CimInstance Win32_Process -Filter ("ProcessId={0}" -f $helper.ProcessId)
$cpuAfter = [double]$after.UserModeTime + [double]$after.KernelModeTime
$elapsed = ((Get-Date) - $startedAt).TotalSeconds

$rawPath = Join-Path $env:USERPROFILE '.dsh\storages\session_system_monitor\raw\ring.json'
$raw = Get-Item -LiteralPath $rawPath -ErrorAction SilentlyContinue
$rawKB = if ($raw) { [math]::Round($raw.Length / 1KB, 1) } else { 0 }
$rawMB = if ($raw) { $raw.Length / 1MB } else { 0 }

$result = [pscustomobject]@{
  helperPid = [int]$helper.ProcessId
  sampleSeconds = [math]::Round($elapsed, 1)
  cpuPercentOneCore = [math]::Round((($cpuAfter - $cpuBefore) / $elapsed / 1e7) * 100, 2)
  rssMB = [math]::Round($after.WorkingSetSize / 1MB, 1)
  rawRingKB = $rawKB
  estimatedRawWriteMBPerHour = [math]::Round($rawMB * 60, 2)
  budgets = [pscustomobject]@{
    maxCpuPercentOneCore = $MaxCpuPercent
    maxRssMB = $MaxRssMB
    maxWriteMBPerHour = $MaxWriteMBPerHour
  }
}
$passed = $result.cpuPercentOneCore -le $MaxCpuPercent -and $result.rssMB -le $MaxRssMB `
  -and $result.estimatedRawWriteMBPerHour -le $MaxWriteMBPerHour
$result | Add-Member -NotePropertyName passed -NotePropertyValue $passed
$result | ConvertTo-Json -Depth 4
if (-not $passed) { exit 1 }
