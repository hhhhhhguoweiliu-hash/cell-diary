import XCTest
@testable import CellDiary

final class RecordDraftTests: XCTestCase {
    func testInheritsStableFieldsAndResetsDailyEvents() {
        let cell = makeCell()
        let latest = Record(
            id: "rec_1",
            cellID: cell.id,
            ownerUserID: cell.ownerUserID,
            cellName: cell.name,
            passage: "24",
            condition: "缺氧",
            experimentGroup: "处理组",
            tags: ["处理前"],
            isKey: true,
            confluence: 63,
            morphology: "铺路石样",
            medium: "DMEM/F12",
            operation: "加药",
            status: .watch,
            contamination: true,
            detachment: true,
            media: [],
            note: "昨天的备注",
            nextAction: nil,
            createdAt: Date(timeIntervalSince1970: 1_000),
            updatedAt: Date(timeIntervalSince1970: 1_000)
        )

        let draft = RecordDraft.inheriting(from: cell, latest: latest)

        XCTAssertEqual(draft.passage, "24")
        XCTAssertEqual(draft.condition, "缺氧")
        XCTAssertEqual(draft.experimentGroup, "处理组")
        XCTAssertEqual(draft.confluence, 63)
        XCTAssertEqual(draft.morphology, "铺路石样")
        XCTAssertEqual(draft.medium, "DMEM/F12")
        XCTAssertEqual(draft.status, .watch)
        XCTAssertEqual(draft.operation, "无操作")
        XCTAssertFalse(draft.contamination)
        XCTAssertFalse(draft.detachment)
        XCTAssertTrue(draft.tags.isEmpty)
        XCTAssertTrue(draft.note.isEmpty)
        XCTAssertTrue(draft.photos.isEmpty)
    }

    func testPassageIncrementsOnceWhenOperationChangesToPassage() {
        var draft = RecordDraft(passage: "24")
        draft.applyOperation("传代", previousOperation: "无操作")
        XCTAssertEqual(draft.passage, "25")

        draft.applyOperation("传代", previousOperation: "传代")
        XCTAssertEqual(draft.passage, "25")

        draft.applyOperation("换液", previousOperation: "传代")
        XCTAssertEqual(draft.passage, "24")
    }

    private func makeCell() -> Cell {
        Cell(
            id: "cell_1", ownerUserID: "user_1", name: "ARPE-19", alias: "", passage: "23", vessel: "T25",
            condition: "常氧", medium: "DMEM", experimentGroup: "对照组", startedAt: nil, nextAction: nil,
            note: "", archived: false, lastConfluence: 50, lastStatus: .good, lastRecordAt: nil,
            visibility: .ownerOnly, acquisitionSource: nil,
            createdAt: Date(timeIntervalSince1970: 0), updatedAt: Date(timeIntervalSince1970: 0)
        )
    }
}
