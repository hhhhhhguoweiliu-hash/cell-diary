import Foundation

@MainActor
enum AppEnvironment {
    static func makeStore(bundle: Bundle = .main) -> AppStore {
        let useLiveAPI = bundle.object(forInfoDictionaryKey: "USE_LIVE_API") as? Bool ?? false
        let baseURLText = bundle.object(forInfoDictionaryKey: "API_BASE_URL") as? String
        if useLiveAPI, let baseURLText, let baseURL = URL(string: baseURLText), !baseURLText.isEmpty {
            #if DEBUG
            let developmentToken = ProcessInfo.processInfo.environment["CELL_DIARY_DEV_SESSION_TOKEN"]
            #else
            let developmentToken: String? = nil
            #endif
            let client = APIClient(
                baseURL: baseURL,
                tokenProvider: StaticAccessTokenProvider(token: developmentToken)
            )
            return AppStore(service: HTTPDiaryService(client: client), isMockMode: false)
        }
        return AppStore(service: MockDiaryService(), isMockMode: true)
    }
}
