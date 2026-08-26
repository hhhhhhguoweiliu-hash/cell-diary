import SwiftUI

enum AppTheme {
    static let accent = Color(red: 0.16, green: 0.52, blue: 0.36)
    static let leaf = Color(red: 0.22, green: 0.60, blue: 0.40)
    static let paper = Color(red: 0.96, green: 0.97, blue: 0.94)
    static let ink = Color(red: 0.12, green: 0.18, blue: 0.15)
}

struct DiaryCardModifier: ViewModifier {
    func body(content: Content) -> some View {
        content
            .padding(16)
            .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 20, style: .continuous))
    }
}

extension View {
    func diaryCard() -> some View { modifier(DiaryCardModifier()) }
}
