import SwiftUI

struct StatusBadge: View {
    let status: RecordStatus

    var color: Color {
        switch status {
        case .good: AppTheme.leaf
        case .watch: .orange
        case .bad: .red
        case .unknown: .gray
        }
    }

    var body: some View {
        Text(status.label)
            .font(.caption.weight(.semibold))
            .foregroundStyle(color)
            .padding(.horizontal, 9)
            .padding(.vertical, 5)
            .background(color.opacity(0.12), in: Capsule())
    }
}
