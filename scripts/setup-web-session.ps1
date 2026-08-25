$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $PSScriptRoot
$EnvId = 'cloud1-d7gshvnkrf026e713'
$FunctionName = 'webDiary'
$Gateway = 'https://cloud1-d7gshvnkrf026e713-1473379473.ap-shanghai.app.tcloudbase.com/webDiary'
$FunctionDir = Join-Path $Root 'cloudfunctions\webDiary'
$ConfigFile = Join-Path $Root 'cloudbaserc.web.json'
$ToolDir = Join-Path $Root '.tools\cloudbase-cli'
$Tcb = Join-Path $ToolDir 'node_modules\.bin\tcb.cmd'
$Probe = Join-Path $PSScriptRoot 'verify-web-session.ps1'
$OnlineDir = Join-Path $ToolDir 'webDiary-online-check'
$StageDir = Join-Path $ToolDir 'webDiary-upload-stage'

Write-Host 'Micro Diary Web Session gateway setup' -ForegroundColor Green
Write-Host "Function: $FunctionDir"

Write-Host '1/7 Install CloudBase CLI locally'
New-Item -ItemType Directory -Force -Path $ToolDir | Out-Null
& npm.cmd install --prefix $ToolDir '@cloudbase/cli@latest' --no-save --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw 'CloudBase CLI install failed' }
if (-not (Test-Path $Tcb)) { throw "tcb executable not found: $Tcb" }
& $Tcb --version

Write-Host '2/7 Login to CloudBase'
& $Tcb login
if ($LASTEXITCODE -ne 0) { throw 'CloudBase login failed' }

Write-Host '3/7 Build minimal upload stage and update webDiary using ZIP mode'
if (-not (Test-Path $FunctionDir)) { throw "webDiary function directory not found: $FunctionDir" }
if (-not (Test-Path $ConfigFile)) { throw "CloudBase config file not found: $ConfigFile" }
$RequiredFiles = @('index.js','package.json')
foreach ($name in $RequiredFiles) {
  $source = Join-Path $FunctionDir $name
  if (-not (Test-Path $source)) { throw "webDiary required file missing: $source" }
}
if (Test-Path $StageDir) { Remove-Item -Recurse -Force $StageDir }
New-Item -ItemType Directory -Force -Path $StageDir | Out-Null
foreach ($name in $RequiredFiles) {
  Copy-Item -LiteralPath (Join-Path $FunctionDir $name) -Destination (Join-Path $StageDir $name) -Force
}
$StageBytes = (Get-ChildItem -Path $StageDir -File | Measure-Object -Property Length -Sum).Sum
if (-not $StageBytes) { $StageBytes = 0 }
Write-Host ("Minimal upload stage: {0:N1} KB ({1})" -f ($StageBytes / 1KB), ($RequiredFiles -join ', '))
if ($StageBytes -ge 1.4MB) { throw "WEB_DIARY_STAGE_TOO_LARGE: $StageBytes bytes" }
# Use the checked-in CloudBase config so --yes is actually non-interactive. Only the minimal stage is uploaded.
& $Tcb fn code update $FunctionName -e $EnvId --dir $StageDir --deployMode zip --config-file $ConfigFile --yes
if ($LASTEXITCODE -ne 0) { throw 'webDiary ZIP code update failed' }

Write-Host '4/7 Wait for CloudBase update to finish, then download $LATEST and verify the source'
$downloaded = $false
$lastDownload = ''
for ($i = 1; $i -le 24; $i++) {
  if (Test-Path $OnlineDir) { Remove-Item -Recurse -Force $OnlineDir }
  New-Item -ItemType Directory -Force -Path $OnlineDir | Out-Null
  Write-Host "CloudBase source check $i/24..."
  $downloadOutput = @(& $Tcb fn code download $FunctionName $OnlineDir -e $EnvId --config-file $ConfigFile 2>&1)
  $downloadExit = $LASTEXITCODE
  $lastDownload = $downloadOutput -join "`n"
  if ($downloadExit -eq 0) {
    $downloaded = $true
    break
  }
  $downloadOutput | ForEach-Object { Write-Host $_ }
  if ($i -lt 24) {
    Write-Host 'Function is still updating; retrying in 10 seconds...' -ForegroundColor Yellow
    Start-Sleep -Seconds 10
  }
}
if (-not $downloaded) { throw "WEB_DIARY_DOWNLOAD_TIMEOUT: $lastDownload" }

$OnlineIndex = Get-ChildItem -Path $OnlineDir -Recurse -Filter 'index.js' -File | Select-Object -First 1
if (-not $OnlineIndex) { throw "WEB_DIARY_ONLINE_INDEX_NOT_FOUND: $OnlineDir" }
$OnlineText = Get-Content -Raw -LiteralPath $OnlineIndex.FullName
if ($OnlineText -notmatch 'ACTIONS\s*=\s*new Set') {
  throw "WEB_DIARY_UPLOAD_NOT_APPLIED: downloaded online index.js is still the old source ($($OnlineIndex.FullName))"
}
Write-Host 'Downloaded $LATEST contains the new parser marker.' -ForegroundColor Green

Write-Host '5/7 Verify direct function invocation is running the new code'
$runtimeReady = $false
$lastInvoke = ''
for ($i = 1; $i -le 12; $i++) {
  Write-Host "Direct runtime check $i/12..."
  $directOutput = @(& $Tcb fn invoke $FunctionName -e $EnvId --config-file $ConfigFile 2>&1)
  $directExit = $LASTEXITCODE
  $directText = $directOutput -join "`n"
  $lastInvoke = $directText
  $directOutput | ForEach-Object { Write-Host $_ }
  if ($directExit -eq 0 -and ($directText -match '"debug"' -or $directText -match 'unknown action shape')) {
    $runtimeReady = $true
    break
  }
  if ($i -lt 12) {
    Write-Host 'CloudBase may still be serving an older warm instance; retrying in 10 seconds...' -ForegroundColor Yellow
    Start-Sleep -Seconds 10
  }
}
if (-not $runtimeReady) {
  throw "WEB_DIARY_RUNTIME_STALE: downloaded `$LATEST is new, but runtime did not expose the new diagnostic marker. Last invoke: $lastInvoke"
}
Write-Host 'Direct invoke confirms the new diagnostic build is running.' -ForegroundColor Green

Write-Host '6/7 Confirm HTTP route /webDiary'
& $Tcb routes list -e $EnvId --config-file $ConfigFile
if ($LASTEXITCODE -ne 0) { throw 'Could not list HTTP routes' }

Write-Host '7/7 Verify HTTP request parsing'
if (-not (Test-Path $Probe)) { throw "Gateway probe script not found: $Probe" }
& $Probe -Url $Gateway -Attempts 6 -DelaySeconds 10

Write-Host ''
Write-Host 'Gateway setup and verification finished.' -ForegroundColor Green
Write-Host 'Expected route: /webDiary -> webDiary'
Write-Host "Gateway: $Gateway"
