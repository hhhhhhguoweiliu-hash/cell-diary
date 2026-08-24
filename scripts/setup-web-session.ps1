$ErrorActionPreference = 'Stop'

$Config = 'cloudbaserc.web.json'
Write-Host '显微日记电脑端：配置 Web Session 网关' -ForegroundColor Green
Write-Host '1/3 登录 CloudBase（如已登录会直接复用）'
npx --yes @cloudbase/cli@latest login

Write-Host '2/3 校验配置'
npx --yes @cloudbase/cli@latest validate --config-file $Config

Write-Host '3/3 部署 webDiary + /webDiary HTTP 网关'
npx --yes @cloudbase/cli@latest deploy --config-file $Config --yes

Write-Host ''
Write-Host '完成。电脑端将通过显微日记 Web Session 连接，不需要 CloudBase 匿名登录。' -ForegroundColor Green
Write-Host 'Gateway: https://cloud1-d7gshvnkrf026e713.service.tcloudbase.com/webDiary'
