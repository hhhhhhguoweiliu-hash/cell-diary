const fs=require('node:fs')
const path=require('node:path')
const source=fs.readFileSync(path.join(__dirname,'..','miniprogram','pages','add','add.js'),'utf8')
for(const token of ["extension:['tif','tiff']","pick({type:'all'",'无法打开文件选择器','文件传输助手']){
  if(!source.includes(token))throw new Error(`missing TIFF picker fallback token: ${token}`)
}
console.log('[OK] TIFF picker has filtered mode, all-file fallback and actionable error details')
