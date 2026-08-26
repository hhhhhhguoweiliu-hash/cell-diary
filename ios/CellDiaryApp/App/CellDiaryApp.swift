import SwiftUI

@main
@MainActor
struct CellDiaryApp: App {
    @StateObject private var store = AppEnvironment.makeStore()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .tint(AppTheme.accent)
        }
    }
}
