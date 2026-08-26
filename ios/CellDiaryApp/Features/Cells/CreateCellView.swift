import SwiftUI

struct CreateCellView: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss
    @State private var draft = CellDraft()
    @State private var isSaving = false
    @State private var errorMessage: String?

    var body: some View {
        Form {
            Section("这批细胞") {
                TextField("Cell 名称，例如 ARPE-19", text: $draft.name)
                    .textInputAutocapitalization(.characters)
                TextField("别名，例如 缺氧处理组（可选）", text: $draft.alias)
                TextField("Passage", text: $draft.passage).keyboardType(.numberPad)
                TextField("容器，例如 T25 / 6 孔板", text: $draft.vessel)
                DatePicker("开始日期", selection: $draft.startedAt, displayedComponents: .date)
            }
            Section("培养上下文（以后可补）") {
                TextField("培养条件", text: $draft.condition)
                TextField("培养基", text: $draft.medium)
                TextField("实验分组", text: $draft.experimentGroup)
                TextField("备注", text: $draft.note, axis: .vertical)
            }
            Section {
                Label("默认仅自己可见；加入课题组不会自动公开 Cell。", systemImage: "lock.fill")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
        }
        .navigationTitle("建立 Cell")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("取消") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) {
                Button("建立") { Task { await save() } }
                    .disabled(draft.name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || isSaving)
            }
        }
        .alert("建立失败", isPresented: Binding(get: { errorMessage != nil }, set: { if !$0 { errorMessage = nil } })) {
            Button("知道了", role: .cancel) {}
        } message: { Text(errorMessage ?? "请稍后重试。") }
    }

    private func save() async {
        isSaving = true
        defer { isSaving = false }
        do {
            try await store.createCell(draft)
            dismiss()
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
