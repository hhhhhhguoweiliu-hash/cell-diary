const fs=require('node:fs')
const path=require('node:path')
const js=fs.readFileSync(path.join(__dirname,'..','miniprogram','pages','add','add.js'),'utf8')
const wxml=fs.readFileSync(path.join(__dirname,'..','miniprogram','pages','add','add.wxml'),'utf8')
for(const token of ['isDesktopClient()','chooseDesktopImageFiles()','chooseCameraAlbum()','handlePickedImageFiles(res)','wx.chooseExternalFile',"sourceType:['album']","type:'all'","jpe?g|png|gif|webp|bmp|svg|ico|tiff?"]){
  if(!js.includes(token))throw new Error(`missing unified image import token: ${token}`)
}
if(js.includes('wx.chooseMessageFile'))throw new Error('image import must not depend on WeChat chat/message files')
if(js.includes("sourceType:['album','camera']"))throw new Error('mobile add-image flow should open the system album, not camera/chat choices')
if(!wxml.includes('添加图片'))throw new Error('unified Add Image entry missing')
if(!wxml.includes('手机直接从系统相册选择'))throw new Error('mobile album behavior must be explicit in UI copy')
if(!wxml.includes('电脑直接从本地文件夹选择'))throw new Error('desktop local-folder behavior must be explicit in UI copy')
if(wxml.includes('bindtap="chooseTiff"'))throw new Error('separate TIFF UI entry must not return')
console.log('[OK] unified image import: mobile system album; desktop local filesystem; common image formats + TIFF; no chat-file dependency')

if(js.includes('不会要求你先把图片发送到微信聊天'))throw new Error('unwanted chat-transfer copy must not return')
