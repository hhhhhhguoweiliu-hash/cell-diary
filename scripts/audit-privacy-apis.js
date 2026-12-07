const fs=require('node:fs')
const path=require('node:path')

const ROOT=path.join(__dirname,'..')
const MINI=path.join(ROOT,'miniprogram')

const backendDeclarations=[
  '摄像头',
  '微信昵称、头像',
  '选中的照片或视频信息'
]

function walk(dir){
  const out=[]
  for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    if(entry.name==='vendor')continue
    const full=path.join(dir,entry.name)
    if(entry.isDirectory())out.push(...walk(full))
    else if(/\.(js|wxml|json)$/.test(entry.name))out.push(full)
  }
  return out
}

const files=walk(MINI)
const source=files.map(file=>`\n/* ${path.relative(ROOT,file)} */\n${fs.readFileSync(file,'utf8')}`).join('\n')

function requireToken(token,label){
  if(!source.includes(token))throw new Error(`privacy audit: expected ${label} usage is missing (${token})`)
}
function forbidToken(token,label){
  if(source.includes(token))throw new Error(`privacy audit: ${label} is used but is NOT in the approved privacy declaration set (${token})`)
}

// Capabilities intentionally declared in the WeChat privacy guide.
requireToken('wx.chooseMedia','摄像头/选中的照片或视频信息')
requireToken('open-type="chooseAvatar"','微信昵称、头像')

forbidToken('wx.saveImageToPhotosAlbum','相册写入')

// Product rule: image import must not depend on WeChat chat/message files or a web-view bridge.
forbidToken('wx.chooseMessageFile','从微信聊天/会话选择文件')
forbidToken('<web-view','小程序内嵌网页文件导入')

// Clipboard writes are allowed; reading is a different privacy capability and is not approved.
forbidToken('wx.getClipboardData','读取剪切板')

// Fail closed for common sensitive capabilities that are not currently approved for this product.
for(const [token,label] of [
  ['wx.getLocation','精确/模糊位置信息'],
  ['wx.getFuzzyLocation','模糊位置信息'],
  ['wx.chooseLocation','选择位置信息'],
  ['wx.startLocationUpdate','持续定位'],
  ['wx.startLocationUpdateBackground','后台持续定位'],
  ['wx.getWeRunData','微信运动数据'],
  ['wx.chooseAddress','通讯地址'],
  ['wx.chooseInvoiceTitle','发票抬头'],
  ['wx.chooseInvoice','发票信息']
])forbidToken(token,label)

const manifestPath=path.join(ROOT,'docs','WECHAT_PRIVACY_DECLARATIONS.md')
if(!fs.existsSync(manifestPath))throw new Error('privacy audit: docs/WECHAT_PRIVACY_DECLARATIONS.md is missing')
const manifest=fs.readFileSync(manifestPath,'utf8')
for(const item of backendDeclarations){
  if(!manifest.includes(item))throw new Error(`privacy audit: backend declaration documentation missing: ${item}`)
}
if(!manifest.includes('wx.getClipboardData')||!manifest.includes('不得声明“读取剪切板”')){
  throw new Error('privacy audit: clipboard-read prohibition is not documented')
}
if(!manifest.includes('小程序不再注册显微图片 `web-view` 导入页'))throw new Error('privacy audit: retired embedded import boundary is not documented')

console.log(`[OK] WeChat privacy API audit: ${backendDeclarations.length} approved backend declarations; standalone web owns desktop TIFF; chat-file/web-view import forbidden`)
