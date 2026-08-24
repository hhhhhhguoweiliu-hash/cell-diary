param(
  [Parameter(Mandatory=$true)][string]$Url,
  [int]$Attempts = 8,
  [int]$DelaySeconds = 5
)

$ErrorActionPreference = 'Stop'
$Payload = @{ action = 'status'; sessionToken = ''; deviceId = 'microdiary-deploy-probe' } | ConvertTo-Json -Compress
$LastError = $null

function Test-SuccessPayload([string]$Text) {
  if (-not $Text) { return $false }
  if ($Text -match 'UNKNOWN_ACTION') { throw "Gateway still returns UNKNOWN_ACTION | $Text" }

  try {
    $json = $Text | ConvertFrom-Json
    if ($json.success -eq $true) { return $true }

    if ($json.body) {
      $nestedText = if ($json.body -is [string]) { $json.body } else { $json.body | ConvertTo-Json -Compress }
      $nested = $nestedText | ConvertFrom-Json
      if ($nested.success -eq $true) { return $true }
    }
  }
  catch {
    # Fall back to a conservative text check below. CloudBase may wrap the JSON body.
  }

  return $Text -match '"success"\s*:\s*true'
}

for ($i = 1; $i -le $Attempts; $i++) {
  Write-Host "Web session probe $i/$Attempts -> $Url"
  try {
    $request = @{
      Uri = $Url
      Method = 'Post'
      ContentType = 'application/json; charset=utf-8'
      Body = $Payload
      UseBasicParsing = $true
      TimeoutSec = 20
    }
    $response = Invoke-WebRequest @request

    $text = [string]$response.Content
    if (Test-SuccessPayload $text) {
      Write-Host 'Web session gateway probe passed.' -ForegroundColor Green
      return
    }

    $preview = if ($text.Length -gt 4000) { $text.Substring(0,4000) } else { $text }
    throw "Unexpected gateway response: $preview"
  }
  catch {
    $message = $_.Exception.Message
    $detail = [string]$_.ErrorDetails.Message
    if ($detail.Length -gt 4000) { $detail = $detail.Substring(0,4000) }
    $LastError = if ($detail) { "$message | $detail" } else { $message }
    Write-Host "Probe failed: $LastError" -ForegroundColor Yellow
    if ($LastError -match 'UNKNOWN_ACTION') {
      throw "WEB_SESSION_PROBE_FAILED: $LastError"
    }
    if ($i -lt $Attempts) { Start-Sleep -Seconds $DelaySeconds }
  }
}

throw "WEB_SESSION_PROBE_FAILED: $LastError"
