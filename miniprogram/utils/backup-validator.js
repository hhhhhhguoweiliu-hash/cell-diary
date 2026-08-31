// 备份校验工具
// 兼容历史“细胞日记本”备份与当前“显微日记”备份。

function validateBackup(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, reason: 'INVALID_PAYLOAD' }
  }

  const allowedApps = ['显微日记', '细胞日记本']
  if (payload.app && !allowedApps.includes(payload.app)) {
    return { ok: false, reason: 'APP_MISMATCH' }
  }

  if (!Array.isArray(payload.cells) || !Array.isArray(payload.records)) {
    return { ok: false, reason: 'INVALID_DATA_ARRAY' }
  }

  const invalidCell = payload.cells.some(cell => !cell || !cell.id)
  const invalidRecord = payload.records.some(record => !record || !record.id || !record.cellId)

  if (invalidCell || invalidRecord) {
    return { ok: false, reason: 'INVALID_ITEM' }
  }

  return {
    ok: true,
    cells: payload.cells.length,
    records: payload.records.length,
    schemaVersion: payload.schemaVersion || 1
  }
}

module.exports = { validateBackup }
