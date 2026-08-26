import Foundation

struct APIEnvelope<Value: Decodable>: Decodable {
    let success: Bool
    let result: Value?
    let error: String?
}

enum APIClientError: LocalizedError, Equatable {
    case invalidResponse
    case httpStatus(Int)
    case server(String)
    case emptyResult
    case writeUnavailable
    case mediaUploadUnavailable

    var errorDescription: String? {
        switch self {
        case .invalidResponse: "服务器返回了无法识别的响应。"
        case let .httpStatus(code): "网络请求失败（HTTP \(code)）。"
        case let .server(code): "服务器暂时无法完成请求（\(code)）。"
        case .emptyResult: "服务器没有返回所需数据。"
        case .writeUnavailable: "当前统一后端尚未开放 iOS 的 Cell / Record 写入。"
        case .mediaUploadUnavailable: "当前后端尚未提供 iOS 图片上传接口。"
        }
    }
}

protocol AccessTokenProvider: Sendable {
    func accessToken() async -> String?
}

struct StaticAccessTokenProvider: AccessTokenProvider {
    let token: String?
    func accessToken() async -> String? { token }
}

struct APIClient: Sendable {
    enum Method: String {
        case get = "GET"
        case post = "POST"
    }

    let baseURL: URL
    let session: URLSession
    let tokenProvider: any AccessTokenProvider

    init(
        baseURL: URL,
        session: URLSession = .shared,
        tokenProvider: any AccessTokenProvider = StaticAccessTokenProvider(token: nil)
    ) {
        self.baseURL = baseURL
        self.session = session
        self.tokenProvider = tokenProvider
    }

    func send<Response: Decodable, Body: Encodable>(
        path: String,
        method: Method,
        body: Body?
    ) async throws -> Response {
        let url = path.isEmpty ? baseURL : baseURL.appending(path: path)
        var request = URLRequest(url: url)
        request.httpMethod = method.rawValue
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let token = await tokenProvider.accessToken(), !token.isEmpty {
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        }
        if let body {
            request.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONEncoder().encode(body)
        }

        let (data, response) = try await session.data(for: request)
        guard let http = response as? HTTPURLResponse else { throw APIClientError.invalidResponse }
        let envelope: APIEnvelope<Response>
        do {
            envelope = try JSONDecoder().decode(APIEnvelope<Response>.self, from: data)
        } catch {
            guard (200..<300).contains(http.statusCode) else { throw APIClientError.httpStatus(http.statusCode) }
            throw APIClientError.invalidResponse
        }
        guard envelope.success else { throw APIClientError.server(envelope.error ?? "UNKNOWN_ERROR") }
        guard (200..<300).contains(http.statusCode) else { throw APIClientError.httpStatus(http.statusCode) }
        guard let result = envelope.result else { throw APIClientError.emptyResult }
        return result
    }

    func send<Response: Decodable>(path: String, method: Method) async throws -> Response {
        try await send(path: path, method: method, body: Optional<EmptyBody>.none)
    }
}

private struct EmptyBody: Encodable {}
