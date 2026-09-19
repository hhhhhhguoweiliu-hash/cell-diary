const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm')
let owner = '', sends = 0, reads = 0
const row = { _id: 'synthetic', owner: 'synthetic-owner', status: 'pending', scheduledAt: 1, cellId: 'synthetic-cell', actionType: 'observe', cellName: 'synthetic' }
const matches = filter => Object.entries(filter).every(([k,v]) => typeof v === 'object' ? row[k] <= v.lte : row[k] === v)
const db = { command: { lte: value => ({ lte: value }) }, createCollection: async () => {}, collection: () => ({
  where: filter => ({ limit: () => ({ get: async () => { reads++; return { data: matches(filter) ? [{ ...row }] : [] } } }),
    update: async ({ data }) => { if (!matches(filter)) return { stats: { updated: 0 } }; Object.assign(row, data); return { stats: { updated: 1 } } } }),
  doc: () => ({ update: async ({ data }) => { Object.assign(row, data); return { stats: { updated: 1 } } } })
}) }
const cloud = { init() {}, database: () => db, getWXContext: () => ({ OPENID: owner }), openapi: { subscribeMessage: { send: async () => { sends++ } } } }
const context = { exports: {}, process: { env: {} }, Date, require: name => name === 'wx-server-sdk' ? cloud : require(path.resolve(__dirname, '../cloudfunctions/reminderService', name)) }
vm.runInNewContext(fs.readFileSync(path.resolve(__dirname, '../cloudfunctions/reminderService/index.js'), 'utf8'), context)
async function main() {
  const invoke = context.exports.main, event = { Type: 'Timer', TriggerName: 'reminder-every-5-min' }
  assert.equal((await invoke({})).error, 'TIMER_REQUIRED')
  owner = 'synthetic-mini-user'
  assert.equal((await invoke(event)).error, 'TIMER_REQUIRED')
  assert.equal((await invoke({ action: 'sendDue', ...event })).error, 'TIMER_REQUIRED')
  assert.equal(reads, 0); assert.equal(sends, 0)
  owner = ''
  await Promise.all([invoke(event), invoke(event)])
  assert.equal(sends, 1); assert.equal(row.status, 'sent')
  row.status = 'cancelled'; await invoke(event); assert.equal(sends, 1)
  console.log('Reminder delivery: PASS (timer guard, concurrent claim, cancelled skip; mocked sender only)')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
