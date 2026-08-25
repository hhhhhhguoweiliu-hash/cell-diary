'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { COLLECTIONS } = require('../lib/constants')
const { hash, identityDocId, stableUserId } = require('../lib/util')
const { authenticatePairSession } = require('../lib/auth')
const { MemoryStore } = require('./memory-store')

test('legacy pair session maps idempotently to a stable internal user', async () => {
  const token = 'a'.repeat(32)
  const store = new MemoryStore({
    [COLLECTIONS.WEB_SESSIONS]: {
      [hash(token)]: { ownerOpenId: 'openid_a', expiresAt: 999999, revoked: false }
    }
  })
  const args = { store, body: { sessionToken: token }, event: {}, context: {}, now: 1000 }
  const first = await authenticatePairSession(args)
  const second = await authenticatePairSession(args)
  assert.equal(first.userId, stableUserId('wechat-mini', 'openid_a'))
  assert.equal(second.userId, first.userId)
  assert.equal(store.dump(COLLECTIONS.USERS).length, 1)
  assert.equal(store.dump(COLLECTIONS.IDENTITIES).length, 1)
  assert.equal(store.dump(COLLECTIONS.USERS)[0].entityType, 'user')
  assert.equal(store.dump(COLLECTIONS.USERS)[0].revision, 1)
  assert.equal(store.dump(COLLECTIONS.IDENTITIES)[0].id, identityDocId('wechat-mini', 'openid_a'))
  assert.equal(store.dump(COLLECTIONS.IDENTITIES)[0].entityType, 'auth_identity')
  assert.equal(store.dump(COLLECTIONS.IDENTITIES)[0].subject, 'openid_a')
  assert.equal(Object.hasOwn(first, 'legacyOpenId'), false)
})

test('arbitrary dev identity is rejected in production auth', async () => {
  const store = new MemoryStore()
  await assert.rejects(
    authenticatePairSession({ store, body: { devUserId: 'usr_fake' }, event: {}, context: {}, now: 1000 }),
    /DEV_IDENTITY_FORBIDDEN/
  )
})
