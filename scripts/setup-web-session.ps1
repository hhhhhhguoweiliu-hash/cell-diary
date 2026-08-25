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

Write-Host '1/7 Install CloudBase CLI locally'
New-Item -ItemType Directory -Force -Path $ToolDir | Out-Null
& npm.cmd install --prefix $ToolDir '@cloudbase/cli@latest' --no-save --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw 'CloudBase CLI install failed' }
if (-not (Test-Path $Tcb)) { throw "tcb executable not found: $Tcb" }
& $Tcb --version

Write-Host '2/7 Login to CloudBase'
& $Tcb login
if ($LASTEXITCODE -ne 0) { throw 'CloudBase login failed' }

Write-Host '3/7 Update existing webDiary code explicitly'
if (-not (Test-Path $FunctionDir)) { throw "webDiary function directory not found: $FunctionDir" }
Push-Location $FunctionDir
try {
  # `fn code update` is intentionally used here instead of `fn deploy`.
  # It updates the existing function code/handler without replacing runtime config or triggers.
  & $Tcb fn code update $FunctionName -e $EnvId --yes
  if ($LASTEXITCODE -ne 0) { throw 'webDiary code update failed' }
}
finally {
  Pop-Location
}

Write-Host '4/7 Verify direct function invocation is running the new code'
$directOutput = @(& $Tcb fn invoke $FunctionName -e $EnvId 2>&1)
$directExit = $LASTEXITCODE
$directOutput | ForEach-Object { Write-Host $_ }
if ($directExit -ne 0) { throw 'webDiary direct invoke failed' }
$directText = $directOutput -join "`n"
if ($directText -notmatch '"debug"' -and $directText -notmatch 'unknown action shape') {
  throw 'WEB_DIARY_CODE_NOT_UPDATED: direct invoke still looks like the old online code'
}
Write-Host 'Direct invoke confirms the new diagnostic build is online.' -ForegroundColor Green

Write-Host '5/7 Ensure HTTP route /webDiary exists'
Write-Host 'If CloudBase says the route already exists, that is OK.' -ForegroundColor Yellow
& $Tcb service create -p $RoutePath -f $FunctionName -e $EnvId
$routeExit = $LASTEXITCODE
if ($routeExit -ne 0) {
  Write-Host 'Route create returned a non-zero code. This is OK only if the route already exists.' -ForegroundColor Yellow
}

Write-Host '6/7 List HTTP routes'
& $Tcb routes list -e $EnvId
if ($LASTEXITCODE -ne 0) { throw 'Could not list HTTP routes' }

Write-Host '7/7 Verify HTTP request parsing'
if (-not (Test-Path $Probe)) { throw "Gateway probe script not found: $Probe" }
& $Probe -Url $Gateway -Attempts 1 -DelaySeconds 1

Write-Host ''
Write-Host 'Gateway setup and verification finished.' -ForegroundColor Green
Write-Host 'Expected route: /webDiary -> webDiary'
Write-Host "Gateway: $Gateway"
