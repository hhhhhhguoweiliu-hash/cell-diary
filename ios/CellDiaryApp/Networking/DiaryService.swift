import Foundation

protocol DiaryService: Sendable {
    func dashboard() async throws -> DashboardSnapshot
    func cells() async throws -> [Cell]
    func records(cellID: String) async throws -> [Record]
    func createCell(_ draft: CellDraft) async throws -> Cell
    func createRecord(cell: Cell, draft: RecordDraft) async throws -> Record
}

struct HTTPDiaryService: DiaryService {
    let client: APIClient

    func dashboard() async throws -> DashboardSnapshot {
        let dto: DashboardDTO = try await client.send(
            path: "",
            method: .post,
            body: NetworkActionRequest(action: "dashboard")
        )
        return dto.domain()
    }

    func cells() async throws -> [Cell] {
        let dto: [CellDTO] = try await client.send(
            path: "",
            method: .post,
            body: NetworkActionRequest(action: "cells.list")
        )
        return dto.map { $0.domain() }
    }

    func records(cellID: String) async throws -> [Record] {
        let dto: DiaryDTO = try await client.send(
            path: "",
            method: .post,
            body: NetworkActionRequest(action: "diary.get", cellID: cellID)
        )
        return dto.records.map { $0.domain() }.sorted { $0.createdAt > $1.createdAt }
    }

    func createCell(_ draft: CellDraft) async throws -> Cell {
        _ = draft
        throw APIClientError.writeUnavailable
    }

    func createRecord(cell: Cell, draft: RecordDraft) async throws -> Record {
        _ = cell
        _ = draft
        throw APIClientError.writeUnavailable
    }
}
