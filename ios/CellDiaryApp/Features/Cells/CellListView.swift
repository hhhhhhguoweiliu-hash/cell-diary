import SwiftUI

struct CellListView: View {
    @EnvironmentObject private var store: AppStore
    @State private var showingCreateCell = false

    var body: some View {
        ScrollView {
            LazyVStack(spacing: 12) {
                if store.cells.isEmpty {
                    ContentUnavailableView(
                        "还没有 Cell",
                        systemImage: "circle.hexagongrid",
                        description: Text("先建立一批 Cell，之后的观察、换液和传代都追加到同一条时间线。")
                    )
                    .padding(.top, 80)
                }
                ForEach(store.cells) { cell in
                    NavigationLink { CellDetailView(cellID: cell.id) } label: { CellCard(cell: cell) }
                        .buttonStyle(.plain)
                }
            }
            .padding()
        }
        .background(AppTheme.paper.opacity(0.55))
        .navigationTitle("我的 Cell")
        .toolbar {
            Button { showingCreateCell = true } label: { Label("创建 Cell", systemImage: "plus") }
        }
        .sheet(isPresented: $showingCreateCell) {
            NavigationStack { CreateCellView() }
                .environmentObject(store)
        }
    }
}
