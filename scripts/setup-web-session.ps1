$ErrorActionPreference = 'Stop'

$EnvId = 'cloud1-d7gshvnkrf026e713'
$FunctionName = 'webDiary'
$RoutePath = 'webDiary'

Write-Host '显微日记电脑端：配置 Web Session 网关' -ForegroundColor Green
Write-Host '1/4 登录 CloudBase（如已登录会直接复用）'
npx --yes @cloudbase/cli@latest login
if ($LASTEXITCODE -ne 0) { throw 'CloudBase 登录失败' }

Write-Host '2/4 部署最新版 webDiary 云函数'
npx --yes @cloudbase/cli@latest fn deploy $FunctionName -e $EnvId --dir .\cloudfunctions\webDiary --yes --install-dependency true
if ($LASTEXITCODE -ne 0) { throw 'webDiary 部署失败' }

Write-Host '3/4 检查 /webDiary HTTP 访问路由'
$serviceOutput = (npx --yes @cloudbase/cli@latest service list -e $EnvId 2>&1 | Out-String)
Write-Host $serviceOutput

if ($serviceOutput -notmatch '/webDiary') {
  Write-Host '未发现 /webDiary，正在创建 HTTP 访问路由...' -ForegroundColor Yellow
  npx --yes @cloudbase/cli@latest service create -p $RoutePath -f $FunctionName -e $EnvId
  if ($LASTEXITCODE -ne 0) {
    Write-Host '自动创建路由失败。请看上方 CloudBase CLI 的具体提示。' -ForegroundColor Red
    throw 'HTTP 路由创建失败'
  }
} else {
  Write-Host '/webDiary 已存在，无需重复创建。' -ForegroundColor Green
}

Write-Host '4/4 再次列出 HTTP 访问路由确认'
npx --yes @cloudbase/cli@latest service list -e $EnvId

Write-Host ''
Write-Host '完成。请等待约 3-5 分钟让 HTTP 访问路由生效，然后刷新电脑端。' -ForegroundColor Green
Write-Host 'Gateway: https://cloud1-d7gshvnkrf026e713.service.tcloudbase.com/webDiary'
Write-Host '电脑端使用显微日记 Web Session，不需要 CloudBase 匿名登录。'
