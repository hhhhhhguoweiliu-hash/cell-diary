const fs=require('node:fs')
const path=require('node:path')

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
    if(closing){
      const expected=stack.pop()
      if(expected!==name)throw new Error(`${file}: expected </${expected}> but found </${name}>`)
    }else if(!selfClosing)stack.push(name)
  })
  if(stack.length)throw new Error(`${file}: unclosed tags ${stack.join(', ')}`)
}

;['project.config.json','app.json','sitemap.json'].forEach(file=>JSON.parse(fs.readFileSync(file,'utf8')))
const wxmlFiles=walk('pages').filter(file=>file.endsWith('.wxml'))
wxmlFiles.forEach(validateWxml)

const app=JSON.parse(fs.readFileSync('app.json','utf8'))
if(app.pages.includes('pages/web-login/web-login'))throw new Error('app.json: release main must not reference paused PR #13 web-login page')
if(app.lazyCodeLoading!=='requiredComponents')throw new Error('app.json: release must enable requiredComponents lazyCodeLoading')
if(app.__usePrivacyCheck__!==true)throw new Error('app.json: release must enable WeChat privacy checking')
const requiredHistoricPages=[
  'pages/search/search','pages/stats/stats','pages/group-compare/group-compare','pages/feedback/feedback',
  'pages/growth/growth','pages/labs/labs','pages/lab/lab','pages/help-case/help-case'
]
requiredHistoricPages.forEach(page=>{if(!app.pages.includes(page))throw new Error(`app.json: historic release page missing: ${page}`)})

const addPage=fs.readFileSync(path.join('pages','add','add.js'),'utf8')
if(!/sizeType\s*:\s*\[\s*['"]original['"]\s*,\s*['"]compressed['"]\s*\]/.test(addPage)){
  throw new Error('pages/add/add.js: microscope picker must let the user choose original or compressed')
}

const detailPage=fs.readFileSync(path.join('pages','detail','detail.js'),'utf8')
if(!/showActionSheet/.test(detailPage)||!/compressed/.test(detailPage)||!/direct/.test(detailPage)){
  throw new Error('pages/detail/detail.js: cloud upload must let the user choose direct or compressed upload')
}
const cloudSync=fs.readFileSync(path.join('utils','cloud-sync.js'),'utf8')
for(const required of ['CONSENT_KEY','hasConsent','requestConsent','CLOUD_CONSENT_REQUIRED']){
  if(!cloudSync.includes(required))throw new Error(`utils/cloud-sync.js: explicit cloud consent guard missing ${required}`)
}
if(!/if\(hasConsent\(\)\)scheduleFlush\(\)/.test(cloudSync))throw new Error('utils/cloud-sync.js: local mutations must not auto-flush before consent')
if(!/compressImage/.test(cloudSync)||!/quality\s*:\s*80/.test(cloudSync)||!/variant='direct'/.test(cloudSync)){
  throw new Error('utils/cloud-sync.js: cloud image upload must preserve direct upload and explicit temporary compression')
}
for(const required of ['deleteHelpCase','checkText','contentCheck']){
  if(!cloudSync.includes(required))throw new Error(`utils/cloud-sync.js: Help/UGC release guard missing ${required}`)
}

for(const file of ['index.js','config.json','package.json']){
  const target=path.join('cloudfunctions','contentCheck',file)
  if(!fs.existsSync(target))throw new Error(`cloudfunctions/contentCheck: missing ${file}`)
}
const contentCheck=fs.readFileSync(path.join('cloudfunctions','contentCheck','index.js'),'utf8')
if(!contentCheck.includes('cloud.openapi.security.msgSecCheck'))throw new Error('cloudfunctions/contentCheck: msgSecCheck is required for user-published text')
const contentConfig=JSON.parse(fs.readFileSync(path.join('cloudfunctions','contentCheck','config.json'),'utf8'))
const openapi=contentConfig.permissions&&contentConfig.permissions.openapi||[]
if(!openapi.includes('security.msgSecCheck'))throw new Error('cloudfunctions/contentCheck/config.json: security.msgSecCheck permission is required')

const settingsPage=fs.readFileSync(path.join('pages','settings','settings.js'),'utf8')
for(const required of ['chooseMessageFile','shareFileMessage','importCustomTemplates','restoreCell','removeSavedFile','enableCloudSync','disableCloudSync']){
  if(!settingsPage.includes(required))throw new Error(`pages/settings/settings.js: release data/privacy protection missing ${required}`)
}
const settingsView=fs.readFileSync(path.join('pages','settings','settings.wxml'),'utf8')
for(const required of ['数据与隐私边界','版本更新与数据保护','已归档培养批次','从 JSON 恢复','云同步授权','默认本地使用']){
  if(!settingsView.includes(required))throw new Error(`pages/settings/settings.wxml: release boundary text missing ${required}`)
}

const welcome=fs.readFileSync(path.join('pages','welcome','welcome.wxml'),'utf8')
if(welcome.includes('AI 辅助观察'))throw new Error('pages/welcome/welcome.wxml: release must not advertise disabled AI image analysis')
if(!welcome.includes('数据与隐私边界'))throw new Error('pages/welcome/welcome.wxml: onboarding must show privacy/data boundary')

const helpCase=fs.readFileSync(path.join('pages','help-case','help-case.js'),'utf8')
if(!/deleteCase/.test(helpCase)||!/deleteHelpCase/.test(helpCase))throw new Error('pages/help-case/help-case.js: owner withdrawal UI is required')
const syncDiary=fs.readFileSync(path.join('cloudfunctions','syncDiary','index.js'),'utf8')
for(const required of ['HELP_OWNER_REQUIRED','deleteHelpCase','deleteCloudFiles','clearOwnedCellsAndRecords']){
  if(!syncDiary.includes(required))throw new Error(`cloudfunctions/syncDiary/index.js: privacy deletion guard missing ${required}`)
}

const indexView=fs.readFileSync(path.join('pages','index','index.wxml'),'utf8')
if(!/open-type="feedback"/.test(indexView))throw new Error('pages/index/index.wxml: official WeChat feedback entry from PR #11 must remain available')

const staleBranding=[
  ['pages/cell-add/cell-add.wxml','CELL DIARY · v1.0 RC'],
  ['pages/search/search.wxml','CELL DIARY · v1.0 RC'],
  ['sitemap.json','细胞日记本 sitemap'],
  ['utils/demo.js','这是细胞日记本体验数据']
]
staleBranding.forEach(([file,text])=>{if(fs.readFileSync(file,'utf8').includes(text))throw new Error(`${file}: stale release branding remains: ${text}`)})

console.log(`[OK] mini-program release guard validated: ${wxmlFiles.length} WXML files, compile config, privacy opt-in, content safety, historic pages, image policy, backup recovery, Help withdrawal`)
