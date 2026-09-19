const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm')
let written
const context = { module: { exports: {} }, __dirname, require(name) {
  if (name === 'node:fs') return { writeFileSync: (file, value) => { written = { file, value } } }
  return require(name)
} }
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'stamp-mini-version.js'), 'utf8'), context)
const stamp = context.module.exports
assert.equal(stamp(), require('../miniprogram/version.json').version)
for (const version of ['3.2.345', '1.3.3-beta.preview.a123456']) {
  assert.equal(stamp(version), version)
  assert.equal(JSON.parse(written.value).version, version)
  assert.equal(written.file, path.join(__dirname, '../miniprogram/version.json'))
  assert.equal(written.value.charCodeAt(0), 123)
}
written = undefined
assert.throws(() => stamp('bad version'), /INVALID_MINI_VERSION/)
assert.equal(written, undefined)
console.log('Mini version stamping: PASS (release, preview, invalid input, no BOM)')
