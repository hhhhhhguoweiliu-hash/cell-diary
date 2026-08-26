'use strict'

const { REQUIRED_COLLECTIONS } = require('./lib/constants')
const { clean } = require('./lib/util')
const { CloudBaseStore } = require('./lib/store')
const { authenticatePairSession, extractSessionToken } = require('./lib/auth')
const { NetworkService } = require('./lib/service')

const OPTIONAL_AUTH_ACTIONS = new Set(['cells.get', 'diary.get', 'help.get', 'protocol.get'])

function parseJson(value, base64 = false) {
  if (value && typeof value === 'object' && !Buffer.isBuffer(value)) return value
  if (Buffer.isBuffer(value)) value = value.toString('utf8')
  if (typeof value !== 'string') return null
  let text = value.trim()
  if (!text) return {}
  if (base64) {
    try { text = Buffer.from(text, 'base64').toString('utf8') } catch (error) {}
  }
  try { return JSON.parse(text) } catch (error) { return null }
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
    [context && context.httpContext && context.httpContext.body, false],
    [event, false]
  ]
  for (const [value, base64] of candidates) {
    const parsed = parseJson(value, base64)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed
  }
  return {}
}

function actionInput(body) {
  if (body && body.input && typeof body.input === 'object' && !Array.isArray(body.input)) return body.input
  return body || {}
}

function hasForbiddenIdentity(value) {
  return !!(value && (value.devIdentity || value.devUserId || value.authUserId || value.ownerOpenId || value.userId))
}

function isHttpInvocation(event, context) {
  return !!(event && (event.headers || event.requestContext || event.httpMethod || Object.prototype.hasOwnProperty.call(event, 'body')) || context && context.httpContext)
}

function statusForError(code) {
  if (code === 'WEB_SESSION_REQUIRED') return 401
  if (code.endsWith('_ACCESS_DENIED') || code.endsWith('_OWNER_REQUIRED') || code === 'LAB_MEMBERSHIP_REQUIRED') return 403
  if (code.endsWith('_NOT_FOUND')) return 404
  if (code === 'UNKNOWN_ACTION') return 404
  return 400
}

function httpJson(statusCode, envelope) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store, max-age=0',
      'X-Content-Type-Options': 'nosniff'
    },
    body: JSON.stringify(envelope)
  }
}

function createNetworkHandler({ store, service, authenticate = authenticatePairSession, now = () => Date.now() } = {}) {
  if (!store) throw new Error('STORE_REQUIRED')
  const domain = service || new NetworkService({ store, now })
  let readyPromise = null

  async function ensureReady() {
    if (!readyPromise) readyPromise = store.ensureCollections(REQUIRED_COLLECTIONS)
    try { await readyPromise } catch (error) { readyPromise = null; throw error }
  }

  return async function handle(event, context) {
    const http = isHttpInvocation(event, context)
    let envelope
    let statusCode = 200
    try {
      await ensureReady()
      const body = parseBody(event, context)
      const input = actionInput(body)
      const action = clean(body.action, 60)
      if (!action) throw new Error('UNKNOWN_ACTION')
      if (hasForbiddenIdentity(body) || hasForbiddenIdentity(input)) {
        throw new Error('DEV_IDENTITY_FORBIDDEN')
      }

      if (action === 'status') {
        const token = extractSessionToken(body, event, context)
        if (!token) {
          envelope = { success: true, result: { authenticated: false, authMethod: null } }
        } else {
          try {
            const principal = await authenticate({ store, body, event, context, now: now() })
            envelope = { success: true, result: { authenticated: true, userId: principal.userId, authMethod: principal.authMethod } }
          } catch (error) {
            if (error && error.message !== 'WEB_SESSION_REQUIRED') throw error
            envelope = { success: true, result: { authenticated: false, authMethod: null } }
          }
        }
      } else {
        const token = extractSessionToken(body, event, context)
        let principal = null
        if (token || !OPTIONAL_AUTH_ACTIONS.has(action)) {
          principal = await authenticate({ store, body, event, context, now: now() })
        }
        const result = await domain.dispatch(action, input, principal)
        envelope = { success: true, result }
      }
    } catch (error) {
      const code = clean(error && error.message || 'NETWORK_API_FAILED', 160) || 'NETWORK_API_FAILED'
      statusCode = statusForError(code)
      envelope = { success: false, error: code }
      console.error('[networkApi]', { error: code })
    }
    return http ? httpJson(statusCode, envelope) : envelope
  }
}

let runtimeHandler = null
function getRuntimeHandler() {
  if (runtimeHandler) return runtimeHandler
  const tcb = require('@cloudbase/node-sdk')
  const app = tcb.init({ env: tcb.SYMBOL_CURRENT_ENV })
  const store = new CloudBaseStore(app)
  runtimeHandler = createNetworkHandler({ store })
  return runtimeHandler
}

exports.main = async (event, context) => getRuntimeHandler()(event, context)
exports.createNetworkHandler = createNetworkHandler
exports.parseBody = parseBody
exports.actionInput = actionInput
exports.httpJson = httpJson
