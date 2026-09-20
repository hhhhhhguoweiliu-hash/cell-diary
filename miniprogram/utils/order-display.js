function timeText(value){
  const n=Number(value);if(!Number.isFinite(n)||n<=0)return '暂无记录'
  const d=new Date(n);if(!Number.isFinite(d.getTime()))return '暂无记录'
  const pad=n=>String(n).padStart(2,'0')
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
function money(cents){return `¥${(Math.max(0,Number(cents)||0)/100).toFixed(2)}`}
function displayOrder(row){
  const statuses={pending:['待支付 / 待确认','pending'],fulfilled:['已到账','fulfilled'],refund_pending_review:['退款待核对','refund'],refunded:['已退款','refund'],closed:['已关闭','closed'],failed:['支付未完成','closed']}
  const state=statuses[row.status]||['状态待核实','pending'],grant=row.grant||{},benefits=[]
  if(grant.aiPaidCredits>0)benefits.push(`${grant.aiPaidCredits} AI credits`)
  if(grant.spaceBytes>0)benefits.push(`${(grant.spaceBytes/1073741824).toFixed(2).replace(/\.00$/,'')} GB 云空间${grant.spaceDays>0?' / '+grant.spaceDays+'天':''}`)
  return Object.assign({},row,{name:row.label||row.productId||'历史订单',amountText:money(row.priceCents),statusText:state[0],statusClass:state[1],createdText:timeText(row.createdAt),paidText:timeText(row.paidAt),fulfilledText:timeText(row.fulfilledAt),refundText:timeText(row.refundRecordedAt),refundAmountText:money(row.refundFee),benefitText:benefits.join(' + ')||'以购买时商品说明为准'})
}
module.exports={displayOrder}
