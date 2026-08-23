const https=require('https')
const tcb=require('@cloudbase/node-sdk')
const app=tcb.init({env:tcb.SYMBOL_CURRENT_ENV,timeout:90000})

const MODEL=process.env.VISION_MODEL||'deepseek/deepseek-v4-flash-vision-exp'
const API_BASE=(process.env.VISION_API_BASE||'https://tokenhub.tencentmaas.com/v1').replace(/\/+$/,'')

function clean(v,n=2000){return String(v||'').trim().slice(0,n)}
function parseJson(t){
 t=clean(t).replace(/^```json/i,'').replace(/```$/,'').trim()
 try{return JSON.parse(t)}catch(e){
  const a=t.indexOf('{'),b=t.lastIndexOf('}')
  if(a>=0&&b>a){try{return JSON.parse(t.slice(a,b+1))}catch(e){}}
 }
 return {summary:t}
}

function prompt(context){
 return `你是细胞日记本AI显微观察助手。
你的任务是辅助科研人员记录显微图像，不替代人工判断。

分析流程必须遵守：
1. 先描述可见事实，再给可能解释。
2. 不确定必须说明，不把猜测写成事实。
3. 不诊断污染、不诊断疾病、不判断实验成功失败。
4. 形态变化不能直接等同异常，需要结合细胞类型、培养条件和历史记录。
5. 汇合度只能视觉估计，给大致范围和置信度。
6. 异常只描述可见现象，例如圆缩、漂浮、颗粒样结构、分布不均。

请严格返回JSON：
{
"observation":{"visibleFacts":[],"estimatedConfluence":{"value":0,"range":"","confidence":""},"morphology":{"description":"","confidence":""},"distribution":""},
"interpretation":{"possibleTrend":"","needsReview":[]},
"record":{"suggestedNote":""},
"limitation":""
}

用户上下文：${JSON.stringify(context||{})}`
}

function callAPI(key,url,image){
 const body=JSON.stringify({model:MODEL,stream:false,temperature:0.2,messages:[{role:'system',content:'只返回JSON对象，不输出额外解释。'},{role:'user',content:[{type:'text',text:prompt(url.context)},{type:'image_url',image_url:{url:image}}]}]})
 const u=new URL(API_BASE+'/chat/completions')
 return new Promise((resolve,reject)=>{
  const r=https.request({hostname:u.hostname,path:u.pathname,method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)}},res=>{
   let d='';res.on('data',c=>d+=c);res.on('end',()=>{try{let j=JSON.parse(d);if(res.statusCode>=400)reject(new Error(j?.error?.message||'UPSTREAM_ERROR'));else resolve(j)}catch(e){reject(e)}})
  })
  r.on('error',reject);r.write(body);r.end()
 })
}

function textOf(r){
 const c=r?.choices?.[0]?.message?.content
 if(typeof c==='string')return c
 if(Array.isArray(c))return c.map(x=>x.text||'').join('\n')
 return ''
}

exports.main=async(event)=>{
 const key=process.env.VISION_API_KEY||process.env.TOKENHUB_API_KEY
 if(!event.fileID)return {success:false,error:'IMAGE_REQUIRED'}
 if(!key)return {success:false,error:'VISION_API_KEY_MISSING'}
 try{
  const temp=await app.getTempFileURL({fileList:[{fileID:event.fileID,maxAge:600}]})
  const image=temp.fileList[0].tempFileURL
  const response=await callAPI(key,{context:event.context||{}},image)
  const txt=textOf(response)
  if(!txt)throw new Error('EMPTY_VISION_RESPONSE')
  return {success:true,model:MODEL,analysis:parseJson(txt),analyzedAt:Date.now()}
 }catch(e){
  console.error(e)
  return {success:false,error:e.message||'VISION_FAILED'}
 }
}
