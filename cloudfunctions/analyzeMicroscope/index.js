const https=require('https')
const tcb=require('@cloudbase/node-sdk')

const app=tcb.init({env:tcb.SYMBOL_CURRENT_ENV,timeout:90000})
const MODEL=process.env.VISION_MODEL||'hy-vision-2.0-instruct'
const API_BASE=String(process.env.VISION_API_BASE||'https://tokenhub.tencentmaas.com/v1').replace(/\/+$/,'')
const PROVIDER=process.env.VISION_PROVIDER||(API_BASE.includes('api.deepseek.com')?'DeepSeek API':'Tencent TokenHub')

function cleanText(value,max=2000){return String(value||'').trim().slice(0,max)}
function clamp(value,min,max){return Math.min(max,Math.max(min,value))}
function safeNumber(value){const n=Number(value);return Number.isFinite(n)?n:null}
function stripFence(text){return String(text||'').replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'').trim()}
function parseJson(text){
  const raw=stripFence(text)
  try{return JSON.parse(raw)}catch(err){}
  const start=raw.indexOf('{'),end=raw.lastIndexOf('}')
  if(start>=0&&end>start){try{return JSON.parse(raw.slice(start,end+1))}catch(err){}}
  return {summary:raw}
}
function normalize(payload){
  const confluence=safeNumber(payload.estimatedConfluence)
  const attention=Array.isArray(payload.attentionPoints)?payload.attentionPoints.map(x=>cleanText(x,120)).filter(Boolean).slice(0,4):[]
  return {
    summary:cleanText(payload.summary,500),
    estimatedConfluence:confluence===null?null:Math.round(clamp(confluence,0,100)),
    morphology:cleanText(payload.morphology,80),
    distribution:cleanText(payload.distribution,160),
    imageQuality:cleanText(payload.imageQuality,100),
    attentionPoints:attention,
    uncertainty:cleanText(payload.uncertainty,220),
    suggestedNote:cleanText(payload.suggestedNote,500)
  }
}
function buildPrompt(context){
  const cell=context&&context.cell||{}
  const record=context&&context.record||{}
  return [
    '你是“细胞日记本”的显微图片辅助观察模型。请只描述图片中可见的培养细胞视觉特征，并结合用户提供的细胞上下文做谨慎整理。',
    '必须遵守：',
    '1. 不做污染诊断、疾病诊断、细胞系鉴定或实验成败判断。',
    '2. 不把不可见的信息当成事实。看不清就明确说信息不足。',
    '3. 汇合度只能给“视觉估计”，无法判断时填 null；不要伪造精确度。',
    '4. “异常”只能描述为可见现象，例如圆缩、漂浮、碎片、分布不均；不能直接断言原因。',
    '5. 不给出可能改变实验安全性的操作指令，只做记录辅助。',
    '6. morphology 尽量只填以下之一：正常、铺路石样、梭形、圆缩、极化明显、碎片增多、状态不均一、其他；无法归类就填“其他”。',
    '请只返回一个 JSON 对象，不要 Markdown，不要额外解释。字段必须为：',
    '{"summary":"1-2句总体观察","estimatedConfluence":0到100或null,"morphology":"预设形态分类","distribution":"分布/密度描述","imageQuality":"图像是否足够判断","attentionPoints":["最多4条值得人工复核的可见现象"],"uncertainty":"不确定性或局限","suggestedNote":"可直接放入实验日记的简短备注"}',
    `细胞上下文：${JSON.stringify({cell,record})}`
  ].join('\n')
}

function getApiKey(){
  return cleanText(process.env.VISION_API_KEY||process.env.TOKENHUB_API_KEY||process.env.DEEPSEEK_API_KEY,800)
}

function requestVision(apiKey,imageUrl,prompt){
  const body=JSON.stringify({
    model:MODEL,
    stream:false,
    max_tokens:900,
    messages:[{
      role:'user',
      content:[
        {type:'text',text:prompt},
        {type:'image_url',image_url:{url:imageUrl}}
      ]
    }]
  })
  const endpoint=new URL(`${API_BASE}/chat/completions`)
  return new Promise((resolve,reject)=>{
    const req=https.request({
      protocol:endpoint.protocol,
      hostname:endpoint.hostname,
      port:endpoint.port||443,
      path:`${endpoint.pathname}${endpoint.search}`,
      method:'POST',
      headers:{
        'Authorization':`Bearer ${apiKey}`,
        'Content-Type':'application/json',
        'Content-Length':Buffer.byteLength(body)
      },
      timeout:80000
    },res=>{
      const chunks=[]
      res.on('data',chunk=>chunks.push(chunk))
      res.on('end',()=>{
        const raw=Buffer.concat(chunks).toString('utf8')
        let payload
        try{payload=JSON.parse(raw)}catch(err){
          return reject(new Error(`UPSTREAM_BAD_RESPONSE HTTP_${res.statusCode||0}: ${cleanText(raw,260)}`))
        }
        if((res.statusCode||500)>=400){
          const detail=payload&&payload.error&&(payload.error.message||payload.error.code)||payload&&payload.message
          return reject(new Error(`UPSTREAM_HTTP_${res.statusCode}: ${cleanText(detail||raw,320)}`))
        }
        resolve(payload)
      })
    })
    req.on('timeout',()=>req.destroy(new Error('UPSTREAM_TIMEOUT')))
    req.on('error',reject)
    req.write(body)
    req.end()
  })
}

function extractText(response){
  const content=response&&response.choices&&response.choices[0]&&response.choices[0].message&&response.choices[0].message.content
  if(typeof content==='string')return content
  if(Array.isArray(content))return content.map(item=>typeof item==='string'?item:(item&&item.text)||'').join('\n')
  return ''
}

exports.main=async(event)=>{
  const fileID=cleanText(event&&event.fileID,1000)
  if(!fileID)return {success:false,error:'IMAGE_REQUIRED'}
  const apiKey=getApiKey()
  if(!apiKey)return {success:false,error:'VISION_API_KEY_MISSING'}

  try{
    const urlResult=await app.getTempFileURL({fileList:[{fileID,maxAge:600}]})
    const item=urlResult&&urlResult.fileList&&urlResult.fileList[0]
    const imageUrl=item&&item.tempFileURL
    if(!imageUrl)throw new Error('TEMP_URL_FAILED')

    const response=await requestVision(apiKey,imageUrl,buildPrompt(event&&event.context||{}))
    const text=extractText(response)
    if(!text)throw new Error('EMPTY_VISION_RESPONSE')
    const analysis=normalize(parseJson(text))
    return {
      success:true,
      provider:PROVIDER,
      model:MODEL,
      apiBase:API_BASE,
      analysis,
      usage:response.usage||null,
      analyzedAt:Date.now()
    }
  }catch(err){
    const message=err&&err.message?err.message:'VISION_ANALYZE_FAILED'
    console.error('analyzeMicroscope failed',{provider:PROVIDER,model:MODEL,apiBase:API_BASE,error:message})
    return {success:false,error:message,provider:PROVIDER,model:MODEL,apiBase:API_BASE}
  }finally{
    try{await app.deleteFile({fileList:[fileID]})}catch(cleanErr){console.warn('temporary AI image cleanup failed',cleanErr&&cleanErr.message)}
  }
}
