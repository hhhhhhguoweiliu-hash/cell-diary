import SwiftUI

struct HomeView: View {
    @EnvironmentObject private var store: AppStore

    private var dueCells: [Cell] {
        let today = Calendar.current.startOfDay(for: Date())
        return store.cells.filter {
            guard let due = $0.nextAction?.dueDate else { return false }
            return Calendar.current.startOfDay(for: due) <= today
        }
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 22) {
                VStack(alignment: .leading, spacing: 6) {
                    Text("今天，继续养下去")
                        .font(.largeTitle.bold())
                        .foregroundStyle(AppTheme.ink)
                    Text("记录变化，而不是重新填写一切。")
                        .foregroundStyle(.secondary)
                }

                if store.isMockMode {
                    Label("本地演示数据 · 所有新增操作仅保留到本次运行", systemImage: "shippingbox")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color.orange.opacity(0.10), in: RoundedRectangle(cornerRadius: 14))
                }

                dashboardSection("今天需要做什么", subtitle: dueCells.isEmpty ? "没有到期事项" : "\(dueCells.count) 批 Cell 等待处理") {
                    if dueCells.isEmpty {
                        ContentUnavailableView("今天没有到期事项", systemImage: "checkmark.circle", description: Text("可以回看最近记录，或为 Cell 安排下一步。"))
                            .frame(maxWidth: .infinity)
                    } else {
                        ForEach(dueCells) { cell in
                            NavigationLink { CellDetailView(cellID: cell.id) } label: {
                                HStack {
                                    VStack(alignment: .leading, spacing: 4) {
                                        Text(cell.displayName).font(.headline)
                                        Text(cell.nextAction?.type ?? "待处理").font(.subheadline).foregroundStyle(.secondary)
                                    }
                                    Spacer()
                                    Image(systemName: "chevron.right").foregroundStyle(.tertiary)
                                }
                                .contentShape(Rectangle())
                            }
                            .buttonStyle(.plain)
                            if cell.id != dueCells.last?.id { Divider() }
                        }
                    }
                }

                VStack(alignment: .leading, spacing: 12) {
                    Text("我的 Cell").font(.title2.bold())
                    ForEach(store.cells.prefix(3)) { cell in
                        NavigationLink { CellDetailView(cellID: cell.id) } label: { CellCard(cell: cell) }
                            .buttonStyle(.plain)
                    }
                }

                dashboardSection("最近记录", subtitle: "把连续变化留在同一条时间线") {
                    ForEach(store.recentRecords.prefix(4)) { record in
                        NavigationLink { CellDetailView(cellID: record.cellID) } label: {
                            HStack(spacing: 12) {
                                VStack(alignment: .leading, spacing: 4) {
                                    Text(record.cellName).font(.headline)
                                    Text("\(record.operation) · \(Int(record.confluence))% · \(record.createdAt.formatted(.relative(presentation: .named)))")
                                        .font(.subheadline)
                                        .foregroundStyle(.secondary)
                                }
                                Spacer()
                                StatusBadge(status: record.status)
                            }
                        }
                        .buttonStyle(.plain)
                    }
                }

                dashboardSection("最近 Help", subtitle: "问题 → 建议 → 后续 Record → Outcome") {
                    if store.helpCases.isEmpty {
                        Text("暂无需要跟进的求助。").foregroundStyle(.secondary)
                    }
                    ForEach(store.helpCases.prefix(3)) { item in
                        VStack(alignment: .leading, spacing: 7) {
                            HStack {
                                Text(item.context.cellName).font(.headline)
                                Spacer()
                                Text(item.status == .resolved ? "已解决" : "待跟进")
                                    .font(.caption.weight(.semibold))
                                    .foregroundStyle(item.status == .resolved ? AppTheme.accent : .orange)
                            }
                            Text(item.question).font(.subheadline)
                            Text("\(item.responseCount) 条同行意见 · 原 Cell 默认仍为私有")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                        }
                    }
                }
            }
            .padding()
        }
        .background(AppTheme.paper.opacity(0.55))
        .navigationBarTitleDisplayMode(.inline)
        .refreshable { await store.load() }
    }

    private func dashboardSection<Content: View>(
        _ title: String,
        subtitle: String,
        @ViewBuilder content: () -> Content
    ) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.title2.bold())
                Text(subtitle).font(.caption).foregroundStyle(.secondary)
            }
            VStack(alignment: .leading, spacing: 12, content: content)
                .diaryCard()
        }
    }
}
