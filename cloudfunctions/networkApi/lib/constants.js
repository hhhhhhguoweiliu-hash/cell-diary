'use strict'

const COLLECTIONS = Object.freeze({
  USERS: 'cell_diary_users',
  IDENTITIES: 'cell_diary_auth_identities',
  CELLS: 'cell_diary_cells',
  RECORDS: 'cell_diary_records',
  LABS: 'cell_diary_labs',
  LAB_MEMBERS: 'cell_diary_lab_members',
  HELP_CASES: 'cell_diary_help_cases',
  HELP_RESPONSES: 'cell_diary_help_responses',
  HELP_OUTCOMES: 'cell_diary_help_outcomes',
  WEB_SESSIONS: 'cell_diary_web_sessions',
  SHARE_GRANTS: 'cell_diary_share_grants',
  PROTOCOLS: 'cell_diary_protocols',
  PROTOCOL_VERSIONS: 'cell_diary_protocol_versions',
  PROTOCOL_EXECUTIONS: 'cell_diary_protocol_executions',
  OUTCOMES: 'cell_diary_outcomes'
})

const REQUIRED_COLLECTIONS = Object.freeze(Object.values(COLLECTIONS))
const VISIBILITIES = Object.freeze(['private', 'members', 'lab', 'public'])

module.exports = { COLLECTIONS, REQUIRED_COLLECTIONS, VISIBILITIES }
