const assert=require('node:assert/strict')
const path=require('node:path')
const mini=(...parts)=>path.join(__dirname,'..','miniprogram',...parts)
const repo=(...parts)=>path.join(__dirname,'..',...parts)

global.wx={getStorageSync:()=>false,setStorageSync:()=>{}}
let captured=null
global.Page=definition=>{captured=definition;return definition}

const guard=require(mini('utils','help-share-guard'))
guard.install()

Page({
  data:{},
  helpPayload(){return {}},
  buildSharePath(){return '/pages/share/share'},
  shareTitle(){return 'help'},
  uploadSharePoster(){},
  publishToLab(){}
})

assert.ok(captured,'share page definition should be captured')
assert.equal(typeof captured.prepareHelpShare,'function','share page must expose explicit Help preparation action')
assert.equal(typeof captured.ensureHelpCase,'function','Help case updates must use shared-object access layer')
assert.equal(typeof captured.publishToLab,'function','Lab publishing must remain available through shared-object access layer')

const fs=require('node:fs')
const wxml=fs.readFileSync(mini('pages','share','share.wxml'),'utf8')
assert.match(wxml,/bindtap="prepareHelpShare"/,'Help share must have an explicit preparation button')
assert.match(wxml,/wx:if="\{\{mode==='help' && !helpCaseId\}\}"/,'Help preparation must be shown until a Help Case exists')
assert.match(wxml,/wx:else class="btn-primary" open-type="share"/,'WeChat share button must only replace preparation after Help Case is ready')
assert.doesNotMatch(wxml,/分享求助卡/,'Help mode must not silently degrade into a non-replyable share card')

const sharedCloud=fs.readFileSync(mini('utils','shared-cloud.js'),'utf8')
assert.match(sharedCloud,/rawCall\('getHelpCase'/,'shared Help viewing must call cloud without Cell sync consent')
assert.match(sharedCloud,/async function checkMedia/,'shared Help layer must expose image moderation')
assert.match(sharedCloud,/action:'media'/,'image moderation must call contentCheck media action')
assert.doesNotMatch(sharedCloud,/CONSENT_KEY|setConsent\(/,'shared-object access must not toggle Cell/Record sync consent')

const helpGuard=fs.readFileSync(mini('utils','help-share-guard.js'),'utf8')
assert.match(helpGuard,/await sharedCloud\.checkMedia\(posterFileID,2\)/,'new Help poster must pass image moderation before publication')
assert.match(helpGuard,/deletePoster\(posterFileID\)/,'failed moderation must clean up uploaded Help poster')

const contentCheck=fs.readFileSync(repo('cloudfunctions','contentCheck','index.js'),'utf8')
assert.match(contentCheck,/cloud\.openapi\.security\.msgSecCheck/,'text UGC must keep msgSecCheck')
assert.match(contentCheck,/cloud\.openapi\.security\.imgSecCheck/,'image UGC must have a synchronous release gate')
assert.match(contentCheck,/cloud\.openapi\.security\.mediaCheckAsync/,'image UGC must also be submitted to mediaCheckAsync')
const config=JSON.parse(fs.readFileSync(repo('cloudfunctions','contentCheck','config.json'),'utf8'))
const permissions=config.permissions&&config.permissions.openapi||[]
for(const api of ['security.msgSecCheck','security.imgSecCheck','security.mediaCheckAsync'])assert.ok(permissions.includes(api),`missing content safety permission ${api}`)

console.log('[OK] replyable Help share, shared-cloud separation, and text/image UGC moderation validated')
