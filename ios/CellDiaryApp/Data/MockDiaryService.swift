import Foundation

actor MockDiaryService: DiaryService {
    private var storedCells: [Cell]
    private var storedRecords: [Record]
    private var storedHelpCases: [HelpCase]
    private var storedLabs: [Lab]

    init(seed: MockSeed = .preview) {
        storedCells = seed.cells
        storedRecords = seed.records
        storedHelpCases = seed.helpCases
        storedLabs = seed.labs
    }

    func dashboard() async throws -> DashboardSnapshot {
        DashboardSnapshot(
            cells: storedCells.filter { !$0.archived },
            recentRecords: Array(storedRecords.sorted { $0.createdAt > $1.createdAt }.prefix(8)),
            helpCases: storedHelpCases,
            labs: storedLabs
        )
    }

    func cells() async throws -> [Cell] {
        storedCells.sorted { ($0.lastRecordAt ?? $0.createdAt) > ($1.lastRecordAt ?? $1.createdAt) }
    }

    func records(cellID: String) async throws -> [Record] {
        storedRecords.filter { $0.cellID == cellID }.sorted { $0.createdAt > $1.createdAt }
    }

    func createCell(_ draft: CellDraft) async throws -> Cell {
        let now = Date()
        let cell = Cell(
            id: "cell_\(UUID().uuidString.lowercased())",
            ownerUserID: "user_mock_owner",
            name: draft.name.trimmingCharacters(in: .whitespacesAndNewlines),
            alias: draft.alias.trimmingCharacters(in: .whitespacesAndNewlines),
            passage: draft.passage,
            vessel: draft.vessel,
            condition: draft.condition,
            medium: draft.medium,
            experimentGroup: draft.experimentGroup,
            startedAt: draft.startedAt,
            nextAction: nil,
            note: draft.note,
            archived: false,
            lastConfluence: nil,
            lastStatus: nil,
            lastRecordAt: nil,
            visibility: draft.visibility,
            acquisitionSource: nil,
            createdAt: now,
            updatedAt: now
        )
        storedCells.insert(cell, at: 0)
        return cell
    }

    func createRecord(cell: Cell, draft: RecordDraft) async throws -> Record {
        let now = Date()
        let recordID = "rec_\(UUID().uuidString.lowercased())"
        let media = draft.photos.enumerated().map { index, photo in
            MediaAsset(
                id: "\(recordID)_image_\(index)",
                kind: .image,
                remoteURL: nil,
                thumbnailURL: nil,
                localPreviewData: photo.data,
                favorite: false,
                note: "",
                createdAt: now
            )
        }
        let record = Record(
            id: recordID,
            cellID: cell.id,
            ownerUserID: cell.ownerUserID,
            cellName: cell.name,
            passage: draft.passage,
            condition: draft.condition,
            experimentGroup: draft.experimentGroup,
            tags: draft.tags,
            isKey: draft.isKey,
            confluence: draft.confluence,
            morphology: draft.morphology,
            medium: draft.medium,
            operation: draft.operation,
            status: draft.status,
            contamination: draft.contamination,
            detachment: draft.detachment,
            media: media,
            note: draft.note,
            nextAction: draft.nextActionType.isEmpty ? nil : PlannedAction(type: draft.nextActionType, dueDate: draft.nextActionDate),
            createdAt: now,
            updatedAt: now
        )
        storedRecords.insert(record, at: 0)
        if let index = storedCells.firstIndex(where: { $0.id == cell.id }) {
            storedCells[index].passage = record.passage
            storedCells[index].condition = record.condition
            storedCells[index].medium = record.medium
            storedCells[index].experimentGroup = record.experimentGroup
            storedCells[index].lastConfluence = record.confluence
            storedCells[index].lastStatus = record.status
            storedCells[index].lastRecordAt = now
            storedCells[index].nextAction = record.nextAction
            storedCells[index].updatedAt = now
        }
        return record
    }
}

struct MockSeed: Sendable {
    var cells: [Cell]
    var records: [Record]
    var helpCases: [HelpCase]
    var labs: [Lab]

    static let preview: MockSeed = {
        let calendar = Calendar.current
        let now = Date()
        let arpeID = "cell_demo_arpe19"
        let hekID = "cell_demo_hek293t"
        let arpe = Cell(
            id: arpeID,
            ownerUserID: "user_mock_owner",
            name: "ARPE-19",
            alias: "缺氧处理组",
            passage: "24",
            vessel: "6 孔板",
            condition: "常氧",
            medium: "DMEM/F12 + 10% FBS",
            experimentGroup: "对照组",
            startedAt: calendar.date(byAdding: .day, value: -5, to: now),
            nextAction: PlannedAction(type: "观察 / 拍照", dueDate: now),
            note: "",
            archived: false,
            lastConfluence: 72,
            lastStatus: .good,
            lastRecordAt: calendar.date(byAdding: .hour, value: -3, to: now),
            visibility: .ownerOnly,
            acquisitionSource: nil,
            createdAt: calendar.date(byAdding: .day, value: -5, to: now) ?? now,
            updatedAt: now
        )
        let hek = Cell(
            id: hekID,
            ownerUserID: "user_mock_owner",
            name: "HEK293T",
            alias: "转染预实验",
            passage: "11",
            vessel: "T25",
            condition: "常氧",
            medium: "DMEM + 10% FBS",
            experimentGroup: "处理组",
            startedAt: calendar.date(byAdding: .day, value: -2, to: now),
            nextAction: PlannedAction(type: "换液", dueDate: calendar.date(byAdding: .day, value: 1, to: now)),
            note: "",
            archived: false,
            lastConfluence: 48,
            lastStatus: .watch,
            lastRecordAt: calendar.date(byAdding: .day, value: -1, to: now),
            visibility: .ownerOnly,
            acquisitionSource: nil,
            createdAt: calendar.date(byAdding: .day, value: -2, to: now) ?? now,
            updatedAt: now
        )
        let records = [
            Record(
                id: "rec_demo_arpe_2", cellID: arpeID, ownerUserID: arpe.ownerUserID, cellName: arpe.name,
                passage: "24", condition: "常氧", experimentGroup: "对照组", tags: ["复测"], isKey: false,
                confluence: 72, morphology: "铺路石样，边界较清楚", medium: arpe.medium, operation: "换液", status: .good,
                contamination: false, detachment: false, media: [], note: "状态较昨天更均一。", nextAction: arpe.nextAction,
                createdAt: calendar.date(byAdding: .hour, value: -3, to: now) ?? now, updatedAt: now
            ),
            Record(
                id: "rec_demo_arpe_1", cellID: arpeID, ownerUserID: arpe.ownerUserID, cellName: arpe.name,
                passage: "24", condition: "常氧", experimentGroup: "对照组", tags: ["处理前"], isKey: true,
                confluence: 54, morphology: "铺展中", medium: arpe.medium, operation: "观察 / 拍照", status: .watch,
                contamination: false, detachment: false, media: [], note: "传代后继续观察。", nextAction: nil,
                createdAt: calendar.date(byAdding: .day, value: -1, to: now) ?? now, updatedAt: now
            ),
            Record(
                id: "rec_demo_hek_1", cellID: hekID, ownerUserID: hek.ownerUserID, cellName: hek.name,
                passage: "11", condition: "常氧", experimentGroup: "处理组", tags: [], isKey: false,
                confluence: 48, morphology: "局部密度不均", medium: hek.medium, operation: "观察 / 拍照", status: .watch,
                contamination: false, detachment: false, media: [], note: "明天换液后再看。", nextAction: hek.nextAction,
                createdAt: calendar.date(byAdding: .day, value: -1, to: now) ?? now, updatedAt: now
            )
        ]
        let help = HelpCase(
            id: "help_demo_1", ownerUserID: "user_mock_owner", labID: "lab_demo_1", visibility: .lab, shareGrant: nil, status: .open,
            question: "传代后局部细胞偏圆，需要继续观察吗？",
            context: HelpContext(cellName: "ARPE-19", passage: "24", condition: "常氧", confluence: 54, operation: "传代", morphology: "局部偏圆", cultureDay: 2),
            originCellID: arpeID, originRecordID: "rec_demo_arpe_1", responseCount: 2,
            createdAt: calendar.date(byAdding: .hour, value: -6, to: now) ?? now, resolvedAt: nil
        )
        let lab = Lab(id: "lab_demo_1", name: "视网膜细胞课题组", joinCode: nil, currentUserRole: "member", memberCount: 8, createdAt: now)
        return MockSeed(cells: [arpe, hek], records: records, helpCases: [help], labs: [lab])
    }()
}
