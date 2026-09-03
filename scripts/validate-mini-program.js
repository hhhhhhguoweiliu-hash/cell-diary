const fs=require('node:fs')
const path=require('node:path')
const repoRoot=path.resolve(__dirname,'..')
const projectConfigPath=path.join(repoRoot,'project.config.json')
const projectConfig=JSON.parse(fs.readFileSync(projectConfigPath,'utf8'))
const configuredMiniRoot=(projectConfig.miniprogramRoot||'').replace(/\\/g,'/').replace(/\/+$/,'')
if(configuredMiniRoot!=='miniprogram')throw new Error('project.config.json: miniprogramRoot must isolate source in miniprogram/')
const miniRoot=path.resolve(repoRoot,configuredMiniRoot)
const mini=(...parts)=>path.join(miniRoot,...parts)
const repo=(...parts)=>path.join(repoRoot,...parts)

function walk(dir,result=[]){
  fs.readdirSync(dir,{withFileTypes:true}).forEach(entry=>{
    const target=path.join(dir,entry.name)
    if(entry.isDirectory())walk(target,result)
    else result.push(target)
  })
  return result
}
function tagsOf(source){
  const text=source.replace(/<!--[\s\S]*?-->/g,''),tags=[]
  for(let i=0;i<text.length;i++){
    if(text[i]!=='<')continue
    let quote='',end=i+1
    for(;end<text.length;end++){
      const char=text[end]
      if(quote){if(char===quote)quote=''}
      else if(char==='"'||char==="'")quote=char
      else if(char==='>')break
    }
    if(end<text.length){tags.push(text.slice(i,end+1));i=end}
  }
  return tags
}
function validateWxml(file){
  const stack=[]
  tagsOf(fs.readFileSync(file,'utf8')).forEach(tag=>{
    const match=tag.match(/^<\s*(\/)?\s*([a-zA-Z-]+)/)
    if(!match)return
    const closing=!!match[1],name=match[2],selfClosing=/\/\s*>$/.test(tag)
    if(closing){const expected=stack.pop();if(expected!==name)throw new Error(`${file}: expected </${expected}> but found </${name}>`)}
    else if(!selfClosing)stack.push(name)
  })
  if(stack.length)throw new Error(`${file}: unclosed tags ${stack.join(', ')}`)
}

;[projectConfigPath,mini('app.json'),mini('sitemap.json')].forEach(file=>JSON.parse(fs.readFileSync(file,'utf8')))
const sourceFiles=walk(miniRoot)
const sourceBytes=sourceFiles.reduce((sum,file)=>sum+fs.statSync(file).size,0)
if(sourceBytes>=2*1024*1024)throw new Error(`miniprogramRoot: raw source is ${(sourceBytes/1024).toFixed(1)} KiB, expected less than 2048 KiB`)
const wxmlFiles=sourceFiles.filter(file=>file.endsWith('.wxml'))
wxmlFiles.forEach(validateWxml)

const app=JSON.parse(fs.readFileSync(mini('app.json'),'utf8'))
if(app.pages.includes('pages/web-login/web-login'))throw new Error('app.json: release main must not reference paused PR #13 web-login page')
if(app.lazyCodeLoading!=='requiredComponents')throw new Error('app.json: release must enable requiredComponents lazyCodeLoading')
if(app.__usePrivacyCheck__!==true)throw new Error('app.json: release must enable WeChat privacy checking')
const requiredHistoricPages=['pages/search/search','pages/stats/stats','pages/group-compare/group-compare','pages/feedback/feedback','pages/growth/growth','pages/labs/labs','pages/lab/lab','pages/help-case/help-case','pages/me/me','pages/privacy/privacy']
requiredHistoricPages.forEach(page=>{if(!app.pages.includes(page))throw new Error(`app.json: historic/release page missing: ${page}`)})
const tabs=app.tabBar&&Array.isArray(app.tabBar.list)?app.tabBar.list:[]
const tabPaths=tabs.map(x=>x.pagePath)
for(const page of ['pages/index/index','pages/labs/labs','pages/me/me'])if(!tabPaths.includes(page))throw new Error(`app.json: persistent bottom tab missing ${page}`)
if(tabs.length!==3)throw new Error('app.json: release tab bar should remain focused on Diary / Lab / Me')

const appJs=fs.readFileSync(mini('app.js'),'utf8')
if(!appJs.includes('cloudInitialized:false'))throw new Error('app.js: CloudBase initialization state must be separate from user consent')
if(!appJs.includes("cell_diary_cloud_consent_v1")||!/cloudAvailable\s*=\s*wx\.getStorageSync/.test(appJs))throw new Error('app.js: Cell/Record sync must remain disabled until explicit consent')
if(!appJs.includes("require('./utils/help-share-guard').install()"))throw new Error('app.js: replyable Help share guard must be installed before pages load')

const addPage=fs.readFileSync(mini('pages','add','add.js'),'utf8')
if(!/sizeType\s*:\s*\[\s*['"]original['"]\s*,\s*['"]compressed['"]\s*\]/.test(addPage))throw new Error('pages/add/add.js: microscope picker must let the user choose original or compressed')
if(!/sourceType\s*:\s*\[\s*['"]album['"]\s*,\s*['"]camera['"]\s*\]/.test(addPage))throw new Error('pages/add/add.js: add image must keep both album and camera sources')
const detailPage=fs.readFileSync(mini('pages','detail','detail.js'),'utf8')
if(!/showActionSheet/.test(detailPage)||!/compressed/.test(detailPage)||!/direct/.test(detailPage))throw new Error('pages/detail/detail.js: cloud upload must let the user choose direct or compressed upload')

const cloudSync=fs.readFileSync(mini('utils','cloud-sync.js'),'utf8')
for(const required of ['CONSENT_KEY','hasConsent','requestConsent','CLOUD_CONSENT_REQUIRED','cloudInitialized'])if(!cloudSync.includes(required))throw new Error(`utils/cloud-sync.js: explicit cloud consent guard missing ${required}`)
if(!/if\(hasConsent\(\)\)scheduleFlush\(\)/.test(cloudSync))throw new Error('utils/cloud-sync.js: local mutations must not auto-flush before consent')
if(!/data\.cloudAvailable=!!enabled&&!!data\.cloudInitialized/.test(cloudSync))throw new Error('utils/cloud-sync.js: enabling/disabling consent must gate direct Cell/Record cloud sync')
if(!/compressImage/.test(cloudSync)||!/quality\s*:\s*80/.test(cloudSync)||!/variant='direct'/.test(cloudSync))throw new Error('utils/cloud-sync.js: cloud image upload must preserve direct upload and explicit temporary compression')

const sharedCloud=fs.readFileSync(mini('utils','shared-cloud.js'),'utf8')
for(const required of ['cloudReady','requestHelpShareNotice','requestHelpReplyNotice','requestLabNotice','rawCall','getHelpCase','addHelpFeedback','createLab','joinLab','PRIVACY_AUTH_FAILED','errMsg'])if(!sharedCloud.includes(required))throw new Error(`utils/shared-cloud.js: shared-object/error layer missing ${required}`)
if(sharedCloud.includes("require('./cloud-sync')")||sharedCloud.includes('CONSENT_KEY')||sharedCloud.includes('setConsent('))throw new Error('utils/shared-cloud.js: Help/Lab access must not enable Cell/Record cloud-sync consent')

for(const file of ['index.js','config.json','package.json']){
  const target=repo('cloudfunctions','contentCheck',file)
  if(!fs.existsSync(target))throw new Error(`cloudfunctions/contentCheck: missing ${file}`)
}
const contentCheck=fs.readFileSync(repo('cloudfunctions','contentCheck','index.js'),'utf8')
if(!contentCheck.includes('cloud.openapi.security.msgSecCheck'))throw new Error('cloudfunctions/contentCheck: msgSecCheck is required for user-published text')
const contentConfig=JSON.parse(fs.readFileSync(repo('cloudfunctions','contentCheck','config.json'),'utf8'))
const openapi=contentConfig.permissions&&contentConfig.permissions.openapi||[]
if(!openapi.includes('security.msgSecCheck'))throw new Error('cloudfunctions/contentCheck/config.json: security.msgSecCheck permission is required')

for(const file of ['index.js','config.json','package.json']){
  const target=repo('cloudfunctions','accountProfile',file)
  if(!fs.existsSync(target))throw new Error(`cloudfunctions/accountProfile: missing ${file}`)
}
const accountCloud=fs.readFileSync(repo('cloudfunctions','accountProfile','index.js'),'utf8')
for(const required of ['cell_diary_user_profiles','getWXContext().OPENID','randomUserId','getProfile','bindPhone','saveProfile','deleteProfile','cloud.openapi.phonenumber.getPhoneNumber'])if(!accountCloud.includes(required))throw new Error(`cloudfunctions/accountProfile: account identity/phone guard missing ${required}`)
if(/return\s+.*OPENID/.test(accountCloud))throw new Error('cloudfunctions/accountProfile: raw OPENID must never be returned to client')
const accountConfig=JSON.parse(fs.readFileSync(repo('cloudfunctions','accountProfile','config.json'),'utf8'))
const accountOpenapi=accountConfig.permissions&&accountConfig.permissions.openapi||[]
if(!accountOpenapi.includes('phonenumber.getPhoneNumber'))throw new Error('cloudfunctions/accountProfile/config.json: phone authorization openapi permission is required')
const accountClient=fs.readFileSync(mini('utils','account-profile.js'),'utf8')
for(const required of ['PROFILE_CACHE_KEY','PROFILE_LINKED_KEY','requirePrivacyAuthorization','accountProfile','contentCheck','deleteProfile'])if(!accountClient.includes(required))throw new Error(`utils/account-profile.js: account profile flow missing ${required}`)
if(accountClient.includes("require('./cloud-sync')")||accountClient.includes('CONSENT_KEY'))throw new Error('utils/account-profile.js: account login must remain independent from Cell/Record cloud-sync consent')

const meView=fs.readFileSync(mini('pages','me','me.wxml'),'utf8')
const mePage=fs.readFileSync(mini('pages','me','me.js'),'utf8')
for(const required of ['建立微信账号','去设置页建立账号','隐私与数据','/pages/privacy/privacy'])if(!meView.includes(required))throw new Error(`pages/me/me.wxml: simplified account/privacy UI missing ${required}`)
for(const required of ['accountStore.isLinked','editProfile','wx.switchTab'])if(!mePage.includes(required))throw new Error(`pages/me/me.js: account guide/fallback behavior missing ${required}`)

const settingsPage=fs.readFileSync(mini('pages','settings','settings.js'),'utf8')
for(const required of ['shareFileMessage','importCustomTemplates','restoreCell','removeSavedFile','enableCloudSync','disableCloudSync','startWechatLogin','onChooseAvatar','saveWechatProfile','deleteWechatProfile','importFromTextarea'])if(!settingsPage.includes(required))throw new Error(`pages/settings/settings.js: release data/account/privacy protection missing ${required}`)
const settingsView=fs.readFileSync(mini('pages','settings','settings.wxml'),'utf8')
for(const required of ['隐私与数据','版本更新与数据保护','已归档培养批次','从 JSON 恢复','云同步授权','默认本地使用','微信账号','open-type="chooseAvatar"','type="nickname"','/pages/privacy/privacy'])if(!settingsView.includes(required))throw new Error(`pages/settings/settings.wxml: simplified settings/privacy UI missing ${required}`)
if(settingsView.includes('① 微信账号昵称/头像')||settingsView.includes('建立微信账号不代表同意任何 AI 训练'))throw new Error('pages/settings/settings.wxml: long privacy policy copy must live on the centralized privacy page')

const privacyView=fs.readFileSync(mini('pages','privacy','privacy.wxml'),'utf8')
const privacyPage=fs.readFileSync(mini('pages','privacy','privacy.js'),'utf8')
for(const required of ['隐私与数据','默认本地','图片与相机','微信账号与云同步','课题组、求助与分享','微信到点提醒','AI','备份与删除'])if(!privacyView.includes(required))throw new Error(`pages/privacy/privacy.wxml: centralized privacy section missing ${required}`)
if(!privacyView.includes('相机或系统相册'))throw new Error('pages/privacy/privacy.wxml: camera/album data use must be explained')
if(!privacyPage.includes('wx.openPrivacyContract'))throw new Error('pages/privacy/privacy.js: WeChat privacy contract entry is required')

const shareView=fs.readFileSync(mini('pages','share','share.wxml'),'utf8')
if(!/open-type="share"/.test(shareView))throw new Error('pages/share/share.wxml: WeChat card sharing must remain available')
if(!/bindtap="prepareHelpShare"/.test(shareView))throw new Error('pages/share/share.wxml: Help mode must explicitly prepare a replyable Help Case before sharing')
if(!/wx:if="\{\{mode==='help' && !helpCaseId\}\}"/.test(shareView))throw new Error('pages/share/share.wxml: Help preparation must remain visible until Help Case exists')
if(shareView.includes('发到微信 · 分享求助卡'))throw new Error('pages/share/share.wxml: Help mode must not degrade into a non-replyable share card')
for(const required of ['准备可回复求助','只有你明确同意后','其他 Cell','给出判断和建议'])if(!shareView.includes(required))throw new Error(`pages/share/share.wxml: replyable Help/privacy copy missing ${required}`)
const helpShareGuard=fs.readFileSync(mini('utils','help-share-guard.js'),'utf8')
for(const required of ['sharedCloud.requestHelpShareNotice','wx.cloud.uploadFile','sharedCloud.publishHelpCase','sharedCloud.assignHelpCaseToLab','HELP_CASE_NOT_READY','PRIVACY_AUTH_FAILED','errMsg'])if(!helpShareGuard.includes(required))throw new Error(`utils/help-share-guard.js: replyable Help/error guard missing ${required}`)
if(helpShareGuard.includes('cloudSync.requestConsent'))throw new Error('utils/help-share-guard.js: Help sharing must not silently enable Cell/Record sync')

const helpCase=fs.readFileSync(mini('pages','help-case','help-case.js'),'utf8')
if(!helpCase.includes("require('../../utils/shared-cloud')")||helpCase.includes('cloudSync.available()'))throw new Error('pages/help-case/help-case.js: shared Help must load without Cell/Record sync consent')
if(!/deleteCase/.test(helpCase)||!/deleteHelpCase/.test(helpCase))throw new Error('pages/help-case/help-case.js: owner withdrawal UI is required')
const labsPage=fs.readFileSync(mini('pages','labs','labs.js'),'utf8')
const labPage=fs.readFileSync(mini('pages','lab','lab.js'),'utf8')
if(!labsPage.includes("require('../../utils/shared-cloud')")||!labPage.includes("require('../../utils/shared-cloud')"))throw new Error('Lab pages must use shared-object cloud access instead of Cell/Record sync consent')

const welcome=fs.readFileSync(mini('pages','welcome','welcome.wxml'),'utf8')
if(welcome.includes('AI 辅助观察'))throw new Error('pages/welcome/welcome.wxml: release must not advertise disabled AI image analysis')
if(!welcome.includes('隐私与数据')||!welcome.includes('/pages/privacy/privacy'))throw new Error('pages/welcome/welcome.wxml: onboarding must keep a single privacy/data entry')
if(welcome.includes('文字与数值记录会在云开发可用时同步')||welcome.includes('加入课题组不会自动公开'))throw new Error('pages/welcome/welcome.wxml: detailed privacy prose must not return to onboarding')
const welcomePage=fs.readFileSync(mini('pages','welcome','welcome.js'),'utf8')
if(!welcomePage.includes("wx.switchTab({url:'/pages/index/index'})"))throw new Error('pages/welcome/welcome.js: welcome must enter tabbed home with switchTab')
if(/wx\.(?:navigateTo|redirectTo)\(\{url:\s*['"]\/pages\/(?:index\/index|labs\/labs|me\/me)/.test(welcomePage))throw new Error('pages/welcome/welcome.js: tab pages must not use navigateTo/redirectTo')
const syncDiary=fs.readFileSync(repo('cloudfunctions','syncDiary','index.js'),'utf8')
for(const required of ['HELP_OWNER_REQUIRED','deleteHelpCase','deleteCloudFiles','clearOwnedCellsAndRecords'])if(!syncDiary.includes(required))throw new Error(`cloudfunctions/syncDiary/index.js: privacy deletion guard missing ${required}`)
const indexView=fs.readFileSync(mini('pages','index','index.wxml'),'utf8')
if(!/open-type="feedback"/.test(indexView))throw new Error('pages/index/index.wxml: official WeChat feedback entry from PR #11 must remain available')
if(!indexView.includes('🔒 隐私与数据')||!indexView.includes('/pages/privacy/privacy'))throw new Error('pages/index/index.wxml: diary home must keep the single privacy/data entry')
const indexPage=fs.readFileSync(mini('pages','index','index.js'),'utf8')
if(!indexPage.includes("wx.switchTab({url:'/pages/me/me'})")||!indexPage.includes("wx.switchTab({url:'/pages/labs/labs'})"))throw new Error('pages/index/index.js: tab destinations must use switchTab')

const staleBranding=[[mini('pages','cell-add','cell-add.wxml'),'CELL DIARY · v1.0 RC'],[mini('pages','search','search.wxml'),'CELL DIARY · v1.0 RC'],[mini('sitemap.json'),'细胞日记本 sitemap'],[mini('utils','demo.js'),'这是细胞日记本体验数据']]
staleBranding.forEach(([file,text])=>{if(fs.readFileSync(file,'utf8').includes(text))throw new Error(`${file}: stale release branding remains: ${text}`)})

console.log(`[OK] mini-program release guard validated: ${(sourceBytes/1024).toFixed(1)} KiB isolated source, ${wxmlFiles.length} WXML files, bottom tabs, centralized privacy UI, camera+album media flow, account separation, shared Help/Lab access, privacy opt-in, historic pages, image policy, backup recovery`)
