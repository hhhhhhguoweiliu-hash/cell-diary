const assert=require('node:assert/strict')

global.wx={getStorageSync:()=>false,setStorageSync:()=>{}}
let captured=null
global.Page=definition=>{captured=definition;return definition}

const guard=require('../utils/help-share-guard')
guard.install()

Page({
  data:{},
  ensureHelpCase(){},
  buildSharePath(){return '/pages/share/share'},
  shareTitle(){return 'help'}
})

assert.ok(captured,'share page definition should be captured')
assert.equal(typeof captured.prepareHelpShare,'function','share page must expose explicit Help preparation action')

const fs=require('node:fs')
const wxml=fs.readFileSync('pages/share/share.wxml','utf8')
assert.match(wxml,/bindtap="prepareHelpShare"/,'Help share must have an explicit preparation button')
assert.match(wxml,/wx:if="\{\{mode==='help' && !helpCaseId\}\}"/,'Help preparation must be shown until a Help Case exists')
assert.match(wxml,/wx:else class="btn-primary" open-type="share"/,'WeChat share button must only replace preparation after Help Case is ready')
assert.doesNotMatch(wxml,/分享求助卡/,'Help mode must not silently degrade into a non-replyable share card')

console.log('[OK] replyable Help share guard validated')
