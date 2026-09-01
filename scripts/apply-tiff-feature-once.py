from pathlib import Path


def replace(path, old, new, count=1):
    p=Path(path)
    text=p.read_text()
    if old not in text:
        raise SystemExit(f'pattern not found in {path}: {old[:120]!r}')
    p.write_text(text.replace(old,new,count))

# add.js
p='miniprogram/pages/add/add.js'
replace(p,"const recordOperations=require('../../utils/record-operations')\n","const recordOperations=require('../../utils/record-operations')\nconst tiff=require('../../utils/tiff')\n")
replace(p,"cellId:'',cell:null,latestRecord:null,customConditionVisible:false,passageAutoIncremented:false,today:'',","cellId:'',cell:null,latestRecord:null,customConditionVisible:false,passageAutoIncremented:false,today:'',tiffBusy:false,tiffCanvasWidth:1,tiffCanvasHeight:1,")
replace(p,"score:'good',contamination:false,detachment:false,images:[],note:'',ai:null","score:'good',contamination:false,detachment:false,images:[],tiffFiles:[],note:'',ai:null")
marker="  chooseImage(){\n"
methods="""  chooseTiff(){
    const remain=4-this.data.form.images.length
    if(remain<=0)return
    if(typeof wx.chooseMessageFile!=='function'){
      wx.showModal({title:'当前微信版本暂不支持',content:'请升级微信后再导入 TIFF 文件。',showCancel:false});return
    }
    wx.chooseMessageFile({count:remain,type:'file',extension:['tif','tiff'],success:async res=>{
      const files=(res.tempFiles||[]).filter(file=>tiff.isTiffName(file.name||file.path))
      if(!files.length){wx.showToast({title:'没有选择 TIFF 文件',icon:'none'});return}
      const images=[...this.data.form.images],tiffFiles=[...(this.data.form.tiffFiles||[])],failures=[]
      this.setData({tiffBusy:true});wx.showLoading({title:'解析 TIFF',mask:true})
      try{
        for(const file of files){
          if(images.length>=4)break
          const sourcePath=file.path||file.tempFilePath
          let originalPath='',previewPath=''
          try{
            const decoded=await tiff.decodeFile(sourcePath,file.size)
            this.setData({tiffCanvasWidth:decoded.previewWidth,tiffCanvasHeight:decoded.previewHeight})
            await new Promise(resolve=>typeof wx.nextTick==='function'?wx.nextTick(resolve):setTimeout(resolve,30))
            const tempPreview=await tiff.renderPreview('tiffPreviewCanvas',decoded)
            originalPath=await this.saveFile(sourcePath)
            previewPath=await this.saveFile(tempPreview)
            const name=file.name||`microscopy_${Date.now()}.tif`
            tiffFiles.push({
              id:`tiff_${Date.now()}_${Math.random().toString(36).slice(2,7)}`,name,size:Number(file.size||0),originalPath,previewPath,
              width:decoded.width,height:decoded.height,pageCount:decoded.pageCount,bitsPerSample:decoded.bitsPerSample,
              compression:decoded.compression,compressionText:decoded.compressionText,samplesPerPixel:decoded.samplesPerPixel
            })
            images.push(previewPath)
          }catch(err){
            this.removeSavedFile(originalPath);this.removeSavedFile(previewPath)
            failures.push(`${file.name||'TIFF'}：${tiff.friendlyError(err)}`)
          }
        }
        this.setData({'form.images':images.slice(0,4),'form.tiffFiles':tiffFiles})
      }finally{
        wx.hideLoading();this.setData({tiffBusy:false,tiffCanvasWidth:1,tiffCanvasHeight:1})
      }
      if(failures.length)wx.showModal({title:'部分 TIFF 未导入',content:failures.slice(0,2).join('\\n'),showCancel:false})
      else wx.showToast({title:'TIFF 已生成预览',icon:'success'})
    },fail:err=>{if(String(err&&err.errMsg||'').indexOf('cancel')<0)wx.showToast({title:'选择 TIFF 失败',icon:'none'})}})
  },
  removeSavedFile(filePath){if(filePath&&String(filePath).indexOf('wxfile://')===0)wx.removeSavedFile({filePath,fail:()=>{}})},
"""
replace(p,marker,methods+marker)
old="""  removeImage(e){
    const index=Number(e.currentTarget.dataset.index),images=[...this.data.form.images],removed=images.splice(index,1)[0]
    this.setData({'form.images':images})
    if(removed&&removed.indexOf('wxfile://')===0)wx.removeSavedFile({filePath:removed})
  },"""
new="""  removeImage(e){
    const index=Number(e.currentTarget.dataset.index),images=[...this.data.form.images],removed=images.splice(index,1)[0]
    const tiffFiles=[...(this.data.form.tiffFiles||[])],source=tiffFiles.find(item=>item.previewPath===removed)||null
    const nextTiffs=source?tiffFiles.filter(item=>item.id!==source.id):tiffFiles
    this.setData({'form.images':images,'form.tiffFiles':nextTiffs})
    this.removeSavedFile(removed)
    if(source)this.removeSavedFile(source.originalPath)
  },"""
replace(p,old,new)

# add.wxml
p='miniprogram/pages/add/add.wxml'
old="""  <view class=\"card form-card\">\n    <view class=\"label-row\"><view><view class=\"label\">显微图片</view><view class=\"small muted\">最多 4 张 · 选择图片时可决定是否使用原图；原图细节更完整，压缩图更省本机空间</view></view></view>\n    <view class=\"image-grid\"><view wx:for=\"{{form.images}}\" wx:key=\"*this\" class=\"image-wrap\"><image class=\"thumb\" src=\"{{item}}\" mode=\"aspectFill\" data-src=\"{{item}}\" bindtap=\"previewImage\"/><view class=\"remove\" data-index=\"{{index}}\" catchtap=\"removeImage\">×</view></view><view wx:if=\"{{form.images.length<4}}\" class=\"add-image\" bindtap=\"chooseImage\"><view class=\"plus\">＋</view><view>拍照/相册</view></view></view>\n    <view class=\"field note-field\"><view class=\"label\">备注</view><textarea class=\"textarea\" maxlength=\"500\" placeholder=\"只写这次值得记住的变化……\" value=\"{{form.note}}\" data-key=\"note\" bindinput=\"onInput\" /></view>\n  </view>"""
new="""  <view class=\"card form-card\">\n    <view class=\"label-row\"><view><view class=\"label\">显微图片 / 原始 TIFF</view><view class=\"small muted\">最多 4 个预览 · JPG/PNG 可直接拍照或选相册；TIFF 会保留原文件，并自动生成 PNG 预览用于时间线、分享和求助。</view></view></view>\n    <view class=\"image-grid\"><view wx:for=\"{{form.images}}\" wx:key=\"*this\" class=\"image-wrap\"><image class=\"thumb\" src=\"{{item}}\" mode=\"aspectFill\" data-src=\"{{item}}\" bindtap=\"previewImage\"/><view class=\"remove\" data-index=\"{{index}}\" catchtap=\"removeImage\">×</view></view><view wx:if=\"{{form.images.length<4}}\" class=\"add-image\" bindtap=\"chooseImage\"><view class=\"plus\">＋</view><view>拍照/相册</view></view><view wx:if=\"{{form.images.length<4}}\" class=\"add-image tiff-add\" bindtap=\"chooseTiff\"><view class=\"tiff-plus\">TIFF</view><view>{{tiffBusy?'解析中…':'导入 TIFF'}}</view></view></view>\n    <view wx:if=\"{{form.tiffFiles.length}}\" class=\"tiff-list\"><view class=\"small muted tiff-hint\">原始 TIFF 仅保存在本机；自动预览为 8-bit 显示图，不替代科研原始数据。多页文件当前预览第 1 页。</view><view wx:for=\"{{form.tiffFiles}}\" wx:key=\"id\" class=\"tiff-row\"><view class=\"tiff-name\">{{item.name}}</view><view class=\"small muted\">{{item.width}}×{{item.height}} · {{item.bitsPerSample}} bit/sample · {{item.pageCount}} 页 · {{item.compressionText}}</view></view></view>\n    <canvas canvas-id=\"tiffPreviewCanvas\" class=\"tiff-preview-canvas\" style=\"width:{{tiffCanvasWidth}}px;height:{{tiffCanvasHeight}}px;\"></canvas>\n    <view class=\"field note-field\"><view class=\"label\">备注</view><textarea class=\"textarea\" maxlength=\"500\" placeholder=\"只写这次值得记住的变化……\" value=\"{{form.note}}\" data-key=\"note\" bindinput=\"onInput\" /></view>\n  </view>"""
replace(p,old,new)

# storage.js
p='miniprogram/utils/storage.js'
marker='function normalizeImageMeta(record){\n'
helper="""function normalizeTiffFiles(items){
  return (Array.isArray(items)?items:[]).map(item=>({
    id:String(item&&item.id||''),name:String(item&&item.name||'TIFF'),size:Number(item&&item.size||0),originalPath:String(item&&item.originalPath||''),previewPath:String(item&&item.previewPath||''),
    width:Number(item&&item.width||0),height:Number(item&&item.height||0),pageCount:Math.max(1,Number(item&&item.pageCount||1)),bitsPerSample:String(item&&item.bitsPerSample||''),
    compression:Number(item&&item.compression||0),compressionText:String(item&&item.compressionText||''),samplesPerPixel:Number(item&&item.samplesPerPixel||0)
  })).filter(item=>item.originalPath||item.previewPath)
}
"""
replace(p,marker,helper+marker)
replace(p,"  const source=Array.isArray(record&&record.imageMeta)?record.imageMeta:[]\n  return images.map((src,index)=>{","  const source=Array.isArray(record&&record.imageMeta)?record.imageMeta:[]\n  const tiffFiles=normalizeTiffFiles(record&&record.tiffFiles)\n  return images.map((src,index)=>{")
replace(p,"    const cloudVariant=item.cloudVariant==='compressed'?'compressed':((item.cloudVariant==='direct'||item.cloudVariant==='original')?'direct':'')\n    return {src,favorite:!!item.favorite,note:String(item.note||'').trim(),cloudFileID:String(item.cloudFileID||''),cloudSize:Number(item.cloudSize||0),cloudUploadedAt:Number(item.cloudUploadedAt||0),cloudVariant}","    const cloudVariant=item.cloudVariant==='compressed'?'compressed':((item.cloudVariant==='direct'||item.cloudVariant==='original')?'direct':'')\n    const sourceTiff=tiffFiles.find(x=>x.previewPath===src)||null\n    return {src,favorite:!!item.favorite,note:String(item.note||'').trim(),cloudFileID:String(item.cloudFileID||''),cloudSize:Number(item.cloudSize||0),cloudUploadedAt:Number(item.cloudUploadedAt||0),cloudVariant,sourceType:sourceTiff?'tiff':'image',tiffFile:sourceTiff}")
replace(p,"  const images=Array.isArray(form.images)?form.images:[]\n  const ai=","  const images=Array.isArray(form.images)?form.images:[]\n  const tiffFiles=normalizeTiffFiles(form.tiffFiles)\n  const ai=")
replace(p,"    images, imageMeta:images.map(()=>({favorite:false,note:'',cloudFileID:'',cloudSize:0,cloudUploadedAt:0,cloudVariant:''})), note:","    images, tiffFiles, imageMeta:images.map(()=>({favorite:false,note:'',cloudFileID:'',cloudSize:0,cloudUploadedAt:0,cloudVariant:''})), note:")
replace(p,"updateRecordTime,normalizeImageMeta,updateImageMeta","updateRecordTime,normalizeTiffFiles,normalizeImageMeta,updateImageMeta")

# cloud-sync.js
p='miniprogram/utils/cloud-sync.js'
marker="function sanitizeCell(cell){const x=clone(cell)||{};delete x.images;return x}\n"
helper="function sanitizeTiffFiles(items){return (Array.isArray(items)?items:[]).map(item=>({id:String(item&&item.id||''),name:String(item&&item.name||'TIFF'),size:Number(item&&item.size||0),width:Number(item&&item.width||0),height:Number(item&&item.height||0),pageCount:Number(item&&item.pageCount||1),bitsPerSample:String(item&&item.bitsPerSample||''),compression:Number(item&&item.compression||0),compressionText:String(item&&item.compressionText||''),samplesPerPixel:Number(item&&item.samplesPerPixel||0)}))}\n"
replace(p,marker,helper+marker)
replace(p,"function sanitizeRecord(record){const x=clone(record)||{};x.imageCount=Array.isArray(x.images)?x.images.length:Number(x.imageCount||0);delete x.images;x.imageMeta=sanitizeImageMeta(x.imageMeta);return x}","function sanitizeRecord(record){const x=clone(record)||{};x.imageCount=Array.isArray(x.images)?x.images.length:Number(x.imageCount||0);delete x.images;x.imageMeta=sanitizeImageMeta(x.imageMeta);x.tiffFiles=sanitizeTiffFiles(x.tiffFiles);return x}")

# detail.js
p='miniprogram/pages/detail/detail.js'
replace(p,"    const plating=recordOperations.normalizePlating(r)\n    const hasPlatingDetails=","    const plating=recordOperations.normalizePlating(r)\n    const tiffFiles=storage.normalizeTiffFiles(r.tiffFiles).map(item=>Object.assign({},item,{sizeText:formatBytes(item.size)}))\n    const hasPlatingDetails=")
replace(p,"plating:Object.assign({},plating,{formatText:recordOperations.effectivePlateFormat(plating),wellsText:plating.wells.join('、')}),hasPlatingDetails","plating:Object.assign({},plating,{formatText:recordOperations.effectivePlateFormat(plating),wellsText:plating.wells.join('、')}),hasPlatingDetails,tiffFiles")
replace(p,"      ;(this.data.record.images||[]).forEach(path=>{if(path.indexOf('wxfile://')===0)wx.removeSavedFile({filePath:path})})\n      const cellId=","      ;(this.data.record.images||[]).forEach(path=>{if(path.indexOf('wxfile://')===0)wx.removeSavedFile({filePath:path})})\n      ;(this.data.record.tiffFiles||[]).forEach(item=>{const path=item&&item.originalPath||'';if(path.indexOf('wxfile://')===0)wx.removeSavedFile({filePath:path})})\n      const cellId=")

# detail.wxml
p='miniprogram/pages/detail/detail.wxml'
replace(p,"<view class=\"cloud-badge {{item.cloudUploaded?'on':''}}\">{{item.cloudUploaded?'☁ 已上云':'本地'}}</view></view>","<view class=\"cloud-badge {{item.cloudUploaded?'on':''}}\">{{item.cloudUploaded?'☁ 已上云':'本地'}}</view><view wx:if=\"{{item.sourceType==='tiff'}}\" class=\"tiff-source-badge\">TIFF 预览</view></view>")
marker='  <view class="card section" wx:if="{{record.note}}">'
card="""  <view class="card section" wx:if="{{record.tiffFiles.length}}"><view class="section-title">原始 TIFF</view><view class="small muted tiff-detail-hint">原始文件保留在本机，不会随预览图自动上传云端。手机端预览转换为 8-bit PNG；多页 TIFF 当前展示第 1 页。</view><view wx:for="{{record.tiffFiles}}" wx:key="id" class="tiff-detail-row"><view class="tiff-detail-name">{{item.name}}</view><view class="small muted">{{item.width}}×{{item.height}} · {{item.bitsPerSample}} bit/sample · {{item.pageCount}} 页 · {{item.compressionText}} · {{item.sizeText||'大小未知'}}</view></view></view>
"""
replace(p,marker,card+marker)

# styles
Path('miniprogram/pages/add/add.wxss').write_text(Path('miniprogram/pages/add/add.wxss').read_text()+"\n.tiff-add{background:#F1F5F2;border-color:#B8CEC1}.tiff-plus{font-size:20rpx;font-weight:800;color:#245C45;letter-spacing:1rpx}.tiff-list{margin-top:16rpx;border-radius:18rpx;background:#F6F8F7;padding:16rpx}.tiff-hint{line-height:1.55;margin-bottom:10rpx}.tiff-row{padding:12rpx 0;border-top:1rpx solid #E7ECE9}.tiff-row:first-of-type{border-top:0}.tiff-name{font-size:22rpx;font-weight:700;color:#40584C;word-break:break-all}.tiff-preview-canvas{position:fixed;left:-10000px;top:-10000px;pointer-events:none;opacity:.01}\n")
Path('miniprogram/pages/detail/detail.wxss').write_text(Path('miniprogram/pages/detail/detail.wxss').read_text()+"\n.tiff-source-badge{position:absolute;right:8rpx;bottom:8rpx;background:rgba(80,64,118,.9);color:#fff;border-radius:999rpx;padding:6rpx 10rpx;font-size:17rpx}.tiff-detail-hint{line-height:1.55;margin-top:8rpx}.tiff-detail-row{margin-top:14rpx;background:#F6F8F7;border-radius:16rpx;padding:14rpx}.tiff-detail-name{font-size:22rpx;font-weight:750;color:#40584C;word-break:break-all;margin-bottom:5rpx}\n")

# storage regression test
p='scripts/test-storage-upgrade-compatibility.js'
marker='global.setTimeout=realSetTimeout\n'
test="""// 10) TIFF originals are additive local-only record data; their generated preview remains an ordinary timeline image.
reset()
const tiffCell=storage.createCell({name:'ARPE-19',passage:'30',condition:'常氧'})
const tiffRecord=storage.addObservation(tiffCell.id,{operation:'观察/拍照',images:['wxfile://preview.png'],tiffFiles:[{id:'tiff_1',name:'raw.tif',size:1234,originalPath:'wxfile://raw.tif',previewPath:'wxfile://preview.png',width:512,height:512,pageCount:3,bitsPerSample:'16',compression:5,compressionText:'LZW'}]})
assert.equal(tiffRecord.tiffFiles[0].originalPath,'wxfile://raw.tif')
const tiffMeta=storage.normalizeImageMeta(tiffRecord)
assert.equal(tiffMeta[0].sourceType,'tiff')
assert.equal(tiffMeta[0].tiffFile.pageCount,3)

"""
replace(p,marker,test+marker)

# CI
p='.github/workflows/mini-program-ci.yml'
text=Path(p).read_text()
needle='      - "scripts/test-storage-upgrade-compatibility.js"\n'
if text.count(needle)!=2: raise SystemExit('CI storage path count changed')
text=text.replace(needle,needle+'      - "scripts/test-tiff-support.js"\n')
needle='      - name: Test storage upgrade compatibility\n        run: node scripts/test-storage-upgrade-compatibility.js\n'
if needle not in text: raise SystemExit('CI storage step missing')
text=text.replace(needle,needle+'\n      - name: Test TIFF import and preview decoder\n        run: node scripts/test-tiff-support.js\n',1)
text=text.replace('          node --check cloudfunctions/syncDiary/index.js\n','          node --check miniprogram/vendor/utif/UTIF.js\n          node --check cloudfunctions/syncDiary/index.js\n',1)
Path(p).write_text(text)

# changelog
p='CHANGELOG.md'
text=Path(p).read_text()
entry="""# Changelog

## 1.3.2-beta - 2026-09-01 · TIFF Original + Mobile Preview

- 新增显微 TIFF 导入：保留原始 `.tif/.tiff` 本机文件，同时使用 MIT 许可的 UTIF.js 3.1.0 在小程序端生成 PNG 浏览预览。
- TIFF 预览最长边限制为 1600 px，并设置 80 MB 文件 / 2500 万像素解码保护；原始 TIFF 不压缩、不替换。
- 多页 TIFF 当前明确只预览第 1 页，并保留页数、位深、尺寸、压缩方式等元数据；预览图是 8-bit 显示用途，不声明等价于科研原始数据。
- TIFF 预览继续进入既有时间线、分享、Help 与手动图片上云链路；原始 TIFF 不会自动上云，云同步也不会写入本机 `wxfile://` 原始路径。
- 删除含 TIFF 的记录时同时清理其本机原始文件；旧记录、storage key 与 JSON backup schema 保持兼容。

"""
if not text.startswith('# Changelog\n'): raise SystemExit('changelog header changed')
Path(p).write_text(entry+text[len('# Changelog\n\n'):])
