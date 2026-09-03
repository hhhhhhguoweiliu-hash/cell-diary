const CHINA_UTC_OFFSET_MS=8*60*60*1000

function formatChinaTime(ts){
  const value=Number(ts)
  if(!Number.isFinite(value))return ''
  const d=new Date(value+CHINA_UTC_OFFSET_MS)
  const p=n=>String(n).padStart(2,'0')
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth()+1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`
}

module.exports={CHINA_UTC_OFFSET_MS,formatChinaTime}
