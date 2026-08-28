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
    SHARED_ACTION_CANCELLED:'你取消了这次云端操作，本机记录没有因此上传。',
    CLOUD_RUNTIME_UNAVAILABLE:'当前云开发连接不可用，请检查网络或云函数部署后重试。',
    CONTENT_SECURITY_REJECTED:'文字未通过内容安全检查，请修改后再试。',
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
      const originalUploadSharePoster=definition.uploadSharePoster

      definition.ensureHelpCase=async function(posterFileID=''){
        if(this.data.mode!=='help'||!this.data.cell||!sharedCloud.cloudReady())return
        this.setData({helpCaseStatus:this.data.helpCaseId?'正在更新同一条问题…':'正在建立可回复的问题…'})
        try{
          if(this.data.helpCaseId){
            await sharedCloud.updateHelpCase(Object.assign({helpCaseId:this.data.helpCaseId},this.helpPayload(posterFileID)))
            this.setData({helpCaseStatus:'问题已更新 · 对方点击原分享也会看到最新内容'})
            return
          }
          const result=await sharedCloud.publishHelpCase(this.helpPayload(posterFileID))
          this.setData({helpCaseId:result.helpCaseId||'',helpShareToken:result.shareToken||'',helpCaseStatus:'已建立可回复的问题 · 对方点击后可以直接给建议'})
        }catch(err){
          console.warn('Help case create/update failed:',err)
          this.setData({helpCaseStatus:`求助反馈暂未建立：${friendlyError(err)}`})
        }
      }

      definition.uploadSharePoster=function(filePath){
        if(this.data.mode!=='help')return originalUploadSharePoster.call(this,filePath)
        if(!filePath){this.setData({cloudStatus:'分享图片生成失败，请重试'});return}
        if(!this.data.helpCaseId){
          this.setData({shareCloudFileID:'',cloudStatus:'图片分享已就绪；先准备可回复求助'})
          return
        }
        if(!sharedCloud.cloudReady()){
          this.setData({cloudStatus:'图片已更新；当前无法连接云端，原求助仍可继续使用'})
          return
        }
        uploadPoster(this,filePath).then(async fileID=>{
          this.setData({shareCloudFileID:fileID||'',cloudStatus:fileID?'求助卡已更新':'图片已更新'})
          await this.ensureHelpCase(fileID||'')
        }).catch(err=>{
          console.warn('Help poster refresh skipped:',err)
          this.setData({cloudStatus:'图片已更新；云端求助卡暂未刷新'})
        })
      }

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

      definition.publishToLab=async function(){
        if(this.data.mode!=='help')return
        if(!sharedCloud.cloudReady()){wx.showToast({title:'当前无法连接课题组',icon:'none'});return}
        if(!this.data.helpCaseId){wx.showToast({title:'请先准备可回复求助',icon:'none'});return}
        wx.showLoading({title:'正在读取课题组',mask:true})
        try{
          const labs=await sharedCloud.myLabs()||[]
          wx.hideLoading()
          if(!labs.length){
            wx.showModal({title:'还没有课题组',content:'先创建或加入课题组，再把这条真实问题沉淀到组内。',confirmText:'去课题组',success:r=>{if(r.confirm)wx.navigateTo({url:'/pages/labs/labs'})}})
            return
          }
          const assign=async lab=>{
            wx.showLoading({title:'正在发布',mask:true})
            try{
              await sharedCloud.assignHelpCaseToLab({helpCaseId:this.data.helpCaseId,labId:lab.labId})
              this.setData({labPublishStatus:`已发布到「${lab.name}」`})
              wx.showToast({title:'已发布到课题组',icon:'success'})
            }catch(err){wx.showModal({title:'发布失败',content:friendlyError(err),showCancel:false})}
            finally{wx.hideLoading()}
          }
          if(labs.length===1){await assign(labs[0]);return}
          wx.showActionSheet({itemList:labs.slice(0,6).map(x=>x.name),success:r=>{const lab=labs[r.tapIndex];if(lab)assign(lab)}})
        }catch(err){wx.hideLoading();wx.showModal({title:'课题组加载失败',content:friendlyError(err),showCancel:false})}
      }
    }
    return nativePage(definition)
  }
  wrappedPage.__cellDiaryHelpShareGuard=true
  globalThis.Page=wrappedPage
}

module.exports={install}
