from pathlib import Path

p=Path('miniprogram/pages/add/add.js')
text=p.read_text()
start=text.index('  chooseTiff(){')
end=text.index('  saveFile(tempFilePath)', start)
replacement="""  isDesktopClient(){
    try{
      const info=typeof wx.getDeviceInfo==='function'?wx.getDeviceInfo():(typeof wx.getSystemInfoSync==='function'?wx.getSystemInfoSync():{})
      const platform=String(info&&info.platform||'').toLowerCase()
      return platform==='windows'||platform==='mac'||platform==='devtools'
    }catch(err){return false}
  },
  chooseImage(){
    const remain=4-this.data.form.images.length
    if(remain<=0)return
    if(this.isDesktopClient()){
      this.chooseImageFiles();return
    }
    wx.showActionSheet({
      itemList:['拍照 / 从相册选择','从文件导入（JPG/PNG/TIFF）'],
      success:res=>{
        if(res.tapIndex===0)this.chooseCameraAlbum()
        else if(res.tapIndex===1)this.chooseImageFiles()
      }
    })
  },
  chooseCameraAlbum(){
    const remain=4-this.data.form.images.length
    if(remain<=0)return
    wx.chooseMedia({count:remain,mediaType:['image'],sourceType:['album','camera'],sizeType:['original','compressed'],success:async res=>{
      const current=[...this.data.form.images]
      for(const file of res.tempFiles){try{current.push(await this.saveFile(file.tempFilePath))}catch(err){current.push(file.tempFilePath)}}
      this.setData({'form.images':current.slice(0,4)})
    }})
  },
  chooseImageFiles(){
    const remain=4-this.data.form.images.length
    if(remain<=0)return
    if(typeof wx.chooseMessageFile!=='function'){
      wx.showModal({title:'当前微信版本暂不支持',content:'当前客户端无法从文件夹导入显微图片，请升级微信后重试。',showCancel:false});return
    }
    const pick=options=>wx.chooseMessageFile(Object.assign({count:remain},options,{success:res=>this.handlePickedImageFiles(res)}))
    pick({type:'file',extension:['jpg','jpeg','png','tif','tiff'],fail:err=>{
      const msg=String(err&&err.errMsg||'')
      if(msg.toLowerCase().includes('cancel'))return
      console.warn('image file picker filtered mode failed, retrying all files:',err)
      pick({type:'all',fail:fallbackErr=>{
        const fallbackMsg=String(fallbackErr&&fallbackErr.errMsg||'')
        if(fallbackMsg.toLowerCase().includes('cancel'))return
        wx.showModal({
          title:'无法打开图片文件',
          content:`微信文件选择失败：${fallbackMsg||msg||'未知错误'}\\n\\n如果提示 privacy agreement，请在微信公众平台“用户隐私保护指引”中声明“收集你选中的文件”。`,
          showCancel:false
        })
      }})
    }})
  },
  async handlePickedImageFiles(res){
    const selected=(res.tempFiles||[]).filter(file=>/\\.(jpe?g|png|tiff?)$/i.test(String(file.name||file.path||file.tempFilePath||'')))
    if(!selected.length){wx.showModal({title:'未找到支持的图片',content:'请选择 JPG、JPEG、PNG、TIF 或 TIFF 文件。',showCancel:false});return}
    const images=[...this.data.form.images],tiffFiles=[...(this.data.form.tiffFiles||[])],failures=[]
    this.setData({tiffBusy:true});wx.showLoading({title:'导入图片',mask:true})
    try{
      for(const file of selected){
        if(images.length>=4)break
        const sourcePath=file.path||file.tempFilePath
        const name=file.name||sourcePath||`microscopy_${Date.now()}`
        if(!tiff.isTiffName(name)){
          try{images.push(await this.saveFile(sourcePath))}catch(err){failures.push(`${name}：图片保存失败`)}
          continue
        }
        let originalPath='',previewPath=''
        try{
          const decoded=await tiff.decodeFile(sourcePath,file.size)
          this.setData({tiffCanvasWidth:decoded.previewWidth,tiffCanvasHeight:decoded.previewHeight})
          await new Promise(resolve=>typeof wx.nextTick==='function'?wx.nextTick(resolve):setTimeout(resolve,30))
          const tempPreview=await tiff.renderPreview('tiffPreviewCanvas',decoded)
          originalPath=await this.saveFile(sourcePath)
          previewPath=await this.saveFile(tempPreview)
          tiffFiles.push({
            id:`tiff_${Date.now()}_${Math.random().toString(36).slice(2,7)}`,name,size:Number(file.size||0),originalPath,previewPath,
            width:decoded.width,height:decoded.height,pageCount:decoded.pageCount,bitsPerSample:decoded.bitsPerSample,
            compression:decoded.compression,compressionText:decoded.compressionText,samplesPerPixel:decoded.samplesPerPixel
          })
          images.push(previewPath)
        }catch(err){
          this.removeSavedFile(originalPath);this.removeSavedFile(previewPath)
          failures.push(`${name}：${tiff.friendlyError(err)}`)
        }
      }
      this.setData({'form.images':images.slice(0,4),'form.tiffFiles':tiffFiles})
    }finally{
      wx.hideLoading();this.setData({tiffBusy:false,tiffCanvasWidth:1,tiffCanvasHeight:1})
    }
    if(failures.length)wx.showModal({title:'部分图片未导入',content:failures.slice(0,2).join('\\n'),showCancel:false})
    else wx.showToast({title:'图片已添加',icon:'success'})
  },
  removeSavedFile(filePath){if(filePath&&String(filePath).indexOf('wxfile://')===0)wx.removeSavedFile({filePath,fail:()=>{}})},
"""
p.write_text(text[:start]+replacement+text[end:])

w=Path('miniprogram/pages/add/add.wxml')
wtext=w.read_text()
old='<view class="image-grid"><view wx:for="{{form.images}}" wx:key="*this" class="image-wrap"><image class="thumb" src="{{item}}" mode="aspectFill" data-src="{{item}}" bindtap="previewImage"/><view class="remove" data-index="{{index}}" catchtap="removeImage">×</view></view><view wx:if="{{form.images.length<4}}" class="add-image" bindtap="chooseImage"><view class="plus">＋</view><view>拍照/相册</view></view><view wx:if="{{form.images.length<4}}" class="add-image tiff-add" bindtap="chooseTiff"><view class="tiff-plus">TIFF</view><view>{{tiffBusy?\'解析中…\':\'导入 TIFF\'}}</view></view></view>'
new='<view class="image-grid"><view wx:for="{{form.images}}" wx:key="*this" class="image-wrap"><image class="thumb" src="{{item}}" mode="aspectFill" data-src="{{item}}" bindtap="previewImage"/><view class="remove" data-index="{{index}}" catchtap="removeImage">×</view></view><view wx:if="{{form.images.length<4}}" class="add-image" bindtap="chooseImage"><view class="plus">＋</view><view>{{tiffBusy?\'导入中…\':\'添加图片\'}}</view></view></view>'
if old not in wtext: raise SystemExit('image grid target not found')
wtext=wtext.replace(old,new,1)
wtext=wtext.replace('最多 4 个预览 · JPG/PNG 可直接拍照或选相册；TIFF 会保留原文件，并自动生成 PNG 预览用于时间线、分享和求助。','最多 4 张 · 手机可拍照/选相册；电脑可直接从文件夹选择 JPG、PNG 或 TIFF。TIFF 会保留原文件，并自动生成 PNG 预览用于时间线、分享和求助。',1)
w.write_text(wtext)

Path('scripts/test-unified-image-import.js').write_text("""const fs=require('node:fs')
const path=require('node:path')
const js=fs.readFileSync(path.join(__dirname,'..','miniprogram','pages','add','add.js'),'utf8')
const wxml=fs.readFileSync(path.join(__dirname,'..','miniprogram','pages','add','add.wxml'),'utf8')
for(const token of ['isDesktopClient()','chooseImageFiles()','chooseCameraAlbum()','handlePickedImageFiles(res)',\"extension:['jpg','jpeg','png','tif','tiff']\"]){
  if(!js.includes(token))throw new Error(`missing unified image import token: ${token}`)
}
if(!wxml.includes('添加图片'))throw new Error('unified Add Image entry missing')
if(wxml.includes('bindtap=\"chooseTiff\"'))throw new Error('separate TIFF UI entry must not return')
console.log('[OK] unified image import: one UI entry, desktop files, mobile camera/album, JPG/PNG/TIFF routing')
""")
