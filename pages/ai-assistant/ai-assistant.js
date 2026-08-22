Page({
 data:{input:'',result:''},
 onInput(e){this.setData({input:e.detail.value})},
 generate(){
  const text=this.data.input||'未填写实验信息'
  this.setData({result:`根据记录：${text}。已整理为实验观察记录，建议结合历史培养状态继续观察。`})
 }
})