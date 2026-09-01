from pathlib import Path

# --- add page JS ---
p=Path('miniprogram/pages/add/add.js')
text=p.read_text()
text=text.replace("const tiff=require('../../utils/tiff')\n", "const tiff=require('../../utils/tiff')\nconst reminders=require('../../utils/reminders')\n",1)
text=text.replace("today:'',tiffBusy:false,tiffCanvasWidth:1,tiffCanvasHeight:1,", "today:'',tiffBusy:false,tiffCanvasWidth:1,tiffCanvasHeight:1,reminderBusy:false,reminderTouched:false,",1)
text=text.replace("nextActionType:'',nextActionDate:''}", "nextActionType:'',nextActionDate:'',reminderEnabled:false,reminderTime:'09:00',reminderTemplateId:'',reminderConfigVersion:0}",1)
anchor="  clearReminder(){this.setData({'form.nextActionType':'','form.nextActionDate':''});wx.showToast({title:'已取消下一次提醒',icon:'none'})},\n"
insert="""  clearReminder(){this.setData({'form.nextActionType':'','form.nextActionDate':'','form.reminderEnabled':false,reminderTouched:true});wx.showToast({title:'已取消下一次提醒',icon:'none'})},
  onReminderTimeChange(e){this.setData({'form.reminderTime':e.detail.value||'09:00',reminderTouched:true})},
  async onReminderToggle(e){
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
if anchor not in text: raise SystemExit('clearReminder anchor missing')
text=text.replace(anchor,insert,1)
old="      storage.addObservation(this.data.cellId,form)\n      wx.showToast({title:'记录已保存',icon:'success'})\n      setTimeout(()=>this.finishAfterSave(form),320)"
new="""      const record=storage.addObservation(this.data.cellId,form)
      if(this.data.reminderTouched){
        const task=form.reminderEnabled
          ? reminders.upsert({cell:this.data.cell,record,actionType:form.nextActionType,date:form.nextActionDate,time:form.reminderTime,templateId:form.reminderTemplateId,configVersion:form.reminderConfigVersion})
          : reminders.cancelByCell(this.data.cellId)
        task.catch(err=>console.warn('Reminder sync failed:',err&&err.message))
      }
      wx.showToast({title:'记录已保存',icon:'success'})
      setTimeout(()=>this.finishAfterSave(form),320)"""
if old not in text: raise SystemExit('save anchor missing')
text=text.replace(old,new,1)
p.write_text(text)

# --- add page WXML ---
w=Path('miniprogram/pages/add/add.wxml')
wtext=w.read_text()
anchor='<view wx:if="{{form.nextActionType || form.nextActionDate}}" class="reminder-preview">下一步：{{form.nextActionType||\'未选事项\'}} · {{form.nextActionDate||\'未选日期\'}}</view></view>'
replacement='''<view wx:if="{{form.nextActionType || form.nextActionDate}}" class="reminder-preview">下一步：{{form.nextActionType||'未选事项'}} · {{form.nextActionDate||'未选日期'}}</view><view class="switch-row"><view><view>微信到点提醒</view><view class="small muted">可选 · 只有你主动开启并同意订阅后，才会创建云端提醒。</view></view><switch color="#245C45" checked="{{form.reminderEnabled}}" disabled="{{reminderBusy}}" bindchange="onReminderToggle" /></view><view wx:if="{{form.reminderEnabled}}" class="field"><view class="label">提醒时间</view><picker mode="time" value="{{form.reminderTime}}" bindchange="onReminderTimeChange"><view class="picker-value">{{form.reminderTime||'09:00'}}</view></picker><view class="small muted">到达该时间后，微信会发送一次你主动订阅的服务提醒。</view></view></view>'''
if anchor not in wtext: raise SystemExit('wxml next action anchor missing')
wtext=wtext.replace(anchor,replacement,1)
w.write_text(wtext)

# --- reminder client util ---
Path('miniprogram/utils/reminders.js').write_text(r'''function call(data){
  return new Promise((resolve,reject)=>{
    if(!wx.cloud||typeof wx.cloud.callFunction!=='function'){reject(new Error('CLOUD_UNAVAILABLE'));return}
    wx.cloud.callFunction({name:'reminderService',data,success:r=>resolve(r.result||{}),fail:reject})
  })
}
function combineLocal(date,time){
  const dm=String(date||'').match(/^(\d{4})-(\d{2})-(\d{2})$/),tm=String(time||'').match(/^(\d{2}):(\d{2})$/)
  if(!dm||!tm)return NaN
  return new Date(Number(dm[1]),Number(dm[2])-1,Number(dm[3]),Number(tm[1]),Number(tm[2]),0,0).getTime()
}
async function getConfig(){return call({action:'getConfig'})}
async function requestSubscription(){
  const cfg=await getConfig()
  const templateId=String(cfg.templateId||'')
  if(!templateId)return {accepted:false,reason:'not_configured',templateId:'',configVersion:Number(cfg.configVersion||1)}
  if(typeof wx.requestSubscribeMessage!=='function')throw new Error('SUBSCRIBE_API_UNAVAILABLE')
  const res=await new Promise((resolve,reject)=>wx.requestSubscribeMessage({tmplIds:[templateId],success:resolve,fail:reject}))
  return {accepted:res&&res[templateId]==='accept',reason:res&&res[templateId]||'unknown',templateId,configVersion:Number(cfg.configVersion||1)}
}
async function upsert(input){
  const scheduledAt=combineLocal(input.date,input.time)
  if(!Number.isFinite(scheduledAt)||scheduledAt<=Date.now())throw new Error('REMINDER_TIME_INVALID')
  const result=await call({action:'upsert',cellId:input.cell&&input.cell.id,cellName:input.cell&&(input.cell.alias||input.cell.name),recordId:input.record&&input.record.id,actionType:input.actionType,scheduledAt,templateId:input.templateId,configVersion:Number(input.configVersion||1)})
  if(!result.ok)throw new Error(result.error||'REMINDER_UPSERT_FAILED')
  return result
}
async function cancelByCell(cellId){const result=await call({action:'cancelByCell',cellId});if(result&&result.ok===false)throw new Error(result.error||'REMINDER_CANCEL_FAILED');return result}
async function getByCell(cellId){return call({action:'getByCell',cellId})}
function friendlyError(err){
  const msg=String(err&&err.message||err&&err.errMsg||'')
  if(msg.includes('REMINDER_TIME_INVALID'))return '提醒时间需要晚于现在。'
  if(msg.includes('SUBSCRIBE_API_UNAVAILABLE'))return '当前微信版本暂不支持订阅提醒，请升级微信后重试。'
  if(msg.includes('CLOUD_UNAVAILABLE'))return '当前云服务不可用，实验记录仍会正常保存在本机。'
  return msg||'微信提醒暂时不可用；实验记录仍会正常保存。'
}
module.exports={combineLocal,getConfig,requestSubscription,upsert,cancelByCell,getByCell,friendlyError}
''')

# --- cloud function ---
cf=Path('cloudfunctions/reminderService');cf.mkdir(parents=True,exist_ok=True)
(cf/'package.json').write_text('''{\n  "name":"reminderService",\n  "version":"1.0.0",\n  "main":"index.js",\n  "dependencies":{"wx-server-sdk":"3.0.1"}\n}\n''')
(cf/'config.json').write_text('''{\n  "permissions":{"openapi":["subscribeMessage.send"]},\n  "triggers":[{"name":"reminder-every-5-min","type":"timer","config":"0 */5 * * * * *"}]\n}\n''')
(cf/'index.js').write_text(r'''const cloud=require('wx-server-sdk')
cloud.init({env:cloud.DYNAMIC_CURRENT_ENV})
const db=cloud.database(),_=db.command,COLLECTION='cell_diary_reminders_v1'
const VERSION=1
function cfg(){return {templateId:String(process.env.REMINDER_TEMPLATE_ID||''),configVersion:VERSION,fieldAction:String(process.env.REMINDER_FIELD_ACTION||'thing1'),fieldTime:String(process.env.REMINDER_FIELD_TIME||'time2'),fieldCell:String(process.env.REMINDER_FIELD_CELL||'thing3')}}
function clean(v,n){return String(v||'').trim().slice(0,n)}
function fmt(ts){const d=new Date(Number(ts));const p=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`}
async function ensure(){try{await db.createCollection(COLLECTION)}catch(e){}}
async function sendDue(){
  const c=cfg();if(!c.templateId)return {ok:false,error:'REMINDER_TEMPLATE_NOT_CONFIGURED'}
  await ensure();const now=Date.now();const due=(await db.collection(COLLECTION).where({status:'pending',scheduledAt:_.lte(now)}).limit(50).get()).data||[]
  let sent=0,failed=0
  for(const r of due){
    try{
      const claimed=await db.collection(COLLECTION).doc(r._id).update({data:{status:'sending',updatedAt:Date.now()}})
      if(!claimed||!claimed.stats||!claimed.stats.updated)continue
      const data={};data[c.fieldAction]={value:clean(r.actionType,20)||'查看细胞'};data[c.fieldTime]={value:fmt(r.scheduledAt)};data[c.fieldCell]={value:clean(r.cellName,20)||'显微日记'}
      await cloud.openapi.subscribeMessage.send({touser:r.owner,page:`pages/cell/cell?id=${encodeURIComponent(r.cellId)}`,templateId:c.templateId,data,miniprogramState:'formal',lang:'zh_CN'})
      await db.collection(COLLECTION).doc(r._id).update({data:{status:'sent',sentAt:Date.now(),updatedAt:Date.now(),lastError:''}});sent++
    }catch(e){
      failed++;const attempts=Number(r.attempts||0)+1
      await db.collection(COLLECTION).doc(r._id).update({data:{status:attempts>=3?'failed':'pending',attempts,lastError:clean(e&&e.message||e,300),updatedAt:Date.now(),scheduledAt:attempts>=3?r.scheduledAt:Date.now()+15*60*1000}}).catch(()=>{})
    }
  }
  return {ok:true,checked:due.length,sent,failed}
}
exports.main=async(event={})=>{
  const action=event.action||''
  if(!action)return sendDue()
  if(action==='getConfig'){const c=cfg();return {ok:true,templateId:c.templateId,configVersion:c.configVersion}}
  const owner=cloud.getWXContext().OPENID;if(!owner)return {ok:false,error:'OPENID_REQUIRED'}
  await ensure()
  if(action==='getByCell'){
    const rows=(await db.collection(COLLECTION).where({owner,cellId:clean(event.cellId,100),status:_.in(['pending','sending'])}).orderBy('updatedAt','desc').limit(1).get()).data||[]
    return {ok:true,reminder:rows[0]||null}
  }
  if(action==='cancelByCell'){
    await db.collection(COLLECTION).where({owner,cellId:clean(event.cellId,100),status:_.in(['pending','sending'])}).update({data:{status:'cancelled',cancelledAt:Date.now(),updatedAt:Date.now()}})
    return {ok:true}
  }
  if(action==='upsert'){
    const c=cfg(),cellId=clean(event.cellId,100),recordId=clean(event.recordId,100),actionType=clean(event.actionType,40),scheduledAt=Number(event.scheduledAt)
    if(!c.templateId)return {ok:false,error:'REMINDER_TEMPLATE_NOT_CONFIGURED'}
    if(!cellId||!recordId||!actionType||!Number.isFinite(scheduledAt)||scheduledAt<=Date.now())return {ok:false,error:'INVALID_REMINDER'}
    await db.collection(COLLECTION).where({owner,cellId,status:_.in(['pending','sending'])}).update({data:{status:'superseded',updatedAt:Date.now()}})
    const now=Date.now(),doc={owner,cellId,cellName:clean(event.cellName,80),recordId,actionType,scheduledAt,status:'pending',templateId:c.templateId,configVersion:Number(event.configVersion||VERSION),attempts:0,lastError:'',createdAt:now,updatedAt:now}
    const added=await db.collection(COLLECTION).add({data:doc});return {ok:true,id:added._id}
  }
  if(action==='sendDue')return sendDue()
  return {ok:false,error:'UNKNOWN_ACTION'}
}
''')

# --- cell page lightweight management ---
cp=Path('miniprogram/pages/cell/cell.js');ct=cp.read_text()
ct=ct.replace("const recordOperations=require('../../utils/record-operations')\n", "const recordOperations=require('../../utils/record-operations')\nconst reminders=require('../../utils/reminders')\n",1)
ct=ct.replace("  addRecord(){wx.navigateTo({url:`/pages/add/add?cellId=${this.data.id}`})},\n", """  addRecord(){wx.navigateTo({url:`/pages/add/add?cellId=${this.data.id}`})},
  async manageReminder(){
    wx.showLoading({title:'查询提醒'})
    try{
      const result=await reminders.getByCell(this.data.id),r=result&&result.reminder
      wx.hideLoading()
      if(!r){wx.showModal({title:'没有待发送提醒',content:'在新增记录的“安排下一步”中开启“微信到点提醒”，即可设置一次主动提醒。',showCancel:false});return}
      wx.showModal({title:'当前微信提醒',content:`${r.actionType||'下一步'} · ${fmt.formatDateTime(r.scheduledAt)}\n\n取消后不会影响本地的“下一步”记录。`,confirmText:'取消提醒',cancelText:'保留提醒',success:res=>{if(res.confirm)reminders.cancelByCell(this.data.id).then(()=>wx.showToast({title:'提醒已取消',icon:'success'})).catch(err=>wx.showToast({title:reminders.friendlyError(err),icon:'none'}))}})
    }catch(err){wx.hideLoading();wx.showToast({title:reminders.friendlyError(err),icon:'none'})}
  },
""",1)
cp.write_text(ct)

cw=Path('miniprogram/pages/cell/cell.wxml');cwt=cw.read_text()
old='<view class="reminder {{due.due?\'reminder-due\':\'\'}}"><view><view class="small muted">下一步</view><view class="reminder-text">{{cell.dueText}}</view></view><text>{{due.overdue?\'⚠️\':\'→\'}}</text></view>'
new='<view class="reminder {{due.due?\'reminder-due\':\'\'}}" bindtap="manageReminder"><view><view class="small muted">下一步 · 点此查看微信提醒</view><view class="reminder-text">{{cell.dueText}}</view></view><text>{{due.overdue?\'⚠️\':\'→\'}}</text></view>'
if old not in cwt: raise SystemExit('cell reminder anchor missing')
cw.write_text(cwt.replace(old,new,1))

# --- tests ---
Path('scripts/test-reminder-support.js').write_text(r'''const fs=require('node:fs'),path=require('node:path')
const util=require(path.join(__dirname,'..','miniprogram','utils','reminders.js'))
const add=fs.readFileSync(path.join(__dirname,'..','miniprogram','pages','add','add.js'),'utf8')
const view=fs.readFileSync(path.join(__dirname,'..','miniprogram','pages','add','add.wxml'),'utf8')
const cloud=fs.readFileSync(path.join(__dirname,'..','cloudfunctions','reminderService','index.js'),'utf8')
if(!Number.isFinite(util.combineLocal('2026-09-03','09:00')))throw new Error('combineLocal failed')
for(const token of ['requestSubscribeMessage','reminderEnabled','reminderTouched','reminders.upsert','reminders.cancelByCell'])if(!add.includes(token))throw new Error(`missing add reminder token ${token}`)
for(const token of ['微信到点提醒','提醒时间'])if(!view.includes(token))throw new Error(`missing reminder UI ${token}`)
for(const token of ["status:'pending'","status:'sent'","status:'cancelled'","status:'superseded'",'subscribeMessage.send','attempts>=3'])if(!cloud.includes(token))throw new Error(`missing cloud reminder guard ${token}`)
if(!cloud.includes("if(!action)return sendDue()"))throw new Error('timer entry must send due reminders')
console.log('[OK] next-action reminders: explicit subscription, optional cloud reminder, cancel/supersede, retry guard')
''')

# --- docs ---
Path('docs/WECHAT_NEXT_ACTION_REMINDERS.md').write_text('''# 微信“下一步”主动提醒 v1\n\n## 产品边界\n\n- 现有“下一步做什么 / 日期”继续默认仅本地保存。\n- **不会因为设置下一步就自动创建云端提醒。** 只有用户主动打开“微信到点提醒”，并在微信订阅弹窗中同意后，才创建一条 Reminder。\n- Reminder 只用于用户指定的这一次培养事项，不用于营销、推荐或其他推送。\n- 每个 Cell 同时只保留一条待发送提醒；新的提醒会把旧提醒标记为 `superseded`。用户可在 Cell 页面点“下一步”查看并取消。\n\n## 微信后台必须配置\n\n1. 在微信公众平台 → 订阅消息中申请一个**一次性订阅消息**模板。\n2. 模板至少需要三个字段：事项、提醒时间、细胞/对象名称。\n3. 部署 `reminderService` 云函数后设置环境变量：\n   - `REMINDER_TEMPLATE_ID`：模板 ID（必填）\n   - `REMINDER_FIELD_ACTION`：事项字段 key，默认 `thing1`\n   - `REMINDER_FIELD_TIME`：时间字段 key，默认 `time2`\n   - `REMINDER_FIELD_CELL`：细胞名称字段 key，默认 `thing3`\n4. `cloudfunctions/reminderService/config.json` 已声明 `subscribeMessage.send`，并配置每 5 分钟触发一次的 timer；部署时需确认 CloudBase 控制台已成功创建该触发器。\n\n> 没有配置 `REMINDER_TEMPLATE_ID` 时，小程序会友好提示“提醒模板尚未配置”，不会影响本地记录保存。\n\n## Reminder 数据\n\n集合：`cell_diary_reminders_v1`。主要字段：`owner`、`cellId`、`recordId`、`actionType`、`scheduledAt`、`status`、`templateId`、`configVersion`、`attempts`、`createdAt`、`updatedAt`。\n\n状态：`pending → sending → sent`；取消为 `cancelled`；新提醒替换旧提醒为 `superseded`；连续失败 3 次为 `failed`。\n\n发送成功后消息点击进入对应 Cell 页面。\n''')

# --- privacy boundaries note ---
priv=Path('docs/PRIVACY_AND_DATA_BOUNDARIES.md');pt=priv.read_text()
marker='## 8. 反馈\n'
section='''## 7.1 微信“下一步”主动提醒\n\n- “下一步”字段本身仍属于 Cell / Record 本地数据；设置下一步 **不等于** 同意创建云端提醒。\n- 只有用户主动打开“微信到点提醒”并接受微信订阅消息授权后，才可向云端创建最小化 Reminder 对象。\n- Reminder 仅用于用户指定的培养事项和时间；不得转为营销推送。用户可以取消，发送后不得重复发送同一提醒。\n\n'''
if section not in pt:
    if marker not in pt: raise SystemExit('privacy marker missing')
    pt=pt.replace(marker,section+marker,1);priv.write_text(pt)

# --- CI ---
ci=Path('.github/workflows/mini-program-ci.yml');cit=ci.read_text()
for scope in ['pull_request:','push:']:
    pass
cit=cit.replace('      - "cloudfunctions/contentCheck/**"\n','      - "cloudfunctions/contentCheck/**"\n      - "cloudfunctions/reminderService/**"\n',2)
cit=cit.replace('      - "scripts/test-tiff-support.js"\n','      - "scripts/test-tiff-support.js"\n      - "scripts/test-reminder-support.js"\n',2)
cit=cit.replace('      - "docs/WECHAT_PRIVACY_DECLARATIONS.md"\n','      - "docs/WECHAT_PRIVACY_DECLARATIONS.md"\n      - "docs/WECHAT_NEXT_ACTION_REMINDERS.md"\n',2)
step='''\n      - name: Test next-action WeChat reminders\n        run: node scripts/test-reminder-support.js\n'''
anchor='''      - name: Test TIFF import and preview decoder\n        run: node scripts/test-tiff-support.js\n'''
if step not in cit:
    if anchor not in cit: raise SystemExit('CI step anchor missing')
    cit=cit.replace(anchor,anchor+step,1)
cit=cit.replace('          node --check cloudfunctions/contentCheck/index.js\n','          node --check cloudfunctions/contentCheck/index.js\n          node --check cloudfunctions/reminderService/index.js\n',1)
ci.write_text(cit)
