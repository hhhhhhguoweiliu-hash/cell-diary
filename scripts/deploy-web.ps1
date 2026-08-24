$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$Site = Join-Path $Root 'site\demo'
$Probe = Join-Path $Root 'scripts\verify-web-session.ps1'

Write-Host 'Micro Diary Web deploy'
Write-Host "Site: $Site"

Push-Location $Site
try {
  Write-Host '1/4 Checking Vercel login...'
  $who = npx --yes vercel@latest whoami 2>$null
  if ($LASTEXITCODE -ne 0 -or -not $who) {
    Write-Host 'Vercel login is required. A browser window may open.'
    npx --yes vercel@latest login
    if ($LASTEXITCODE -ne 0) { throw 'VERCEL_LOGIN_FAILED' }
  }

  Write-Host '2/4 Linking project microdiary-lab...'
  npx --yes vercel@latest link --yes --project microdiary-lab
  if ($LASTEXITCODE -ne 0) { throw 'VERCEL_LINK_FAILED' }

  Write-Host '3/4 Deploying production...'
  $deployOutput = @(& npx --yes vercel@latest deploy --prod --yes 2>&1)
  $deployExit = $LASTEXITCODE
  $deployOutput | ForEach-Object { Write-Host $_ }
  if ($deployExit -ne 0) { throw 'VERCEL_DEPLOY_FAILED' }

  $matches = [regex]::Matches(($deployOutput -join "`n"), 'https://[A-Za-z0-9.-]+\.vercel\.app')
  if (-not $matches.Count) { throw 'VERCEL_DEPLOY_URL_NOT_FOUND' }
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
