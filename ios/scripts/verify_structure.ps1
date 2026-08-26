$ErrorActionPreference = 'Stop'
$iosRoot = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))

$required = @(
    'project.yml',
    'CellDiaryApp\App\CellDiaryApp.swift',
    'CellDiaryApp\Models\CellModels.swift',
    'CellDiaryApp\Networking\DTOs.swift',
    'CellDiaryApp\Networking\APIClient.swift',
    'CellDiaryApp\Data\MockDiaryService.swift',
    'CellDiaryApp\Features\Cells\RecordComposerView.swift',
    'CellDiaryApp\Resources\Info.plist',
    'CellDiaryTests\RecordDraftTests.swift'
)

foreach ($relative in $required) {
    $path = Join-Path $iosRoot $relative
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
        throw "Missing required iOS file: $relative"
    }
}

$swiftFiles = @(Get-ChildItem -LiteralPath $iosRoot -Recurse -Filter '*.swift' -File)
if ($swiftFiles.Count -lt 15) { throw "Unexpected Swift source count: $($swiftFiles.Count)" }

$project = Get-Content -LiteralPath (Join-Path $iosRoot 'project.yml') -Raw -Encoding UTF8
foreach ($needle in @('CellDiary:', 'CellDiaryTests:', 'iOS: "17.0"')) {
    if (-not $project.Contains($needle)) { throw "project.yml is missing: $needle" }
}

[xml]$plist = Get-Content -LiteralPath (Join-Path $iosRoot 'CellDiaryApp\Resources\Info.plist') -Raw -Encoding UTF8
$plistText = $plist.OuterXml
foreach ($permission in @('NSCameraUsageDescription', 'NSPhotoLibraryUsageDescription', 'NSPhotoLibraryAddUsageDescription')) {
    if (-not $plistText.Contains($permission)) { throw "Info.plist is missing: $permission" }
}

$jsonFiles = Get-ChildItem -LiteralPath (Join-Path $iosRoot 'CellDiaryApp\Resources\Assets.xcassets') -Recurse -Filter '*.json' -File
foreach ($json in $jsonFiles) {
    Get-Content -LiteralPath $json.FullName -Raw -Encoding UTF8 | ConvertFrom-Json | Out-Null
}

foreach ($swift in $swiftFiles) {
    $text = Get-Content -LiteralPath $swift.FullName -Raw -Encoding UTF8
    if ($text -match '(?m)^(<<<<<<<|=======|>>>>>>>)') { throw "Merge marker in $($swift.FullName)" }
    if ($text -match '(?i)(api[_-]?key|app[_-]?secret)\s*[:=]\s*["''][A-Za-z0-9_-]{12,}') {
        throw "Possible committed secret in $($swift.FullName)"
    }
}

Write-Output "[OK] iOS structure verified"
Write-Output "[OK] Swift files: $($swiftFiles.Count)"
Write-Output "[INFO] This Windows check does not compile Swift or run an iOS simulator."
