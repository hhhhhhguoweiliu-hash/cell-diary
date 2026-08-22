// 恢复保护层
// 在正式云备份接入前，统一处理恢复前检查

function buildRestorePreview(current, incoming) {
  return {
    currentCells: Array.isArray(current && current.cells) ? current.cells.length : 0,
    currentRecords: Array.isArray(current && current.records) ? current.records.length : 0,
    incomingCells: Array.isArray(incoming && incoming.cells) ? incoming.cells.length : 0,
    incomingRecords: Array.isArray(incoming && incoming.records) ? incoming.records.length : 0,
    overwrite: true
  }
}

function shouldRestore(confirmResult) {
  return confirmResult === true
}

module.exports = {
  buildRestorePreview,
  shouldRestore
}
