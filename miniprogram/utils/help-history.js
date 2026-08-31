const KEY='cell_diary_help_history_v1'

function list(){return wx.getStorageSync(KEY)||[]}
function save(items){wx.setStorageSync(KEY,(Array.isArray(items)?items:[]).slice(0,100))}
function add(item){
  if(!item||!item.helpCaseId)return
  const next=list().filter(x=>x.helpCaseId!==item.helpCaseId)
  next.unshift({
    helpCaseId:String(item.helpCaseId),shareToken:String(item.shareToken||''),category:String(item.category||'image_review'),question:String(item.question||''),
    cellName:String(item.cellName||''),labId:String(item.labId||''),createdAt:Number(item.createdAt||Date.now())
  })
  save(next)
}
function update(helpCaseId,patch){
  if(!helpCaseId)return
  save(list().map(x=>x.helpCaseId===helpCaseId?Object.assign({},x,patch||{}):x))
}
function remove(helpCaseId){save(list().filter(x=>x.helpCaseId!==helpCaseId))}

module.exports={list,add,update,remove}
