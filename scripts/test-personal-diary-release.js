const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const source = fs.readFileSync(path.join(__dirname, '../cloudfunctions/syncDiary/index.js'), 'utf8')
const legacyActions = [
  'createLab', 'joinLab', 'myLabs', 'labDetail',
  'publishHelpCase', 'assignHelpCaseToLab', 'updateHelpCase', 'updateHelpPoster',
  'getHelpCase', 'addHelpFeedback', 'resolveHelpCase', 'deleteHelpCase', 'listLabHelp'
]

async function main() {
  let collectionAccesses = 0
  let owner = 'synthetic-owner'
  const db = { collection() { collectionAccesses++; throw new Error('Unexpected collection access') } }
  const cloud = { init() {}, database: () => db, getWXContext: () => ({ OPENID: owner }) }
  const adminDb = { createCollection() { collectionAccesses++; throw new Error('Unexpected collection creation') } }
  const exports = {}
  vm.runInNewContext(source, {
    exports,
    require(name) {
      if (name === 'wx-server-sdk') return cloud
      if (name === '@cloudbase/node-sdk') return { init: () => ({ database: () => adminDb }) }
      return require(name)
    }
  })

  for (const action of legacyActions) {
    const result = await exports.main({ action, shareToken: 'legacy-token', labId: 'legacy-lab' })
    assert.equal(result.success, false, action)
    assert.equal(result.error, 'FEATURE_RETIRED', action)
  }
  owner = ''
  assert.equal((await exports.main({ action: 'getHelpCase' })).error, 'OPENID_MISSING')
  assert.equal(collectionAccesses, 0, 'old clients must stop before accessing the database')
  console.log('[OK] Legacy lab and Help requests are rejected before database access')
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
