'use strict'
const assert = require('node:assert/strict')
const { createCommunity, COLLECTIONS } = require('../cloudfunctions/webDiary/community')
const rows = new Map(); let version = 0, clock = 1800000000000, moderationCalls = 0
function collections(store) {
  return name => ({
    doc: id => ({
      get: async () => ({ data: structuredClone(store.get(`${name}/${id}`) || null) }),
      set: async row => store.set(`${name}/${id}`, structuredClone(row)),
      update: async patch => store.set(`${name}/${id}`, { ...store.get(`${name}/${id}`), ...structuredClone(patch) }),
    }),
    where: filter => {
      let field, direction, limit = 100
      const query = { orderBy: (f, d) => { field = f; direction = d; return query }, limit: n => { limit = n; return query }, get: async () => {
        const data = [...store].filter(([key, row]) => key.startsWith(`${name}/`) && Object.entries(filter).every(([k, v]) =>
          v && typeof v === 'object' ? v.lt ? row[k] < v.lt : row[k] > v.gt : row[k] === v)).map(([, row]) => structuredClone(row))
        if (field) data.sort((a, b) => (a[field] < b[field] ? -1 : a[field] > b[field] ? 1 : 0) * (direction === 'desc' ? -1 : 1))
        return { data: data.slice(0, limit) }
      } }; return query
    },
  })
}
const db = { command: { lt: lt => ({ lt }), gt: gt => ({ gt }) }, collection: collections(rows), startTransaction: async () => {
  const initial = version, staged = new Map(structuredClone([...rows]))
  return { collection: collections(staged), rollback: async () => {}, commit: async () => {
    if (version !== initial) { const error = new Error('write conflict'); error.code = 'TransactionConflict'; throw error }
    rows.clear(); for (const [k, v] of staged) rows.set(k, v); version++
  } }
} }
const service = createCommunity({ db, clock: () => clock++, moderate: async content => { moderationCalls++; if (content.includes('reject-me')) throw new Error('COMMUNITY_CONTENT_REJECTED') } })
const publish = (overrides = {}) => ({ kind: 'question', title: 'Synthetic culture question', body: 'Observed facts only', topic: 'synthetic', publishConsent: true, requestId: 'test-request-00000001', ...overrides })
async function run() {
  await assert.rejects(service.dispatch('communityPublish', publish()), /WEB_SESSION_REQUIRED/)
  await assert.rejects(service.dispatch('communityPublish', publish({ publishConsent: false }), 'alice'), /CONSENT_REQUIRED/)
  await assert.rejects(service.dispatch('communityPublish', publish({ ownerOpenId: 'bob' }), 'alice'), /INPUT_INVALID/)
  const post = await service.dispatch('communityPublish', publish(), 'alice')
  assert.equal((await service.dispatch('communityPublish', publish(), 'alice')).idempotent, true)
  assert.equal(moderationCalls, 1)
  await assert.rejects(service.dispatch('communityPublish', publish({ body: 'changed' }), 'alice'), /REQUEST_CONFLICT/)
  const anonymous = await service.dispatch('communityGet', { postId: post.id })
  assert.equal(anonymous.post.isOwner, false)
  assert.equal(JSON.stringify(anonymous).includes('ownerOpenId'), false)
  assert.equal(JSON.stringify(anonymous).includes('alice'), false)
  assert.equal((await service.dispatch('communityGet', { postId: post.id }, 'alice')).post.isOwner, true)
  await assert.rejects(service.dispatch('communityWithdraw', { postId: post.id }, 'bob'), /ACCESS_DENIED/)
  const reply = { postId: post.id, body: 'Please clarify the conditions', publishConsent: true, requestId: 'test-reply-00000001' }
  await Promise.all([service.dispatch('communityReply', reply, 'bob'), service.dispatch('communityReply', reply, 'bob')])
  const thread = await service.dispatch('communityGet', { postId: post.id })
  assert.equal(thread.replies.length, 1)
  assert.equal(thread.post.replyCount, 1)
  assert.equal((await service.dispatch('communityList', { unanswered: true })).items.length, 0)
  await assert.rejects(service.dispatch('communityWithdrawReply', { replyId: thread.replies[0].id }, 'alice'), /ACCESS_DENIED/)
  await service.dispatch('communityWithdrawReply', { replyId: thread.replies[0].id }, 'bob')
  await service.dispatch('communityWithdrawReply', { replyId: thread.replies[0].id }, 'bob')
  assert.equal((await service.dispatch('communityGet', { postId: post.id })).replies.length, 0)
  assert.equal((await service.dispatch('communityGet', { postId: post.id })).post.replyCount, 0)
  await assert.rejects(service.dispatch('communityPublish', publish({ body: 'reject-me', requestId: 'rejected-request-01' }), 'carol'), /CONTENT_REJECTED/)
  assert.equal((await service.dispatch('communityList', {})).items.length, 1)
  const outage = createCommunity({ db, moderate: async () => { throw new Error('COMMUNITY_MODERATION_UNAVAILABLE') } })
  await assert.rejects(outage.dispatch('communityPublish', publish({ requestId: 'outage-request-001' }), 'dave'), /MODERATION_UNAVAILABLE/)
  const report = { postId: post.id, reason: 'Synthetic report' }
  await service.dispatch('communityReport', report, 'bob')
  await service.dispatch('communityReport', report, 'bob')
  assert.equal([...rows.keys()].filter(k => k.startsWith(`${COLLECTIONS[2]}/`)).length, 1)
  await service.dispatch('communityWithdraw', { postId: post.id }, 'alice')
  await assert.rejects(service.dispatch('communityGet', { postId: post.id }), /POST_NOT_FOUND/)
  await assert.rejects(service.dispatch('communityReply', { ...reply, requestId: 'reply-after-withdrawal' }, 'bob'), /POST_NOT_FOUND/)
  assert.equal((await service.dispatch('communityList', {})).items.length, 0)
  for (let i = 0; i < 5; i++) await service.dispatch('communityPublish', publish({ requestId: `quota-request-000${i}` }), 'eve')
  await assert.rejects(service.dispatch('communityPublish', publish({ requestId: 'quota-request-0006' }), 'eve'), /RATE_LIMITED/)
  // Different users at the same timestamp still paginate without losing ties.
  const sameTime = createCommunity({ db, clock: () => 1800000100000, moderate: async () => {} })
  for (let i = 0; i < 22; i++) await sameTime.dispatch('communityPublish', publish(), `owner-${i}`)
  const page1 = await service.dispatch('communityList', { topic: 'synthetic' })
  const page2 = await service.dispatch('communityList', { topic: 'synthetic', cursor: page1.cursor })
  assert.equal(page1.items.length, 20); assert.equal(page2.items.length, 7)
  assert.equal(new Set([...page1.items, ...page2.items].map(item => item.id)).size, 27)
  assert.equal((await service.dispatch('communityList', { mine: true }, 'eve')).items.length, 5)
  // Author declarations survive public DTOs and replies; old clients still retry.
  await assert.rejects(service.dispatch('communityPublish', publish({ aiGenerated: 'yes' }), 'ai-user'), /INPUT_INVALID/)
  const aiPayload = publish({ aiGenerated: true, topic: 'ai-label' })
  const aiPost = await service.dispatch('communityPublish', aiPayload, 'ai-user')
  assert.equal((await service.dispatch('communityGet', { postId: aiPost.id })).post.aiGenerated, true)
  assert.equal((await service.dispatch('communityList', { topic: 'ai-label' })).items[0].aiGenerated, true)
  assert.equal((await service.dispatch('communityPublish', aiPayload, 'ai-user')).idempotent, true)
  await assert.rejects(service.dispatch('communityPublish', { ...aiPayload, aiGenerated: false }, 'ai-user'), /REQUEST_CONFLICT/)
  await service.dispatch('communityReply', { ...reply, postId: aiPost.id, aiGenerated: true }, 'ai-reply-user')
  assert.equal((await service.dispatch('communityGet', { postId: aiPost.id })).replies[0].aiGenerated, true)
  assert.equal((await service.dispatch('communityPublish', publish({ aiGenerated: false }), 'owner-0')).idempotent, true)
  const legacyRow = rows.get(`${COLLECTIONS[0]}/${aiPost.id}`)
  delete legacyRow.aiGenerated
  assert.equal((await service.dispatch('communityGet', { postId: aiPost.id })).post.aiGenerated, false)
  console.log('Community PASS: anonymous reads, authenticated writes, privacy, consent, moderation rejection/outage, concurrent retry idempotency, ownership, withdrawal, reports, rate caps, pagination')
}
run().catch(error => { console.error(error); process.exitCode = 1 })
