import Foundation

enum Visibility: String, CaseIterable, Sendable {
    case ownerOnly = "private"
    case selectedMembers = "members"
    case lab
    case publicRead = "public"

    var label: String {
        switch self {
        case .ownerOnly: "仅自己可见"
        case .selectedMembers: "指定成员可见"
        case .lab: "课题组可见"
        case .publicRead: "公开只读"
        }
    }

    var systemImage: String {
        switch self {
        case .ownerOnly: "lock.fill"
        case .selectedMembers: "person.2.fill"
        case .lab: "person.3.fill"
        case .publicRead: "globe.asia.australia.fill"
        }
    }
}

enum RecordStatus: String, CaseIterable, Sendable {
    case good
    case watch
    case bad
    case unknown

    var label: String {
        switch self {
        case .good: "良好"
        case .watch: "观察"
        case .bad: "异常"
        case .unknown: "未知"
        }
    }
}

struct PlannedAction: Equatable, Sendable {
    var type: String
    var dueDate: Date?
}

struct MediaAsset: Identifiable, Equatable, Sendable {
    enum Kind: String, Sendable {
        case image = "microscope_image"
        case poster
        case attachment
    }

    enum Storage: String, Sendable {
        case local
        case cloud
    }

    let id: String
    var ownerUserID: String? = nil
    var kind: Kind
    var storage: Storage = .local
    var localReference: String? = nil
    var cloudFileID: String? = nil
    var remoteURL: URL?
    var thumbnailURL: URL?
    var localPreviewData: Data?
    var favorite: Bool
    var note: String
    var byteSize: Int64? = nil
    var createdAt: Date
}

struct User: Identifiable, Equatable, Sendable {
    let id: String
    var displayName: String
    var avatarURL: URL?
    var createdAt: Date
    var updatedAt: Date
}

struct Lab: Identifiable, Equatable, Sendable {
    let id: String
    var name: String
    var joinCode: String?
    var currentUserRole: String
    var memberCount: Int
    var createdAt: Date
}

struct LabMember: Identifiable, Equatable, Sendable {
    let id: String
    var labID: String
    var userID: String
    var displayName: String
    var role: String
    var joinedAt: Date
}
