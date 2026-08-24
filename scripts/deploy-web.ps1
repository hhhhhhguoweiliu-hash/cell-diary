$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$Site = Join-Path $Root 'site\demo'

Write-Host 'Micro Diary Web deploy'
Write-Host "Site: $Site"

Push-Location $Site
try {
  Write-Host '1/3 Checking Vercel login...'
  $who = npx --yes vercel@latest whoami 2>$null
  if ($LASTEXITCODE -ne 0 -or -not $who) {
    Write-Host 'Vercel login is required. A browser window may open.'
    npx --yes vercel@latest login
    if ($LASTEXITCODE -ne 0) { throw 'VERCEL_LOGIN_FAILED' }
  }

  Write-Host '2/3 Linking project microdiary-lab...'
  npx --yes vercel@latest link --yes --project microdiary-lab
  if ($LASTEXITCODE -ne 0) { throw 'VERCEL_LINK_FAILED' }

  Write-Host '3/3 Deploying production...'
  npx --yes vercel@latest deploy --prod --yes
  if ($LASTEXITCODE -ne 0) { throw 'VERCEL_DEPLOY_FAILED' }

  Write-Host ''
  Write-Host 'Web deployment finished.'
  Write-Host 'The website uses /api/diary -> CloudBase webDiary HTTP gateway.'
}
finally {
  Pop-Location
}
