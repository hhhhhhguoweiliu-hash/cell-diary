import SwiftUI

struct RootView: View {
    @EnvironmentObject private var store: AppStore

    var body: some View {
        TabView {
            NavigationStack { HomeView() }
                .tabItem { Label("今天", systemImage: "sun.max.fill") }

            NavigationStack { CellListView() }
                .tabItem { Label("我的 Cell", systemImage: "circle.hexagongrid.fill") }
        }
        .task { await store.load() }
        .overlay {
            if store.isLoading && store.cells.isEmpty {
                ProgressView("正在整理实验现场…")
                    .padding(24)
                    .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 20))
            }
        }
        .alert(
            "暂时无法读取数据",
            isPresented: Binding(
                get: { store.errorMessage != nil },
                set: { if !$0 { store.errorMessage = nil } }
            )
        ) {
            Button("知道了", role: .cancel) { store.errorMessage = nil }
        } message: {
            Text(store.errorMessage ?? "请稍后重试。")
        }
    }
}
