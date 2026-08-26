'use strict'

const { COLLECTIONS } = require('./constants')
const { clean, hash, identityDocId, stableUserId } = require('./util')

function headerMap(event, context) {
  const source = Object.assign({}, event && event.headers || {}, context && context.httpContext && context.httpContext.headers || {})
  const headers = {}
  for (const key of Object.keys(source)) headers[String(key).toLowerCase()] = source[key]
  return headers
}

function extractSessionToken(body, event, context) {
  const authorization = clean(headerMap(event, context).authorization, 700)
  const bearer = authorization.match(/^Bearer\s+(.+)$/i)
  return clean((bearer && bearer[1]) || body && body.sessionToken, 500)
}

async function ensureUserIdentity(store, legacyOpenId, now) {
  const provider = 'wechat-mini'
  const identityId = identityDocId(provider, legacyOpenId)
  const existing = await store.get(COLLECTIONS.IDENTITIES, identityId)
  const userId = existing && existing.userId || stableUserId(provider, legacyOpenId)
  const user = await store.get(COLLECTIONS.USERS, userId)
  if (!user) {
    await store.set(COLLECTIONS.USERS, userId, {
      id: userId,
      entityType: 'user',
      displayName: '微镜日记用户',
      avatarUrl: '',
      status: 'active',
      schemaVersion: 1,
      revision: 1,
      createdAt: now,
      updatedAt: now
    })
  }
  await store.set(COLLECTIONS.IDENTITIES, identityId, {
    id: identityId,
    entityType: 'auth_identity',
    userId,
    provider,
    subject: legacyOpenId,
    providerSubjectHash: hash(legacyOpenId),
    legacyOpenId,
    schemaVersion: 1,
    revision: Number(existing && existing.revision || 0) + 1,
    createdAt: existing && existing.createdAt || now,
    updatedAt: now,
    verifiedAt: now
  })
  return userId
}

async function authenticatePairSession({ store, body, event, context, now }) {
  const token = extractSessionToken(body, event, context)
  if (!token) {
    if (body && (body.devIdentity || body.devUserId || body.userId || body.ownerOpenId)) {
      throw new Error('DEV_IDENTITY_FORBIDDEN')
    }
    throw new Error('WEB_SESSION_REQUIRED')
  }
  if (token.length < 20) throw new Error('WEB_SESSION_REQUIRED')
  const tokenHash = hash(token)
  const session = await store.get(COLLECTIONS.WEB_SESSIONS, tokenHash)
  if (!session || session.revoked || Number(session.expiresAt || 0) < now) throw new Error('WEB_SESSION_REQUIRED')

  let userId = clean(session.ownerUserId, 100)
  if (session.ownerOpenId) userId = await ensureUserIdentity(store, session.ownerOpenId, now)
  if (!userId) throw new Error('IDENTITY_MAPPING_REQUIRED')
  await store.update(COLLECTIONS.WEB_SESSIONS, tokenHash, { ownerUserId: userId, lastSeenAtMs: now }).catch(() => {})

  return Object.freeze({ userId, authMethod: 'legacy-pair-session' })
}

module.exports = { headerMap, extractSessionToken, ensureUserIdentity, authenticatePairSession }
