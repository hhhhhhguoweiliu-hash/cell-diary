import Foundation

struct Cell: Identifiable, Equatable, Sendable {
    let id: String
    var ownerUserID: String?
    var name: String
    var alias: String
    var passage: String
    var vessel: String
    var condition: String
    var medium: String
    var experimentGroup: String
    var startedAt: Date?
    var nextAction: PlannedAction?
    var note: String
    var archived: Bool
    var lastConfluence: Double?
    var lastStatus: RecordStatus?
    var lastRecordAt: Date?
    var visibility: Visibility
    var allowedUserIDs: [String] = []
    var allowedLabIDs: [String] = []
    var acquisitionSource: String?
    var createdAt: Date
    var updatedAt: Date

    var displayName: String { alias.isEmpty ? name : alias }
}

struct Record: Identifiable, Equatable, Sendable {
    let id: String
    var cellID: String
    var ownerUserID: String?
    var visibility: Visibility = .ownerOnly
    var allowedUserIDs: [String] = []
    var allowedLabIDs: [String] = []
    var cellName: String
    var passage: String
    var condition: String
    var experimentGroup: String
    var tags: [String]
    var isKey: Bool
    var confluence: Double
    var morphology: String
    var medium: String
    var operation: String
    var status: RecordStatus
    var contamination: Bool
    var detachment: Bool
    var media: [MediaAsset]
    var note: String
    var nextAction: PlannedAction?
    var observedAt: Date = Date()
    var createdAt: Date
    var updatedAt: Date
}

struct CellDraft: Equatable, Sendable {
    var name = ""
    var alias = ""
    var passage = ""
    var vessel = ""
    var condition = ""
    var medium = ""
    var experimentGroup = ""
    var startedAt = Date()
    var note = ""
    var visibility: Visibility = .ownerOnly
}

struct RecordPhotoDraft: Identifiable, Equatable, Sendable {
    let id: UUID
    var data: Data
    var fileName: String
    var mimeType: String

    init(id: UUID = UUID(), data: Data, fileName: String = "microscope.jpg", mimeType: String = "image/jpeg") {
        self.id = id
        self.data = data
        self.fileName = fileName
        self.mimeType = mimeType
    }
}

struct RecordDraft: Equatable, Sendable {
    var passage = ""
    var condition = ""
    var experimentGroup = ""
    var confluence = 70.0
    var morphology = ""
    var medium = ""
    var operation = "无操作"
    var status: RecordStatus = .good
    var contamination = false
    var detachment = false
    var tags: [String] = []
    var isKey = false
    var note = ""
    var nextActionType = ""
    var nextActionDate: Date?
    var photos: [RecordPhotoDraft] = []
    private(set) var passageBeforePassageOperation: String?

    static func inheriting(from cell: Cell, latest: Record?) -> RecordDraft {
        RecordDraft(
            passage: latest?.passage ?? cell.passage,
            condition: latest?.condition ?? cell.condition,
            experimentGroup: latest?.experimentGroup ?? cell.experimentGroup,
            confluence: latest?.confluence ?? cell.lastConfluence ?? 70,
            morphology: latest?.morphology ?? "",
            medium: latest?.medium ?? cell.medium,
            operation: "无操作",
            status: latest?.status ?? cell.lastStatus ?? .good,
            contamination: false,
            detachment: false,
            tags: [],
            isKey: false,
            note: "",
            nextActionType: cell.nextAction?.type ?? "",
            nextActionDate: cell.nextAction?.dueDate,
            photos: [],
            passageBeforePassageOperation: nil
        )
    }

    mutating func applyOperation(_ newOperation: String, previousOperation: String) {
        if newOperation == "传代", previousOperation != "传代" {
            passageBeforePassageOperation = passage
            if let value = Int(passage) { passage = String(value + 1) }
        } else if newOperation != "传代", previousOperation == "传代" {
            if let originalPassage = passageBeforePassageOperation { passage = originalPassage }
            passageBeforePassageOperation = nil
        }
        operation = newOperation
    }
}

struct DashboardSnapshot: Equatable, Sendable {
    var cells: [Cell]
    var recentRecords: [Record]
    var helpCases: [HelpCase]
    var labs: [Lab]
}
