[CmdletBinding()]
param(
  [ValidateSet('Callback','Checkout','Verify','Session')][string]$Stage = 'Callback',
  [switch]$Deploy,
  [switch]$Login,
  [switch]$RotateToken,
  [switch]$CopyToken,
  [switch]$ReadAppSecret
)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $PSScriptRoot
$EnvId = 'cloud1-d7gshvnkrf026e713'
$CallbackUrl = 'https://cloud1-d7gshvnkrf026e713-1473379473.ap-shanghai.app.tcloudbase.com/virtualPayNotify'
$ToolDir = if ($env:CD_VPAY_CLI_ROOT) { $env:CD_VPAY_CLI_ROOT } else { Join-Path $Root '.tools\cloudbase-cli' }
$Tcb = Join-Path $ToolDir 'node_modules\.bin\tcb.cmd'
$ConfigFile = Join-Path $Root 'cloudbaserc.virtual-pay.json'
$TokenDir = Join-Path $Root '.tools\virtual-pay'
$TokenFile = Join-Path $TokenDir 'message-token.dpapi'

if (-not (Test-Path -LiteralPath $Tcb)) {
  & npm.cmd install --prefix $ToolDir '@cloudbase/cli@3.8.1' --no-save --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw 'CloudBase CLI installation failed' }
}
if ($Login) {
  & $Tcb login
  if ($LASTEXITCODE -ne 0) { throw 'CloudBase login failed' }
}
if ($Deploy) {
  foreach ($Name in @('aiAccount','virtualPayNotify')) {
    & $Tcb fn deploy $Name -e $EnvId --config-file $ConfigFile --yes
    if ($LASTEXITCODE -ne 0) { throw 'Cloud function deployment failed' }
  }
  & $Tcb deploy --config-file $ConfigFile --yes
  if ($LASTEXITCODE -ne 0) { throw 'Declarative gateway deployment failed' }
}

if ($Stage -eq 'Session') {
  if ($ReadAppSecret -or -not $env:CD_WECHAT_APP_SECRET) {
    $SecretInput = Read-Host 'Enter this mini-program AppSecret locally (hidden input, not payment AppKey)' -AsSecureString
    $SecretPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($SecretInput)
    try { $env:CD_WECHAT_APP_SECRET = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($SecretPointer) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($SecretPointer) }
  }
  & node.exe (Join-Path $PSScriptRoot 'virtual-pay-config.js') session
  if ($LASTEXITCODE -ne 0) { throw 'Session configuration failed; values suppressed.' }
  return
}

# First run ALWAYS replaces any old token from the shell or legacy JSON file.
# Subsequent runs use the same DPAPI-protected token unless -RotateToken is given.
if ($RotateToken -and $Stage -ne 'Callback') { throw 'Token rotation requires -Stage Callback' }
if (-not (Test-Path -LiteralPath $TokenFile) -or $RotateToken) {
  if ($Stage -ne 'Callback') { throw 'Run the Callback stage first' }
  New-Item -ItemType Directory -Force -Path $TokenDir | Out-Null
  $Sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
  & icacls.exe $TokenDir /inheritance:r /grant:r "*$($Sid):(OI)(CI)F" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Cannot protect token directory' }
  $Rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  try { $Bytes = New-Object byte[] 16; $Rng.GetBytes($Bytes) } finally { $Rng.Dispose() }
  $FreshToken = -join ($Bytes | ForEach-Object { $_.ToString('x2') })
  $SecureToken = ConvertTo-SecureString $FreshToken -AsPlainText -Force
  $ProtectedToken = ConvertFrom-SecureString $SecureToken
  [IO.File]::WriteAllText($TokenFile, $ProtectedToken, [Text.UTF8Encoding]::new($false))
  $FreshToken = $null
  Write-Host 'New callback token generated and protected locally. Previous token will be replaced.'
}
$SecureToken = ConvertTo-SecureString ([IO.File]::ReadAllText($TokenFile))
$Pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($SecureToken)
try { $env:CD_VPAY_MESSAGE_TOKEN = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($Pointer) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($Pointer) }

& node.exe (Join-Path $PSScriptRoot 'virtual-pay-config.js') $Stage.ToLowerInvariant()
if ($LASTEXITCODE -ne 0) { throw 'Virtual payment stage failed; secret-bearing output was suppressed.' }
if ($CopyToken) {
  Set-Clipboard -Value $env:CD_VPAY_MESSAGE_TOKEN
  Write-Host 'Verified token copied to local clipboard. Paste only into WeChat message-push settings.'
}
Write-Host "WeChat URL: $CallbackUrl"
Write-Host 'Message format: JSON; encryption: plaintext; event: xpay_goods_deliver_notify'
Write-Host 'Token is stored locally using Windows DPAPI; use -Stage Verify -CopyToken to copy without printing.'
if ($Stage -eq 'Callback') { Write-Host 'Next: Checkout stage requires local CD_VPAY_OFFER_ID, CD_VPAY_APP_KEY and CD_VPAY_PRODUCTS_JSON.' }
Write-Host 'PR remains unmerged. Real pending -> fulfilled -> exactly-once entitlement acceptance is still required.'
