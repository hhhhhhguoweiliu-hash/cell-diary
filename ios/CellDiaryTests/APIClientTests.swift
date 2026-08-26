import XCTest
import Foundation
@testable import CellDiary

final class APIClientTests: XCTestCase {
    func testServerEnvelopeWinsOverNonSuccessHTTPStatus() async throws {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [StubURLProtocol.self]
        let session = URLSession(configuration: configuration)
        StubURLProtocol.statusCode = 401
        StubURLProtocol.body = #"{"success":false,"error":"WEB_SESSION_REQUIRED"}"#.data(using: .utf8)!
        let client = APIClient(baseURL: URL(string: "https://example.invalid/network")!, session: session)

        do {
            let _: TestResult = try await client.send(
                path: "",
                method: .post,
                body: NetworkActionRequest(action: "dashboard")
            )
            XCTFail("Expected server error")
        } catch let error as APIClientError {
            XCTAssertEqual(error, .server("WEB_SESSION_REQUIRED"))
        }
    }
}

private struct TestResult: Codable {
    let value: String
}

private final class StubURLProtocol: URLProtocol {
    static var statusCode = 200
    static var body = Data()

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        let response = HTTPURLResponse(
            url: request.url!,
            statusCode: Self.statusCode,
            httpVersion: "HTTP/1.1",
            headerFields: ["Content-Type": "application/json"]
        )!
        client?.urlProtocol(self, didReceive: response, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Self.body)
        client?.urlProtocolDidFinishLoading(self)
    }

    override func stopLoading() {}
}
