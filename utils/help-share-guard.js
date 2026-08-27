const cloudSync=require('./cloud-sync')

let installed=false

function uploadPoster(page,filePath){
  if(!filePath||!wx.cloud)return Promise.resolve('')
  const cloudPath=`cell-diary-shares/${page.data.cellId}/${Date.now()}_help.png`
  return new Promise((resolve,reject)=>{
    wx.cloud.uploadFile({
      cloudPath,
      filePath,
      success:res=>resolve(res&&res.fileID||''),
      fail:reject
    })
  })
}

function install(){
  if(installed)return
  installed=true
  const nativePage=Page
  const wrappedPage=function(definition){
    const isSharePage=definition&&typeof definition.ensureHelpCase==='function'&&typeof definition.buildSharePath==='function'&&typeof definition.shareTitle==='function'
    if(isSharePage){
      definition.prepareHelpShare=async function(){
        if(this.data.shared||this.data.mode!=='help'||this.data.helpCaseId||this.data.helpPreparing)return
        if(!this.data.tempFile){wx.showToast({title:'求助卡还在生成',icon:'none'});return}
        this.setData({helpPreparing:true,helpCaseStatus:'正在准备可回复求助…'})
        try{
          await cloudSync.requestConsent()
          let posterFileID=''
          try{
            posterFileID=await uploadPoster(this,this.data.tempFile)
            if(posterFileID)this.setData({shareCloudFileID:posterFileID,cloudStatus:'本次求助图片已上传'})
          }catch(uploadErr){
            console.warn('Help poster upload failed:',uploadErr)
            this.setData({shareCloudFileID:'',cloudStatus:'图片上传失败，未创建可回复求助'})
            throw new Error('HELP_POSTER_UPLOAD_FAILED')
          }
          await this.ensureHelpCase(posterFileID)
          if(!this.data.helpCaseId)throw new Error('HELP_CASE_NOT_READY')
          this.setData({helpCaseStatus:'可回复求助已准备好 · 现在可以发到微信',cloudStatus:'可点击求助卡已准备好'})
          wx.showToast({title:'可以发到微信了',icon:'success'})
        }catch(err){
          const message=String(err&&err.message||'HELP_SHARE_PREPARE_FAILED')
          if(message==='CLOUD_CONSENT_REQUIRED'){
            this.setData({helpCaseStatus:'你选择了仅本地使用，本次求助没有上传。'})
          }else{
            this.setData({helpCaseStatus:'可回复求助准备失败，请重试。'})
            wx.showModal({title:'准备失败',content:message,showCancel:false})
          }
        }finally{
          this.setData({helpPreparing:false})
        }
      }
    }
    return nativePage(definition)
  }
  wrappedPage.__cellDiaryHelpShareGuard=true
  globalThis.Page=wrappedPage
}

module.exports={install}
