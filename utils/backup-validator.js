// 备份校验工具（Beta阶段）
// 用于正式云备份接入前，统一检查导入数据格式

function validateBackup(payload) {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, reason: 'INVALID_PAYLOAD' }
  }

  if (payload.app && payload.app !== '细胞日记本') {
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
