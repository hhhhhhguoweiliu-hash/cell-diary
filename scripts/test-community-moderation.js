'use strict'
const assert = require('node:assert/strict')
const { createTextModerator } = require('../cloudfunctions/webDiary/community-moderation')
const env = { WECHAT_MINIPROGRAM_APP_ID: 'synthetic-app', WECHAT_MINIPROGRAM_APP_SECRET: 'synthetic-secret', TCB_ENV: 'synthetic-env' }
async function run() {
  let now = 0, tokenCalls = 0, checked = 0, mode = 'pass'
  const moderate = createTextModerator({ env, clock: () => now, request: async (url, data) => {
    if (String(url).includes('stable_token')) { tokenCalls++; assert.equal(data.force_refresh, false); return { access_token: 'synthetic-token', expires_in: 7200 } }
    const target = new URL(url); assert.equal(target.hostname, 'api.weixin.qq.com'); assert.equal(target.searchParams.get('env'), 'synthetic-env'); assert.equal(target.searchParams.get('name'), 'contentCheck')
    assert.equal(data.action, 'text'); checked++
    if (mode === 'network') throw new Error('https://example.invalid/?access_token=synthetic-secret')
    if (mode === 'expired') return { errcode: 42001 }
    if (mode === 'malformed') return { errcode: 0, resp_data: 'not json' }
    return { errcode: 0, resp_data: JSON.stringify(mode === 'pass' ? { success: true, suggest: 'pass' } : { success: false, error: mode === 'reject' ? 'CONTENT_SECURITY_REJECTED' : 'CONTENT_SECURITY_UNAVAILABLE' }) }
  } })
  await Promise.all([moderate('synthetic one'), moderate('synthetic two')]); assert.equal(tokenCalls, 1); assert.equal(checked, 2)
  now = 7200000; await moderate('synthetic'); assert.equal(tokenCalls, 2)
  mode = 'reject'; await assert.rejects(moderate('synthetic'), /^Error: COMMUNITY_CONTENT_REJECTED$/)
  for (mode of ['network', 'malformed', 'unavailable', 'expired']) await assert.rejects(moderate('synthetic'), /^Error: COMMUNITY_MODERATION_UNAVAILABLE$/)
  mode = 'pass'; await moderate('synthetic'); assert.equal(tokenCalls, 3)
  await assert.rejects(createTextModerator({ env: {} })('synthetic'), /^Error: COMMUNITY_MODERATION_UNAVAILABLE$/)
  console.log('Community moderation PASS: WeChat context bridge, token single flight/cache/expiry, fail closed, redacted errors')
}
run().catch(error => { console.error(error); process.exitCode = 1 })
