'use strict'
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm')
const { createPublicContentGuard } = require('../cloudfunctions/syncDiary/public-content')
const { triggerCron } = require('./check-reminder-trigger')
async function main() {
  let textResult = { errCode: 0 }, imageResult = { errcode: 0 }, texts = [], images = 0, downloads = 0, writes = 0
  const cloud = { init() {}, getWXContext: () => ({ OPENID: 'synthetic-owner' }), database: () => ({ command: {} }),
    downloadFile: async () => { downloads++; return { fileContent: Buffer.from('synthetic image') } },
    openapi: { security: {
      msgSecCheck: async ({ content }) => { texts.push(content); if (textResult instanceof Error) throw textResult; return textResult },
      imgSecCheck: async () => { images++; return imageResult }
    } }
  }
  const guard = createPublicContentGuard(cloud)
  for (const action of ['batchMutate', 'seed', 'snapshot', 'deleteHelpCase', 'registerImage']) {
    await guard(action, { question: 'private research', posterFileID: 'cloud://bucket/private-image' })
  }
  assert.equal(texts.length, 0); assert.equal(downloads, 0)
  for (const [action, event] of [
    ['createLab', { name: 'synthetic lab', displayName: 'synthetic member' }],
    ['joinLab', { displayName: 'synthetic member' }],
    ['publishHelpCase', { question: 'synthetic question', context: { morphology: 'synthetic observation' } }],
    ['updateHelpCase', { question: 'synthetic edit' }],
    ['addHelpFeedback', { note: 'synthetic response', suggestions: ['synthetic suggestion'] }],
    ['resolveHelpCase', { actualAction: 'synthetic action', outcomeNote: 'synthetic outcome' }]
  ]) { await guard(action, event); assert.ok(texts.at(-1).includes('synthetic')) }
  for (const result of [null, undefined, {}, { errCode: null }, { errCode: '' }, { errCode: 40001 }, { errCode: 0, result: { suggest: 'review' } }, new Error('synthetic upstream failure')]) {
    textResult = result
    await assert.rejects(guard('publishHelpCase', { question: 'synthetic' }), /CONTENT_SECURITY_UNAVAILABLE/)
  }
  textResult = { errCode: 87014 }
  await assert.rejects(guard('createLab', { name: 'synthetic' }), /CONTENT_SECURITY_REJECTED/)
  // Direct cloud calls cannot bypass the guard by omitting the client-side check.
  const scope = { exports: {}, console: { error() {} }, require: name => {
    if (name === 'wx-server-sdk') return cloud
    if (name === '@cloudbase/node-sdk') return { init: () => ({ database: () => ({ createCollection: async () => { writes++ } }) }) }
    if (name === './public-content') return { createPublicContentGuard }
    return require(name)
  } }
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../cloudfunctions/syncDiary/index.js'), 'utf8'), scope)
  assert.equal((await scope.exports.main({ action: 'publishHelpCase', question: 'synthetic' })).error, 'CONTENT_SECURITY_REJECTED')
  assert.equal(writes, 0)
  textResult = { errCode: 0 }
  for (const action of ['publishHelpCase', 'updateHelpCase', 'updateHelpPoster']) {
    await assert.rejects(guard(action, { posterFileID: 'cloud://bucket/private-image' }), /MEDIA_SECURITY_REJECTED/)
    const event = { posterFileID: 'cloud://bucket/cell-diary-shares/synthetic/poster.png' }
    await guard(action, event)
    imageResult = null; await assert.rejects(guard(action, event), /MEDIA_SECURITY_UNAVAILABLE/)
    imageResult = { errCode: 87014 }; await assert.rejects(guard(action, event), /MEDIA_SECURITY_REJECTED/)
    imageResult = { errCode: 0 }
  }
  assert.equal(images, 9)
  assert.equal(triggerCron('0 */5 * * * * *'), '0 */5 * * * * *')
  assert.equal(triggerCron('{"cron":"0 */5 * * * * *"}'), '0 */5 * * * * *')
  assert.equal(triggerCron('invalid'), 'invalid')
  console.log('Public content guard: PASS (direct-call rejection, all public mutations, poster replacement, fail closed, private data excluded); reminder cron formats PASS')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
