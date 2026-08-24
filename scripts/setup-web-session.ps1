$ErrorActionPreference = 'Continue'

$EnvId = 'cloud1-d7gshvnkrf026e713'
$FunctionName = 'webDiary'
$RoutePath = 'webDiary'

Write-Host 'Micro Diary Web Session gateway setup' -ForegroundColor Green
Write-Host '1/4 Login to CloudBase'
npx --yes "@cloudbase/cli@latest" login

Write-Host '2/4 Deploy webDiary cloud function'
npx --yes "@cloudbase/cli@latest" fn deploy $FunctionName -e $EnvId --dir '.\cloudfunctions\webDiary' --yes --install-dependency true

Write-Host '3/4 Create HTTP route /webDiary'
Write-Host 'If CloudBase says the route already exists, that is OK.' -ForegroundColor Yellow
npx --yes "@cloudbase/cli@latest" service create -p $RoutePath -f $FunctionName -e $EnvId

Write-Host '4/4 List HTTP routes'
npx --yes "@cloudbase/cli@latest" service list -e $EnvId

Write-Host ''
Write-Host 'Gateway setup commands finished.' -ForegroundColor Green
Write-Host 'Expected route: /webDiary -> webDiary'
Write-Host 'Gateway: https://cloud1-d7gshvnkrf026e713.service.tcloudbase.com/webDiary'
Write-Host 'Wait about 3-5 minutes, then retry the desktop site.'
