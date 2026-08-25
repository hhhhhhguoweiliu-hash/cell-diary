'use strict'

function firstDoc(result) {
  const data = result && result.data
  return Array.isArray(data) ? (data[0] || null) : (data || null)
}

function isCollectionExistsError(error) {
  const text = String(error && `${error.code || ''} ${error.message || error.errMsg || ''}` || '').toLowerCase()
  return text.includes('already exist') || text.includes('collection exist') || text.includes('resourceexist') || text.includes('409')
}

class CloudBaseStore {
  constructor(app) {
    this.app = app
    this.db = app.database()
  }

  async ensureCollections(names) {
    for (const name of names) {
      try {
        await this.db.createCollection(name)
      } catch (error) {
        if (!isCollectionExistsError(error)) throw error
      }
    }
  }

  async get(collection, id) {
    try {
      return firstDoc(await this.db.collection(collection).doc(id).get())
    } catch (error) {
      return null
    }
  }

  async set(collection, id, data) {
    await this.db.collection(collection).doc(id).set(data)
    return data
  }

  async update(collection, id, patch) {
    await this.db.collection(collection).doc(id).update(patch)
    return patch
  }

  async query(collection, filter = {}, options = {}) {
    let query = this.db.collection(collection).where(filter)
    if (options.orderBy) query = query.orderBy(options.orderBy.field, options.orderBy.direction || 'desc')
    query = query.limit(Math.min(Math.max(Number(options.limit || 100), 1), 1000))
    const result = await query.get()
    return Array.isArray(result && result.data) ? result.data : []
  }
}

module.exports = { CloudBaseStore, firstDoc, isCollectionExistsError }
