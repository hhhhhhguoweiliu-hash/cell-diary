$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $PSScriptRoot
$EnvId = 'cloud1-d7gshvnkrf026e713'
$FunctionName = 'webDiary'
$RoutePath = 'webDiary'
$Gateway = 'https://cloud1-d7gshvnkrf026e713-1473379473.ap-shanghai.app.tcloudbase.com/webDiary'
$FunctionDir = Join-Path $Root 'cloudfunctions\webDiary'
$ToolDir = Join-Path $Root '.tools\cloudbase-cli'
$Tcb = Join-Path $ToolDir 'node_modules\.bin\tcb.cmd'
$Probe = Join-Path $PSScriptRoot 'verify-web-session.ps1'

Write-Host 'Micro Diary Web Session gateway setup' -ForegroundColor Green
Write-Host "Function: $FunctionDir"

Write-Host '1/6 Install CloudBase CLI locally'
New-Item -ItemType Directory -Force -Path $ToolDir | Out-Null
& npm.cmd install --prefix $ToolDir '@cloudbase/cli@latest' --no-save --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw 'CloudBase CLI install failed' }
if (-not (Test-Path $Tcb)) { throw "tcb executable not found: $Tcb" }
& $Tcb --version

Write-Host '2/6 Login to CloudBase'
& $Tcb login
if ($LASTEXITCODE -ne 0) { throw 'CloudBase login failed' }

Write-Host '3/6 Deploy webDiary cloud function'
if (-not (Test-Path $FunctionDir)) { throw "webDiary function directory not found: $FunctionDir" }
& $Tcb fn deploy $FunctionName -e $EnvId --dir $FunctionDir --yes --install-dependency true
if ($LASTEXITCODE -ne 0) { throw 'webDiary deploy failed' }

Write-Host '4/6 Create HTTP route /webDiary'
Write-Host 'If CloudBase says the route already exists, that is OK.' -ForegroundColor Yellow
& $Tcb service create -p $RoutePath -f $FunctionName -e $EnvId
$routeExit = $LASTEXITCODE
if ($routeExit -ne 0) {
  Write-Host 'Route create returned a non-zero code. This is OK only if the route already exists.' -ForegroundColor Yellow
}

Write-Host '5/6 List HTTP routes'
& $Tcb service list -e $EnvId
if ($LASTEXITCODE -ne 0) { throw 'Could not list HTTP routes' }

Write-Host '6/6 Verify HTTP request parsing'
if (-not (Test-Path $Probe)) { throw "Gateway probe script not found: $Probe" }
& $Probe -Url $Gateway -Attempts 36 -DelaySeconds 10

Write-Host ''
Write-Host 'Gateway setup and verification finished.' -ForegroundColor Green
Write-Host 'Expected route: /webDiary -> webDiary'
Write-Host "Gateway: $Gateway"
