const fs=require('node:fs')
const path=require('node:path')
const js=fs.readFileSync(path.join(__dirname,'..','miniprogram','pages','add','add.js'),'utf8')
const wxml=fs.readFileSync(path.join(__dirname,'..','miniprogram','pages','add','add.wxml'),'utf8')
for(const token of ['isDesktopClient()','chooseImageFiles()','chooseCameraAlbum()','handlePickedImageFiles(res)',"extension:['jpg','jpeg','png','tif','tiff']"]){
  if(!js.includes(token))throw new Error(`missing unified image import token: ${token}`)
}
if(!wxml.includes('添加图片'))throw new Error('unified Add Image entry missing')
if(wxml.includes('bindtap="chooseTiff"'))throw new Error('separate TIFF UI entry must not return')
console.log('[OK] unified image import: one UI entry, desktop files, mobile camera/album, JPG/PNG/TIFF routing')
