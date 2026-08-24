$ErrorActionPreference = 'Stop'

$Root = Split-Path -Parent $PSScriptRoot
$Setup = Join-Path $PSScriptRoot 'setup-web-session.ps1'
$Deploy = Join-Path $PSScriptRoot 'deploy-web.ps1'

if (-not (Test-Path $Setup)) { throw "Setup script not found: $Setup" }
if (-not (Test-Path $Deploy)) { throw "Web deploy script not found: $Deploy" }

Write-Host '=== Micro Diary Web stack deploy ===' -ForegroundColor Green
Write-Host "Repository: $Root"

Write-Host ''
Write-Host '[1/2] CloudBase webDiary + HTTP gateway'
& $Setup

Write-Host ''
Write-Host '[2/2] Vercel desktop site + /api/diary proxy'
& $Deploy

Write-Host ''
Write-Host 'Micro Diary Web stack deployment passed both gateway probes.' -ForegroundColor Green
