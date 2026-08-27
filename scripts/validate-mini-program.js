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

const addPage=fs.readFileSync(path.join('pages','add','add.js'),'utf8')
if(!/sizeType\s*:\s*\[\s*['"]original['"]\s*\]/.test(addPage)){
  throw new Error('pages/add/add.js: microscope image picker must preserve the original image locally')
}
if(/sizeType\s*:\s*\[\s*['"]compressed['"]\s*\]/.test(addPage)){
  throw new Error('pages/add/add.js: compressed microscope image selection must not replace the local original')
}

const detailPage=fs.readFileSync(path.join('pages','detail','detail.js'),'utf8')
if(!/showActionSheet/.test(detailPage)||!/compressed/.test(detailPage)||!/original/.test(detailPage)){
  throw new Error('pages/detail/detail.js: cloud upload must let the user choose compressed or original')
}
const cloudSync=fs.readFileSync(path.join('utils','cloud-sync.js'),'utf8')
if(!/compressImage/.test(cloudSync)||!/quality\s*:\s*80/.test(cloudSync)){
  throw new Error('utils/cloud-sync.js: compressed cloud upload must use an explicit temporary compression step')
}

console.log(`[OK] mini-program structure validated: 3 JSON files, ${wxmlFiles.length} WXML files, local-original + selectable cloud image policy`)