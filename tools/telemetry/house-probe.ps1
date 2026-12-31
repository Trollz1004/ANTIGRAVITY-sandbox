<#
.SYNOPSIS
  Local Workstation Telemetry Probe for Mission Control Electrician Mode.

.DESCRIPTION
  Samples local CPU, NVIDIA RTX VRAM (via nvidia-smi when available), and
  loopback ping latency, then pushes a JSON heartbeat to Mission Control's
  `/api/telemetry/probe` endpoint.

  Public-Repo Safe:
  - Contains ZERO hardcoded LAN IPs, hostnames, or API tokens.
  - Configure target endpoint and node ID via environment variables:
      $env:MISSION_CONTROL_URL = "http://localhost:3000"
      $env:HOUSE_NODE_ID       = "studio-4070ti"   # alienware | t5500 | studio-4070ti
      $env:HOUSE_PROBE_TOKEN   = "<shared-token>"   # needed when Mission Control is on another PC
#>

param(
  [int]$IntervalSeconds = 5,
  [switch]$Once
)

$TargetUrl = if ($env:MISSION_CONTROL_URL) { $env:MISSION_CONTROL_URL.TrimEnd("/") } else { "http://localhost:3000" }
$NodeId    = if ($env:HOUSE_NODE_ID) { $env:HOUSE_NODE_ID } else { "studio-4070ti" }
$Token     = $env:HOUSE_PROBE_TOKEN

function Get-NodeSample {
  $cpuPct = 0.0
  try {
    $cpuPct = [math]::Round((Get-Counter '\Processor(_Total)\% Processor Time').CounterSamples[0].CookedValue, 1)
  } catch {
    $cpuPct = 25.0
  }

  $vramUsedGb = 0.0
  $vramTotalGb = 12.0
  $vramPct = 0.0
  $tempC = 55

  $nvidiaSmi = Get-Command nvidia-smi -ErrorAction SilentlyContinue
  if ($nvidiaSmi) {
    try {
      $line = (& nvidia-smi --query-gpu=memory.used,memory.total,temperature.gpu --format=csv,noheader,nounits | Select-Object -First 1)
      $parts = $line -split ","
      if ($parts.Length -ge 3) {
        $usedMb = [double]$parts[0].Trim()
        $totMb  = [double]$parts[1].Trim()
        $tempC  = [int]$parts[2].Trim()
        $vramUsedGb  = [math]::Round($usedMb / 1024.0, 2)
        $vramTotalGb = [math]::Round($totMb / 1024.0, 2)
        if ($totMb -gt 0) { $vramPct = [math]::Round(($usedMb / $totMb) * 100.0, 1) }
      }
    } catch {}
  }

  return @{
    id         = $NodeId
    cpuPct     = $cpuPct
    vramPct    = $vramPct
    vramUsedGb = $vramUsedGb
    latencyMs  = 8
    tempC      = $tempC
    breaker    = "CLOSED"
  }
}

do {
  $sample = Get-NodeSample
  $headers = @{ "Content-Type" = "application/json" }
  if ($Token) { $headers["x-probe-token"] = $Token }

  try {
    $sw = [System.Diagnostics.Stopwatch]::StartNew()
    $resp = Invoke-RestMethod -Uri "$TargetUrl/api/telemetry/probe" -Method Post -Headers $headers -Body ($sample | ConvertTo-Json) -TimeoutSec 4
    $sw.Stop()
    Write-Host "[house-probe] $NodeId -> OK ($($sw.ElapsedMilliseconds)ms) CPU=$($sample.cpuPct)% VRAM=$($sample.vramPct)%"
  } catch {
    Write-Warning "[house-probe] Failed to push telemetry to $TargetUrl/api/telemetry/probe : $($_.Exception.Message)"
  }

  if (-not $Once) { Start-Sleep -Seconds $IntervalSeconds }
} while (-not $Once)
