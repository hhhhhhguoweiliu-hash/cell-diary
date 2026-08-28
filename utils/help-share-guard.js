const sharedCloud=require('./shared-cloud')

let installed=false

function uploadPoster(page,filePath){
  if(!filePath||!wx.cloud)return Promise.resolve('')
  const cloudPath=`cell-diary-shares/${page.data.cellId}/${Date.now()}_help.png`
  return new Promise((resolve,reject)=>{
    wx.cloud.uploadFile({cloudPath,filePath,success:res=>resolve(res&&res.fileID||''),fail:reject})
  })
}

function friendlyError(err){
  const code=String(err&&err.message||'HELP_SHARE_PREPARE_FAILED')
  const map={
    SHARED_ACTION_CANCELLED:'你取消了这次云端求助，本机记录没有因此上传。',
    CLOUD_RUNTIME_UNAVAILABLE:'当前云开发连接不可用，请检查网络或云函数部署后重试。',
    CONTENT_SECURITY_REJECTED:'求助文字未通过内容安全检查，请修改后再试。',
    CONTENT_SECURITY_UNAVAILABLE:'内容安全服务暂时不可用，请稍后重试。',
    HELP_POSTER_UPLOAD_FAILED:'求助图片上传失败，请检查网络后重试。',
    HELP_CASE_NOT_READY:'求助没有成功建立，请稍后重试。'
  }
  return map[code]||code
}

function install(){
  if(installed)return
  installed=true
  const nativePage=Page
  const wrappedPage=function(definition){
    const isSharePage=definition&&typeof definition.helpPayload==='function'&&typeof definition.buildSharePath==='function'&&typeof definition.shareTitle==='function'
    if(isSharePage){
      definition.prepareHelpShare=async function(){
        if(this.data.shared||this.data.mode!=='help'||this.data.helpCaseId||this.data.helpPreparing)return
        if(!this.data.tempFile){wx.showToast({title:'求助卡还在生成',icon:'none'});return}
        this.setData({helpPreparing:true,helpCaseStatus:'正在准备可回复求助…'})
        try{
          await sharedCloud.requestHelpShareNotice()
          let posterFileID=''
          try{
            posterFileID=await uploadPoster(this,this.data.tempFile)
            if(posterFileID)this.setData({shareCloudFileID:posterFileID,cloudStatus:'本次求助图片已上传'})
          }catch(uploadErr){
            console.warn('Help poster upload failed:',uploadErr)
            this.setData({shareCloudFileID:'',cloudStatus:'图片上传失败，未创建可回复求助'})
            throw new Error('HELP_POSTER_UPLOAD_FAILED')
          }
          const result=await sharedCloud.publishHelpCase(this.helpPayload(posterFileID))
          const helpCaseId=result&&result.helpCaseId||''
          const helpShareToken=result&&result.shareToken||''
          if(!helpCaseId)throw new Error('HELP_CASE_NOT_READY')
          this.setData({helpCaseId,helpShareToken,helpCaseStatus:'可回复求助已准备好 · 现在可以发到微信',cloudStatus:'可点击求助卡已准备好'})
          wx.showToast({title:'可以发到微信了',icon:'success'})
        }catch(err){
          const message=friendlyError(err)
          if(String(err&&err.message)==='SHARED_ACTION_CANCELLED')this.setData({helpCaseStatus:message})
          else{
            this.setData({helpCaseStatus:'可回复求助准备失败，请重试。'})
            wx.showModal({title:'准备失败',content:message,showCancel:false})
          }
        }finally{this.setData({helpPreparing:false})}
      }
    }
    return nativePage(definition)
  }
  wrappedPage.__cellDiaryHelpShareGuard=true
  globalThis.Page=wrappedPage
}

module.exports={install}
