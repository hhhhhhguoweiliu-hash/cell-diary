import Foundation

struct CellDTO: Codable, Sendable {
    let id: String
    let ownerUserID: String?
    let name: String
    let alias: String?
    let passage: String?
    let vessel: String?
    let condition: String?
    let medium: String?
    let experimentGroup: String?
    let startedAt: String?
    let nextActionType: String?
    let nextActionDate: String?
    let note: String?
    let archived: Bool?
    let lastConfluence: Double?
    let lastScore: String?
    let lastRecordAt: Int64?
    let visibility: String?
    let allowedUserIDs: [String]?
    let allowedLabIDs: [String]?
    let acquisitionSource: String?
    let createdAt: Int64
    let updatedAt: Int64

    enum CodingKeys: String, CodingKey {
        case id, name, alias, passage, vessel, condition, medium, experimentGroup, startedAt
        case nextActionType, nextActionDate, note, archived, lastConfluence, lastScore, lastRecordAt
        case visibility, acquisitionSource, createdAt, updatedAt
        case ownerUserID = "ownerUserId"
        case allowedUserIDs = "allowedUserIds"
        case allowedLabIDs = "allowedLabIds"
    }

    func domain() -> Cell {
        Cell(
            id: id,
            ownerUserID: ownerUserID,
            name: name,
            alias: alias ?? "",
            passage: passage ?? "",
            vessel: vessel ?? "",
            condition: condition ?? "",
            medium: medium ?? "",
            experimentGroup: experimentGroup ?? "",
            startedAt: startedAt.flatMap(DateCoding.day),
            nextAction: PlannedAction.optional(type: nextActionType, dateText: nextActionDate),
            note: note ?? "",
            archived: archived ?? false,
            lastConfluence: lastConfluence,
            lastStatus: lastScore.flatMap(RecordStatus.init(rawValue:)),
            lastRecordAt: lastRecordAt.map(DateCoding.date),
            visibility: Visibility(apiValue: visibility),
            allowedUserIDs: allowedUserIDs ?? [],
            allowedLabIDs: allowedLabIDs ?? [],
            acquisitionSource: acquisitionSource,
            createdAt: DateCoding.date(createdAt),
            updatedAt: DateCoding.date(updatedAt)
        )
    }
}

struct RecordDTO: Codable, Sendable {
    let id: String
    let cellID: String
    let ownerUserID: String?
    let visibility: String?
    let allowedUserIDs: [String]?
    let allowedLabIDs: [String]?
    let cellName: String?
    let passage: String?
    let condition: String?
    let experimentGroup: String?
    let tags: [String]?
    let isKey: Bool?
    let confluence: Double?
    let morphology: String?
    let medium: String?
    let operation: String?
    let score: String?
    let contamination: Bool?
    let detachment: Bool?
    let media: [MediaAssetDTO]?
    let imageMeta: [LegacyImageMetaDTO]?
    let note: String?
    let nextActionType: String?
    let nextActionDate: String?
    let observedAt: Int64?
    let createdAt: Int64
    let updatedAt: Int64

    enum CodingKeys: String, CodingKey {
        case id, cellName, passage, condition, experimentGroup, tags, isKey, confluence, morphology
        case medium, operation, score, contamination, detachment, media, imageMeta, note
        case visibility, nextActionType, nextActionDate, observedAt, createdAt, updatedAt
        case cellID = "cellId"
        case ownerUserID = "ownerUserId"
        case allowedUserIDs = "allowedUserIds"
        case allowedLabIDs = "allowedLabIds"
    }

    func domain(imageURLs: [String: URL] = [:]) -> Record {
        let mappedMedia: [MediaAsset]
        if let media, !media.isEmpty {
            mappedMedia = media.map { $0.domain() }
        } else {
            mappedMedia = (imageMeta ?? []).enumerated().compactMap { index, item in
                guard let fileID = item.cloudFileID, let url = imageURLs[fileID] else { return nil }
                return MediaAsset(
                    id: "\(id)_\(index)",
                    kind: .image,
                    remoteURL: url,
                    thumbnailURL: nil,
                    localPreviewData: nil,
                    favorite: item.favorite ?? false,
                    note: item.note ?? "",
                    createdAt: DateCoding.date(item.cloudUploadedAt ?? createdAt)
                )
            }
        }
        return Record(
            id: id,
            cellID: cellID,
            ownerUserID: ownerUserID,
            visibility: Visibility(apiValue: visibility),
            allowedUserIDs: allowedUserIDs ?? [],
            allowedLabIDs: allowedLabIDs ?? [],
            cellName: cellName ?? "",
            passage: passage ?? "",
            condition: condition ?? "",
            experimentGroup: experimentGroup ?? "",
            tags: tags ?? [],
            isKey: isKey ?? false,
            confluence: confluence ?? 0,
            morphology: morphology ?? "",
            medium: medium ?? "",
            operation: operation ?? "无操作",
            status: score.flatMap(RecordStatus.init(rawValue:)) ?? .unknown,
            contamination: contamination ?? false,
            detachment: detachment ?? false,
            media: mappedMedia,
            note: note ?? "",
            nextAction: PlannedAction.optional(type: nextActionType, dateText: nextActionDate),
            observedAt: DateCoding.date(observedAt ?? createdAt),
            createdAt: DateCoding.date(createdAt),
            updatedAt: DateCoding.date(updatedAt)
        )
    }
}

struct MediaAssetDTO: Codable, Sendable {
    let id: String
    let ownerUserID: String?
    let kind: String
    let storage: String?
    let localReference: String?
    let cloudFileID: String?
    let url: URL?
    let thumbnailURL: URL?
    let favorite: Bool?
    let note: String?
    let byteSize: Int64?
    let createdAt: Int64

    enum CodingKeys: String, CodingKey {
        case id, kind, storage, localReference, favorite, note, byteSize, createdAt
        case ownerUserID = "ownerUserId"
        case cloudFileID = "cloudFileId"
        case url = "downloadUrl"
        case thumbnailURL = "thumbnailUrl"
    }

    func domain() -> MediaAsset {
        MediaAsset(
            id: id,
            ownerUserID: ownerUserID,
            kind: MediaAsset.Kind(rawValue: kind) ?? .image,
            storage: MediaAsset.Storage(rawValue: storage ?? "") ?? (url == nil ? .local : .cloud),
            localReference: localReference,
            cloudFileID: cloudFileID,
            remoteURL: url,
            thumbnailURL: thumbnailURL,
            localPreviewData: nil,
            favorite: favorite ?? false,
            note: note ?? "",
            byteSize: byteSize,
            createdAt: DateCoding.date(createdAt)
        )
    }
}

struct LegacyImageMetaDTO: Codable, Sendable {
    let favorite: Bool?
    let note: String?
    let cloudFileID: String?
    let cloudSize: Int64?
    let cloudUploadedAt: Int64?

    enum CodingKeys: String, CodingKey {
        case favorite, note, cloudSize, cloudUploadedAt
        case cloudFileID = "cloudFileID"
    }
}

struct HelpCaseDTO: Decodable, Sendable {
    let id: String
    let ownerUserID: String?
    let labID: String?
    let visibility: String?
    let allowedUserIDs: [String]?
    let allowedLabIDs: [String]?
    let status: String
    let question: String
    let context: HelpContextDTO
    let originCellID: String?
    let originRecordID: String?
    let feedbackCount: Int?
    let createdAt: Int64
    let resolvedAt: Int64?

    enum CodingKeys: String, CodingKey {
        case id, status, visibility, question, context, contextSnapshot, feedbackCount, createdAt, resolvedAt
        case helpCaseID = "helpCaseId"
        case ownerUserID = "ownerUserId"
        case labID = "labId"
        case allowedUserIDs = "allowedUserIds"
        case allowedLabIDs = "allowedLabIds"
        case originCellID = "originCellId"
        case originRecordID = "originRecordId"
    }

    init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        id = try values.decodeIfPresent(String.self, forKey: .id)
            ?? values.decode(String.self, forKey: .helpCaseID)
        ownerUserID = try values.decodeIfPresent(String.self, forKey: .ownerUserID)
        labID = try values.decodeIfPresent(String.self, forKey: .labID)
        visibility = try values.decodeIfPresent(String.self, forKey: .visibility)
        allowedUserIDs = try values.decodeIfPresent([String].self, forKey: .allowedUserIDs)
        allowedLabIDs = try values.decodeIfPresent([String].self, forKey: .allowedLabIDs)
        status = try values.decode(String.self, forKey: .status)
        question = try values.decode(String.self, forKey: .question)
        context = try values.decodeIfPresent(HelpContextDTO.self, forKey: .context)
            ?? values.decode(HelpContextDTO.self, forKey: .contextSnapshot)
        originCellID = try values.decodeIfPresent(String.self, forKey: .originCellID)
        originRecordID = try values.decodeIfPresent(String.self, forKey: .originRecordID)
        feedbackCount = try values.decodeIfPresent(Int.self, forKey: .feedbackCount)
        createdAt = try values.decode(Int64.self, forKey: .createdAt)
        resolvedAt = try values.decodeIfPresent(Int64.self, forKey: .resolvedAt)
    }

    func domain() -> HelpCase {
        HelpCase(
            id: id,
            ownerUserID: ownerUserID,
            labID: labID,
            visibility: Visibility(apiValue: visibility),
            allowedUserIDs: allowedUserIDs ?? [],
            allowedLabIDs: allowedLabIDs ?? [],
            shareGrant: nil,
            status: HelpCaseStatus(rawValue: status) ?? .open,
            question: question,
            context: context.domain(),
            originCellID: originCellID,
            originRecordID: originRecordID,
            responseCount: feedbackCount ?? 0,
            createdAt: DateCoding.date(createdAt),
            resolvedAt: resolvedAt.map(DateCoding.date)
        )
    }
}

struct HelpContextDTO: Codable, Sendable {
    let cellName: String?
    let passage: String?
    let condition: String?
    let confluence: Double?
    let operation: String?
    let morphology: String?
    let cultureDay: Int?

    func domain() -> HelpContext {
        HelpContext(
            cellName: cellName ?? "",
            passage: passage ?? "",
            condition: condition ?? "",
            confluence: confluence,
            operation: operation ?? "",
            morphology: morphology ?? "",
            cultureDay: cultureDay
        )
    }
}

struct LabDTO: Decodable, Sendable {
    let id: String
    let name: String
    let joinCode: String?
    let memberRole: String?
    let memberCount: Int?
    let createdAt: Int64

    enum CodingKeys: String, CodingKey {
        case id, name, joinCode, memberRole, memberCount, createdAt
        case labID = "labId"
    }

    init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        id = try values.decodeIfPresent(String.self, forKey: .id)
            ?? values.decode(String.self, forKey: .labID)
        name = try values.decode(String.self, forKey: .name)
        joinCode = try values.decodeIfPresent(String.self, forKey: .joinCode)
        memberRole = try values.decodeIfPresent(String.self, forKey: .memberRole)
        memberCount = try values.decodeIfPresent(Int.self, forKey: .memberCount)
        createdAt = try values.decode(Int64.self, forKey: .createdAt)
    }

    func domain() -> Lab {
        Lab(
            id: id,
            name: name,
            joinCode: joinCode,
            currentUserRole: memberRole ?? "member",
            memberCount: memberCount ?? 0,
            createdAt: DateCoding.date(createdAt)
        )
    }
}

struct DashboardDTO: Decodable, Sendable {
    let recentCells: [CellDTO]
    let recentRecords: [RecordDTO]
    let recentHelp: [HelpCaseDTO]
    let labs: [LabDTO]

    func domain() -> DashboardSnapshot {
        DashboardSnapshot(
            cells: recentCells.map { $0.domain() },
            recentRecords: recentRecords.map { $0.domain() },
            helpCases: recentHelp.map { $0.domain() },
            labs: labs.map { $0.domain() }
        )
    }
}

struct DiaryDTO: Decodable, Sendable {
    let cell: CellDTO
    let records: [RecordDTO]
}

struct NetworkActionRequest: Encodable, Sendable {
    let action: String
    let cellID: String?

    enum CodingKeys: String, CodingKey {
        case action
        case cellID = "cellId"
    }

    init(action: String, cellID: String? = nil) {
        self.action = action
        self.cellID = cellID
    }
}

struct CreateCellRequestDTO: Encodable, Sendable {
    let name: String
    let alias: String
    let passage: String
    let vessel: String
    let condition: String
    let medium: String
    let experimentGroup: String
    let startedAt: String
    let note: String
    let visibility: String
}

struct CreateRecordRequestDTO: Encodable, Sendable {
    let passage: String
    let condition: String
    let experimentGroup: String
    let tags: [String]
    let isKey: Bool
    let confluence: Double
    let morphology: String
    let medium: String
    let operation: String
    let score: String
    let contamination: Bool
    let detachment: Bool
    let note: String
    let nextActionType: String
    let nextActionDate: String?
}

private extension Visibility {
    init(apiValue: String?) {
        switch apiValue {
        case Visibility.selectedMembers.rawValue: self = .selectedMembers
        case Visibility.lab.rawValue: self = .lab
        case Visibility.publicRead.rawValue: self = .publicRead
        default: self = .ownerOnly
        }
    }
}

private extension PlannedAction {
    static func optional(type: String?, dateText: String?) -> PlannedAction? {
        guard let type, !type.isEmpty else { return nil }
        return PlannedAction(type: type, dueDate: dateText.flatMap(DateCoding.day))
    }
}

enum DateCoding {
    static let dayFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.calendar = Calendar(identifier: .gregorian)
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = TimeZone(secondsFromGMT: 0)
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter
    }()

    static func date(_ epochMilliseconds: Int64) -> Date {
        Date(timeIntervalSince1970: TimeInterval(epochMilliseconds) / 1_000)
    }

    static func milliseconds(_ date: Date) -> Int64 {
        Int64((date.timeIntervalSince1970 * 1_000).rounded())
    }

    static func day(_ value: String) -> Date? { dayFormatter.date(from: value) }
    static func dayString(_ date: Date) -> String { dayFormatter.string(from: date) }
}
