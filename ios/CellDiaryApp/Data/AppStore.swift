import Foundation
import Combine

@MainActor
final class AppStore: ObservableObject {
    @Published private(set) var cells: [Cell] = []
    @Published private(set) var recentRecords: [Record] = []
    @Published private(set) var helpCases: [HelpCase] = []
    @Published private(set) var labs: [Lab] = []
    @Published private(set) var recordsByCellID: [String: [Record]] = [:]
    @Published private(set) var isLoading = false
    @Published var errorMessage: String?

    let isMockMode: Bool
    private let service: any DiaryService

    init(service: any DiaryService, isMockMode: Bool) {
        self.service = service
        self.isMockMode = isMockMode
    }

    func load() async {
        isLoading = true
        defer { isLoading = false }
        do {
            let snapshot = try await service.dashboard()
            cells = snapshot.cells
            recentRecords = snapshot.recentRecords
            helpCases = snapshot.helpCases
            labs = snapshot.labs
            errorMessage = nil
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func loadRecords(cellID: String) async {
        do {
            recordsByCellID[cellID] = try await service.records(cellID: cellID)
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func records(for cellID: String) -> [Record] {
        recordsByCellID[cellID] ?? recentRecords.filter { $0.cellID == cellID }
    }

    func cell(id: String) -> Cell? { cells.first { $0.id == id } }

    func createCell(_ draft: CellDraft) async throws {
        let cell = try await service.createCell(draft)
        cells.insert(cell, at: 0)
    }

    func createRecord(cell: Cell, draft: RecordDraft) async throws {
        let record = try await service.createRecord(cell: cell, draft: draft)
        recordsByCellID[cell.id, default: []].insert(record, at: 0)
        recentRecords.removeAll { $0.id == record.id }
        recentRecords.insert(record, at: 0)
        if let index = cells.firstIndex(where: { $0.id == cell.id }) {
            cells[index].passage = record.passage
            cells[index].condition = record.condition
            cells[index].medium = record.medium
            cells[index].experimentGroup = record.experimentGroup
            cells[index].lastConfluence = record.confluence
            cells[index].lastStatus = record.status
            cells[index].lastRecordAt = record.createdAt
            cells[index].nextAction = record.nextAction
            cells[index].updatedAt = record.updatedAt
        }
    }
}
