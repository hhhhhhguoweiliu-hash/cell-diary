const DAY = 24 * 60 * 60 * 1000

function daysSince(ts) {
  if (!ts) return null
  return Math.max(0, Math.floor((Date.now() - ts) / DAY))
}

function analyze(cell, records, due) {
  const latest = records[0]
  const previous = records[1]
  const tips = []
  let level = 'stable'

  const push = (kind, title, text) => {
    tips.push({ kind, title, text })
    if (kind === 'danger') level = 'danger'
    else if (kind === 'warn' && level !== 'danger') level = 'attention'
  }

  if (!latest) {
    push('info', '还没有观察记录', '建议先记录一次汇合度、形态和显微图片，后续助手才能根据时间序列给出更有用的摘要。')
  } else {
    if (latest.contamination) {
      push('danger', '已标记疑似污染', '优先按实验室 SOP 复核并处理；“疑似污染”只是你的记录标签，助手不会据此替代污染检测。')
    }
    if (latest.detachment) {
      push('warn', '脱落 / 死细胞增多', '建议结合显微形态、培养液状态和近期操作一起复核，必要时回看前后图片。')
    }
    if (latest.score === 'bad') {
      push('danger', '最近一次状态为异常', '先回看最近操作和图片，再决定下一步；不要只依据单个评分做实验处置。')
    } else if (latest.score === 'watch') {
      push('warn', '最近一次状态需要观察', '可以缩短下一次观察间隔，并重点对比形态、汇合度和脱落情况。')
    }

    const confluence = Number(latest.confluence)
    if (Number.isFinite(confluence) && confluence >= 90) {
      push('warn', `当前汇合度 ${confluence}%`, '已经处于较高汇合度区间，可对照该细胞系和你们实验室 SOP 的传代/处理阈值。')
    }

    const staleDays = daysSince(latest.createdAt)
    if (staleDays !== null && staleDays >= 3) {
      push('warn', `${staleDays} 天没有新记录`, '如果这批细胞仍在培养，建议补一次观察，避免培养时间轴出现空档。')
    }

    if (previous) {
      const delta = Number(latest.confluence || 0) - Number(previous.confluence || 0)
      const interval = Math.max(1, Math.round((latest.createdAt - previous.createdAt) / DAY))
      if (Math.abs(delta) >= 15) {
        const direction = delta > 0 ? '上升' : '下降'
        push(delta < 0 ? 'warn' : 'info', `汇合度较上次${direction} ${Math.abs(delta)}%`, `两次记录间隔约 ${interval} 天。建议结合换液、传代、加药等操作理解变化，不把单次人工估算当作正式定量。`)
      }
    }
  }

  if (due && due.overdue) {
    push('warn', '下一步事项已逾期', cell.nextActionType ? `${cell.nextActionType} 已超过计划日期，建议确认是否已完成但忘记记录。` : '有一项计划日期已经过去，建议检查。')
  } else if (due && due.due && cell.nextActionType) {
    push('info', `今天计划：${cell.nextActionType}`, '完成后直接追加一条今日记录，时间轴会自动更新。')
  }

  if (!tips.length) {
    push('good', '目前没有明显待处理提示', '继续按自己的培养节奏记录即可；助手只基于你填写的数据做轻量提醒。')
  }

  const title = level === 'danger' ? '需要优先关注' : level === 'attention' ? '有几项值得留意' : '培养状态较平稳'
  const badge = level === 'danger' ? '优先关注' : level === 'attention' ? '留意' : '平稳'

  return { level, title, badge, tips: tips.slice(0, 4) }
}

module.exports = { analyze }
