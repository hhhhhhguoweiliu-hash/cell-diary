$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $PSScriptRoot
$EnvId = 'cloud1-d7gshvnkrf026e713'
$GatewayDomain = 'cloud1-d7gshvnkrf026e713-1473379473.ap-shanghai.app.tcloudbase.com'
$CallbackUrl = "https://$GatewayDomain/virtualPayNotify"
$ConfigFile = Join-Path $Root 'cloudbaserc.virtual-pay.json'
$ToolDir = Join-Path $Root '.tools\cloudbase-cli'
$Tcb = Join-Path $ToolDir 'node_modules\.bin\tcb.cmd'

function Require-File([string]$Path) {
  if (-not (Test-Path $Path)) { throw "Required file not found: $Path" }
}

function Sha1([string]$Text) {
  $sha = [System.Security.Cryptography.SHA1]::Create()
  try {
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($Text)
    return ([BitConverter]::ToString($sha.ComputeHash($bytes))).Replace('-', '').ToLowerInvariant()
  } finally { $sha.Dispose() }
}

Write-Host 'Cell Diary virtual payment setup' -ForegroundColor Green
Write-Host "Environment: $EnvId"
Write-Host "Callback URL: $CallbackUrl"
Require-File $ConfigFile
Require-File (Join-Path $Root 'cloudfunctions\aiAccount\index.js')
Require-File (Join-Path $Root 'cloudfunctions\aiAccount\virtual-pay-core.js')
Require-File (Join-Path $Root 'cloudfunctions\virtualPayNotify\index.js')

Write-Host '1/7 Install CloudBase CLI locally'
New-Item -ItemType Directory -Force -Path $ToolDir | Out-Null
& npm.cmd install --prefix $ToolDir '@cloudbase/cli@latest' --no-save --no-audit --no-fund
if ($LASTEXITCODE -ne 0) { throw 'CloudBase CLI install failed' }
if (-not (Test-Path $Tcb)) { throw "tcb executable not found: $Tcb" }

Write-Host '2/7 Login to CloudBase'
& $Tcb login
if ($LASTEXITCODE -ne 0) { throw 'CloudBase login failed' }

Write-Host '3/7 Deploy aiAccount and virtualPayNotify'
& $Tcb fn deploy aiAccount -e $EnvId --config-file $ConfigFile --yes
if ($LASTEXITCODE -ne 0) { throw 'aiAccount deploy failed' }
& $Tcb fn deploy virtualPayNotify -e $EnvId --config-file $ConfigFile --yes
if ($LASTEXITCODE -ne 0) { throw 'virtualPayNotify deploy failed' }

Write-Host '4/7 Ensure public callback route exists'
$routeOutput = @(& $Tcb routes list -e $EnvId --config-file $ConfigFile 2>&1)
$routeText = $routeOutput -join "`n"
$routeOutput | ForEach-Object { Write-Host $_ }
if ($routeText -notmatch '/virtualPayNotify') {
  Write-Host 'Route is missing; using declarative gateway deployment to avoid PowerShell JSON argument escaping.' -ForegroundColor Yellow
  & $Tcb validate --config-file $ConfigFile
  if ($LASTEXITCODE -ne 0) { throw 'virtual-pay CloudBase config validation failed' }
  & $Tcb deploy --config-file $ConfigFile --yes
  if ($LASTEXITCODE -ne 0) { throw 'virtualPayNotify declarative route deployment failed' }
  $routeOutput = @(& $Tcb routes list -e $EnvId --config-file $ConfigFile 2>&1)
  $routeText = $routeOutput -join "`n"
  $routeOutput | ForEach-Object { Write-Host $_ }
  if ($routeText -notmatch '/virtualPayNotify') { throw 'virtualPayNotify route still missing after declarative deployment' }
}

$OfferId = $env:CD_VPAY_OFFER_ID
$AppKey = $env:CD_VPAY_APP_KEY
$ProductsJson = $env:CD_VPAY_PRODUCTS_JSON
$MessageToken = $env:CD_VPAY_MESSAGE_TOKEN
$PayEnv = if ($env:CD_VPAY_ENV -eq '1') { '1' } else { '0' }
$AppSecret = $env:CD_WECHAT_APP_SECRET

Write-Host '5/7 Configure callback token first'
if ($MessageToken) {
  & $Tcb config update fn virtualPayNotify -e $EnvId --yes --env-mode merge --env "VIRTUAL_PAY_MESSAGE_TOKEN=$MessageToken"
  if ($LASTEXITCODE -ne 0) { throw 'virtualPayNotify message token update failed' }
  Write-Host 'virtualPayNotify message token configured.' -ForegroundColor Green
} else {
  Write-Host 'Skipped callback token: set CD_VPAY_MESSAGE_TOKEN, then rerun.' -ForegroundColor Yellow
}

Write-Host '6/7 Verify callback URL challenge'
$CallbackVerified = $false
if ($MessageToken) {
  $timestamp = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds().ToString()
  $nonce = [Guid]::NewGuid().ToString('N').Substring(0, 16)
  $parts = @($MessageToken, $timestamp, $nonce) | Sort-Object
  $signature = Sha1 (($parts -join ''))
  $echo = 'cell-diary-vpay-ok'
  $url = "$CallbackUrl?signature=$signature&timestamp=$timestamp&nonce=$nonce&echostr=$echo"
  $response = Invoke-WebRequest -UseBasicParsing -Uri $url -Method GET
  if ($response.StatusCode -ne 200 -or $response.Content.Trim() -ne $echo) { throw "Callback verification failed: HTTP $($response.StatusCode) $($response.Content)" }
  $CallbackVerified = $true
  Write-Host 'Callback challenge verification passed.' -ForegroundColor Green
}

Write-Host '7/7 Configure checkout only after callback verification'
if ($OfferId -and $AppKey -and $ProductsJson -and $CallbackVerified) {
  $args = @('config','update','fn','aiAccount','-e',$EnvId,'--yes','--env-mode','merge',
    '--env','VIRTUAL_PAY_ENABLED=1',
    '--env',"VIRTUAL_PAY_OFFER_ID=$OfferId",
    '--env',"VIRTUAL_PAY_APP_KEY=$AppKey",
    '--env',"VIRTUAL_PAY_ENV=$PayEnv",
    '--env',"VIRTUAL_PAY_PRODUCTS_JSON=$ProductsJson")
  if ($AppSecret) { $args += @('--env',"WECHAT_MINIPROGRAM_APP_SECRET=$AppSecret") }
  & $Tcb @args
  if ($LASTEXITCODE -ne 0) { throw 'aiAccount payment environment update failed' }
  Write-Host 'Checkout enabled: order signing + verified callback are both configured.' -ForegroundColor Green
} else {
  & $Tcb config update fn aiAccount -e $EnvId --yes --env-mode merge --env 'VIRTUAL_PAY_ENABLED=0'
  Write-Host 'Checkout remains disabled until OfferID/AppKey/products and callback verification are all present.' -ForegroundColor Yellow
}

Write-Host ''
Write-Host 'Deployment finished.' -ForegroundColor Green
Write-Host "WeChat message-push URL: $CallbackUrl"
Write-Host 'Configure WeChat message push as JSON + plaintext mode, use the same CD_VPAY_MESSAGE_TOKEN, and enable xpay_goods_deliver_notify.'
