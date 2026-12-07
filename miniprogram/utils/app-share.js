const title = '显微日记 · 个人细胞培养与观察记录'
const imageUrl = '/assets/app-share.png'

function showAppShareMenu(includeTimeline) {
  if (typeof wx.showShareMenu !== 'function') return
  const menus = ['shareAppMessage']
  if (includeTimeline) menus.push('shareTimeline')
  wx.showShareMenu({ menus })
}

function shareApp() {
  return { title, path: '/pages/welcome/welcome', imageUrl }
}

function shareWelcomeTimeline() {
  return { title, query: '', imageUrl }
}

module.exports = { showAppShareMenu, shareApp, shareWelcomeTimeline }
