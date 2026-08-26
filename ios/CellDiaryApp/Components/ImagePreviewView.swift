import SwiftUI
import UIKit

struct ImagePreviewView: View {
    @Environment(\.dismiss) private var dismiss
    let data: Data?
    let url: URL?

    var body: some View {
        NavigationStack {
            ZStack {
                Color.black.ignoresSafeArea()
                if let data, let image = UIImage(data: data) {
                    Image(uiImage: image)
                        .resizable()
                        .scaledToFit()
                } else if let url {
                    AsyncImage(url: url) { phase in
                        if let image = phase.image {
                            image.resizable().scaledToFit()
                        } else if phase.error != nil {
                            ContentUnavailableView("图片无法载入", systemImage: "photo.badge.exclamationmark")
                                .foregroundStyle(.white)
                        } else {
                            ProgressView().tint(.white)
                        }
                    }
                } else {
                    ContentUnavailableView("图片不可用", systemImage: "photo")
                        .foregroundStyle(.white)
                }
            }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("完成") { dismiss() }.foregroundStyle(.white)
                }
            }
            .toolbarBackground(.black, for: .navigationBar)
        }
    }
}
