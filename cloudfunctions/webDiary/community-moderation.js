'use strict'
const https = require('https')
const UNAVAILABLE = 'COMMUNITY_MODERATION_UNAVAILABLE'
function requestJson(url, body) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body)
    const request = https.request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } }, response => {
      let data = ''
      response.setEncoding('utf8')
      response.on('data', chunk => { data += chunk; if (data.length > 65536) response.destroy() })
      response.on('error', () => reject(new Error(UNAVAILABLE)))
      response.on('end', () => {
        try { if (response.statusCode !== 200) throw new Error(); resolve(JSON.parse(data)) }
        catch (_) { reject(new Error(UNAVAILABLE)) }
      })
    })
    request.setTimeout(6500, () => request.destroy())
    request.on('error', () => reject(new Error(UNAVAILABLE)))
    request.end(payload)
  })
}
function createTextModerator({ env = process.env, request = requestJson, clock = Date.now } = {}) {
  let cached = null, pending = null
  async function accessToken() {
    if (cached && cached.expiresAt > clock()) return cached.token
    if (pending) return pending
    if (!env.WECHAT_MINIPROGRAM_APP_ID || !env.WECHAT_MINIPROGRAM_APP_SECRET) throw new Error(UNAVAILABLE)
    pending = (async () => {
      const result = await request('https://api.weixin.qq.com/cgi-bin/stable_token', {
        grant_type: 'client_credential', appid: env.WECHAT_MINIPROGRAM_APP_ID, secret: env.WECHAT_MINIPROGRAM_APP_SECRET, force_refresh: false,
      })
      if (!result.access_token || result.errcode || !(Number(result.expires_in) > 60)) throw new Error(UNAVAILABLE)
      cached = { token: result.access_token, expiresAt: clock() + (Number(result.expires_in) - 60) * 1000 }
      return cached.token
    })()
    try { return await pending } finally { pending = null }
  }
  return async content => {
    try {
      // The generic CloudBase invocation has no WeChat OpenAPI context. The
      // official WeChat HTTP entry supplies it to the existing contentCheck.
      const url = new URL('https://api.weixin.qq.com/tcb/invokecloudfunction')
      url.search = new URLSearchParams({ access_token: await accessToken(), env: env.TCB_ENV || env.SCF_NAMESPACE || 'cloud1-d7gshvnkrf026e713', name: 'contentCheck' }).toString()
      const result = await request(url, { action: 'text', content })
      if (result.errcode) {
        if ([40001, 40014, 42001].includes(Number(result.errcode))) cached = null
        throw new Error(UNAVAILABLE)
      }
      const checked = typeof result.resp_data === 'string' ? JSON.parse(result.resp_data) : result.resp_data
      if (checked?.success === true && checked.suggest === 'pass') return
      if (checked?.error === 'CONTENT_SECURITY_REJECTED') throw new Error('COMMUNITY_CONTENT_REJECTED')
      throw new Error(UNAVAILABLE)
    } catch (error) {
      // Never log the request URL (contains access_token) or upstream error.
      throw new Error(error.message === 'COMMUNITY_CONTENT_REJECTED' ? error.message : UNAVAILABLE)
    }
  }
}
module.exports = { createTextModerator }
