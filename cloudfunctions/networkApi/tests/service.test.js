'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { COLLECTIONS } = require('../lib/constants')
const { identityDocId } = require('../lib/util')
const { NetworkService } = require('../lib/service')
const { MemoryStore } = require('./memory-store')

function fixture() {
  const identityA = identityDocId('wechat-mini', 'openid_a')
  const identityB = identityDocId('wechat-mini', 'openid_b')
  const identityC = identityDocId('wechat-mini', 'openid_c')
  const store = new MemoryStore({
    [COLLECTIONS.IDENTITIES]: {
      [identityA]: { id: identityA, userId: 'usr_a', provider: 'wechat-mini', legacyOpenId: 'openid_a' },
      [identityB]: { id: identityB, userId: 'usr_b', provider: 'wechat-mini', legacyOpenId: 'openid_b' },
      [identityC]: { id: identityC, userId: 'usr_c', provider: 'wechat-mini', legacyOpenId: 'openid_c' }
    },
    [COLLECTIONS.CELLS]: {
      cell_doc_a: { id: 'cell_a', localId: 'cell_a', ownerOpenId: 'openid_a', name: 'ARPE-19', createdAt: 1 },
      cell_doc_b: { id: 'cell_b', localId: 'cell_b', ownerOpenId: 'openid_b', name: 'HEK293T', createdAt: 2 }
    },
    [COLLECTIONS.RECORDS]: {
      rec_doc_a: { id: 'rec_a', ownerOpenId: 'openid_a', cellId: 'cell_a', confluence: 70, createdAt: 10 }
    },
    [COLLECTIONS.LABS]: {
      lab_doc: { labId: 'lab_1', name: 'Lab One', ownerOpenId: 'openid_a' }
    },
    [COLLECTIONS.LAB_MEMBERS]: {
      member_a: { labId: 'lab_1', memberOpenId: 'openid_a', role: 'owner' },
      member_b: { labId: 'lab_1', memberOpenId: 'openid_b', role: 'member' }
    },
    [COLLECTIONS.HELP_CASES]: {
      help_doc: { helpCaseId: 'help_1', ownerOpenId: 'openid_a', labId: 'lab_1', visibility: 'lab', status: 'open', question: '正常吗？', feedbackCount: 0 }
    }
  })
  let sequence = 0
  const service = new NetworkService({ store, now: () => 1000 + sequence++, idFactory: prefix => `${prefix}_fixed_${sequence++}` })
  return { store, service }
}

test('legacy-owned cells are mapped to the user but another lab member cannot read a private cell', async () => {
  const { service } = fixture()
  const contextA = await service.accessContext({ userId: 'usr_a' })
  const contextB = await service.accessContext({ userId: 'usr_b' })
  assert.deepEqual((await service.listCells(contextA)).map(item => item.id), ['cell_a'])
  assert.equal((await service.listCells(contextA))[0].entityType, 'cell')
  assert.equal((await service.listCells(contextA))[0].ownerUserId, 'usr_a')
  await assert.rejects(service.getCell(contextB, 'cell_a'), /CELL_ACCESS_DENIED/)
})

test('dashboard emits canonical ids, Help context and Record observation fields', async () => {
  const { service } = fixture()
  const context = await service.accessContext({ userId: 'usr_a' })
  const dashboard = await service.dashboard(context)
  const help = dashboard.recentHelp[0]
  const lab = dashboard.labs[0]
  const record = dashboard.recentRecords[0]

  assert.equal(help.id, 'help_1')
  assert.equal(Object.hasOwn(help, 'helpCaseId'), false)
  assert.deepEqual(help.context, { cellName: '未命名细胞' })
  assert.equal(Object.hasOwn(help, 'contextSnapshot'), false)
  assert.equal(lab.id, 'lab_1')
  assert.equal(Object.hasOwn(lab, 'labId'), false)
  assert.equal(record.observedAt, record.createdAt)
  assert.equal(record.visibility, 'private')
  assert.deepEqual(record.allowedUserIds, [])
  assert.deepEqual(record.allowedLabIds, [])
})

test('Help response dual-writes responder identity and outcome shadow-writes legacy fields', async () => {
  const { store, service } = fixture()
  const contextB = await service.accessContext({ userId: 'usr_b' })
  const response = await service.addHelpResponse(contextB, { helpCaseId: 'help_1', judgment: 'watch', suggestions: ['再观察一天'], note: '建议复拍' })
  assert.equal(response.responderUserId, 'usr_b')
  const storedResponse = store.dump(COLLECTIONS.HELP_RESPONSES)[0]
  assert.equal(storedResponse.responderOpenId, 'openid_b')

  const contextA = await service.accessContext({ userId: 'usr_a' })
  const outcome = await service.submitHelpOutcome(contextA, {
    helpCaseId: 'help_1', result: 'recovered', actionsActuallyTaken: ['继续观察'], followUpRecordIds: ['rec_a'], adoptedResponseIds: [response.id]
  })
  assert.equal(outcome.result, 'recovered')
  assert.equal(store.dump(COLLECTIONS.HELP_OUTCOMES).length, 1)
  const legacyCase = store.dump(COLLECTIONS.HELP_CASES)[0]
  assert.equal(legacyCase.status, 'resolved')
  assert.equal(legacyCase.outcome, 'recovered')
  assert.equal(legacyCase.followUpRecordId, 'rec_a')
})

test('share grants are separate, field-scoped, expiring and revocable', async () => {
  const { service } = fixture()
  const owner = await service.accessContext({ userId: 'usr_a' })
  const visitor = await service.accessContext({ userId: 'usr_b' })
  const grant = await service.createShareGrant(owner, { resourceType: 'cell', resourceId: 'cell_a', allowedFields: ['name', 'records'], ttlMs: 60000 })
  const shared = await service.getCell(visitor, 'cell_a', grant.shareToken)
  assert.equal(shared.name, 'ARPE-19')
  assert.equal(Object.hasOwn(shared, 'ownerUserId'), false)
  await service.revokeShareGrant(owner, grant.id)
  await assert.rejects(service.getCell(visitor, 'cell_a', grant.shareToken), /CELL_ACCESS_DENIED/)
})

test('Help link response requires an authenticated user and explicit respond permission', async () => {
  const { service } = fixture()
  const owner = await service.accessContext({ userId: 'usr_a' })
  const outsider = await service.accessContext({ userId: 'usr_c' })
  const readOnly = await service.createShareGrant(owner, { resourceType: 'helpCase', resourceId: 'help_1', allowedFields: ['question', 'responses'] })
  await assert.rejects(service.addHelpResponse(outsider, { helpCaseId: 'help_1', shareToken: readOnly.shareToken, judgment: 'watch' }), /HELP_ACCESS_DENIED/)
  const responseGrant = await service.createShareGrant(owner, {
    resourceType: 'helpCase', resourceId: 'help_1', allowedFields: ['question', 'responses'], permissions: ['respond']
  })
  const response = await service.addHelpResponse(outsider, { helpCaseId: 'help_1', shareToken: responseGrant.shareToken, judgment: 'watch' })
  assert.equal(response.responderUserId, 'usr_c')
})

test('Protocol version, execution and Outcome form a linked immutable baseline', async () => {
  const { service } = fixture()
  const context = await service.accessContext({ userId: 'usr_a' })
  const protocol = await service.createProtocol(context, { title: 'ARPE-19 培养', visibility: 'private' })
  const version = await service.createProtocolVersion(context, {
    protocolId: protocol.id,
    changeNote: '初版',
    steps: [{ id: 'step_1', order: 0, title: '换液', instruction: '更换完全培养液' }]
  })
  const execution = await service.createExecution(context, {
    protocolId: protocol.id, protocolVersionId: version.id, cellId: 'cell_a', status: 'running', modifications: ['培养液体积减少 10%']
  })
  const outcome = await service.createOutcome(context, { protocolExecutionId: execution.id, result: 'successful', summary: '状态稳定' })
  assert.equal(version.version, 1)
  assert.equal(version.entityType, 'protocol_version')
  assert.equal(execution.protocolVersionId, version.id)
  assert.deepEqual(execution.modifications, ['培养液体积减少 10%'])
  assert.equal(outcome.protocolExecutionId, execution.id)
  assert.equal(outcome.entityType, 'outcome')
  assert.equal(Object.hasOwn(outcome, 'visibility'), false)
})
