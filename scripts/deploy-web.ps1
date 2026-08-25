$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$Site = Join-Path $Root 'site\demo'
$Probe = Join-Path $Root 'scripts\verify-web-session.ps1'
$VercelVersion = '44.7.3'
$Vercel = "npx --yes vercel@$VercelVersion"

function Invoke-CmdCapture([string]$Command) {
  # Windows PowerShell turns native stderr (including harmless npm warnings) into
  # ErrorRecords when ErrorActionPreference=Stop. Merge stderr inside cmd.exe so
  # success/failure is decided by the process exit code instead of warning text.
  $output = @(& cmd.exe /d /s /c "$Command 2>&1")
  $code = $LASTEXITCODE
  return [pscustomobject]@{ ExitCode = $code; Output = $output; Text = ($output -join "`n") }
}

function Invoke-CmdInteractive([string]$Command) {
  # Login must stay attached to the terminal so device-code prompts and browser
  # authorization instructions are visible immediately. Merge stderr in cmd.exe
  # to avoid harmless npm warnings becoming terminating PowerShell errors.
  & cmd.exe /d /s /c "$Command 2>&1"
  return $LASTEXITCODE
}

Write-Host 'Micro Diary Web deploy'
Write-Host "Site: $Site"

$nodeCheck = Invoke-CmdCapture 'node --version'
if ($nodeCheck.ExitCode -ne 0 -or -not $nodeCheck.Text) { throw 'NODE_NOT_FOUND' }
$nodeVersion = ($nodeCheck.Text | Select-String -Pattern 'v?(\d+)\.(\d+)\.(\d+)' | Select-Object -First 1).Matches
if (-not $nodeVersion.Count) { throw "NODE_VERSION_UNREADABLE: $($nodeCheck.Text)" }
$nodeMajor = [int]$nodeVersion[0].Groups[1].Value
Write-Host "Node: $($nodeCheck.Text.Trim())"
if ($nodeMajor -lt 18) { throw 'NODE_TOO_OLD: Vercel CLI 44.7.3 requires Node.js 18 or newer' }
Write-Host "Vercel CLI: $VercelVersion (pinned for Node 18+ compatibility)"

Push-Location $Site
try {
  Write-Host '1/4 Checking Vercel login...'
  $who = Invoke-CmdCapture "$Vercel whoami"
  if ($who.ExitCode -ne 0 -or -not $who.Text.Trim()) {
    Write-Host 'Vercel login is required. Follow the browser/device-code prompt below.' -ForegroundColor Yellow
    $loginExit = Invoke-CmdInteractive "$Vercel login"
    if ($loginExit -ne 0) { throw "VERCEL_LOGIN_FAILED (exit $loginExit)" }
    $who = Invoke-CmdCapture "$Vercel whoami"
    if ($who.ExitCode -ne 0 -or -not $who.Text.Trim()) { throw 'VERCEL_LOGIN_NOT_CONFIRMED' }
  }
  Write-Host "Vercel account: $($who.Text.Trim())" -ForegroundColor Green

  Write-Host '2/4 Linking project microdiary-lab...'
  $link = Invoke-CmdCapture "$Vercel link --yes --project microdiary-lab"
  $link.Output | ForEach-Object { Write-Host $_ }
  if ($link.ExitCode -ne 0) { throw "VERCEL_LINK_FAILED: $($link.Text)" }

  Write-Host '3/4 Deploying production...'
  $deploy = Invoke-CmdCapture "$Vercel deploy --prod --yes"
  $deploy.Output | ForEach-Object { Write-Host $_ }
  if ($deploy.ExitCode -ne 0) { throw "VERCEL_DEPLOY_FAILED: $($deploy.Text)" }

  $matches = [regex]::Matches($deploy.Text, 'https://[A-Za-z0-9.-]+\.vercel\.app')
  if (-not $matches.Count) { throw "VERCEL_DEPLOY_URL_NOT_FOUND: $($deploy.Text)" }
  $deployUrl = $matches[$matches.Count - 1].Value.TrimEnd('/')

  Write-Host '4/4 Verifying /api/diary -> CloudBase gateway...'
  if (-not (Test-Path $Probe)) { throw "Gateway probe script not found: $Probe" }
  & $Probe -Url "$deployUrl/api/diary" -Attempts 12 -DelaySeconds 5

  Write-Host ''
  Write-Host 'Web deployment and gateway verification finished.' -ForegroundColor Green
  Write-Host "Production deployment: $deployUrl"
  Write-Host 'The website uses /api/diary -> CloudBase webDiary HTTP gateway.'
}
finally {
  Pop-Location
}
