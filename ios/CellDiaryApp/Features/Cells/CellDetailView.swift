import SwiftUI

struct CellDetailView: View {
    @EnvironmentObject private var store: AppStore
    let cellID: String
    @State private var showingComposer = false
    @State private var showingShare = false

    private var cell: Cell? { store.cell(id: cellID) }
    private var records: [Record] { store.records(for: cellID) }

    var body: some View {
        Group {
            if let cell {
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 20) {
                        header(cell)
                        if records.isEmpty {
                            ContentUnavailableView(
                                "日记从第一条记录开始",
                                systemImage: "camera.macro",
                                description: Text("拍一张图，记下汇合度和今天的操作。下一次会自动继承。")
                            )
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 44)
                        } else {
                            Text("完整时间线").font(.title2.bold())
                            ForEach(records.indices, id: \.self) { index in
                                RecordTimelineRow(record: records[index], isLast: index == records.count - 1)
                            }
                        }
                    }
                    .padding()
                }
                .background(AppTheme.paper.opacity(0.55))
                .navigationTitle(cell.displayName)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItemGroup(placement: .topBarTrailing) {
                        Button { showingShare = true } label: { Image(systemName: "square.and.arrow.up") }
                        Button { showingComposer = true } label: { Image(systemName: "plus.circle.fill") }
                    }
                }
                .sheet(isPresented: $showingComposer) {
                    NavigationStack { RecordComposerView(cell: cell, latest: records.first) }
                        .environmentObject(store)
                }
                .sheet(isPresented: $showingShare) {
                    ShareSheet(activityItems: [shareText(cell: cell)])
                        .presentationDetents([.medium, .large])
                }
            } else {
                ContentUnavailableView("Cell 不存在", systemImage: "questionmark.folder")
            }
        }
        .task(id: cellID) { await store.loadRecords(cellID: cellID) }
    }

    private func header(_ cell: Cell) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text(cell.name).font(.largeTitle.bold())
                    Text([cell.passage.isEmpty ? nil : "P\(cell.passage)", cell.vessel.isEmpty ? nil : cell.vessel, cell.condition.isEmpty ? nil : cell.condition]
                        .compactMap { $0 }.joined(separator: " · "))
                        .foregroundStyle(.secondary)
                }
                Spacer()
                if let status = cell.lastStatus { StatusBadge(status: status) }
            }
            if let confluence = cell.lastConfluence {
                HStack {
                    Label("当前汇合度", systemImage: "chart.line.uptrend.xyaxis")
                    Spacer()
                    Text("\(Int(confluence))%").font(.title3.bold())
                }
                ProgressView(value: confluence, total: 100).tint(AppTheme.accent)
            }
            if let action = cell.nextAction {
                Label("下一步：\(action.type)\(action.dueDate.map { " · \($0.formatted(date: .abbreviated, time: .omitted))" } ?? "")", systemImage: "calendar.badge.clock")
                    .font(.subheadline)
            }
            Label(cell.visibility.label, systemImage: cell.visibility.systemImage)
                .font(.caption)
                .foregroundStyle(.secondary)
        }
        .diaryCard()
    }

    private func shareText(cell: Cell) -> String {
        let latest = records.first
        let latestLine = latest.map { "最近：\($0.operation)，汇合度 \(Int($0.confluence))%。" } ?? "日记刚刚开始。"
        return "\(cell.displayName) 的显微日记\n共 \(records.count) 条记录。\(latestLine)\n\n分享前请确认未发表实验信息和图片范围。"
    }
}
