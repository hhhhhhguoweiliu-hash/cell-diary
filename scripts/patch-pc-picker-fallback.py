from pathlib import Path

p=Path('miniprogram/pages/add/add.js')
text=p.read_text()
old="""  chooseDesktopImageFiles(){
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
new="""  chooseDesktopImageFiles(){
    const remain=4-this.data.form.images.length
    if(remain<=0)return
    if(typeof wx.chooseExternalFile==='function'){
      wx.chooseExternalFile({
        count:remain,
        type:'all',
        success:res=>this.handlePickedImageFiles(res),
        fail:err=>{
          const msg=String(err&&err.errMsg||'')
          if(msg.toLowerCase().includes('cancel'))return
          this.chooseDesktopMediaFallback(remain)
        }
      })
      return
    }
    this.chooseDesktopMediaFallback(remain)
  },
  chooseDesktopMediaFallback(remain){
    if(typeof wx.chooseMedia!=='function'){
      wx.showModal({title:'无法打开电脑文件夹',content:'当前电脑微信暂不提供可用的本地图片选择接口。',showCancel:false});return
    }
    wx.chooseMedia({
      count:remain,
      mediaType:['image'],
      sourceType:['album'],
      sizeType:['original','compressed'],
      success:async res=>{
        const current=[...this.data.form.images]
        for(const file of (res.tempFiles||[])){
          try{current.push(await this.saveFile(file.tempFilePath))}catch(err){current.push(file.tempFilePath)}
        }
        this.setData({'form.images':current.slice(0,4)})
      },
      fail:err=>{
        const msg=String(err&&err.errMsg||'')
        if(msg.toLowerCase().includes('cancel'))return
        wx.showModal({title:'无法打开电脑文件夹',content:`电脑本地图片选择失败：${msg||'未知错误'}`,showCancel:false})
      }
    })
  },
"""
if old not in text: raise SystemExit('desktop picker block not found')
text=text.replace(old,new,1)
p.write_text(text)

t=Path('scripts/test-unified-image-import.js')
s=t.read_text()
s=s.replace("for(const token of ['isDesktopClient()','chooseDesktopImageFiles()','chooseCameraAlbum()','handlePickedImageFiles(res)','wx.chooseExternalFile','wx.chooseMedia']){", "for(const token of ['isDesktopClient()','chooseDesktopImageFiles()','chooseDesktopMediaFallback(remain)','chooseCameraAlbum()','handlePickedImageFiles(res)','wx.chooseExternalFile','wx.chooseMedia']){")
s += "\nif(js.includes('不会要求你先把图片发送到微信聊天'))throw new Error('unwanted chat-transfer copy must not return')\n"
t.write_text(s)
