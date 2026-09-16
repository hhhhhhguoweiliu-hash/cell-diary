const https=require('https')
const tcb=require('@cloudbase/node-sdk')
const wxCloud=require('wx-server-sdk')
const crypto=require('crypto')
const {createBilling,credits,estimateReserve,wallet}=require('./ai-billing')
wxCloud.init({env:wxCloud.DYNAMIC_CURRENT_ENV})

const app=tcb.init({env:tcb.SYMBOL_CURRENT_ENV,timeout:90000})
const db=app.database()
const billing=createBilling(db)
const MODEL=process.env.VISION_MODEL||'deepseek/deepseek-v4-flash-vision-exp'
const API_BASE=String(process.env.VISION_API_BASE||'https://tokenhub.tencentmaas.com/v1').replace(/\/+$/,'')
const PROVIDER=process.env.VISION_PROVIDER||(API_BASE.includes('api.deepseek.com')?'DeepSeek API':'Tencent TokenHub')
const MAX_IMAGE_BYTES=10*1024*1024

function clean(value,max=2000){return String(value||'').trim().slice(0,max)}
function stripFence(text){return clean(text,12000).replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim()}
function parseJson(text){
  const raw=stripFence(text)
  try{return JSON.parse(raw)}catch(err){}
  const start=raw.indexOf('{'),end=raw.lastIndexOf('}')
  if(start>=0&&end>start){try{return JSON.parse(raw.slice(start,end+1))}catch(err){}}
  return {
    observation:{visibleFacts:raw?[raw]:[],estimatedConfluence:{value:null,range:'',confidence:'低'},morphology:{description:'',confidence:'低'},distribution:''},
    interpretation:{possibleTrend:'',needsReview:['模型未按结构化格式返回，请人工复核。']},
    record:{suggestedNote:raw},
    limitation:'返回格式异常，仅保留模型原文。'
  }
}

function buildPrompt(context){
  return [
    '你是“显微日记”的科研显微图像辅助观察助手。你的工作是帮助研究人员记录图像中的可见信息，不替代人工判断。',
    '',
    '【观察原则】',
    '1. 必须先写“看到什么”，再写“可能意味着什么”；事实与推测严格分开。',
    '2. 图片事实优先。用户提供的细胞类型、代次、培养条件、当前记录只能作为解释背景，不能覆盖图片中看不到的事实。',
    '3. 形态变化不能直接等同于异常。低密度、培养阶段、处理条件都可能影响形态。',
    '4. 不诊断污染、支原体、细胞系身份、疾病，也不判断实验成功或失败。只能描述颗粒样结构、圆缩、漂浮、碎片样结构、分布不均等可见现象。',
    '5. 不确定就明确写不确定；不要为了显得专业而增加图片中没有把握的异常。',
    '6. 单视野不能代表整皿/整孔，必须在 limitation 中说明视野和图像质量限制。',
    '',
    '【汇合度规则】',
    '- 只做视觉估计，不是自动图像定量。',
    '- value 给一个便于记录的中心估计整数；无法估计时为 null。',
    '- range 给合理区间，例如“15–25%”；无法估计时留空。',
    '- confidence 只能填“高”“中”“低”。',
    '',
    '【输出规则】',
    '- visibleFacts 写 2–5 条简短、直接可见的事实。',
    '- morphology.description 用描述性语言，不要仅凭细胞拉长就断言异常。',
    '- possibleTrend 必须用“可能/提示/需结合”这类非确定措辞；没有可靠推测就留空。',
    '- needsReview 只列真正值得人工确认的 0–4 项，不要把所有可能性都塞进去。',
    '- suggestedNote 写成可直接加入实验日记的一小段客观记录。',
    '',
    '请严格只返回以下 JSON 对象，不要 Markdown，不要额外解释：',
    '{',
    '  "observation": {',
    '    "visibleFacts": [""],',
    '    "estimatedConfluence": {"value": 20, "range": "15–25%", "confidence": "中"},',
    '    "morphology": {"description": "", "confidence": "中"},',
    '    "distribution": ""',
    '  },',
    '  "interpretation": {"possibleTrend": "", "needsReview": []},',
    '  "record": {"suggestedNote": ""},',
    '  "limitation": ""',
    '}',
    '',
    `用户当前上下文：${JSON.stringify(context||{})}`
  ].join('\n')
}

function getApiKey(){
  return clean(process.env.VISION_API_KEY||process.env.TOKENHUB_API_KEY||process.env.DEEPSEEK_API_KEY,1000)
}

function mimeFromFileID(fileID){
  const lower=String(fileID||'').toLowerCase().split('?')[0]
  if(lower.endsWith('.png'))return 'image/png'
  if(lower.endsWith('.webp'))return 'image/webp'
  if(lower.endsWith('.jpeg')||lower.endsWith('.jpg'))return 'image/jpeg'
  return 'image/jpeg'
}

function toDataUri(fileID,fileContent){
  const buffer=Buffer.isBuffer(fileContent)?fileContent:Buffer.from(fileContent||'')
  if(!buffer.length)throw new Error('IMAGE_DOWNLOAD_EMPTY')
  if(buffer.length>MAX_IMAGE_BYTES)throw new Error('IMAGE_TOO_LARGE')
  return `data:${mimeFromFileID(fileID)};base64,${buffer.toString('base64')}`
}

function joinContent(content){
  if(typeof content==='string')return content.trim()
  if(Array.isArray(content))return content.map(joinContent).filter(Boolean).join('\n').trim()
  if(content&&typeof content==='object'){
    if(typeof content.text==='string')return content.text.trim()
    if(content.text&&typeof content.text.value==='string')return content.text.value.trim()
    if(typeof content.content==='string')return content.content.trim()
    if(Array.isArray(content.content))return joinContent(content.content)
    if(typeof content.output_text==='string')return content.output_text.trim()
  }
  return ''
}

function extractText(response){
  const choice=response&&response.choices&&response.choices[0]
  const message=choice&&choice.message
  return joinContent((message&&message.content)||(choice&&choice.content)||response.output_text||response.content||'')
}

function requestJson(apiKey,body){
  const endpoint=new URL(`${API_BASE}/chat/completions`)
  const payload=JSON.stringify(body)
  return new Promise((resolve,reject)=>{
    const req=https.request({
      protocol:endpoint.protocol,
      hostname:endpoint.hostname,
      port:endpoint.port||443,
      path:`${endpoint.pathname}${endpoint.search}`,
      method:'POST',
      headers:{
        Authorization:`Bearer ${apiKey}`,
        'Content-Type':'application/json',
        'Content-Length':Buffer.byteLength(payload)
      },
      timeout:80000
    },res=>{
      const chunks=[]
      res.on('data',chunk=>chunks.push(chunk))
      res.on('end',()=>{
        const raw=Buffer.concat(chunks).toString('utf8')
        let data
        try{data=JSON.parse(raw)}catch(err){return reject(new Error(`UPSTREAM_BAD_RESPONSE HTTP_${res.statusCode||0}: ${clean(raw,300)}`))}
        if((res.statusCode||500)>=400){
          const detail=data&&data.error&&(data.error.message||data.error.code)||data&&data.message||raw
          return reject(new Error(`UPSTREAM_HTTP_${res.statusCode}: ${clean(detail,400)}`))
        }
        resolve(data)
      })
    })
    req.on('timeout',()=>req.destroy(new Error('UPSTREAM_TIMEOUT')))
    req.on('error',reject)
    req.write(payload)
    req.end()
  })
}

async function requestVision(apiKey,imageDataUri,context){
  const base={
    model:MODEL,
    stream:false,
    temperature:0.15,
    max_tokens:1800,
    thinking:{type:'disabled'},
    response_format:{type:'json_object'},
    messages:[
      {role:'system',content:'你是科研显微图像记录助手。严格区分可见事实与推测，并且只返回要求的 JSON。'},
      {role:'user',content:[
        {type:'text',text:buildPrompt(context)},
        {type:'image_url',image_url:{url:imageDataUri}}
      ]}
    ]
  }
  try{
    return await requestJson(apiKey,base)
  }catch(err){
    const msg=String(err&&err.message||'')
    if(!msg.includes('UPSTREAM_HTTP_400'))throw err
    console.warn('Structured JSON mode rejected; retrying compatibility mode')
    const fallback=Object.assign({},base)
    delete fallback.response_format
    return requestJson(apiKey,fallback)
  }
}

const TEXT_MODEL=process.env.TEXT_AI_MODEL||MODEL
const TEXT_SYSTEM='你是科研记录助手。仅根据用户提供的事实整理细胞培养记录，不补造数值、实验条件或结论。区分观察与推测；证据不足时说明信息不足。不要诊断或替代实验室SOP。输出中文纯文本，使用【整理后的记录】和【辅助提示】两个标题，提示人工复核。'
function safeCode(error){
  const code=String(error&&error.message||'')
  return /^(AI_[A-Z_]+|OPENID_REQUIRED|IMAGE_REQUIRED|IMAGE_TOO_LARGE|IMAGE_ACCESS_DENIED|TEXT_REQUIRED|INPUT_TOO_LONG|VISION_API_KEY_MISSING)$/.test(code)?code:'AI_UPSTREAM_FAILED'
}
exports.main=async(event={})=>{
  let reservation=null,ownedFile='',owner=''
  try{
    owner=String(wxCloud.getWXContext().OPENID||'')
    if(!owner)throw new Error('OPENID_REQUIRED')
    const prefix='ai-inputs/'+crypto.createHash('sha256').update(owner).digest('hex').slice(0,32)+'/'
    if(event.action==='uploadAccess'){
      const rows=await db.collection('cell_diary_storage_usage').doc(crypto.createHash('sha256').update(owner).digest('hex').slice(0,32)).get()
      const row=Array.isArray(rows.data)?rows.data[0]:rows.data
      const balance=wallet(row||{}).balance
      if(balance<1)throw new Error('AI_CREDIT_EXHAUSTED')
      return {success:true,uploadPrefix:prefix,balance}
    }
    const isText=event.action==='text'
    if(event.action&&!isText)throw new Error('AI_ACTION_INVALID')
    const text=isText?String(event.text||'').trim():buildPrompt(event.context||{})
    if(!text)throw new Error('TEXT_REQUIRED')
    if(text.length>20000)throw new Error('INPUT_TOO_LONG')
    if(!isText){
      const fileID=String(event.fileID||'')
      if(!fileID)throw new Error('IMAGE_REQUIRED')
      // Never download or delete an arbitrary file supplied by a client.
      const path=fileID.match(/^cloud:\/\/[^/]+\/(.+)$/)
      if(!path||!path[1].startsWith(prefix)||!/^\d+_[a-z0-9]+\.(jpg|jpeg|png|webp)$/.test(path[1].slice(prefix.length)))throw new Error('IMAGE_ACCESS_DENIED')
      ownedFile=fileID
    }
    const apiKey=getApiKey()
    if(!apiKey)throw new Error('VISION_API_KEY_MISSING')
    reservation=await billing.reserve(owner,estimateReserve(text,isText?0:1,isText?1400:1800))
    let response
    if(isText){
      response=await requestJson(apiKey,{model:TEXT_MODEL,stream:false,max_tokens:1400,temperature:0.2,thinking:{type:'disabled'},messages:[{role:'system',content:TEXT_SYSTEM},{role:'user',content:text}]})
    }else{
      const downloaded=await app.downloadFile({fileID:ownedFile})
      response=await requestVision(apiKey,toDataUri(ownedFile,downloaded&&downloaded.fileContent),event.context||{})
    }
    const answer=extractText(response)
    if(!answer)throw new Error('AI_EMPTY_RESPONSE')
    const usage=response.usage||{}
    const inputTokens=Number.isFinite(Number(usage.prompt_tokens))?Math.max(0,Number(usage.prompt_tokens)):Math.ceil(text.length/1.8)+1200+(isText?0:5000)
    const outputTokens=Number.isFinite(Number(usage.completion_tokens))?Math.max(0,Number(usage.completion_tokens)):Math.ceil(answer.length/1.8)
    const settlement=await billing.settle(owner,reservation.chargeId,reservation.settlementToken,credits(inputTokens,outputTokens),{inputTokens,outputTokens})
    return {success:true,provider:PROVIDER,model:isText?TEXT_MODEL:MODEL,creditCost:settlement.cost,creditBalance:settlement.balance,
      ...(isText?{text:answer}:{schemaVersion:'vision-v0.3.1',analysis:parseJson(answer),usage:response.usage||null,analyzedAt:Date.now()})}
  }catch(error){
    if(reservation){
      try{await billing.refund(owner,reservation.chargeId,reservation.settlementToken)}catch(refundError){console.error('AI refund requires reconciliation',{code:safeCode(refundError),chargeId:reservation.chargeId})}
    }
    const code=safeCode(error)
    console.warn('Metered AI failed',{code})
    return {success:false,error:code}
  }finally{
    if(ownedFile)try{await app.deleteFile({fileList:[ownedFile]})}catch(error){console.warn('AI temporary image cleanup failed')}
  }
}
