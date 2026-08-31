const sharedCloud=require('./shared-cloud')

let installed=false

function rawError(err){return String(err&&(err.errMsg||err.message||err.code||err.errCode)||'HELP_SHARE_PREPARE_FAILED')}
function uploadPoster(page,filePath){
  if(!filePath||!wx.cloud)return Promise.resolve('')
  const cloudPath=`cell-diary-shares/${page.data.cellId}/${Date.now()}_help.png`
  return new Promise((resolve,reject)=>{
    wx.cloud.uploadFile({cloudPath,filePath,success:res=>resolve(res&&res.fileID||''),fail:err=>reject(new Error(`HELP_POSTER_UPLOAD_FAILED:${rawError(err)}`))})
  })
}
function deletePoster(fileID){
  if(!fileID||!wx.cloud||typeof wx.cloud.deleteFile!=='function')return Promise.resolve()
  return new Promise(resolve=>wx.cloud.deleteFile({fileList:[fileID],success:()=>resolve(),fail:()=>resolve()}))
}

function friendlyError(err){
  const code=rawError(err)
  if(code==='SHARED_ACTION_CANCELLED')return '你取消了这次云端操作，本机记录没有因此上传。'
  if(code==='CLOUD_RUNTIME_UNAVAILABLE')return '当前云开发连接不可用，请检查网络或云函数部署后重试。'
  if(code==='CONTENT_SECURITY_REJECTED')return '文字未通过内容安全检查，请修改后再试。'
  if(code==='CONTENT_SECURITY_UNAVAILABLE')return '文字内容安全服务暂时不可用，请稍后重试。'
  if(code==='MEDIA_SECURITY_REJECTED')return '这张求助图片未通过微信内容安全检查，当前不会发布。'
  if(code==='MEDIA_SECURITY_UNAVAILABLE')return '图片内容安全服务暂时不可用，当前不会发布，请稍后重试。'
  if(code==='HELP_CASE_NOT_READY')return '求助没有成功建立，请稍后重试。'
  if(code.startsWith('PRIVACY_AUTH_FAILED:'))return `微信隐私授权失败：${code.slice('PRIVACY_AUTH_FAILED:'.length)}。请确认小程序后台已经配置并发布《用户隐私保护指引》。`
  if(code.startsWith('HELP_POSTER_UPLOAD_FAILED:'))return `求助图片上传失败：${code.slice('HELP_POSTER_UPLOAD_FAILED:'.length)}`
  if(code.startsWith('CONTENT_CHECK_CALL_FAILED:'))return `文字内容安全云函数调用失败：${code.slice('CONTENT_CHECK_CALL_FAILED:'.length)}。请确认 contentCheck 已部署。`
  if(code.startsWith('MEDIA_CHECK_CALL_FAILED:'))return `图片内容安全云函数调用失败：${code.slice('MEDIA_CHECK_CALL_FAILED:'.length)}。请确认 contentCheck 已重新部署并具有图片安全 API 权限。`
  if(code.startsWith('SYNC_DIARY_CALL_FAILED:'))return `求助云函数调用失败：${code.slice('SYNC_DIARY_CALL_FAILED:'.length)}。请确认 syncDiary 已部署。`
  return code
}

function install(){
  if(installed)return
  installed=true
  const nativePage=Page
  const wrappedPage=function(definition){
    const isSharePage=definition&&typeof definition.helpPayload==='function'&&typeof definition.buildSharePath==='function'&&typeof definition.shareTitle==='function'
    if(isSharePage){
      const originalUploadSharePoster=definition.uploadSharePoster

      definition.ensureHelpCase=async function(posterFileID='',mediaChecked=false){
        if(this.data.mode!=='help'||!this.data.cell||!sharedCloud.cloudReady())return
        this.setData({helpCaseStatus:this.data.helpCaseId?'正在更新同一条问题…':'正在建立可回复的问题…'})
        try{
          if(posterFileID&&!mediaChecked)await sharedCloud.checkMedia(posterFileID,2)
          if(this.data.helpCaseId){
            await sharedCloud.updateHelpCase(Object.assign({helpCaseId:this.data.helpCaseId},this.helpPayload(posterFileID)))
            this.setData({helpCaseStatus:'问题已更新 · 对方点击原分享也会看到最新内容'})
            return
          }
          const result=await sharedCloud.publishHelpCase(this.helpPayload(posterFileID))
          this.setData({helpCaseId:result.helpCaseId||'',helpShareToken:result.shareToken||'',helpCaseStatus:'已建立可回复的问题 · 对方点击后可以直接给建议'})
        }catch(err){
          console.warn('Help case create/update failed:',err)
          if(posterFileID)await deletePoster(posterFileID)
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
          try{
            await sharedCloud.checkMedia(fileID,2)
            this.setData({shareCloudFileID:fileID||'',cloudStatus:fileID?'求助卡已通过图片安全检查并更新':'图片已更新'})
            await this.ensureHelpCase(fileID||'',true)
          }catch(err){
            await deletePoster(fileID)
            console.warn('Help poster refresh rejected:',err)
            this.setData({cloudStatus:`图片未更新：${friendlyError(err)}`})
          }
        }).catch(err=>{
          console.warn('Help poster refresh skipped:',err)
          this.setData({cloudStatus:'图片已更新；云端求助卡暂未刷新'})
        })
      }

      definition.prepareHelpShare=async function(){
        if(this.data.shared||this.data.mode!=='help'||this.data.helpCaseId||this.data.helpPreparing)return
        if(!this.data.tempFile){wx.showToast({title:'求助卡还在生成',icon:'none'});return}
        this.setData({helpPreparing:true,helpCaseStatus:'正在准备可回复求助…'})
        let posterFileID=''
        try{
          await sharedCloud.requestHelpShareNotice()
          posterFileID=await uploadPoster(this,this.data.tempFile)
          if(!posterFileID)throw new Error('HELP_POSTER_UPLOAD_FAILED:EMPTY_FILE_ID')
          this.setData({shareCloudFileID:posterFileID,cloudStatus:'图片已上传 · 正在进行内容安全检查'})
          await sharedCloud.checkMedia(posterFileID,2)
          this.setData({cloudStatus:'图片安全检查通过 · 正在建立可回复求助'})
          const result=await sharedCloud.publishHelpCase(this.helpPayload(posterFileID))
          const helpCaseId=result&&result.helpCaseId||''
          const helpShareToken=result&&result.shareToken||''
          if(!helpCaseId)throw new Error('HELP_CASE_NOT_READY')
          this.setData({helpCaseId,helpShareToken,helpCaseStatus:'可回复求助已准备好 · 现在可以发到微信',cloudStatus:'可点击求助卡已准备好'})
          wx.showToast({title:'可以发到微信了',icon:'success'})
        }catch(err){
          if(posterFileID)await deletePoster(posterFileID)
          const message=friendlyError(err)
          if(rawError(err)==='SHARED_ACTION_CANCELLED')this.setData({helpCaseStatus:message})
          else{
            this.setData({shareCloudFileID:'',helpCaseStatus:`准备失败：${message}`})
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
            wx.showModal({title:'还没有课题组',content:'先创建或加入课题组，再把这条真实问题沉淀到组内。',confirmText:'去课题组',success:r=>{if(r.confirm)wx.switchTab({url:'/pages/labs/labs'})}})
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

module.exports={install,friendlyError}
