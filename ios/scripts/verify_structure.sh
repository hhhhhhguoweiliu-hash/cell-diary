#!/usr/bin/env bash
set -euo pipefail

ios_root="$(cd "$(dirname "$0")/.." && pwd)"
required=(
  "project.yml"
  "CellDiaryApp/App/CellDiaryApp.swift"
  "CellDiaryApp/Models/CellModels.swift"
  "CellDiaryApp/Networking/DTOs.swift"
  "CellDiaryApp/Data/MockDiaryService.swift"
  "CellDiaryApp/Features/Cells/RecordComposerView.swift"
  "CellDiaryApp/Resources/Info.plist"
  "CellDiaryTests/RecordDraftTests.swift"
)

for relative in "${required[@]}"; do
  test -f "$ios_root/$relative" || { echo "Missing $relative"; exit 1; }
done

swift_count="$(find "$ios_root" -name '*.swift' -type f | wc -l | tr -d ' ')"
test "$swift_count" -ge 15 || { echo "Unexpected Swift source count: $swift_count"; exit 1; }

if grep -R -n -E '^(<<<<<<<|=======|>>>>>>>)' "$ios_root" --include='*.swift'; then
  echo "Merge markers found"
  exit 1
fi

plutil -lint "$ios_root/CellDiaryApp/Resources/Info.plist"
echo "[OK] iOS structure verified ($swift_count Swift files)"
