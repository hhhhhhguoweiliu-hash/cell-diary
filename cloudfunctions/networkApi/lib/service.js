'use strict'

const crypto = require('crypto')
const { COLLECTIONS } = require('./constants')
const {
  clean,
  cleanArray,
  clone,
  finiteNumber,
  normalizeVisibility,
  newId,
  hash,
  stableUserId,
  legacyDocId,
  mergeDocs,
  failIf
} = require('./util')
const { canReadResource, canWriteResource, validateAccessPolicy } = require('./access')

const HELP_RESULTS = new Set(['recovered', 'improved', 'unchanged', 'worse', 'contamination', 'other', 'unknown'])
const HELP_JUDGMENTS = new Set(['normal', 'watch', 'abnormal', 'unclear'])
const EXECUTION_STATUSES = new Set(['planned', 'running', 'completed', 'abandoned'])
const OUTCOME_RESULTS = new Set(['successful', 'partial', 'failed', 'unknown'])
const RECORD_SCORES = new Set(['good', 'watch', 'bad', 'unknown'])
const CELL_SCORES = new Set(['', 'good', 'watch', 'bad'])

function epoch(value, fallback = 0) {
  const number = finiteNumber(value, fallback)
  return Math.max(0, Math.trunc(number == null ? 0 : number))
}

function revision(value) {
  return Math.max(0, Math.trunc(finiteNumber(value, 0)))
}

function entityBase(raw, entityType, id) {
  const createdAt = epoch(raw && (raw.clientCreatedAt || raw.createdAt), 0)
  return {
    id: clean(id, 200),
    entityType,
    schemaVersion: Math.max(1, Math.trunc(finiteNumber(raw && raw.schemaVersion, 1))),
    createdAt,
    updatedAt: epoch(raw && raw.updatedAt, createdAt),
    revision: revision(raw && raw.revision)
  }
}

function accessScope(raw) {
  return {
    visibility: normalizeVisibility(raw && raw.visibility),
    allowedUserIds: cleanArray(raw && raw.allowedUserIds, 50, 200),
    allowedLabIds: cleanArray(raw && raw.allowedLabIds, 20, 200)
  }
}

function optionalText(target, key, value, max) {
  const text = clean(value, max)
  if (text) target[key] = text
}

function ownerUserId(raw, context) {
  if (raw && raw.ownerUserId) return clean(raw.ownerUserId, 200)
  if (raw && raw.ownerOpenId && context && Array.isArray(context.legacySubjects) && context.legacySubjects.includes(raw.ownerOpenId)) {
    return clean(context.userId, 200)
  }
  if (raw && raw.ownerOpenId) return stableUserId('wechat-mini', raw.ownerOpenId)
  return clean(context && context.userId, 200)
}

function normalizeMedia(rawMedia, rawImages, rawImageMeta, canonicalOwnerUserId, createdAt, seed) {
  const media = []
  const existing = Array.isArray(rawMedia) ? rawMedia : []
  for (let index = 0; index < existing.length && media.length < 30; index++) {
    const raw = existing[index] || {}
    const id = clean(raw.id, 200) || `media_${hash(`${seed}:${index}`).slice(0, 24)}`
    const item = {
      id,
      ownerUserId: clean(raw.ownerUserId, 200) || canonicalOwnerUserId,
      kind: ['microscope_image', 'poster', 'attachment'].includes(raw.kind) ? raw.kind : 'microscope_image',
      storage: raw.storage === 'cloud' ? 'cloud' : 'local',
      createdAt: epoch(raw.createdAt, createdAt)
    }
    optionalText(item, 'localReference', raw.localReference, 2000)
    optionalText(item, 'cloudFileId', raw.cloudFileId, 2000)
    optionalText(item, 'downloadUrl', raw.downloadUrl, 4000)
    optionalText(item, 'note', raw.note, 1000)
    if (typeof raw.favorite === 'boolean') item.favorite = raw.favorite
    const byteSize = finiteNumber(raw.byteSize, null)
    if (byteSize != null && byteSize >= 0) item.byteSize = Math.trunc(byteSize)
    media.push(item)
  }
  const images = Array.isArray(rawImages) ? rawImages : []
  const metas = Array.isArray(rawImageMeta) ? rawImageMeta : []
  for (let index = 0; index < images.length && media.length < 30; index++) {
    const reference = clean(images[index], 2000)
    if (!reference) continue
    const meta = metas[index] || {}
    const cloud = reference.startsWith('cloud://')
    const item = {
      id: clean(meta.id, 200) || `media_${hash(`${seed}:legacy:${index}:${reference}`).slice(0, 24)}`,
      ownerUserId: canonicalOwnerUserId,
      kind: 'microscope_image',
      storage: cloud ? 'cloud' : 'local',
      createdAt: epoch(meta.createdAt, createdAt)
    }
    item[cloud ? 'cloudFileId' : 'localReference'] = reference
    optionalText(item, 'note', meta.note, 1000)
    if (typeof meta.favorite === 'boolean') item.favorite = meta.favorite
    media.push(item)
  }
  return media
}

function normalizeProtocolSteps(value) {
  const rows = Array.isArray(value) ? value : []
  return rows.slice(0, 500).map((raw, index) => {
    const step = {
      id: clean(raw && raw.id, 200) || `step_${index + 1}`,
      order: Math.max(0, Math.trunc(finiteNumber(raw && raw.order, index))),
      title: clean(raw && raw.title, 240),
      instruction: clean(raw && raw.instruction, 8000)
    }
    failIf(!step.title || !step.instruction, 'PROTOCOL_STEP_INVALID')
    const duration = finiteNumber(raw && raw.expectedDurationMinutes, null)
    if (duration != null && duration >= 0) step.expectedDurationMinutes = duration
    optionalText(step, 'caution', raw && raw.caution, 2000)
    return step
  })
}

class NetworkService {
  constructor({ store, now = () => Date.now(), idFactory = newId } = {}) {
    if (!store) throw new Error('STORE_REQUIRED')
    this.store = store
    this.now = now
    this.idFactory = idFactory
  }

  async legacySubjects(userId) {
    const identities = await this.store.query(COLLECTIONS.IDENTITIES, { userId }, { limit: 50 })
    return [...new Set(identities.filter(item => item.provider === 'wechat-mini').map(item => item.legacyOpenId).filter(Boolean))]
  }

  async membershipRows(userId, legacySubjects) {
    const groups = [await this.store.query(COLLECTIONS.LAB_MEMBERS, { memberUserId: userId }, { limit: 200 })]
    for (const subject of legacySubjects) {
      groups.push(await this.store.query(COLLECTIONS.LAB_MEMBERS, { memberOpenId: subject }, { limit: 200 }))
    }
    return mergeDocs(groups)
  }

  async accessContext(principal) {
    if (!principal || !principal.userId) return { userId: '', legacySubjects: [], labIds: [] }
    const legacySubjects = await this.legacySubjects(principal.userId)
    const memberships = await this.membershipRows(principal.userId, legacySubjects)
    return {
      userId: principal.userId,
      legacySubjects,
      labIds: [...new Set(memberships.map(item => item.labId).filter(Boolean))],
      memberships
    }
  }

  async ownedDocs(collection, context, legacyField = 'ownerOpenId', limit = 200) {
    const groups = [await this.store.query(collection, { ownerUserId: context.userId }, { limit })]
    for (const subject of context.legacySubjects || []) {
      groups.push(await this.store.query(collection, { [legacyField]: subject }, { limit }))
    }
    return mergeDocs(groups)
  }

  async findByFields(collection, fields, id, limit = 20) {
    const groups = []
    for (const field of fields) groups.push(await this.store.query(collection, { [field]: id }, { limit }))
    return mergeDocs(groups)
  }

  async findOne(collection, fields, id) {
    return (await this.findByFields(collection, fields, id, 10))[0] || null
  }

  async getLabRaw(labId) {
    return this.findOne(COLLECTIONS.LABS, ['labId', 'id'], labId)
  }

  async getHelpRaw(helpCaseId) {
    return this.findOne(COLLECTIONS.HELP_CASES, ['helpCaseId', 'id'], helpCaseId)
  }

  async getCellCandidates(cellId) {
    return this.findByFields(COLLECTIONS.CELLS, ['id', 'localId'], cellId)
  }

  async getProtocolRaw(protocolId) {
    return this.findOne(COLLECTIONS.PROTOCOLS, ['id', 'protocolId'], protocolId)
  }

  async getExecutionRaw(executionId) {
    return this.findOne(COLLECTIONS.PROTOCOL_EXECUTIONS, ['id', 'executionId'], executionId)
  }

  async getOutcomeRaw(outcomeId) {
    return this.findOne(COLLECTIONS.OUTCOMES, ['id', 'outcomeId'], outcomeId)
  }

  ownerFields(context) {
    const legacyOpenId = (context.legacySubjects || [])[0] || ''
    return Object.assign({ ownerUserId: context.userId }, legacyOpenId ? { ownerOpenId: legacyOpenId } : {})
  }

  responderFields(context) {
    const legacyOpenId = (context.legacySubjects || [])[0] || ''
    return Object.assign({ responderUserId: context.userId }, legacyOpenId ? { responderOpenId: legacyOpenId } : {})
  }

  async validatePolicy(input, context) {
    const policy = validateAccessPolicy({
      visibility: input.visibility,
      allowedUserIds: cleanArray(input.allowedUserIds, 50, 100),
      allowedLabIds: cleanArray(input.allowedLabIds, 20, 160),
      labId: clean(input.labId, 160)
    })
    if (policy.visibility === 'lab') {
      const requested = new Set([clean(input.labId, 160), ...policy.allowedLabIds].filter(Boolean))
      for (const labId of requested) failIf(!context.labIds.includes(labId), 'LAB_MEMBERSHIP_REQUIRED')
    }
    return policy
  }

  normalizeCell(raw, context = {}) {
    const id = clean(raw && (raw.id || raw.localId), 200)
    const value = Object.assign(entityBase(raw, 'cell', id), accessScope(raw), {
      ownerUserId: ownerUserId(raw, context),
      name: clean(raw && (raw.name || raw.alias), 160) || '未命名细胞',
      archived: Boolean(raw && (raw.archived || raw.archivedAt))
    })
    for (const [key, max] of Object.entries({ alias: 160, passage: 40, vessel: 120, condition: 300, medium: 300, experimentGroup: 300, startedAt: 40, note: 2000, nextActionType: 120, nextActionDate: 40, acquisitionSource: 120 })) {
      optionalText(value, key, raw && raw[key], max)
    }
    const confluence = finiteNumber(raw && raw.lastConfluence, null)
    if (confluence != null) value.lastConfluence = Math.min(100, Math.max(0, confluence))
    if (raw && raw.lastConfluence === null) value.lastConfluence = null
    value.lastScore = CELL_SCORES.has(raw && raw.lastScore) ? raw.lastScore : ''
    const lastRecordAt = finiteNumber(raw && raw.lastRecordAt, null)
    if (lastRecordAt != null) value.lastRecordAt = epoch(lastRecordAt)
    return value
  }

  normalizeRecord(raw, context = {}) {
    const id = clean(raw && (raw.id || raw.localId), 200)
    const canonicalOwner = ownerUserId(raw, context)
    const createdAt = epoch(raw && (raw.clientCreatedAt || raw.createdAt), 0)
    const value = Object.assign(entityBase(raw, 'record', id), accessScope(raw), {
      ownerUserId: canonicalOwner,
      cellId: clean(raw && raw.cellId, 200),
      observedAt: epoch(raw && raw.observedAt, createdAt),
      tags: cleanArray(raw && raw.tags, 24, 120),
      isKey: Boolean(raw && raw.isKey),
      confluence: Math.min(100, Math.max(0, finiteNumber(raw && raw.confluence, 0))),
      score: RECORD_SCORES.has(raw && raw.score) ? raw.score : 'unknown',
      contamination: Boolean(raw && raw.contamination),
      detachment: Boolean(raw && raw.detachment),
      media: normalizeMedia(raw && raw.media, raw && raw.images, raw && raw.imageMeta, canonicalOwner, createdAt, id)
    })
    for (const [key, max] of Object.entries({ cellName: 160, passage: 40, condition: 300, experimentGroup: 300, morphology: 500, medium: 300, operation: 160, note: 3000, nextActionType: 120, nextActionDate: 40 })) {
      optionalText(value, key, raw && raw[key], max)
    }
    return value
  }

  normalizeUser(raw, fallbackUserId = '') {
    const id = clean(raw && raw.id || fallbackUserId, 200)
    const value = Object.assign(entityBase(raw, 'user', id), {
      displayName: clean(raw && raw.displayName, 80) || '微镜日记用户',
      status: raw && raw.status === 'disabled' ? 'disabled' : 'active'
    })
    optionalText(value, 'avatarUrl', raw && raw.avatarUrl, 2000)
    return value
  }

  normalizeLab(raw) {
    const id = clean(raw && (raw.id || raw.labId), 200)
    const value = Object.assign(entityBase(raw, 'lab', id), {
      name: clean(raw && raw.name, 120) || '未命名实验室',
      ownerUserId: ownerUserId(raw)
    })
    const joinCode = clean(raw && raw.joinCode, 6)
    if (/^[0-9]{6}$/.test(joinCode)) value.joinCode = joinCode
    const expiresAt = finiteNumber(raw && raw.joinCodeExpiresAt, null)
    if (expiresAt != null) value.joinCodeExpiresAt = epoch(expiresAt)
    return value
  }

  normalizeLabMember(raw) {
    const userId = clean(raw && (raw.userId || raw.memberUserId), 200) || (raw && raw.memberOpenId ? stableUserId('wechat-mini', raw.memberOpenId) : '')
    const labId = clean(raw && raw.labId, 200)
    const id = clean(raw && (raw.id || raw._id), 200) || `labmem_${hash(`${labId}:${userId}`).slice(0, 24)}`
    const joinedAt = epoch(raw && (raw.clientJoinedAt || raw.joinedAt || raw.createdAt), 0)
    return Object.assign(entityBase(Object.assign({ createdAt: joinedAt, updatedAt: joinedAt }, raw), 'lab_member', id), {
      labId,
      userId,
      displayName: clean(raw && raw.displayName, 80) || '成员',
      role: ['owner', 'admin', 'mentor', 'member'].includes(raw && raw.role) ? raw.role : 'member',
      joinedAt
    }, finiteNumber(raw && raw.leftAt, null) != null ? { leftAt: epoch(raw.leftAt) } : {})
  }

  normalizeHelp(raw, context = {}) {
    const id = clean(raw && (raw.id || raw.helpCaseId), 200)
    const snapshot = clone(raw && (raw.context || raw.contextSnapshot) || {})
    const contextOwner = ownerUserId(raw, context)
    const createdAt = epoch(raw && (raw.clientCreatedAt || raw.createdAt), 0)
    const helpContext = {
      cellName: clean(snapshot.cellName || raw && raw.cellName, 160) || '未命名细胞'
    }
    for (const [key, max] of Object.entries({ passage: 40, condition: 300, operation: 160, morphology: 500, previousRecordId: 200, currentRecordId: 200 })) optionalText(helpContext, key, snapshot[key], max)
    const cultureDay = finiteNumber(snapshot.cultureDay, null)
    if (cultureDay != null && cultureDay >= 0) helpContext.cultureDay = Math.trunc(cultureDay)
    const confluence = finiteNumber(snapshot.confluence, null)
    if (confluence != null) helpContext.confluence = Math.min(100, Math.max(0, confluence))
    if (snapshot.confluence === null) helpContext.confluence = null
    const media = normalizeMedia(snapshot.media, snapshot.images, snapshot.imageMeta, contextOwner, createdAt, `${id}:context`)
    if (media.length) helpContext.media = media.slice(0, 12)
    const value = Object.assign(entityBase(raw, 'help_case', id), accessScope(raw), {
      ownerUserId: contextOwner,
      question: clean(raw && raw.question, 1200) || '请求协助',
      context: helpContext,
      status: ['open', 'resolved', 'closed'].includes(raw && raw.status) ? raw.status : 'open',
      feedbackCount: Math.max(0, Math.trunc(finiteNumber(raw && raw.feedbackCount, 0)))
    })
    optionalText(value, 'labId', raw && raw.labId, 200)
    optionalText(value, 'originCellId', raw && (raw.originCellId || raw.cellId), 200)
    optionalText(value, 'originRecordId', raw && (raw.originRecordId || raw.recordId), 200)
    const resolvedAt = finiteNumber(raw && raw.resolvedAt, null)
    if (resolvedAt != null) value.resolvedAt = epoch(resolvedAt)
    return value
  }

  normalizeHelpResponse(raw) {
    const id = clean(raw && (raw.id || raw.responseId), 200)
    const value = Object.assign(entityBase(raw, 'help_response', id), {
      helpCaseId: clean(raw && raw.helpCaseId, 200),
      responderUserId: clean(raw && raw.responderUserId, 200) || (raw && raw.responderOpenId ? stableUserId('wechat-mini', raw.responderOpenId) : ''),
      judgment: HELP_JUDGMENTS.has(raw && raw.judgment) ? raw.judgment : 'unclear',
      suggestions: cleanArray(raw && raw.suggestions, 12, 200),
      note: clean(raw && raw.note, 2000)
    })
    optionalText(value, 'displayName', raw && raw.displayName, 80)
    const confidence = finiteNumber(raw && raw.confidence, null)
    if (confidence != null) value.confidence = Math.min(1, Math.max(0, confidence))
    return value
  }

  normalizeHelpOutcome(raw, context = {}) {
    const id = clean(raw && (raw.id || raw.helpOutcomeId), 200)
    const value = Object.assign(entityBase(raw, 'help_outcome', id), {
      helpCaseId: clean(raw && raw.helpCaseId, 200),
      ownerUserId: ownerUserId(raw, context),
      result: HELP_RESULTS.has(raw && raw.result) ? raw.result : 'unknown',
      adoptedResponseIds: cleanArray(raw && raw.adoptedResponseIds, 50, 200),
      actionsActuallyTaken: cleanArray(raw && raw.actionsActuallyTaken, 30, 500),
      followUpRecordIds: cleanArray(raw && raw.followUpRecordIds, 50, 200)
    })
    optionalText(value, 'note', raw && raw.note, 3000)
    return value
  }

  normalizeProtocol(raw, context = {}) {
    const id = clean(raw && (raw.id || raw.protocolId), 200)
    const value = Object.assign(entityBase(raw, 'protocol', id), accessScope(raw), {
      ownerUserId: ownerUserId(raw, context),
      title: clean(raw && raw.title, 240) || '未命名 Protocol',
      status: ['draft', 'published', 'archived'].includes(raw && raw.status) ? raw.status : 'draft'
    })
    optionalText(value, 'labId', raw && raw.labId, 200)
    optionalText(value, 'summary', raw && raw.summary, 4000)
    optionalText(value, 'cellLine', raw && (raw.cellLine || raw.cellType), 160)
    optionalText(value, 'currentVersionId', raw && raw.currentVersionId, 200)
    return value
  }

  normalizeProtocolVersion(raw) {
    const id = clean(raw && (raw.id || raw.protocolVersionId), 200)
    const rawSteps = raw && (raw.steps || raw.content && raw.content.steps) || []
    return Object.assign(entityBase(raw, 'protocol_version', id), {
      protocolId: clean(raw && raw.protocolId, 200),
      authorUserId: clean(raw && (raw.authorUserId || raw.ownerUserId), 200),
      version: Math.max(1, Math.trunc(finiteNumber(raw && (raw.version || raw.versionNumber), 1))),
      changeNote: clean(raw && (raw.changeNote || raw.changeSummary), 2000),
      steps: normalizeProtocolSteps(rawSteps)
    }, clean(raw && (raw.forkedFromVersionId || raw.basedOnVersionId), 200) ? {
      forkedFromVersionId: clean(raw.forkedFromVersionId || raw.basedOnVersionId, 200)
    } : {})
  }

  normalizeExecution(raw, context = {}) {
    const id = clean(raw && (raw.id || raw.executionId), 200)
    const value = Object.assign(entityBase(raw, 'protocol_execution', id), {
      protocolId: clean(raw && raw.protocolId, 200),
      protocolVersionId: clean(raw && raw.protocolVersionId, 200),
      ownerUserId: clean(raw && (raw.ownerUserId || raw.executorUserId), 200) || ownerUserId(raw, context),
      status: EXECUTION_STATUSES.has(raw && raw.status) ? raw.status : 'planned',
      recordIds: cleanArray(raw && raw.recordIds, 500, 200),
      modifications: cleanArray(raw && (raw.modifications || raw.parameterOverrides), 100, 1000)
    })
    optionalText(value, 'cellId', raw && raw.cellId, 200)
    const startedAt = finiteNumber(raw && raw.startedAt, null)
    const completedAt = finiteNumber(raw && raw.completedAt, null)
    if (startedAt != null) value.startedAt = epoch(startedAt)
    if (completedAt != null) value.completedAt = epoch(completedAt)
    return value
  }

  normalizeOutcome(raw, context = {}) {
    const id = clean(raw && (raw.id || raw.outcomeId), 200)
    const value = Object.assign(entityBase(raw, 'outcome', id), {
      protocolExecutionId: clean(raw && (raw.protocolExecutionId || raw.executionId), 200),
      ownerUserId: ownerUserId(raw, context),
      result: OUTCOME_RESULTS.has(raw && raw.result) ? raw.result : 'unknown'
    })
    optionalText(value, 'summary', raw && raw.summary, 4000)
    const evidence = cleanArray(raw && raw.evidenceRecordIds, 500, 200)
    if (evidence.length) value.evidenceRecordIds = evidence
    const completedAt = finiteNumber(raw && raw.completedAt, null)
    if (completedAt != null) value.completedAt = epoch(completedAt)
    return value
  }

  async grantFor(resourceType, resourceId, rawToken, permission = 'read') {
    const token = clean(rawToken, 500)
    if (token.length < 20) return null
    const grant = await this.store.get(COLLECTIONS.SHARE_GRANTS, `grant_${hash(token).slice(0, 40)}`)
    if (!grant || grant.tokenHash !== hash(token)) return null
    if (grant.revokedAt || Number(grant.expiresAt || 0) <= this.now()) return null
    if (grant.resourceType !== resourceType || grant.resourceId !== resourceId) return null
    if (!(grant.permissions || ['read']).includes(permission)) return null
    return grant
  }

  projectByGrant(value, grant) {
    if (!grant) return value
    const always = ['id', 'cellId', 'recordId', 'helpCaseId', 'protocolId', 'title', 'name', 'visibility', 'status', 'createdAt', 'updatedAt']
    const allowed = new Set([...always, ...(grant.allowedFields || [])])
    const projected = {}
    for (const [key, item] of Object.entries(value || {})) if (allowed.has(key)) projected[key] = item
    return projected
  }

  async me(principal) {
    const user = await this.store.get(COLLECTIONS.USERS, principal.userId)
    return this.normalizeUser(user || { id: principal.userId, status: 'active', schemaVersion: 1 }, principal.userId)
  }

  async listLabs(context) {
    const rows = context.memberships || await this.membershipRows(context.userId, context.legacySubjects)
    const result = []
    for (const member of rows) {
      const lab = await this.getLabRaw(member.labId)
      if (lab) result.push(this.normalizeLab(lab))
    }
    return result.sort((a, b) => Number(b.clientCreatedAt || b.createdAt || 0) - Number(a.clientCreatedAt || a.createdAt || 0))
  }

  async getLab(context, labId) {
    failIf(!context.labIds.includes(labId), 'LAB_MEMBERSHIP_REQUIRED')
    const lab = await this.getLabRaw(labId)
    failIf(!lab, 'LAB_NOT_FOUND')
    const members = await this.store.query(COLLECTIONS.LAB_MEMBERS, { labId }, { limit: 500 })
    const ownMember = members.find(item => item.memberUserId === context.userId || context.legacySubjects.includes(item.memberOpenId))
    return {
      lab: this.normalizeLab(lab),
      membership: ownMember ? this.normalizeLabMember(ownMember) : null,
      memberCount: members.length,
      members: members.map(item => this.normalizeLabMember(item))
    }
  }

  async listCells(context) {
    const cells = await this.ownedDocs(COLLECTIONS.CELLS, context, 'ownerOpenId', 1000)
    return cells.filter(item => !item.deletedAt).map(item => this.normalizeCell(item, context))
      .sort((a, b) => Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0))
  }

  async getCell(context, cellId, shareToken = '') {
    const candidates = await this.getCellCandidates(cellId)
    for (const raw of candidates) {
      const value = this.normalizeCell(raw, context)
      if (canReadResource(raw, context)) return value
      const grant = await this.grantFor('cell', value.id, shareToken)
      if (grant) return this.projectByGrant(value, grant)
    }
    throw new Error(candidates.length ? 'CELL_ACCESS_DENIED' : 'CELL_NOT_FOUND')
  }

  async getDiary(context, cellId, shareToken = '') {
    const candidates = await this.getCellCandidates(cellId)
    let cellRaw = null
    let grant = null
    for (const raw of candidates) {
      if (canReadResource(raw, context)) { cellRaw = raw; break }
      const candidateGrant = await this.grantFor('cell', this.normalizeCell(raw, context).id, shareToken)
      if (candidateGrant) { cellRaw = raw; grant = candidateGrant; break }
    }
    failIf(!cellRaw, candidates.length ? 'CELL_ACCESS_DENIED' : 'CELL_NOT_FOUND')
    const records = await this.store.query(COLLECTIONS.RECORDS, { cellId }, { limit: 1000 })
    const grantIncludesRecords = !grant || (grant.allowedFields || []).includes('records')
    const visibleRecords = records.filter(record => grantIncludesRecords && !record.deletedAt && (canReadResource(record, context) || grant))
      .map(record => this.projectByGrant(this.normalizeRecord(record, context), grant))
      .sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0))
    return { cell: this.projectByGrant(this.normalizeCell(cellRaw, context), grant), records: visibleRecords }
  }

  async listHelp(context, input = {}) {
    const labId = clean(input.labId, 160)
    let cases
    if (labId) {
      failIf(!context.labIds.includes(labId), 'LAB_MEMBERSHIP_REQUIRED')
      cases = await this.store.query(COLLECTIONS.HELP_CASES, { labId }, { limit: 500 })
    } else {
      cases = await this.ownedDocs(COLLECTIONS.HELP_CASES, context, 'ownerOpenId', 500)
    }
    return cases.filter(item => !item.deletedAt && canReadResource(item, context)).map(item => this.normalizeHelp(item, context))
      .sort((a, b) => Number(b.clientCreatedAt || b.createdAt || 0) - Number(a.clientCreatedAt || a.createdAt || 0))
  }

  async getHelp(context, helpCaseId, shareToken = '') {
    const raw = await this.getHelpRaw(helpCaseId)
    failIf(!raw, 'HELP_CASE_NOT_FOUND')
    let grant = null
    if (!canReadResource(raw, context)) grant = await this.grantFor('help_case', helpCaseId, shareToken)
    failIf(!canReadResource(raw, context) && !grant, 'HELP_ACCESS_DENIED')
    const responses = await this.store.query(COLLECTIONS.HELP_RESPONSES, { helpCaseId }, { limit: 500 })
    const outcomes = await this.store.query(COLLECTIONS.HELP_OUTCOMES, { helpCaseId }, { limit: 10 })
    return {
      case: this.projectByGrant(this.normalizeHelp(raw, context), grant),
      responses: grant && !(grant.allowedFields || []).includes('responses') ? [] : responses.map(item => this.normalizeHelpResponse(item)).sort((a, b) => Number(a.createdAt || 0) - Number(b.createdAt || 0)),
      outcome: grant && !(grant.allowedFields || []).includes('outcome') ? null : (outcomes.length ? this.normalizeHelpOutcome(outcomes[0], context) : null)
    }
  }

  async addHelpResponse(context, input) {
    const helpCaseId = clean(input.helpCaseId, 160)
    const help = await this.getHelpRaw(helpCaseId)
    failIf(!help, 'HELP_CASE_NOT_FOUND')
    failIf(help.status === 'resolved' || help.status === 'closed', 'HELP_CASE_RESOLVED')
    let responseGrant = null
    if (!canReadResource(help, context)) responseGrant = await this.grantFor('help_case', helpCaseId, input.shareToken, 'respond')
    failIf(!canReadResource(help, context) && !responseGrant, 'HELP_ACCESS_DENIED')
    const legacyOpenId = context.legacySubjects[0] || ''
    const existing = mergeDocs([
      await this.store.query(COLLECTIONS.HELP_RESPONSES, { helpCaseId, responderUserId: context.userId }, { limit: 5 }),
      ...(legacyOpenId ? [await this.store.query(COLLECTIONS.HELP_RESPONSES, { helpCaseId, responderOpenId: legacyOpenId }, { limit: 5 })] : [])
    ])[0] || null
    const responseId = existing && existing.responseId || (legacyOpenId
      ? `resp_${hash(helpCaseId + legacyOpenId).slice(0, 20)}`
      : this.idFactory('resp'))
    const docId = existing && existing._id || (legacyOpenId ? legacyDocId(helpCaseId, legacyOpenId) : responseId)
    const judgment = HELP_JUDGMENTS.has(input.judgment) ? input.judgment : 'unclear'
    const now = this.now()
    const response = Object.assign({}, this.responderFields(context), {
      id: responseId,
      entityType: 'help_response',
      responseId,
      helpCaseId,
      displayName: clean(input.displayName || '一位同门', 80),
      judgment,
      suggestions: cleanArray(input.suggestions, 12, 120),
      note: clean(input.note, 2000),
      schemaVersion: 1,
      revision: Number(existing && existing.revision || 0) + 1,
      createdAt: existing ? finiteNumber(existing.clientCreatedAt, finiteNumber(existing.createdAt, now)) : now,
      clientCreatedAt: existing && existing.clientCreatedAt || now,
      updatedAt: now
    })
    const confidence = finiteNumber(input.confidence, null)
    if (confidence != null) response.confidence = Math.min(1, Math.max(0, confidence))
    await this.store.set(COLLECTIONS.HELP_RESPONSES, docId, response)
    if (!existing) await this.store.update(COLLECTIONS.HELP_CASES, help._id, { feedbackCount: Number(help.feedbackCount || 0) + 1, updatedAt: now })
    return this.normalizeHelpResponse(response)
  }

  async submitHelpOutcome(context, input) {
    const helpCaseId = clean(input.helpCaseId, 160)
    const help = await this.getHelpRaw(helpCaseId)
    failIf(!help, 'HELP_CASE_NOT_FOUND')
    failIf(!canWriteResource(help, context), 'HELP_OWNER_REQUIRED')
    const result = HELP_RESULTS.has(input.result || input.outcome) ? (input.result || input.outcome) : 'unknown'
    const now = this.now()
    const id = `hout_${hash(helpCaseId).slice(0, 24)}`
    const actions = cleanArray(input.actionsActuallyTaken || (input.actualAction ? [input.actualAction] : []), 30, 500)
    const followUps = cleanArray(input.followUpRecordIds || (input.followUpRecordId ? [input.followUpRecordId] : []), 50, 160)
    const existingOutcome = await this.store.get(COLLECTIONS.HELP_OUTCOMES, id)
    const outcome = Object.assign({}, this.ownerFields(context), {
      id,
      entityType: 'help_outcome',
      helpOutcomeId: id,
      helpCaseId,
      adoptedResponseIds: cleanArray(input.adoptedResponseIds, 50, 160),
      actionsActuallyTaken: actions,
      followUpRecordIds: followUps,
      result,
      note: clean(input.note || input.outcomeNote, 3000),
      schemaVersion: 1,
      revision: Number(existingOutcome && existingOutcome.revision || 0) + 1,
      resolvedAt: now,
      createdAt: existingOutcome && finiteNumber(existingOutcome.createdAt, now) || now,
      updatedAt: now
    })
    await this.store.set(COLLECTIONS.HELP_OUTCOMES, id, outcome)
    // Shadow-write legacy fields so the released Mini Program keeps working.
    await this.store.update(COLLECTIONS.HELP_CASES, help._id, {
      ownerUserId: context.userId,
      status: 'resolved',
      outcome: result,
      actualAction: actions.join('；'),
      outcomeNote: outcome.note,
      followUpRecordId: followUps[0] || '',
      resolvedAt: now,
      updatedAt: now
    })
    return this.normalizeHelpOutcome(outcome, context)
  }

  async listProtocols(context) {
    const owned = await this.ownedDocs(COLLECTIONS.PROTOCOLS, context, 'ownerOpenId', 500)
    const groups = [owned, await this.store.query(COLLECTIONS.PROTOCOLS, { visibility: 'public' }, { limit: 500 })]
    for (const labId of context.labIds) groups.push(await this.store.query(COLLECTIONS.PROTOCOLS, { visibility: 'lab', labId }, { limit: 200 }))
    return mergeDocs(groups).filter(item => !item.deletedAt && canReadResource(item, context)).map(item => this.normalizeProtocol(item, context))
      .sort((a, b) => Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0))
  }

  async getProtocol(context, protocolId, shareToken = '', includeVersions = true) {
    const raw = await this.getProtocolRaw(protocolId)
    failIf(!raw || raw.deletedAt, 'PROTOCOL_NOT_FOUND')
    let grant = null
    if (!canReadResource(raw, context)) grant = await this.grantFor('protocol', protocolId, shareToken)
    failIf(!canReadResource(raw, context) && !grant, 'PROTOCOL_ACCESS_DENIED')
    const result = { protocol: this.projectByGrant(this.normalizeProtocol(raw, context), grant) }
    if (includeVersions && (!grant || (grant.allowedFields || []).includes('versions'))) {
      const versions = await this.store.query(COLLECTIONS.PROTOCOL_VERSIONS, { protocolId }, { limit: 500 })
      result.versions = versions.filter(item => !item.deletedAt).map(item => this.normalizeProtocolVersion(item))
        .sort((a, b) => Number(a.version || 0) - Number(b.version || 0))
    }
    return result
  }

  async createProtocol(context, input) {
    const title = clean(input.title, 240)
    failIf(!title, 'PROTOCOL_TITLE_REQUIRED')
    const policy = await this.validatePolicy(input, context)
    const now = this.now()
    const id = this.idFactory('proto')
    const protocol = Object.assign({}, this.ownerFields(context), policy, {
      id,
      entityType: 'protocol',
      protocolId: id,
      labId: clean(input.labId, 160),
      title,
      summary: clean(input.summary, 4000),
      cellLine: clean(input.cellLine || input.cellType, 160),
      status: 'draft',
      currentVersionId: '',
      forkedFromProtocolId: '',
      schemaVersion: 1,
      revision: 1,
      createdAt: now,
      updatedAt: now
    })
    const sourceId = clean(input.forkedFromProtocolId, 160)
    if (sourceId) {
      const source = await this.getProtocolRaw(sourceId)
      failIf(!source || !canReadResource(source, context), 'SOURCE_PROTOCOL_ACCESS_DENIED')
      protocol.forkedFromProtocolId = sourceId
    }
    await this.store.set(COLLECTIONS.PROTOCOLS, id, protocol)
    return this.normalizeProtocol(protocol)
  }

  async updateProtocol(context, input) {
    const protocolId = clean(input.protocolId, 160)
    const raw = await this.getProtocolRaw(protocolId)
    failIf(!raw || raw.deletedAt, 'PROTOCOL_NOT_FOUND')
    failIf(!canWriteResource(raw, context), 'PROTOCOL_OWNER_REQUIRED')
    const patch = { updatedAt: this.now(), revision: Number(raw.revision || 0) + 1, ownerUserId: context.userId }
    if (input.title !== undefined) {
      patch.title = clean(input.title, 240)
      failIf(!patch.title, 'PROTOCOL_TITLE_REQUIRED')
    }
    if (input.summary !== undefined) patch.summary = clean(input.summary, 4000)
    if (input.cellLine !== undefined || input.cellType !== undefined) patch.cellLine = clean(input.cellLine || input.cellType, 160)
    if (input.status !== undefined) patch.status = ['draft', 'published', 'archived'].includes(input.status) ? input.status : raw.status
    if (input.visibility !== undefined || input.allowedUserIds !== undefined || input.allowedLabIds !== undefined || input.labId !== undefined) {
      Object.assign(patch, await this.validatePolicy(Object.assign({}, raw, input), context))
      if (input.labId !== undefined) patch.labId = clean(input.labId, 160)
    }
    await this.store.update(COLLECTIONS.PROTOCOLS, raw._id || protocolId, patch)
    return this.normalizeProtocol(Object.assign({}, raw, patch))
  }

  async archiveProtocol(context, protocolId) {
    const raw = await this.getProtocolRaw(protocolId)
    failIf(!raw, 'PROTOCOL_NOT_FOUND')
    failIf(!canWriteResource(raw, context), 'PROTOCOL_OWNER_REQUIRED')
    const patch = { status: 'archived', archivedAt: this.now(), updatedAt: this.now(), revision: Number(raw.revision || 0) + 1 }
    await this.store.update(COLLECTIONS.PROTOCOLS, raw._id || protocolId, patch)
    return this.normalizeProtocol(Object.assign({}, raw, patch))
  }

  async createProtocolVersion(context, input) {
    const protocolId = clean(input.protocolId, 160)
    const protocol = await this.getProtocolRaw(protocolId)
    failIf(!protocol || protocol.deletedAt, 'PROTOCOL_NOT_FOUND')
    failIf(!canWriteResource(protocol, context), 'PROTOCOL_OWNER_REQUIRED')
    const existing = await this.store.query(COLLECTIONS.PROTOCOL_VERSIONS, { protocolId }, { limit: 500 })
    const versionNumber = existing.reduce((max, item) => Math.max(max, Number(item.version || item.versionNumber || 0)), 0) + 1
    const now = this.now()
    const id = this.idFactory('pver')
    const steps = normalizeProtocolSteps(input.steps || input.content && input.content.steps)
    failIf(!steps.length, 'PROTOCOL_STEPS_REQUIRED')
    const version = {
      id,
      entityType: 'protocol_version',
      protocolId,
      authorUserId: context.userId,
      version: versionNumber,
      changeNote: clean(input.changeNote || input.changeSummary, 2000),
      forkedFromVersionId: clean(input.forkedFromVersionId || input.basedOnVersionId || protocol.currentVersionId, 200),
      steps,
      schemaVersion: 1,
      revision: 1,
      createdAt: now,
      updatedAt: now
    }
    if (!version.forkedFromVersionId) delete version.forkedFromVersionId
    await this.store.set(COLLECTIONS.PROTOCOL_VERSIONS, id, version)
    await this.store.update(COLLECTIONS.PROTOCOLS, protocol._id || protocolId, {
      currentVersionId: id,
      updatedAt: now,
      revision: Number(protocol.revision || 0) + 1
    })
    return this.normalizeProtocolVersion(version)
  }

  async getProtocolVersion(context, versionId, shareToken = '') {
    const version = await this.findOne(COLLECTIONS.PROTOCOL_VERSIONS, ['id', 'protocolVersionId'], versionId)
    failIf(!version, 'PROTOCOL_VERSION_NOT_FOUND')
    await this.getProtocol(context, version.protocolId, shareToken, false)
    return this.normalizeProtocolVersion(version)
  }

  async listExecutions(context, input = {}) {
    const groups = [
      await this.store.query(COLLECTIONS.PROTOCOL_EXECUTIONS, { ownerUserId: context.userId }, { limit: 500 }),
      await this.store.query(COLLECTIONS.PROTOCOL_EXECUTIONS, { executorUserId: context.userId }, { limit: 500 })
    ]
    for (const subject of context.legacySubjects) {
      groups.push(await this.store.query(COLLECTIONS.PROTOCOL_EXECUTIONS, { ownerOpenId: subject }, { limit: 500 }))
      groups.push(await this.store.query(COLLECTIONS.PROTOCOL_EXECUTIONS, { executorOpenId: subject }, { limit: 500 }))
    }
    let executions = mergeDocs(groups).filter(item => !item.deletedAt)
    const protocolId = clean(input.protocolId, 160)
    if (protocolId) executions = executions.filter(item => item.protocolId === protocolId)
    return executions.map(item => this.normalizeExecution(item, context)).sort((a, b) => Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0))
  }

  async createExecution(context, input) {
    const protocolId = clean(input.protocolId, 160)
    const protocol = await this.getProtocolRaw(protocolId)
    failIf(!protocol || !canReadResource(protocol, context), 'PROTOCOL_ACCESS_DENIED')
    const versionId = clean(input.protocolVersionId || protocol.currentVersionId, 160)
    failIf(!versionId, 'PROTOCOL_VERSION_REQUIRED')
    const version = await this.findOne(COLLECTIONS.PROTOCOL_VERSIONS, ['id', 'protocolVersionId'], versionId)
    failIf(!version || version.protocolId !== protocolId, 'PROTOCOL_VERSION_NOT_FOUND')
    const cellId = clean(input.cellId, 160)
    if (cellId) await this.getCell(context, cellId)
    const now = this.now()
    const id = this.idFactory('exec')
    const status = EXECUTION_STATUSES.has(input.status) ? input.status : 'planned'
    const execution = Object.assign({}, this.ownerFields(context), {
      id,
      entityType: 'protocol_execution',
      protocolId,
      protocolVersionId: versionId,
      cellId,
      status,
      modifications: cleanArray(input.modifications || input.parameterOverrides, 100, 1000),
      recordIds: cleanArray(input.recordIds, 500, 160),
      schemaVersion: 1,
      revision: 1,
      startedAt: finiteNumber(input.startedAt, status === 'running' || status === 'completed' ? now : 0),
      completedAt: status === 'completed' || status === 'abandoned' ? now : 0,
      createdAt: now,
      updatedAt: now
    })
    if (!execution.cellId) delete execution.cellId
    if (!execution.startedAt) delete execution.startedAt
    if (!execution.completedAt) delete execution.completedAt
    await this.store.set(COLLECTIONS.PROTOCOL_EXECUTIONS, id, execution)
    return this.normalizeExecution(execution, context)
  }

  async getExecution(context, executionId) {
    const raw = await this.getExecutionRaw(executionId)
    failIf(!raw, 'EXECUTION_NOT_FOUND')
    const isExecutor = canWriteResource(raw, context) || raw.executorUserId === context.userId || context.legacySubjects.includes(raw.executorOpenId)
    failIf(!isExecutor, 'EXECUTION_ACCESS_DENIED')
    return this.normalizeExecution(raw, context)
  }

  async updateExecution(context, input) {
    const executionId = clean(input.executionId, 160)
    const raw = await this.getExecutionRaw(executionId)
    failIf(!raw, 'EXECUTION_NOT_FOUND')
    const isExecutor = canWriteResource(raw, context) || raw.executorUserId === context.userId || context.legacySubjects.includes(raw.executorOpenId)
    failIf(!isExecutor, 'EXECUTION_OWNER_REQUIRED')
    const patch = { updatedAt: this.now(), revision: Number(raw.revision || 0) + 1, ownerUserId: context.userId }
    if (input.status !== undefined) {
      failIf(!EXECUTION_STATUSES.has(input.status), 'EXECUTION_STATUS_INVALID')
      patch.status = input.status
      if (input.status === 'running' && !raw.startedAt) patch.startedAt = this.now()
      if (['completed', 'abandoned'].includes(input.status)) patch.completedAt = this.now()
    }
    if (input.modifications !== undefined || input.parameterOverrides !== undefined) patch.modifications = cleanArray(input.modifications || input.parameterOverrides, 100, 1000)
    if (input.recordIds !== undefined) patch.recordIds = cleanArray(input.recordIds, 500, 160)
    await this.store.update(COLLECTIONS.PROTOCOL_EXECUTIONS, raw._id || executionId, patch)
    return this.normalizeExecution(Object.assign({}, raw, patch), context)
  }

  async archiveExecution(context, executionId) {
    const raw = await this.getExecutionRaw(executionId)
    failIf(!raw, 'EXECUTION_NOT_FOUND')
    const isExecutor = canWriteResource(raw, context) || raw.executorUserId === context.userId || context.legacySubjects.includes(raw.executorOpenId)
    failIf(!isExecutor, 'EXECUTION_OWNER_REQUIRED')
    const patch = { archivedAt: this.now(), updatedAt: this.now(), revision: Number(raw.revision || 0) + 1 }
    await this.store.update(COLLECTIONS.PROTOCOL_EXECUTIONS, raw._id || executionId, patch)
    return this.normalizeExecution(Object.assign({}, raw, patch), context)
  }

  async listOutcomes(context, input = {}) {
    const groups = [await this.store.query(COLLECTIONS.OUTCOMES, { ownerUserId: context.userId }, { limit: 500 })]
    for (const subject of context.legacySubjects) groups.push(await this.store.query(COLLECTIONS.OUTCOMES, { ownerOpenId: subject }, { limit: 500 }))
    let outcomes = mergeDocs(groups).filter(item => !item.deletedAt)
    const executionId = clean(input.protocolExecutionId || input.executionId, 200)
    if (executionId) outcomes = outcomes.filter(item => (item.protocolExecutionId || item.executionId) === executionId)
    return outcomes.map(item => this.normalizeOutcome(item, context)).sort((a, b) => Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0))
  }

  async createOutcome(context, input) {
    const executionId = clean(input.protocolExecutionId || input.executionId, 200)
    await this.getExecution(context, executionId)
    const result = OUTCOME_RESULTS.has(input.result) ? input.result : 'unknown'
    const now = this.now()
    const id = this.idFactory('out')
    const outcome = Object.assign({}, this.ownerFields(context), {
      id,
      entityType: 'outcome',
      protocolExecutionId: executionId,
      result,
      summary: clean(input.summary, 4000),
      evidenceRecordIds: cleanArray(input.evidenceRecordIds, 500, 160),
      completedAt: epoch(input.completedAt, now),
      schemaVersion: 1,
      revision: 1,
      createdAt: now,
      updatedAt: now
    })
    await this.store.set(COLLECTIONS.OUTCOMES, id, outcome)
    return this.normalizeOutcome(outcome, context)
  }

  async getOutcome(context, outcomeId) {
    const raw = await this.getOutcomeRaw(outcomeId)
    failIf(!raw || raw.deletedAt, 'OUTCOME_NOT_FOUND')
    failIf(!canWriteResource(raw, context), 'OUTCOME_ACCESS_DENIED')
    return this.normalizeOutcome(raw, context)
  }

  async updateOutcome(context, input) {
    const outcomeId = clean(input.outcomeId, 160)
    const raw = await this.getOutcomeRaw(outcomeId)
    failIf(!raw || raw.deletedAt, 'OUTCOME_NOT_FOUND')
    failIf(!canWriteResource(raw, context), 'OUTCOME_OWNER_REQUIRED')
    const patch = { updatedAt: this.now(), revision: Number(raw.revision || 0) + 1, ownerUserId: context.userId }
    if (input.result !== undefined) {
      failIf(!OUTCOME_RESULTS.has(input.result), 'OUTCOME_RESULT_INVALID')
      patch.result = input.result
    }
    if (input.summary !== undefined) patch.summary = clean(input.summary, 4000)
    if (input.evidenceRecordIds !== undefined) patch.evidenceRecordIds = cleanArray(input.evidenceRecordIds, 500, 160)
    if (input.completedAt !== undefined) patch.completedAt = epoch(input.completedAt)
    await this.store.update(COLLECTIONS.OUTCOMES, raw._id || outcomeId, patch)
    return this.normalizeOutcome(Object.assign({}, raw, patch), context)
  }

  async archiveOutcome(context, outcomeId) {
    const raw = await this.getOutcomeRaw(outcomeId)
    failIf(!raw, 'OUTCOME_NOT_FOUND')
    failIf(!canWriteResource(raw, context), 'OUTCOME_OWNER_REQUIRED')
    const patch = { archivedAt: this.now(), updatedAt: this.now(), revision: Number(raw.revision || 0) + 1 }
    await this.store.update(COLLECTIONS.OUTCOMES, raw._id || outcomeId, patch)
    return this.normalizeOutcome(Object.assign({}, raw, patch), context)
  }

  async createShareGrant(context, input) {
    const requestedResourceType = clean(input.resourceType, 40)
    const resourceType = requestedResourceType === 'helpCase' ? 'help_case' : requestedResourceType
    const resourceId = clean(input.resourceId, 160)
    failIf(!['cell', 'help_case', 'protocol'].includes(resourceType), 'SHARE_RESOURCE_INVALID')
    let resource
    if (resourceType === 'cell') resource = (await this.getCellCandidates(resourceId))[0]
    if (resourceType === 'help_case') resource = await this.getHelpRaw(resourceId)
    if (resourceType === 'protocol') resource = await this.getProtocolRaw(resourceId)
    failIf(!resource, 'SHARE_RESOURCE_NOT_FOUND')
    failIf(!canWriteResource(resource, context), 'SHARE_OWNER_REQUIRED')
    const allowedFields = cleanArray(input.allowedFields, 80, 80)
    failIf(!allowedFields.length, 'SHARE_FIELDS_REQUIRED')
    const requestedPermissions = cleanArray(input.permissions, 5, 30).filter(item => ['read', 'respond'].includes(item))
    const permissions = [...new Set(['read', ...(resourceType === 'help_case' ? requestedPermissions : [])])]
    const ttlMs = Math.min(Math.max(finiteNumber(input.ttlMs, 7 * 24 * 60 * 60 * 1000), 60 * 1000), 30 * 24 * 60 * 60 * 1000)
    const token = crypto.randomBytes(32).toString('base64url')
    const tokenHash = hash(token)
    const id = `grant_${tokenHash.slice(0, 40)}`
    const now = this.now()
    const grant = {
      id,
      entityType: 'share_grant',
      resourceType,
      resourceId,
      createdByUserId: context.userId,
      tokenHash,
      allowedFields,
      permissions,
      createdAt: now,
      expiresAt: now + ttlMs,
      revokedAt: 0,
      schemaVersion: 1,
      revision: 1,
      updatedAt: now
    }
    await this.store.set(COLLECTIONS.SHARE_GRANTS, id, grant)
    return { id, shareToken: token, expiresAt: grant.expiresAt, allowedFields, permissions }
  }

  async revokeShareGrant(context, grantId) {
    const id = clean(grantId, 160)
    const grant = await this.store.get(COLLECTIONS.SHARE_GRANTS, id)
    failIf(!grant, 'SHARE_GRANT_NOT_FOUND')
    failIf(grant.createdByUserId !== context.userId, 'SHARE_OWNER_REQUIRED')
    const revokedAt = this.now()
    await this.store.update(COLLECTIONS.SHARE_GRANTS, id, { revokedAt, updatedAt: revokedAt, revision: Number(grant.revision || 0) + 1 })
    return { id, revoked: true, revokedAt }
  }

  async dashboard(context) {
    const [cells, helpCases, labs, protocols, executions] = await Promise.all([
      this.listCells(context),
      this.listHelp(context),
      this.listLabs(context),
      this.listProtocols(context),
      this.listExecutions(context)
    ])
    const records = await this.ownedDocs(COLLECTIONS.RECORDS, context, 'ownerOpenId', 1000)
    return {
      counts: {
        cells: cells.filter(item => !item.archived).length,
        records: records.filter(item => !item.deletedAt).length,
        openHelp: helpCases.filter(item => item.status !== 'resolved' && item.status !== 'closed').length,
        labs: labs.length,
        protocols: protocols.length,
        executions: executions.length
      },
      recentCells: cells.slice(0, 8),
      recentRecords: records.filter(item => !item.deletedAt).map(item => this.normalizeRecord(item, context))
        .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)).slice(0, 12),
      recentHelp: helpCases.slice(0, 8),
      labs: labs.slice(0, 8),
      recentProtocols: protocols.slice(0, 8)
    }
  }

  async dispatch(action, input, principal) {
    const context = await this.accessContext(principal)
    if (action === 'me') return this.me(principal)
    if (action === 'dashboard') return this.dashboard(context)
    if (action === 'cells.list') return this.listCells(context)
    if (action === 'cells.get') return this.getCell(context, clean(input.cellId, 160), input.shareToken)
    if (action === 'diary.get') return this.getDiary(context, clean(input.cellId, 160), input.shareToken)
    if (action === 'labs.list') return this.listLabs(context)
    if (action === 'labs.get') return this.getLab(context, clean(input.labId, 160))
    if (action === 'help.list') return this.listHelp(context, input)
    if (action === 'help.get') return this.getHelp(context, clean(input.helpCaseId, 160), input.shareToken)
    if (action === 'help.respond') return this.addHelpResponse(context, input)
    if (action === 'help.outcome.submit') return this.submitHelpOutcome(context, input)
    if (action === 'shareGrant.create') return this.createShareGrant(context, input)
    if (action === 'shareGrant.revoke') return this.revokeShareGrant(context, input.grantId)
    if (action === 'protocol.list') return this.listProtocols(context)
    if (action === 'protocol.get') return this.getProtocol(context, clean(input.protocolId, 160), input.shareToken)
    if (action === 'protocol.create') return this.createProtocol(context, input)
    if (action === 'protocol.update') return this.updateProtocol(context, input)
    if (action === 'protocol.archive') return this.archiveProtocol(context, clean(input.protocolId, 160))
    if (action === 'protocol.version.list') return (await this.getProtocol(context, clean(input.protocolId, 160), input.shareToken, true)).versions
    if (action === 'protocol.version.get') return this.getProtocolVersion(context, clean(input.protocolVersionId, 160), input.shareToken)
    if (action === 'protocol.version.create') return this.createProtocolVersion(context, input)
    if (action === 'execution.list') return this.listExecutions(context, input)
    if (action === 'execution.get') return this.getExecution(context, clean(input.executionId, 160))
    if (action === 'execution.create') return this.createExecution(context, input)
    if (action === 'execution.update') return this.updateExecution(context, input)
    if (action === 'execution.archive') return this.archiveExecution(context, clean(input.executionId, 160))
    if (action === 'outcome.list') return this.listOutcomes(context, input)
    if (action === 'outcome.get') return this.getOutcome(context, clean(input.outcomeId, 160))
    if (action === 'outcome.create') return this.createOutcome(context, input)
    if (action === 'outcome.update') return this.updateOutcome(context, input)
    if (action === 'outcome.archive') return this.archiveOutcome(context, clean(input.outcomeId, 160))
    throw new Error('UNKNOWN_ACTION')
  }
}

module.exports = { NetworkService }
