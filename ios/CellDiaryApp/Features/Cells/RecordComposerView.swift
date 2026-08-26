import SwiftUI
import PhotosUI
import UIKit
import UniformTypeIdentifiers

struct RecordComposerView: View {
    @EnvironmentObject private var store: AppStore
    @Environment(\.dismiss) private var dismiss
    let cell: Cell

    @State private var draft: RecordDraft
    @State private var pickerItems: [PhotosPickerItem] = []
    @State private var showingCamera = false
    @State private var previewPhoto: RecordPhotoDraft?
    @State private var isSaving = false
    @State private var errorMessage: String?

    private let operations = ["无操作", "观察 / 拍照", "换液", "传代", "铺板", "加药", "转染", "冻存", "复苏", "其他"]
    private let morphologies = ["", "正常", "铺路石样", "梭形", "圆缩", "极化明显", "碎片增多", "状态不均一", "其他"]
    private let quickTags = ["处理前", "处理后", "对照", "复测", "关键节点"]
    private let nextActions = ["", "换液", "传代", "加药", "观察 / 拍照", "其他"]

    init(cell: Cell, latest: Record?) {
        self.cell = cell
        _draft = State(initialValue: RecordDraft.inheriting(from: cell, latest: latest))
    }

    var body: some View {
        Form {
            Section {
                Label("已自动沿用上一条的 Passage、条件、分组、培养基、汇合度和形态。只改今天变化的部分。", systemImage: "arrow.triangle.2.circlepath")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }

            Section("今天发生了什么") {
                Picker("操作", selection: $draft.operation) {
                    ForEach(operations, id: \.self) { Text($0).tag($0) }
                }
                Picker("状态", selection: $draft.status) {
                    ForEach(RecordStatus.allCases, id: \.self) { Text($0.label).tag($0) }
                }
                TextField("汇合度", value: $draft.confluence, format: .number.precision(.fractionLength(0)))
                    .keyboardType(.decimalPad)
                Picker("形态", selection: $draft.morphology) {
                    ForEach(morphologies, id: \.self) { Text($0.isEmpty ? "未填写" : $0).tag($0) }
                }
                Toggle("疑似污染（仅作记录，不代表诊断）", isOn: $draft.contamination)
                Toggle("脱落增多", isOn: $draft.detachment)
            }
            .onChange(of: draft.operation) { oldValue, newValue in
                draft.applyOperation(newValue, previousOperation: oldValue)
            }

            Section("沿用的培养信息") {
                TextField("Passage", text: $draft.passage).keyboardType(.numberPad)
                TextField("培养条件", text: $draft.condition)
                TextField("实验分组", text: $draft.experimentGroup)
                TextField("培养基", text: $draft.medium)
            }

            Section("显微图片") {
                HStack {
                    PhotosPicker(selection: $pickerItems, maxSelectionCount: 4, matching: .images) {
                        Label("从照片选择", systemImage: "photo.on.rectangle")
                    }
                    .disabled(draft.photos.count >= 4)
                    Spacer()
                    Button { showingCamera = true } label: { Label("拍照", systemImage: "camera") }
                        .disabled(!UIImagePickerController.isSourceTypeAvailable(.camera) || draft.photos.count >= 4)
                }
                if !UIImagePickerController.isSourceTypeAvailable(.camera) {
                    Text("模拟器通常没有相机；请在真机验证拍照权限与显微镜拍摄流程。")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                photoGrid
            }

            Section("标签与备注") {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack {
                        ForEach(quickTags, id: \.self) { tag in
                            Button {
                                if draft.tags.contains(tag) { draft.tags.removeAll { $0 == tag } }
                                else { draft.tags.append(tag) }
                            } label: {
                                Text(tag)
                                    .font(.caption.weight(.medium))
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 7)
                                    .background(draft.tags.contains(tag) ? AppTheme.accent.opacity(0.18) : Color(.tertiarySystemFill), in: Capsule())
                            }
                            .buttonStyle(.plain)
                        }
                    }
                }
                Toggle("关键记录", isOn: $draft.isKey)
                TextField("今天的观察或备注", text: $draft.note, axis: .vertical)
                    .lineLimit(3...7)
            }

            Section("下一步") {
                Picker("计划", selection: $draft.nextActionType) {
                    ForEach(nextActions, id: \.self) { Text($0.isEmpty ? "暂不安排" : $0).tag($0) }
                }
                if !draft.nextActionType.isEmpty {
                    DatePicker(
                        "日期",
                        selection: Binding(
                            get: { draft.nextActionDate ?? Calendar.current.date(byAdding: .day, value: 1, to: Date()) ?? Date() },
                            set: { draft.nextActionDate = $0 }
                        ),
                        displayedComponents: .date
                    )
                }
            }
        }
        .navigationTitle("记录今天")
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .cancellationAction) { Button("取消") { dismiss() } }
            ToolbarItem(placement: .confirmationAction) {
                Button("保存") { Task { await save() } }.disabled(isSaving)
            }
        }
        .sheet(isPresented: $showingCamera) {
            CameraPicker { data in
                guard draft.photos.count < 4 else { return }
                draft.photos.append(RecordPhotoDraft(data: data, fileName: "camera-\(UUID().uuidString).jpg"))
            }
            .ignoresSafeArea()
        }
        .fullScreenCover(item: $previewPhoto) { photo in
            ImagePreviewView(data: photo.data, url: nil)
        }
        .onChange(of: pickerItems) { _, newItems in
            Task { await loadPhotos(newItems) }
        }
        .alert("保存失败", isPresented: Binding(get: { errorMessage != nil }, set: { if !$0 { errorMessage = nil } })) {
            Button("知道了", role: .cancel) {}
        } message: { Text(errorMessage ?? "请稍后重试。") }
    }

    private var photoGrid: some View {
        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 2), spacing: 8) {
            ForEach(draft.photos) { photo in
                ZStack(alignment: .topTrailing) {
                    if let image = UIImage(data: photo.data) {
                        Image(uiImage: image)
                            .resizable()
                            .scaledToFill()
                            .frame(height: 120)
                            .frame(maxWidth: .infinity)
                            .clipShape(RoundedRectangle(cornerRadius: 12))
                            .onTapGesture { previewPhoto = photo }
                    }
                    Button {
                        draft.photos.removeAll { $0.id == photo.id }
                    } label: {
                        Image(systemName: "xmark.circle.fill")
                            .font(.title3)
                            .symbolRenderingMode(.palette)
                            .foregroundStyle(.white, .black.opacity(0.6))
                            .padding(6)
                    }
                    .buttonStyle(.plain)
                }
            }
        }
    }

    @MainActor
    private func loadPhotos(_ items: [PhotosPickerItem]) async {
        for item in items {
            guard draft.photos.count < 4 else { break }
            do {
                guard let data = try await item.loadTransferable(type: Data.self) else {
                    errorMessage = "所选图片无法读取，请换一张图片重试。"
                    continue
                }
                let type = item.supportedContentTypes.first { $0.conforms(to: .image) }
                let extensionName = type?.preferredFilenameExtension ?? "img"
                let mimeType = type?.preferredMIMEType ?? "application/octet-stream"
                draft.photos.append(RecordPhotoDraft(
                    data: data,
                    fileName: "library-\(UUID().uuidString).\(extensionName)",
                    mimeType: mimeType
                ))
            } catch {
                errorMessage = "读取照片失败：\(error.localizedDescription)"
            }
        }
        pickerItems = []
    }

    private func save() async {
        guard (0...100).contains(draft.confluence) else {
            errorMessage = "汇合度应在 0–100 之间。"
            return
        }
        isSaving = true
        defer { isSaving = false }
        do {
            try await store.createRecord(cell: cell, draft: draft)
            dismiss()
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
