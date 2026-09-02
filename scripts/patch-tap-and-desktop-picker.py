from pathlib import Path

p=Path('miniprogram/pages/add/add.js')
text=p.read_text()
old="""  async onReminderToggle(e){
    const enabled=!!e.detail.value
    if(!enabled){this.setData({'form.reminderEnabled':false,reminderTouched:true});return}
    if(!this.data.form.nextActionType||!this.data.form.nextActionDate){
      this.setData({'form.reminderEnabled':false});wx.showToast({title:'请先选择下一步和日期',icon:'none'});return
    }
    this.setData({reminderBusy:true})
    try{
      const granted=await reminders.requestSubscription()
      if(!granted.accepted){
        this.setData({'form.reminderEnabled':false,reminderTouched:true})
        wx.showToast({title:granted.reason==='not_configured'?'提醒模板尚未配置':'未获得微信提醒授权',icon:'none'});return
      }
      this.setData({'form.reminderEnabled':true,'form.reminderTemplateId':granted.templateId,'form.reminderConfigVersion':granted.configVersion||1,reminderTouched:true})
      wx.showToast({title:'已开启微信提醒',icon:'success'})
    }catch(err){
      this.setData({'form.reminderEnabled':false,reminderTouched:true})
      wx.showModal({title:'暂时无法开启提醒',content:reminders.friendlyError(err),showCancel:false})
    }finally{this.setData({reminderBusy:false})}
  },
"""
new="""  enableReminderByTap(){
    if(this.data.reminderBusy||this.data.form.reminderEnabled)return
    if(!this.data.form.nextActionType||!this.data.form.nextActionDate){wx.showToast({title:'请先选择下一步和日期',icon:'none'});return}
    this.setData({reminderBusy:true})
    reminders.requestSubscription().then(granted=>{
      if(!granted.accepted){
        this.setData({'form.reminderEnabled':false,reminderTouched:true})
        wx.showToast({title:'未获得微信提醒授权',icon:'none'});return
      }
      this.setData({'form.reminderEnabled':true,'form.reminderTemplateId':granted.templateId,'form.reminderConfigVersion':granted.configVersion||1,reminderTouched:true})
      wx.showToast({title:'已开启微信提醒',icon:'success'})
    }).catch(err=>{
      this.setData({'form.reminderEnabled':false,reminderTouched:true})
      wx.showModal({title:'暂时无法开启提醒',content:reminders.friendlyError(err),showCancel:false})
    }).finally(()=>this.setData({reminderBusy:false}))
  },
  disableReminderByTap(){this.setData({'form.reminderEnabled':false,reminderTouched:true});wx.showToast({title:'已关闭微信提醒',icon:'none'})},
"""
if old not in text: raise SystemExit('reminder handler anchor missing')
text=text.replace(old,new,1)
old="""  chooseImage(){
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
"""
new="""  chooseImage(){
    const remain=4-this.data.form.images.length
    if(remain<=0)return
    if(this.isDesktopClient()){this.chooseDesktopImageFiles();return}
    this.chooseCameraAlbum()
  },
"""
if old not in text: raise SystemExit('chooseImage anchor missing')
text=text.replace(old,new,1)
text=text.replace("sourceType:['album','camera']","sourceType:['album']",1)
old="""  chooseImageFiles(){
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
"""
new="""  chooseDesktopImageFiles(){
    const remain=4-this.data.form.images.length
    if(remain<=0)return
    if(typeof wx.chooseExternalFile!=='function'){
      wx.showModal({title:'当前电脑微信版本暂不支持',content:'请升级电脑微信后重试。显微日记不会要求你先把图片发送到微信聊天。',showCancel:false});return
    }
    wx.chooseExternalFile({
      count:remain,
      type:'all',
      success:res=>this.handlePickedImageFiles(res),
      fail:err=>{
        const msg=String(err&&err.errMsg||'')
        if(msg.toLowerCase().includes('cancel'))return
        wx.showModal({title:'无法打开电脑文件夹',content:`电脑本地文件选择失败：${msg||'未知错误'}。\\n\\n请确认电脑微信已更新到最新版。`,showCancel:false})
      }
    })
  },
"""
if old not in text: raise SystemExit('chooseImageFiles anchor missing')
text=text.replace(old,new,1)
text=text.replace("const selected=(res.tempFiles||[]).filter(file=>/\\.(jpe?g|png|tiff?)$/i.test(String(file.name||file.path||file.tempFilePath||'')))","const selected=(res.tempFiles||[]).filter(file=>/\\.(jpe?g|png|gif|webp|bmp|svg|ico|tiff?)$/i.test(String(file.name||file.path||file.tempFilePath||'')))",1)
text=text.replace("请选择 JPG、JPEG、PNG、TIF 或 TIFF 文件。","请选择常见图片文件（JPG/JPEG/PNG/GIF/WEBP/BMP/SVG/ICO/TIF/TIFF）。",1)
p.write_text(text)

w=Path('miniprogram/pages/add/add.wxml')
wtext=w.read_text()
wtext=wtext.replace('最多 4 张 · 手机可拍照/选相册；电脑可直接从文件夹选择 JPG、PNG 或 TIFF。TIFF 会保留原文件，并自动生成 PNG 预览用于时间线、分享和求助。','最多 4 张 · 手机直接从系统相册选择；电脑直接从本地文件夹选择常见图片格式。TIFF 会保留原文件，并自动生成 PNG 预览用于时间线、分享和求助。')
old='<view class="switch-row"><view><view>微信到点提醒</view><view class="small muted">可选 · 只有你主动开启并同意订阅后，才会创建云端提醒。</view></view><switch color="#245C45" checked="{{form.reminderEnabled}}" disabled="{{reminderBusy}}" bindchange="onReminderToggle" /></view>'
new='<view class="switch-row"><view><view>微信到点提醒</view><view class="small muted">可选 · 只有你主动点击开启并同意订阅后，才会创建云端提醒。</view></view><button wx:if="{{!form.reminderEnabled}}" class="reuse-btn" loading="{{reminderBusy}}" disabled="{{reminderBusy}}" bindtap="enableReminderByTap">开启提醒</button><button wx:else class="reuse-btn" bindtap="disableReminderByTap">关闭提醒</button></view>'
if old not in wtext: raise SystemExit('reminder wxml anchor missing')
wtext=wtext.replace(old,new,1)
w.write_text(wtext)
