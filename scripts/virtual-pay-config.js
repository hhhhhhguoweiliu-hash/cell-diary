'use strict'
// CLI 3.8.1: read -> merge in memory -> BOM-free config -> update -> read back.
// Never forward CLI output: fn detail and parse errors can contain credentials.
const fs = require('fs')
const os = require('os')
const path = require('path')
const crypto = require('crypto')
const { spawnSync } = require('child_process')
const ROOT = path.resolve(__dirname, '..')
const ENV_ID = 'cloud1-d7gshvnkrf026e713'
const CALLBACK = `https://${ENV_ID}-1473379473.ap-shanghai.app.tcloudbase.com/virtualPayNotify`

function parseCliJson(text) {
  text = String(text).replace(/\x1b\[[0-9;]*m/g, '').trim()
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '{') continue
    try { const value = JSON.parse(text.slice(i)); if (value && value.data) return value.data } catch (_) {}
  }
  throw new Error('CLI_JSON_UNAVAILABLE (raw output suppressed)')
}
function cli(args, json = false) {
  const base = process.env.CD_VPAY_CLI_ROOT || path.join(ROOT, '.tools', 'cloudbase-cli')
  const entry = path.join(base, 'node_modules', '@cloudbase', 'cli', 'dist', 'standalone', 'cli.js')
  if (!fs.existsSync(entry)) throw new Error('CLI_3_8_1_NOT_INSTALLED')
  const result = spawnSync(process.execPath, [entry, ...args, '-e', ENV_ID, ...(json ? ['--json'] : [])], {
    cwd: ROOT, encoding: 'utf8', timeout: 90000, maxBuffer: 8 * 1024 * 1024,
    windowsHide: true, env: { ...process.env, NO_COLOR: '1' },
  })
  if (result.error || result.status !== 0) throw new Error('CLI_COMMAND_FAILED (raw output suppressed)')
  return json ? parseCliJson(result.stdout) : undefined
}
function environment(detail, name) {
  if (detail.FunctionName !== name || !detail.Environment || !Array.isArray(detail.Environment.Variables)) {
    throw new Error('REMOTE_ENVIRONMENT_SHAPE_INVALID')
  }
  const out = Object.create(null)
  for (const item of detail.Environment.Variables) {
    if (typeof item.Key !== 'string' || typeof item.Value !== 'string' || Object.hasOwn(out, item.Key)) throw new Error('REMOTE_ENVIRONMENT_INVALID')
    out[item.Key] = item.Value
  }
  return out
}
function readEnvironment(name) {
  return environment(cli(['fn', 'detail', name, '--config-file', path.join(ROOT, 'cloudbaserc.virtual-pay.json')], true), name)
}
function privateDirectory() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cell-diary-vpay-'))
  try {
    if (process.platform === 'win32') {
      const who = spawnSync('whoami.exe', ['/user', '/fo', 'csv', '/nh'], { encoding: 'utf8', windowsHide: true })
      const sid = String(who.stdout).match(/S-1-5-\d+(?:-\d+)+/)
      if (who.status !== 0 || !sid) throw new Error('PRIVATE_DIRECTORY_IDENTITY_FAILED')
      const acl = spawnSync('icacls.exe', [dir, '/inheritance:r', '/grant:r', `*${sid[0]}:(OI)(CI)F`], { encoding: 'utf8', windowsHide: true })
      if (acl.status !== 0) throw new Error('PRIVATE_DIRECTORY_ACL_FAILED')
    } else fs.chmodSync(dir, 0o700)
    return dir
  } catch (error) { fs.rmdirSync(dir); throw error }
}
const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
async function mergeEnvironment(name, patch, adapter = { read: readEnvironment, write: writeEnvironment }, removeKeys = []) {
  // A failed read must never fall back to an empty map.
  const before = await adapter.read(name)
  const merged = { ...before, ...patch }
  for (const key of removeKeys) delete merged[key]
  await adapter.write(name, merged)
  for (let attempt = 0; attempt < 6; attempt++) {
    const after = await adapter.read(name)
    if (Object.keys(after).length === Object.keys(merged).length && Object.entries(merged).every(([k, v]) => after[k] === v)) return
    if (attempt < 5) await delay(2000)
  }
  throw new Error('ENVIRONMENT_READBACK_MISMATCH')
}
function writeEnvironment(name, envVariables) {
  const dir = privateDirectory()
  const file = path.join(dir, 'config.json')
  try {
    const config = { envId: ENV_ID, functions: [{ name, envVariables }] }
    fs.writeFileSync(file, JSON.stringify(config), { encoding: 'utf8', mode: 0o600 })
    cli(['config', 'update', 'fn', name, '--config-file', file, '--yes'])
  } finally {
    if (fs.existsSync(file)) fs.unlinkSync(file)
    fs.rmdirSync(dir)
  }
}
function validateProducts(raw) {
  let products
  try { products = JSON.parse(raw) } catch (_) { throw new Error('PRODUCTS_JSON_INVALID') }
  const expected = {
    AI_200: { aiPaidCredits: 200, spaceBytes: 0, spaceDays: 0 },
    space_1gb_year: { aiPaidCredits: 0, spaceBytes: 1073741824, spaceDays: 365 },
    starter_bundle: { aiPaidCredits: 500, spaceBytes: 1073741824, spaceDays: 365 },
  }
  if (!Array.isArray(products) || products.length !== 3 || new Set(products.map(p => p.productId)).size !== 3) throw new Error('PRODUCT_SET_INVALID')
  for (const p of products) {
    const grant = expected[p.productId]
    if (!grant || !Number.isSafeInteger(p.priceCents) || p.priceCents <= 0 || !p.label) throw new Error('PRODUCT_ID_PRICE_OR_LABEL_INVALID')
    if (!p.grant || !Object.entries(grant).every(([k, v]) => (p.grant[k] == null ? 0 : p.grant[k]) === v)) throw new Error('PRODUCT_GRANT_INVALID')
  }
  return products
}
async function challenge(token, fetcher = fetch) {
  const timestamp = String(Math.floor(Date.now() / 1000)), nonce = crypto.randomBytes(12).toString('hex')
  const signature = crypto.createHash('sha1').update([token, timestamp, nonce].sort().join('')).digest('hex')
  const echo = `cell-diary-${crypto.randomBytes(8).toString('hex')}`
  const url = new URL(CALLBACK)
  url.search = new URLSearchParams({ signature, timestamp, nonce, echostr: echo }).toString()
  const response = await fetcher(url, { signal: AbortSignal.timeout(20000), redirect: 'error' })
  if (response.status !== 200 || await response.text() !== echo) throw new Error('CALLBACK_CHALLENGE_FAILED')
  url.searchParams.set('signature', '0'.repeat(40))
  const rejected = await fetcher(url, { signal: AbortSignal.timeout(20000), redirect: 'error' })
  if (rejected.status !== 401) throw new Error('CALLBACK_INVALID_SIGNATURE_NOT_REJECTED')
}
function checkoutPatch(e) {
  if (!e.CD_VPAY_OFFER_ID || !e.CD_VPAY_APP_KEY || !e.CD_VPAY_PRODUCTS_JSON) throw new Error('LOCAL_OFFER_APPKEY_PRODUCTS_REQUIRED')
  if (e.CD_VPAY_ENV && !['0', '1'].includes(e.CD_VPAY_ENV)) throw new Error('PAY_ENV_INVALID')
  const products = validateProducts(e.CD_VPAY_PRODUCTS_JSON)
  const patch = { VIRTUAL_PAY_ENABLED: '1', VIRTUAL_PAY_OFFER_ID: e.CD_VPAY_OFFER_ID,
    VIRTUAL_PAY_APP_KEY: e.CD_VPAY_APP_KEY,
    VIRTUAL_PAY_PRODUCTS_B64: Buffer.from(JSON.stringify(products), 'utf8').toString('base64'),
    VIRTUAL_PAY_ENV: e.CD_VPAY_ENV || '0' }
  if (e.CD_WECHAT_APP_SECRET) patch.WECHAT_MINIPROGRAM_APP_SECRET = e.CD_WECHAT_APP_SECRET
  return patch
}
async function verifyAppCredentials(appid, secret, fetcher = fetch) {
  if (!appid || !secret || secret !== secret.trim()) throw new Error('LOCAL_APP_CREDENTIALS_REQUIRED')
  let body
  try {
    const response = await fetcher('https://api.weixin.qq.com/cgi-bin/stable_token', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, redirect: 'error',
      body: JSON.stringify({ grant_type: 'client_credential', appid, secret, force_refresh: false }),
      signal: AbortSignal.timeout(15000),
    })
    if (!response.ok) throw new Error('HTTP')
    body = await response.json()
  } catch (_) { throw new Error('APP_CREDENTIAL_PROBE_FAILED') }
  if (Number(body.errcode) === 40125) throw new Error('PAYMENT_APP_SECRET_INVALID')
  if (!body.access_token || body.errcode) throw new Error('APP_CREDENTIAL_PROBE_REJECTED')
  // Discard the token without printing or saving it; no forced token refresh.
}
async function main() {
  const mode = process.argv[2]
  if (mode === 'session') {
    const appid = JSON.parse(fs.readFileSync(path.join(ROOT, 'project.config.json'), 'utf8')).appid
    const secret = process.env.CD_WECHAT_APP_SECRET
    await verifyAppCredentials(appid, secret)
    await mergeEnvironment('aiAccount', { WECHAT_MINIPROGRAM_APP_ID: appid, WECHAT_MINIPROGRAM_APP_SECRET: secret })
    console.log('WeChat AppSecret validity + session configuration readback: PASS')
    return
  }
  if (mode === 'inspect') {
    for (const name of ['virtualPayNotify', 'aiAccount']) {
      const env = readEnvironment(name)
      console.log(`${name}: readable; keys=${Object.keys(env).join(',')}`)
    }
    return
  }
  const token = process.env.CD_VPAY_MESSAGE_TOKEN
  if (!token || !/^[a-zA-Z0-9]{3,32}$/.test(token)) throw new Error('LOCAL_MESSAGE_TOKEN_REQUIRED')
  if (mode === 'callback') {
    await mergeEnvironment('virtualPayNotify', { VIRTUAL_PAY_MESSAGE_TOKEN: token })
    await challenge(token)
    console.log('Callback token readback + challenge + invalid-signature rejection: PASS')
  } else if (mode === 'checkout') {
    const patch = checkoutPatch(process.env)
    if (patch.WECHAT_MINIPROGRAM_APP_SECRET) {
      const appid = JSON.parse(fs.readFileSync(path.join(ROOT, 'project.config.json'), 'utf8')).appid
      await verifyAppCredentials(appid, patch.WECHAT_MINIPROGRAM_APP_SECRET)
      patch.WECHAT_MINIPROGRAM_APP_ID = appid
    }
    await challenge(token)
    await mergeEnvironment('aiAccount', patch, undefined, ['VIRTUAL_PAY_PRODUCTS_JSON'])
    console.log('Checkout configuration readback: PASS; real payment acceptance still required')
  } else if (mode === 'verify') {
    await challenge(token)
    console.log('Callback challenge + invalid-signature rejection: PASS')
  } else throw new Error('UNKNOWN_MODE')
}
module.exports = { parseCliJson, environment, mergeEnvironment, validateProducts, challenge, checkoutPatch, verifyAppCredentials }
if (require.main === module) main().catch(error => {
  // Deliberately omit external error messages, stacks, request URLs and response bodies.
  const safe = /^[A-Z_]+(?: \(raw output suppressed\))?$/.test(error.message) ? error.message : 'SETUP_FAILED (external error suppressed)'
  console.error(safe)
  process.exitCode = 1
})
