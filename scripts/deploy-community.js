'use strict'
// Uses the authenticated CLI, never prints credentials or raw cloud responses.
const path = require('path')
const { spawnSync } = require('child_process')
const { parseCliJson, environment, mergeEnvironment, challenge } = require('./virtual-pay-config')
const { COLLECTIONS } = require('../cloudfunctions/webDiary/community')
const ROOT = path.resolve(__dirname, '..'), ENV = 'cloud1-d7gshvnkrf026e713'
const GATEWAY = `https://${ENV}-1473379473.ap-shanghai.app.tcloudbase.com/webDiary`
function cli(args, json = true) {
  const base = process.env.CD_VPAY_CLI_ROOT || path.join(ROOT, '.tools/cloudbase-cli')
  const entry = path.join(base, 'node_modules/@cloudbase/cli/dist/standalone/cli.js')
  const r = spawnSync(process.execPath, [entry, ...args, '-e', ENV, ...(json ? ['--json'] : [])], { cwd: ROOT, encoding: 'utf8', timeout: 180000, maxBuffer: 16 * 1024 * 1024, windowsHide: true })
  if (r.status !== 0) {
    const code = String(r.stdout + r.stderr).match(/(?:ResourceInUse|ResourceNotFound|InvalidParameter|FailedOperation|UnauthorizedOperation|LimitExceeded)(?:\.[A-Za-z]+)?/)
    throw new Error(`CLI_FAILED_${code ? code[0].replace(/\./g, '_') : 'SUPPRESSED'}`)
  }
  return json ? parseCliJson(r.stdout) : undefined
}
function api(action, body) { const r = cli(['api', 'tcb', action, '--body', JSON.stringify({ EnvId: ENV, ...body })]); return r.Response || r }
function detail(name) { return cli(['fn', 'detail', name, '--config-file', path.join(ROOT, 'cloudbaserc.ai-billing.json')]) }
const indexes = {
  [COLLECTIONS[0]]: [
    ['community_feed', ['status', 'sortKey']], ['community_kind', ['status', 'kind', 'sortKey']],
    ['community_topic', ['status', 'topic', 'sortKey']], ['community_owner', ['ownerOpenId', 'status', 'sortKey']],
    ['community_unanswered', ['status', 'kind', 'replyCount', 'sortKey']],
  ],
  [COLLECTIONS[1]]: [['community_replies', ['postId', 'status', 'sortKey']]],
  [COLLECTIONS[2]]: [['community_review', ['status', 'createdAt']]],
}
function verifyAcl() {
  for (const CollectionName of COLLECTIONS) {
    if (api('DescribeDatabaseACL', { CollectionName }).AclTag !== 'ADMINONLY') throw new Error('COMMUNITY_ACL_UNSAFE')
    console.log(`${CollectionName}: ADMINONLY PASS`)
  }
}
async function provision() {
  for (const TableName of COLLECTIONS) {
    try { api('CreateTable', { TableName }) } catch (error) {
      // Never reinterpret permission/network errors as an existing collection.
      if (!/ResourceInUse|TableExist/.test(error.message)) throw error
    }
    api('DescribeTable', { TableName })
    api('ModifyDatabaseACL', { CollectionName: TableName, AclTag: 'ADMINONLY' })
    console.log(`${TableName}: provisioned`)
    const existing = api('DescribeTable', { TableName }).Indexes || []
    const missing = (indexes[TableName] || []).filter(([name]) => !existing.some(index => index.Name === name))
    if (missing.length) api('UpdateTable', { TableName, CreateIndexes: missing.map(([IndexName, fields]) => ({ IndexName, MgoKeySchema: { MgoIsUnique: false, MgoIndexKeys: fields.map(Name => ({ Name, Direction: Name === 'sortKey' && TableName === COLLECTIONS[0] ? '-1' : '1' })) } })) })
    const after = api('DescribeTable', { TableName }).Indexes || []
    if ((indexes[TableName] || []).some(([name]) => !after.some(index => index.Name === name))) throw new Error('COMMUNITY_INDEX_READBACK_FAILED')
  }
  verifyAcl()
}
async function deploy(name) {
  const config = name === 'virtualPayNotify' ? 'cloudbaserc.virtual-pay.json' : 'cloudbaserc.ai-billing.json'
  const before = environment(detail(name), name)
  // These source-only packages are small; direct ZIP avoids COS upload timeouts.
  cli(['fn', 'deploy', name, '--deployMode', 'zip', '--config-file', path.join(ROOT, config), '--yes'], false)
  const after = detail(name), variables = environment(after, name)
  if (Object.keys(before).length !== Object.keys(variables).length || !Object.entries(before).every(([key, value]) => variables[key] === value)) throw new Error('ENVIRONMENT_CHANGED')
  const marker = name === 'webDiary' ? "require('./community')" : 'PAYMENT_REFUND_REVIEW_REQUIRED'
  if (!String(after.CodeInfo).includes(marker) || after.Status !== 'Active') throw new Error('FUNCTION_CODE_READBACK_FAILED')
  if (name === 'virtualPayNotify') await challenge(variables.VIRTUAL_PAY_MESSAGE_TOKEN)
  console.log(`${name}: active, code readback and unchanged environment PASS`)
}
async function verifyPublic() {
  const read = async body => {
    const response = await fetch(GATEWAY, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) })
    let result = await response.json(); if (typeof result.body === 'string') result = JSON.parse(result.body)
    return result
  }
  for (const payload of [{}, { kind: 'question' }, { unanswered: true }, { topic: 'verification-no-content' }]) {
    const result = await read({ action: 'communityList', ...payload })
    if (!result.success || !Array.isArray(result.result?.items) || result.result.linked !== false) throw new Error('COMMUNITY_PUBLIC_READ_FAILED')
    if (/ownerOpenId|sessionToken|fingerprint/.test(JSON.stringify(result))) throw new Error('COMMUNITY_PRIVATE_FIELD_LEAK')
  }
  const denied = await read({ action: 'communityPublish', body: 'synthetic unauthenticated request; must not publish' })
  if (denied.error !== 'WEB_SESSION_REQUIRED') throw new Error('COMMUNITY_AUTH_GUARD_FAILED')
  console.log('Live anonymous feed/filter and unauthenticated write rejection: PASS (no posts created)')
}
async function main(mode) {
  if (mode === 'provision') return provision()
  if (mode === 'deploy') { await deploy('virtualPayNotify'); await deploy('webDiary'); return }
  if (mode === 'deploy-web') return deploy('webDiary')
  if (mode === 'moderation') {
    const source = environment(detail('aiAccount'), 'aiAccount')
    const appid = require('../project.config.json').appid
    if (source.WECHAT_MINIPROGRAM_APP_ID !== appid || !source.WECHAT_MINIPROGRAM_APP_SECRET) throw new Error('WECHAT_CREDENTIALS_NOT_READY')
    const patch = { WECHAT_MINIPROGRAM_APP_ID: appid, WECHAT_MINIPROGRAM_APP_SECRET: source.WECHAT_MINIPROGRAM_APP_SECRET }
    await require('../cloudfunctions/webDiary/community-moderation').createTextModerator({ env: patch })('测试：请记录细胞培养条件。')
    await mergeEnvironment('webDiary', patch)
    console.log('WeChat moderation bridge + protected environment readback: PASS')
    return
  }
  if (mode === 'disable') { await mergeEnvironment('webDiary', { COMMUNITY_ENABLED: 'false' }); console.log('Community disabled; other functions unchanged'); return }
  if (mode === 'enable') {
    verifyAcl()
    await require('../cloudfunctions/webDiary/community-moderation').createTextModerator({ env: environment(detail('webDiary'), 'webDiary') })('测试：请记录细胞培养条件。')
    await mergeEnvironment('webDiary', { COMMUNITY_ENABLED: 'true' })
    return verifyPublic()
  }
  if (mode === 'verify') { verifyAcl(); return verifyPublic() }
  throw new Error('MODE_REQUIRED_PROVISION_DEPLOY_ENABLE_VERIFY_DISABLE')
}
module.exports = { cli, api, detail, verifyAcl, verifyPublic }
if (require.main === module) main(process.argv[2]).catch(error => { console.error(/^[A-Za-z_]+$/.test(error.message) ? error.message : 'DEPLOY_FAILED_DETAILS_SUPPRESSED'); process.exitCode = 1 })
