import SwiftUI

struct CellCard: View {
    let cell: Cell

    var body: some View {
        HStack(spacing: 14) {
            ZStack {
                Circle().fill(AppTheme.accent.opacity(0.13))
                Image(systemName: "circle.hexagongrid.fill")
                    .font(.title2)
                    .foregroundStyle(AppTheme.accent)
            }
            .frame(width: 48, height: 48)

            VStack(alignment: .leading, spacing: 5) {
                HStack {
                    Text(cell.displayName).font(.headline)
                    Spacer()
                    if let status = cell.lastStatus { StatusBadge(status: status) }
                }
                Text([cell.name, cell.passage.isEmpty ? nil : "P\(cell.passage)", cell.condition.isEmpty ? nil : cell.condition]
                    .compactMap { $0 }.joined(separator: " · "))
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                if let confluence = cell.lastConfluence {
                    ProgressView(value: confluence, total: 100) {
                        Text("汇合度 \(Int(confluence))%")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                    .tint(AppTheme.accent)
                }
            }
        }
        .diaryCard()
    }
}
