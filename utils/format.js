function pad(n) { return String(n).padStart(2, '0') }

function formatDateTime(input) {
  const d = input ? new Date(input) : new Date()
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
function formatDate(input) {
  const d = input ? new Date(input) : new Date()
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`
}
function todayLabel() {
  const d = new Date(); const week=['日','一','二','三','四','五','六'][d.getDay()]
  return `${d.getMonth()+1}月${d.getDate()}日 · 周${week}`
}
function shortDate(input) {
  if (!input) return ''
  const d = new Date(input)
  return `${d.getMonth()+1}/${d.getDate()}`
}
function daysBetween(a, b) {
  const start = new Date(a); const end = new Date(b || Date.now())
  start.setHours(0,0,0,0); end.setHours(0,0,0,0)
  return Math.round((end-start)/86400000)
}
function dateStatus(dateStr) {
  if (!dateStr) return { due:false, overdue:false, text:'未设置提醒' }
  const today = formatDate(); const delta = daysBetween(today, dateStr)
  if (dateStr < today) return { due:true, overdue:true, text:`已逾期 ${Math.abs(delta)} 天` }
  if (dateStr === today) return { due:true, overdue:false, text:'今天' }
  return { due:false, overdue:false, text:`${dateStr} · ${delta}天后` }
}
module.exports = { formatDateTime, formatDate, todayLabel, shortDate, daysBetween, dateStatus }
