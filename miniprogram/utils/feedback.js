const KEY='cell_diary_feedback'

function list(){
  return wx.getStorageSync(KEY)||[]
}

function add(item){
  const items=list()
  items.unshift(Object.assign({
    id:`fb_${Date.now()}`,
    createdAt:Date.now()
  },item))
  wx.setStorageSync(KEY,items)
  return items[0]
}

module.exports={list,add}
