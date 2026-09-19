'use strict'
const crypto = require('crypto')
const COLLECTIONS = ['cell_diary_community_posts', 'cell_diary_community_comments', 'cell_diary_community_reports', 'cell_diary_community_limits']
const [POSTS, COMMENTS, REPORTS, LIMITS] = COLLECTIONS
const ACTIONS = ['communityList', 'communityGet', 'communityPublish', 'communityReply', 'communityWithdraw', 'communityWithdrawReply', 'communityReport']
const KINDS = ['question', 'experience', 'protocol', 'result']
const digest = value => crypto.createHash('sha256').update(value).digest('hex')
const first = result => Array.isArray(result && result.data) ? result.data[0] : result && result.data
function text(value, max, required = false) {
  if (typeof value !== 'string' || value.trim().length > max || (required && !value.trim())) throw new Error('COMMUNITY_INPUT_INVALID')
  return value.trim()
}
function postId(value) { const id = text(value, 80, true); if (!/^post_[a-f0-9]{40}$/.test(id)) throw new Error('COMMUNITY_POST_NOT_FOUND'); return id }
function publicPost(row, owner) {
  return { id: row.id, kind: row.kind, title: row.title, body: row.body, topic: row.topic, author: row.author,
    aiGenerated: row.aiGenerated === true,
    createdAt: row.createdAt, replyCount: row.replyCount || 0, isOwner: Boolean(owner && row.ownerOpenId === owner) }
}
function publicReply(row, owner) {
  return { id: row.id, body: row.body, aiGenerated: row.aiGenerated === true, author: row.author, createdAt: row.createdAt, isOwner: Boolean(owner && row.ownerOpenId === owner) }
}
function createCommunity({ db, moderate, clock = Date.now }) {
  async function transact(work) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const tx = await db.startTransaction()
      try { const result = await work(tx); await tx.commit(); return result }
      catch (error) {
        await tx.rollback().catch(() => {})
        if (attempt === 3 || !/transaction.?conflict|write.?conflict/i.test(`${error.code || ''} ${error.message || ''}`)) throw error
      }
    }
  }
  async function quota(tx, owner, type) {
    const day = new Date(clock()).toISOString().slice(0, 10), ref = tx.collection(LIMITS).doc(digest(`${owner}|${day}`))
    const row = first(await ref.get()) || {}, limit = type === 'publish' ? 5 : type === 'reply' ? 30 : 10
    if (Number(row[type] || 0) >= limit) throw new Error('COMMUNITY_RATE_LIMITED')
    const next = { ...row, [type]: Number(row[type] || 0) + 1, day, updatedAt: clock() }
    delete next._id; delete next._openid
    await ref.set(next)
  }
  async function loadPost(id, source = db) {
    const row = first(await source.collection(POSTS).doc(postId(id)).get())
    if (!row || row.status !== 'published') throw new Error('COMMUNITY_POST_NOT_FOUND')
    return row
  }
  async function list(body, owner) {
    const filter = { status: 'published' }, cursor = body.cursor ? text(body.cursor, 100) : ''
    if (cursor && !/^\d{13}_[a-f0-9]{40}$/.test(cursor)) throw new Error('COMMUNITY_INPUT_INVALID')
    if (cursor) filter.sortKey = db.command.lt(cursor)
    if (body.kind) { if (!KINDS.includes(body.kind)) throw new Error('COMMUNITY_INPUT_INVALID'); filter.kind = body.kind }
    if (body.topic) filter.topic = text(body.topic, 40)
    if (body.unanswered === true) { filter.kind = 'question'; filter.replyCount = 0 }
    if (body.mine === true) { if (!owner) throw new Error('WEB_SESSION_REQUIRED'); filter.ownerOpenId = owner }
    const rows = (await db.collection(POSTS).where(filter).orderBy('sortKey', 'desc').limit(21).get()).data || []
    return { items: rows.slice(0, 20).map(row => publicPost(row, owner)), cursor: rows.length > 20 ? rows[19].sortKey : '', linked: Boolean(owner) }
  }
  async function get(body, owner) {
    const row = await loadPost(body.postId)
    const filter = { postId: row.id, status: 'published' }
    const cursor = body.cursor ? text(body.cursor, 100) : ''
    if (cursor && !/^\d{13}_[a-f0-9]{40}$/.test(cursor)) throw new Error('COMMUNITY_INPUT_INVALID')
    if (cursor) filter.sortKey = db.command.gt(cursor)
    const replies = (await db.collection(COMMENTS).where(filter).orderBy('sortKey', 'asc').limit(31).get()).data || []
    // A concurrent withdrawal must not serve the previously loaded content.
    await loadPost(row.id)
    return { post: publicPost(row, owner), replies: replies.slice(0, 30).map(item => publicReply(item, owner)),
      cursor: replies.length > 30 ? replies[29].sortKey : '', linked: Boolean(owner) }
  }
  function requestKey(owner, body, type) {
    const key = text(body.requestId, 80, true)
    if (!/^[a-zA-Z0-9_-]{16,80}$/.test(key)) throw new Error('COMMUNITY_INPUT_INVALID')
    return digest(`${owner}|${type}|${key}`).slice(0, 40)
  }
  async function dispatch(action, body, owner = '') {
    if (action === 'communityList') return list(body, owner)
    if (action === 'communityGet') return get(body, owner)
    if (!owner) throw new Error('WEB_SESSION_REQUIRED')
    if (body.ownerOpenId || body.userId || body.authorUserId) throw new Error('COMMUNITY_INPUT_INVALID')
    const author = `同学 ${digest(`community|${owner}`).slice(0, 6)}`
    if (action === 'communityPublish' || action === 'communityReply') {
      if (body.publishConsent !== true) throw new Error('COMMUNITY_PUBLISH_CONSENT_REQUIRED')
      if (body.aiGenerated !== undefined && typeof body.aiGenerated !== 'boolean') throw new Error('COMMUNITY_INPUT_INVALID')
      const publish = action === 'communityPublish', key = requestKey(owner, body, publish ? 'post' : 'reply')
      const id = `${publish ? 'post' : 'reply'}_${key}`, collection = publish ? POSTS : COMMENTS
      const content = text(body.body, publish ? 1800 : 600, true)
      const title = publish ? text(body.title, 100, true) : '', topic = publish ? text(body.topic || '', 40) : ''
      if (publish && !KINDS.includes(body.kind)) throw new Error('COMMUNITY_INPUT_INVALID')
      const parentId = publish ? '' : postId(body.postId)
      // Preserve fingerprints of older clients that omitted this declaration.
      const fingerprint = digest(JSON.stringify({ content, title, topic, kind: publish ? body.kind : '', parentId, ...(body.aiGenerated ? { aiGenerated: true } : {}) }))
      const previous = first(await db.collection(collection).doc(id).get())
      if (previous) {
        if (previous.fingerprint !== fingerprint) throw new Error('COMMUNITY_REQUEST_CONFLICT')
        return { id, idempotent: true }
      }
      if (!publish) await loadPost(parentId)
      // Count attempts, including rejected content, before calling moderation.
      await transact(tx => quota(tx, owner, publish ? 'publish' : 'reply'))
      // Fail closed: no unreviewed public text on outages or rejected checks.
      await moderate([title, topic, content].filter(Boolean).join('\n'))
      return transact(async tx => {
        const ref = tx.collection(collection).doc(id), existing = first(await ref.get())
        if (existing) {
          if (existing.fingerprint !== fingerprint) throw new Error('COMMUNITY_REQUEST_CONFLICT')
          return { id, idempotent: true }
        }
        const parent = publish ? null : await loadPost(parentId, tx)
        const createdAt = clock()
        const row = { id, ownerOpenId: owner, author, body: content, aiGenerated: body.aiGenerated === true, status: 'published', createdAt, sortKey: `${createdAt}_${key}`, fingerprint }
        if (publish) Object.assign(row, { title, topic, kind: body.kind, replyCount: 0 })
        else {
          row.postId = parentId
          await tx.collection(POSTS).doc(parentId).update({ replyCount: Number(parent.replyCount || 0) + 1 })
        }
        await ref.set(row)
        return { id, idempotent: false }
      })
    }
    if (action === 'communityWithdrawReply') {
      const id = text(body.replyId, 80, true)
      if (!/^reply_[a-f0-9]{40}$/.test(id)) throw new Error('COMMUNITY_ACCESS_DENIED')
      return transact(async tx => {
        const ref = tx.collection(COMMENTS).doc(id), row = first(await ref.get())
        if (!row || row.ownerOpenId !== owner) throw new Error('COMMUNITY_ACCESS_DENIED')
        if (row.status !== 'published') return { withdrawn: true }
        const postRef = tx.collection(POSTS).doc(row.postId), parent = first(await postRef.get())
        await ref.update({ status: 'withdrawn', withdrawnAt: clock() })
        if (parent) await postRef.update({ replyCount: Math.max(0, Number(parent.replyCount || 0) - 1) })
        return { withdrawn: true }
      })
    }
    if (action === 'communityWithdraw') {
      return transact(async tx => {
        const id = postId(body.postId), ref = tx.collection(POSTS).doc(id), row = first(await ref.get())
        if (!row || row.ownerOpenId !== owner) throw new Error('COMMUNITY_ACCESS_DENIED')
        await ref.update({ status: 'withdrawn', withdrawnAt: clock() })
        return { withdrawn: true }
      })
    }
    if (action === 'communityReport') {
      const id = postId(body.postId), reason = text(body.reason, 300, true)
      return transact(async tx => {
        await loadPost(id, tx)
        const ref = tx.collection(REPORTS).doc(digest(`${owner}|${id}`)), previous = first(await ref.get())
        if (previous) return { recorded: true, idempotent: true }
        await quota(tx, owner, 'report')
        await ref.set({ postId: id, reporterOpenId: owner, reason, status: 'pending', createdAt: clock() })
        return { recorded: true }
      })
    }
    throw new Error('UNKNOWN_ACTION')
  }
  return { dispatch }
}
module.exports = { createCommunity, COLLECTIONS, ACTIONS }
