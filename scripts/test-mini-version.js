const assert = require('node:assert/strict')
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm')
const written = new Map()
const context = { module: { exports: {} }, __dirname, require(name) {
  if (name === 'node:fs') return { writeFileSync: (file, value) => { written.set(file, value) } }
  return require(name)
} }
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'stamp-mini-version.js'), 'utf8'), context)
const stamp = context.module.exports
assert.equal(stamp(), require('../miniprogram/version.json').version)
assert.equal(require('../miniprogram/version').version, stamp(), 'checked-in runtime version matches manifest')

// Model WeChat's JS-only module resolution, rather than Node's JSON require support.
function checkRuntime(version, generated) {
  const root = path.resolve(__dirname, '../miniprogram'), cache = new Map(), store = new Map()
  let app, page
  const ctx = vm.createContext({ console, setTimeout: () => 0, clearTimeout() {},
    wx: { getStorageSync: key => store.get(key), setStorageSync: (key,value) => store.set(key,value), removeStorageSync: key => store.delete(key) },
    App: def => { app=def }, Page: def => { page=def }, getApp: () => app,
  })
  function load(file) {
    if(!file.endsWith('.js'))file += '.js'
    if(cache.has(file))return cache.get(file).exports
    const module={exports:{}};cache.set(file,module)
    const source=file===path.join(root,'version.js')&&generated?generated:fs.readFileSync(file,'utf8')
    const run=vm.runInContext('(function(require,module,exports){\n'+source+'\n})',ctx,{filename:file})
    run(name=>{assert.ok(name.startsWith('.'),'runtime modules must be local JS');return load(path.resolve(path.dirname(file),name))},module,module.exports)
    return module.exports
  }
  store.set('cell_diary_cells_v2',[{id:'fixture-cell',name:'fictional',archived:false},{id:'fixture-archived',archived:true}])
  store.set('cell_diary_records_v2',[{id:'fixture-record',cellId:'fixture-cell',images:['wxfile://fictional.jpg']}])
  const before=JSON.stringify([...store])
  load(path.join(root,'app.js'));assert.ok(app,'App must register');app.onLaunch()
  assert.equal(app.globalData.version,version)
  load(path.join(root,'pages/settings/settings.js'));assert.ok(page,'settings must register')
  page.data=JSON.parse(JSON.stringify(page.data));page.setData=patch=>Object.assign(page.data,patch);page.onShow()
  assert.equal(page.data.appVersion,version);assert.equal(page.data.cellCount,1);assert.equal(page.data.recordCount,1)
  assert.equal(page.data.archived.length,1);assert.equal(page.data.cloudConsent,false)
  const backup=load(path.join(root,'utils/storage.js')).buildBackup()
  assert.equal(backup.version,version);assert.equal(backup.records[0].images[0],'wxfile://fictional.jpg')
  assert.equal(JSON.stringify([...store].filter(([key])=>key!=='cell_diary_migrated_v2')),before,'loading must preserve existing records')
  page=null;load(path.join(root,'pages/quota/quota.js'));assert.ok(page,'quota must register');assert.equal(page.data.appVersion,version)
}
checkRuntime(stamp())
for (const version of ['3.2.345', '1.3.3-beta.preview.a123456']) {
  assert.equal(stamp(version), version)
  const json=written.get(path.join(__dirname, '../miniprogram/version.json'))
  assert.equal(JSON.parse(json).version, version)
  assert.equal(json.charCodeAt(0), 123)
  checkRuntime(version,written.get(path.join(__dirname, '../miniprogram/version.js')))
}
written.clear()
assert.throws(() => stamp('bad version'), /INVALID_MINI_VERSION/)
assert.equal(written.size, 0)
console.log('Mini version + JS-only startup: PASS (App/settings/quota/backup, release/preview, existing data preserved)')
