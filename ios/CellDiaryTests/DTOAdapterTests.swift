import XCTest
@testable import CellDiary

final class DTOAdapterTests: XCTestCase {
    func testLegacyCellPayloadMapsEpochAndDefaultsToPrivate() throws {
        let payload = #"""
        {
          "id":"cell_legacy",
          "name":"ARPE-19",
          "alias":"对照",
          "passage":"24",
          "startedAt":"2026-08-20",
          "lastScore":"good",
          "createdAt":1787184000000,
          "updatedAt":1787187600000
        }
        """#.data(using: .utf8)!

        let dto = try JSONDecoder().decode(CellDTO.self, from: payload)
        let cell = dto.domain()

        XCTAssertEqual(cell.id, "cell_legacy")
        XCTAssertNil(cell.ownerUserID)
        XCTAssertEqual(cell.visibility, .ownerOnly)
        XCTAssertEqual(cell.lastStatus, .good)
        XCTAssertNotNil(cell.startedAt)
        XCTAssertEqual(DateCoding.milliseconds(cell.createdAt), 1_787_184_000_000)
    }

    func testLegacyRecordImageMetaUsesResolvedCloudURLOnly() throws {
        let payload = #"""
        {
          "id":"rec_legacy",
          "cellId":"cell_legacy",
          "cellName":"ARPE-19",
          "confluence":72,
          "score":"watch",
          "imageMeta":[{"favorite":true,"note":"关键视野","cloudFileID":"cloud://image-1","cloudUploadedAt":1787187600000}],
          "createdAt":1787184000000,
          "updatedAt":1787187600000
        }
        """#.data(using: .utf8)!

        let dto = try JSONDecoder().decode(RecordDTO.self, from: payload)
        let withoutURL = dto.domain()
        let withURL = dto.domain(imageURLs: ["cloud://image-1": URL(string: "https://example.invalid/image.jpg")!])

        XCTAssertTrue(withoutURL.media.isEmpty)
        XCTAssertEqual(withURL.media.count, 1)
        XCTAssertEqual(withURL.media.first?.favorite, true)
        XCTAssertEqual(withURL.media.first?.note, "关键视野")
    }

    func testNetworkDashboardShapeDoesNotInventShareGrantFromLegacyLink() throws {
        let payload = #"""
        {
          "recentCells":[{"id":"cell_1","name":"ARPE-19","createdAt":1787184000000,"updatedAt":1787184000000}],
          "recentRecords":[],
          "recentHelp":[{
            "helpCaseId":"help_1",
            "visibility":"link",
            "status":"open",
            "question":"需要继续观察吗？",
            "contextSnapshot":{"cellName":"ARPE-19","passage":"24"},
            "feedbackCount":2,
            "createdAt":1787184000000
          }],
          "labs":[],
          "counts":{"cells":1}
        }
        """#.data(using: .utf8)!

        let dashboard = try JSONDecoder().decode(DashboardDTO.self, from: payload).domain()

        XCTAssertEqual(dashboard.cells.count, 1)
        XCTAssertEqual(dashboard.helpCases.first?.visibility, .ownerOnly)
        XCTAssertNil(dashboard.helpCases.first?.shareGrant)
        XCTAssertEqual(dashboard.helpCases.first?.responseCount, 2)
    }

    func testCanonicalHelpAndLabIdentifiersDecode() throws {
        let payload = #"""
        {
          "recentCells":[],
          "recentRecords":[],
          "recentHelp":[{
            "id":"help_canonical",
            "visibility":"private",
            "status":"open",
            "question":"状态如何？",
            "context":{"cellName":"ARPE-19","cultureDay":2},
            "feedbackCount":0,
            "createdAt":1787184000000
          }],
          "labs":[{"id":"lab_canonical","name":"视网膜组","createdAt":1787184000000}]
        }
        """#.data(using: .utf8)!

        let dashboard = try JSONDecoder().decode(DashboardDTO.self, from: payload).domain()

        XCTAssertEqual(dashboard.helpCases.first?.id, "help_canonical")
        XCTAssertEqual(dashboard.helpCases.first?.context.cultureDay, 2)
        XCTAssertEqual(dashboard.labs.first?.id, "lab_canonical")
    }

    func testActionRequestUsesNetworkAPIFieldNames() throws {
        let data = try JSONEncoder().encode(NetworkActionRequest(action: "diary.get", cellID: "cell_1"))
        let object = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: String])

        XCTAssertEqual(object["action"], "diary.get")
        XCTAssertEqual(object["cellId"], "cell_1")
    }
}
