import SwiftUI
import UIKit

struct RecordTimelineRow: View {
    let record: Record
    let isLast: Bool

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            VStack(spacing: 0) {
                Circle()
                    .fill(record.isKey ? Color.orange : AppTheme.accent)
                    .frame(width: 12, height: 12)
                    .overlay(Circle().stroke(.background, lineWidth: 3))
                if !isLast {
                    Rectangle().fill(AppTheme.accent.opacity(0.22)).frame(width: 2, height: 112)
                }
            }
            VStack(alignment: .leading, spacing: 9) {
                HStack {
                    Text(record.createdAt.formatted(date: .abbreviated, time: .shortened))
                        .font(.subheadline.weight(.semibold))
                    Spacer()
                    StatusBadge(status: record.status)
                }
                Text("\(record.operation) · 汇合度 \(Int(record.confluence))%")
                    .font(.headline)
                if !record.morphology.isEmpty {
                    Text(record.morphology).font(.subheadline).foregroundStyle(.secondary)
                }
                if !record.note.isEmpty { Text(record.note).font(.subheadline) }
                HStack(spacing: 8) {
                    if !record.passage.isEmpty { Label("P\(record.passage)", systemImage: "arrow.triangle.branch") }
                    if !record.media.isEmpty { Label("\(record.media.count)", systemImage: "photo") }
                    if record.contamination { Label("污染风险", systemImage: "exclamationmark.triangle") }
                }
                .font(.caption)
                .foregroundStyle(.secondary)
                MediaStrip(media: record.media)
            }
            .padding(.bottom, 16)
        }
    }
}

private struct MediaStrip: View {
    let media: [MediaAsset]
    @State private var previewAsset: MediaAsset?

    var body: some View {
        if !media.isEmpty {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(media) { asset in
                        Button { previewAsset = asset } label: {
                            MediaThumbnail(asset: asset)
                                .frame(width: 104, height: 78)
                                .clipShape(RoundedRectangle(cornerRadius: 12))
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
            .fullScreenCover(item: $previewAsset) { asset in
                ImagePreviewView(data: asset.localPreviewData, url: asset.remoteURL)
            }
        }
    }
}

struct MediaThumbnail: View {
    let asset: MediaAsset

    var body: some View {
        Group {
            if let data = asset.localPreviewData, let image = UIImage(data: data) {
                Image(uiImage: image).resizable().scaledToFill()
            } else if let url = asset.thumbnailURL ?? asset.remoteURL {
                AsyncImage(url: url) { phase in
                    if let image = phase.image { image.resizable().scaledToFill() }
                    else { placeholder }
                }
            } else {
                placeholder
            }
        }
    }

    private var placeholder: some View {
        ZStack {
            AppTheme.paper
            Image(systemName: "photo").foregroundStyle(.secondary)
        }
    }
}
