'use strict'

const cloud = require('wx-server-sdk')
const tcb = require('@cloudbase/node-sdk')
const crypto = require('crypto')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const adminApp = tcb.init({ env: tcb.SYMBOL_CURRENT_ENV })
const adminDb = adminApp.database()

const CHALLENGES = 'cell_diary_web_login_challenges'
const SESSIONS = 'cell_diary_web_sessions'
const CELLS = 'cell_diary_cells'
const RECORDS = 'cell_diary_records'
const USAGE = 'cell_diary_storage_usage'
const REQUIRED_COLLECTIONS = [CHALLENGES, SESSIONS, CELLS, RECORDS, USAGE]

const LOGIN_TTL_MS = 5 * 60 * 1000
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000
const MINI_LOGIN_PAGE = 'pages/web-login/web-login'
const MINI_ENV_VERSION = process.env.WEB_LOGIN_MINI_ENV || 'release'

let collectionsReady = false
let collectionsReadyPromise = null

function now() { return Date.now() }
function clean(value, max = 500) { return String(value == null ? '' : value).trim().slice(0, max) }
function hash(value) { return crypto.createHash('sha256').update(String(value || '')).digest('hex') }
function randomToken(bytes = 18) { return crypto.randomBytes(bytes).toString('base64url') }
function firstDoc(res) {
  const data = res && res.data
  return Array.isArray(data) ? (data[0] || null) : (data || null)
}
function clone(value) { return JSON.parse(JSON.stringify(value || {})) }
function isCollectionExistsError(err) {
  const text = String(err && ((err.code || '') + ' ' + (err.message || err.errMsg || '')) || '').toLowerCase()
  return text.includes('already exist') || text.includes('collection exist') || text.includes('database_collection_exist') || text.includes('database_collection_already_exist') || text.includes('resourceexist') || text.includes('resource exist') || text.includes('table exist') || text.includes('table already exist') || text.includes('409')
}
async function ensureCollections() {
  if (collectionsReady) return
  if (collectionsReadyPromise) return collectionsReadyPromise
  collectionsReadyPromise = (async () => {
    for (const name of REQUIRED_COLLECTIONS) {
      try { await adminDb.createCollection(name) } catch (err) { if (!isCollectionExistsError(err)) throw err }
    }
    collectionsReady = true
  })()
  try { await collectionsReadyPromise } finally { collectionsReadyPromise = null }
}

function parseTextBody(value, isBase64) {
  if (typeof value !== 'string') return null
  let text = value.trim()
  if (!text) return {}
  if (isBase64) {
    try { text = Buffer.from(text, 'base64').toString('utf8').trim() } catch (err) {}
  }
  try { return JSON.parse(text) } catch (err) {}
  return null
}
function parseBody(event, context) {
  if (!event) return {}
  if (event.action) return event
  const candidates = [
    [event.body, !!event.isBase64Encoded],
    [event.data, false],
    [event.payload, false],
    [event.requestBody, false],
    [event.request && event.request.body, false],
    [context && context.httpContext && context.httpContext.body, false]
  ]
  for (const [candidate, base64] of candidates) {
    if (candidate == null) continue
    if (candidate && typeof candidate === 'object' && !Buffer.isBuffer(candidate)) return candidate
    const parsed = Buffer.isBuffer(candidate) ? parseTextBody(candidate.toString('utf8'), false) : parseTextBody(candidate, base64)
    if (parsed && typeof parsed === 'object') return parsed
  }
  return typeof event === 'object' ? event : {}
}
function isHttpInvocation(event, context) {
  return !!(event && (event.headers || event.requestContext || event.httpMethod || Object.prototype.hasOwnProperty.call(event, 'body')) || context && context.httpContext)
}
function headerMap(event, context) {
  const raw = Object.assign({}, event && event.headers || {}, context && context.httpContext && context.httpContext.headers || {})
  const out = {}
  Object.keys(raw).forEach((key) => { out[String(key).toLowerCase()] = raw[key] })
  return out
}
function allowedOrigin(event, context) {
  const origin = clean(headerMap(event, context).origin, 300)
  if (!origin) return '*'
  if (origin === 'https://cell-diary.vercel.app') return origin
  if (/^https:\/\/[^/]+\.vercel\.app$/i.test(origin)) return origin
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return origin
  return 'https://cell-diary.vercel.app'
}
function httpJson(statusCode, envelope, event, context) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      'Access-Control-Allow-Origin': allowedOrigin(event, context),
      'Access-Control-Allow-Methods': 'POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type,Authorization',
      'Vary': 'Origin',
      'X-Content-Type-Options': 'nosniff'
    },
    body: JSON.stringify(envelope)
  }
}
function stripServer(item) {
  const x = clone(item)
  delete x._id
  delete x._openid
  delete x.ownerOpenId
  delete x.cloudUpdatedAt
  delete x.localId
  return x
}
function sessionDocId(token) { return hash(token) }
function challengeDocId(challengeId) { return hash('web-login:' + challengeId).slice(0, 40) }
function usageDocId(owner) { return hash(owner).slice(0, 32) }

async function createMiniCode(challengeId) {
  const result = await cloud.openapi.wxacode.getUnlimited({
    scene: challengeId,
    page: MINI_LOGIN_PAGE,
    width: 360,
    checkPath: MINI_ENV_VERSION === 'release',
    envVersion: MINI_ENV_VERSION
  })
  if (!result || !result.buffer) throw new Error('WEB_LOGIN_MINI_CODE_FAILED')
  const cloudPath = `web-login-codes/${challengeId}.jpg`
  const uploaded = await cloud.uploadFile({ cloudPath, fileContent: result.buffer })
  if (!uploaded || !uploaded.fileID) throw new Error('WEB_LOGIN_MINI_CODE_UPLOAD_FAILED')
  const urls = await cloud.getTempFileURL({ fileList: [uploaded.fileID] })
  const first = urls && urls.fileList && urls.fileList[0]
  const qrCodeUrl = clean(first && (first.tempFileURL || first.download_url), 2000)
  if (!qrCodeUrl) throw new Error('WEB_LOGIN_MINI_CODE_URL_FAILED')
  return { fileID: uploaded.fileID, qrCodeUrl }
}

async function createChallenge(body) {
  const challengeId = randomToken(12).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24)
  const sessionToken = randomToken(32)
  const expiresAt = now() + LOGIN_TTL_MS
  const deviceId = clean(body && body.deviceId, 160)
  const deviceLabel = clean(body && body.deviceLabel || 'Chrome · Web', 100)
  const browserLabel = clean(body && body.browserLabel || deviceLabel || '网页版', 120)
  const { fileID, qrCodeUrl } = await createMiniCode(challengeId)
  const id = challengeDocId(challengeId)
  await db.collection(CHALLENGES).doc(id).set({ data: {
    challengeId,
    sessionTokenHash: sessionDocId(sessionToken),
    status: 'pending',
    deviceId,
    deviceLabel,
    browserLabel,
    qrFileID: fileID,
    createdAtMs: now(),
    expiresAt,
    createdAt: db.serverDate(),
    updatedAt: db.serverDate()
  } })
  return { challengeId, sessionToken, qrCodeUrl, expiresAt, envVersion: MINI_ENV_VERSION }
}

async function getChallenge(challengeId) {
  challengeId = clean(challengeId, 40)
  if (!challengeId) return null
  try { return firstDoc(await db.collection(CHALLENGES).doc(challengeDocId(challengeId)).get()) } catch (err) { return null }
}
function assertChallengeUsable(row) {
  if (!row) throw new Error('WEB_LOGIN_NOT_FOUND')
  if (Number(row.expiresAt || 0) < now()) throw new Error('WEB_LOGIN_EXPIRED')
  if (row.status === 'cancelled') throw new Error('WEB_LOGIN_CANCELLED')
}
function requireMiniOpenId() {
  const ctx = cloud.getWXContext()
  const openId = clean(ctx && ctx.OPENID, 160)
  if (!openId) throw new Error('MINI_OPENID_REQUIRED')
  return openId
}

async function inspectChallenge(body) {
  requireMiniOpenId()
  const row = await getChallenge(body && body.challengeId)
  assertChallengeUsable(row)
  return {
    challengeId: row.challengeId,
    status: row.status,
    deviceLabel: clean(row.deviceLabel, 100),
    browserLabel: clean(row.browserLabel, 120),
    expiresAt: Number(row.expiresAt || 0)
  }
}

async function confirmChallenge(body) {
  const ownerOpenId = requireMiniOpenId()
  const row = await getChallenge(body && body.challengeId)
  assertChallengeUsable(row)
  if (row.status === 'consumed') throw new Error('WEB_LOGIN_ALREADY_USED')
  await db.collection(CHALLENGES).doc(challengeDocId(row.challengeId)).update({ data: {
    status: 'confirmed',
    ownerOpenId,
    confirmedAtMs: now(),
    confirmedAt: db.serverDate(),
    updatedAt: db.serverDate()
  } })
  return { confirmed: true, expiresAt: Number(row.expiresAt || 0) }
}

async function cancelChallenge(body) {
  requireMiniOpenId()
  const row = await getChallenge(body && body.challengeId)
  assertChallengeUsable(row)
  await db.collection(CHALLENGES).doc(challengeDocId(row.challengeId)).update({ data: {
    status: 'cancelled',
    cancelledAtMs: now(),
    updatedAt: db.serverDate()
  } })
  return { cancelled: true }
}

async function createSessionFromChallenge(row, sessionToken) {
  const tokenHash = sessionDocId(sessionToken)
  if (tokenHash !== clean(row.sessionTokenHash, 128)) throw new Error('WEB_LOGIN_TOKEN_INVALID')
  const existing = await getSession(sessionToken)
  if (existing) return existing
  if (!row.ownerOpenId) throw new Error('WEB_LOGIN_NOT_CONFIRMED')
  const expiresAt = now() + SESSION_TTL_MS
  const session = {
    ownerOpenId: row.ownerOpenId,
    tokenHash,
    deviceId: clean(row.deviceId, 160),
    label: clean(row.deviceLabel || 'Web Desktop', 100),
    authMethod: 'mini-scan',
    createdAtMs: now(),
    lastSeenAtMs: now(),
    expiresAt,
    revoked: false,
    createdAt: db.serverDate(),
    lastSeenAt: db.serverDate()
  }
  await db.collection(SESSIONS).doc(tokenHash).set({ data: session })
  return session
}

async function pollChallenge(body) {
  const challengeId = clean(body && body.challengeId, 40)
  const sessionToken = clean(body && body.sessionToken, 500)
  if (!challengeId || sessionToken.length < 20) throw new Error('WEB_LOGIN_TOKEN_INVALID')
  const row = await getChallenge(challengeId)
  assertChallengeUsable(row)
  if (sessionDocId(sessionToken) !== clean(row.sessionTokenHash, 128)) throw new Error('WEB_LOGIN_TOKEN_INVALID')
  if (row.status === 'pending') return { status: 'pending', expiresAt: Number(row.expiresAt || 0) }
  if (row.status === 'confirmed' || row.status === 'consumed') {
    const session = await createSessionFromChallenge(row, sessionToken)
    if (row.status !== 'consumed') {
      await db.collection(CHALLENGES).doc(challengeDocId(challengeId)).update({ data: {
        status: 'consumed',
        consumedAtMs: now(),
        consumedAt: db.serverDate(),
        updatedAt: db.serverDate()
      } }).catch(() => {})
      if (row.qrFileID) cloud.deleteFile({ fileList: [row.qrFileID] }).catch(() => {})
    }
    return { status: 'confirmed', linked: true, expiresAt: Number(session.expiresAt || 0) }
  }
  throw new Error('WEB_LOGIN_CANCELLED')
}

async function getSession(token) {
  token = clean(token, 500)
  if (token.length < 20) return null
  let row = null
  try { row = firstDoc(await db.collection(SESSIONS).doc(sessionDocId(token)).get()) } catch (err) {}
  if (!row || row.revoked || !row.ownerOpenId) return null
  if (Number(row.expiresAt || 0) < now()) {
    await db.collection(SESSIONS).doc(sessionDocId(token)).remove().catch(() => {})
    return null
  }
  return row
}
async function requireSession(token) {
  const row = await getSession(token)
  if (!row) throw new Error('WEB_SESSION_REQUIRED')
  return row
}
async function sessionStatus(body) {
  const row = await getSession(body && body.sessionToken)
  return { linked: !!row, expiresAt: row && Number(row.expiresAt || 0) || null, authMethod: row && (row.authMethod || 'legacy') || null }
}
async function unlink(body) {
  const token = clean(body && body.sessionToken, 500)
  if (token.length >= 20) await db.collection(SESSIONS).doc(sessionDocId(token)).remove().catch(() => {})
  return { unlinked: true }
}
async function loadUsage(owner) {
  try {
    const x = firstDoc(await db.collection(USAGE).doc(usageDocId(owner)).get())
    return { usedBytes: Number(x && x.usedBytes || 0), quotaBytes: null, plan: 'beta-manual-upload' }
  } catch (err) {
    return { usedBytes: 0, quotaBytes: null, plan: 'beta-manual-upload' }
  }
}
async function resolveImageUrls(records) {
  const fileIDs = []
  for (const record of records) {
    for (const item of (Array.isArray(record.imageMeta) ? record.imageMeta : [])) {
      const fileID = clean(item && item.cloudFileID, 1000)
      if (fileID && !fileIDs.includes(fileID)) fileIDs.push(fileID)
    }
  }
  if (!fileIDs.length) return {}
  const map = {}
  const res = await cloud.getTempFileURL({ fileList: fileIDs }).catch(() => null)
  for (const item of (res && res.fileList) || []) {
    if (item && item.fileID) map[item.fileID] = item.tempFileURL || item.download_url || ''
  }
  return map
}
async function snapshot(body) {
  const token = clean(body && body.sessionToken, 500)
  const session = await requireSession(token)
  const owner = session.ownerOpenId
  const [cellsRes, recordsRes, usage] = await Promise.all([
    db.collection(CELLS).where({ ownerOpenId: owner }).limit(1000).get(),
    db.collection(RECORDS).where({ ownerOpenId: owner }).limit(1000).get(),
    loadUsage(owner)
  ])
  await db.collection(SESSIONS).doc(sessionDocId(token)).update({ data: { lastSeenAtMs: now(), lastSeenAt: db.serverDate() } }).catch(() => {})
  const cells = (cellsRes.data || []).map(stripServer)
  const records = (recordsRes.data || []).map(stripServer)
  const imageUrls = await resolveImageUrls(records)
  return { cells, records, imageUrls, usage, imagePolicy: { localByDefault: true, manualCloudUpload: true, webShowsCloudOnly: true } }
}

function statusForError(code) {
  if (code === 'WEB_SESSION_REQUIRED') return 401
  if (code === 'WEB_LOGIN_NOT_FOUND') return 404
  if (code === 'WEB_LOGIN_EXPIRED' || code === 'WEB_LOGIN_CANCELLED') return 410
  if (code === 'WEB_LOGIN_TOKEN_INVALID') return 403
  return 400
}

exports.main = async (event, context) => {
  const http = isHttpInvocation(event, context)
  if (http && String(event && event.httpMethod || '').toUpperCase() === 'OPTIONS') {
    return httpJson(204, {}, event, context)
  }
  let envelope
  let statusCode = 200
  try {
    await ensureCollections()
    const body = parseBody(event, context)
    const action = clean(body && body.action, 60)
    let result
    if (action === 'create') result = await createChallenge(body)
    else if (action === 'poll') result = await pollChallenge(body)
    else if (action === 'inspect') result = await inspectChallenge(body)
    else if (action === 'confirm') result = await confirmChallenge(body)
    else if (action === 'cancel') result = await cancelChallenge(body)
    else if (action === 'sessionStatus') result = await sessionStatus(body)
    else if (action === 'snapshot') result = await snapshot(body)
    else if (action === 'unlink') result = await unlink(body)
    else throw new Error('UNKNOWN_ACTION')
    envelope = { success: true, result }
  } catch (err) {
    const code = clean(err && (err.message || err.errMsg) || 'WEB_AUTH_FAILED', 180) || 'WEB_AUTH_FAILED'
    console.error('[webAuth]', { code })
    statusCode = statusForError(code)
    envelope = { success: false, error: code }
  }
  return http ? httpJson(statusCode, envelope, event, context) : envelope
}
