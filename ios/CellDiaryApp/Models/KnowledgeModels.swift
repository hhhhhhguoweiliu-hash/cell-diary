import Foundation

enum HelpCaseStatus: String, Sendable {
    case open
    case resolved
    case closed
}

enum HelpJudgment: String, Sendable {
    case normal
    case watch
    case abnormal
    case unclear
}

struct HelpContext: Equatable, Sendable {
    var cellName: String
    var passage: String
    var condition: String
    var confluence: Double?
    var operation: String
    var morphology: String
    var cultureDay: Int?
}

struct ShareGrant: Identifiable, Equatable, Sendable {
    enum Permission: String, Sendable {
        case read
        case respond
    }

    let id: String
    var resourceType: String
    var resourceID: String
    var permissions: Set<Permission>
    var expiresAt: Date?
}

struct HelpCase: Identifiable, Equatable, Sendable {
    let id: String
    var ownerUserID: String?
    var labID: String?
    var visibility: Visibility
    var allowedUserIDs: [String] = []
    var allowedLabIDs: [String] = []
    var shareGrant: ShareGrant?
    var status: HelpCaseStatus
    var question: String
    var context: HelpContext
    var originCellID: String?
    var originRecordID: String?
    var responseCount: Int
    var createdAt: Date
    var resolvedAt: Date?
}

struct HelpResponse: Identifiable, Equatable, Sendable {
    let id: String
    var helpCaseID: String
    var responderUserID: String?
    var displayName: String
    var judgment: HelpJudgment
    var suggestions: [String]
    var note: String
    var createdAt: Date
}

enum HelpOutcomeResult: String, Sendable {
    case recovered
    case improved
    case unchanged
    case worse
    case contamination
    case other
    case unknown
}

struct HelpOutcome: Identifiable, Equatable, Sendable {
    let id: String
    var helpCaseID: String
    var ownerUserID: String
    var adoptedResponseIDs: [String]
    var actionsActuallyTaken: [String]
    var followUpRecordIDs: [String]
    var result: HelpOutcomeResult
    var note: String
    var createdAt: Date
    var updatedAt: Date
}

struct ProtocolDocument: Identifiable, Equatable, Sendable {
    let id: String
    var ownerUserID: String
    var title: String
    var summary: String
    var labID: String?
    var cellLine: String?
    var status: String
    var currentVersionID: String
    var visibility: Visibility
    var allowedUserIDs: [String] = []
    var allowedLabIDs: [String] = []
    var createdAt: Date
    var updatedAt: Date
}

enum ProtocolExecutionStatus: String, Sendable {
    case planned
    case running
    case completed
    case abandoned
}

enum OutcomeResult: String, Sendable {
    case successful
    case partial
    case failed
    case unknown
}

struct ProtocolVersion: Identifiable, Equatable, Sendable {
    let id: String
    var protocolID: String
    var authorUserID: String
    var version: Int
    var changeNote: String
    var steps: [ProtocolStep]
    var forkedFromVersionID: String?
    var createdAt: Date
    var updatedAt: Date
}

struct ProtocolStep: Identifiable, Equatable, Sendable {
    let id: String
    var order: Int
    var title: String
    var instruction: String
    var expectedDurationMinutes: Double?
    var caution: String?
}

struct ProtocolExecution: Identifiable, Equatable, Sendable {
    let id: String
    var protocolID: String
    var protocolVersionID: String
    var ownerUserID: String
    var cellID: String?
    var status: ProtocolExecutionStatus
    var recordIDs: [String]
    var modifications: [String]
    var startedAt: Date?
    var completedAt: Date?
    var createdAt: Date
    var updatedAt: Date
}

struct Outcome: Identifiable, Equatable, Sendable {
    let id: String
    var protocolExecutionID: String
    var ownerUserID: String
    var result: OutcomeResult
    var summary: String
    var evidenceRecordIDs: [String]
    var completedAt: Date?
    var createdAt: Date
    var updatedAt: Date
}
