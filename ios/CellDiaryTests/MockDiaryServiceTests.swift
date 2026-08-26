import XCTest
@testable import CellDiary

final class MockDiaryServiceTests: XCTestCase {
    func testCreatesPhotoRecordAndUpdatesCellSnapshot() async throws {
        let service = MockDiaryService()
        let initialCells = try await service.cells()
        let cell = try XCTUnwrap(initialCells.first)
        var draft = RecordDraft.inheriting(from: cell, latest: nil)
        draft.confluence = 81
        draft.operation = "换液"
        draft.photos = [RecordPhotoDraft(data: Data([0x01, 0x02]))]

        let record = try await service.createRecord(cell: cell, draft: draft)
        let cells = try await service.cells()
        let updated = try XCTUnwrap(cells.first { $0.id == cell.id })

        XCTAssertEqual(record.media.count, 1)
        XCTAssertEqual(record.media.first?.localPreviewData, Data([0x01, 0x02]))
        XCTAssertEqual(updated.lastConfluence, 81)
        XCTAssertEqual(updated.lastRecordAt, record.createdAt)
    }
}
