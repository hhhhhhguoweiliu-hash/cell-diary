$ErrorActionPreference = 'Stop'

$EnvId = 'cloud1-d7gshvnkrf026e713'
$FunctionName = 'webDiary'
$RoutePath = 'webDiary'
$ToolDir = Join-Path $PSScriptRoot '..\.tools\cloudbase-cli'
$Tcb = Join-Path $ToolDir 'node_modules\.bin\tcb.cmd'

Write-Host 'Micro Diary Web Session gateway setup' -ForegroundColor Green

Write-Host '1/5 Install CloudBase CLI locally'
New-Item -ItemType Directory -Force -Path $ToolDir | Out-Null
& npm.cmd install --prefix $ToolDir '@cloudbase/cli@latest' --no-save --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw 'CloudBase CLI install failed' }
if (-not (Test-Path $Tcb)) { throw "tcb executable not found: $Tcb" }
& $Tcb --version

Write-Host '2/5 Login to CloudBase'
& $Tcb login
if ($LASTEXITCODE -ne 0) { throw 'CloudBase login failed' }

Write-Host '3/5 Deploy webDiary cloud function'
& $Tcb fn deploy $FunctionName -e $EnvId --dir '.\cloudfunctions\webDiary' --yes --install-dependency true
if ($LASTEXITCODE -ne 0) { throw 'webDiary deploy failed' }

Write-Host '4/5 Create HTTP route /webDiary'
Write-Host 'If CloudBase says the route already exists, that is OK.' -ForegroundColor Yellow
& $Tcb service create -p $RoutePath -f $FunctionName -e $EnvId
$routeExit = $LASTEXITCODE
if ($routeExit -ne 0) {
  Write-Host 'Route create returned a non-zero code. This is OK only if the route already exists.' -ForegroundColor Yellow
}

Write-Host '5/5 List HTTP routes'
& $Tcb service list -e $EnvId
if ($LASTEXITCODE -ne 0) { throw 'Could not list HTTP routes' }

Write-Host ''
Write-Host 'Gateway setup finished.' -ForegroundColor Green
Write-Host 'Expected route: /webDiary -> webDiary'
Write-Host 'Gateway: https://cloud1-d7gshvnkrf026e713-1473379473.ap-shanghai.app.tcloudbase.com/webDiary'
Write-Host 'Wait about 3-5 minutes, then retry the desktop site.'
