'use strict'

class MemoryStore {
  constructor(seed = {}) {
    this.collections = new Map()
    for (const [name, docs] of Object.entries(seed)) {
      const map = new Map()
      for (const [id, value] of Object.entries(docs || {})) map.set(id, Object.assign({ _id: id }, JSON.parse(JSON.stringify(value))))
      this.collections.set(name, map)
    }
  }

  collection(name) {
    if (!this.collections.has(name)) this.collections.set(name, new Map())
    return this.collections.get(name)
  }

  async ensureCollections(names) {
    for (const name of names) this.collection(name)
  }

  async get(name, id) {
    const value = this.collection(name).get(id)
    return value ? JSON.parse(JSON.stringify(value)) : null
  }

  async set(name, id, data) {
    this.collection(name).set(id, Object.assign({ _id: id }, JSON.parse(JSON.stringify(data))))
    return data
  }

  async update(name, id, patch) {
    const current = this.collection(name).get(id)
    if (!current) throw new Error('DOC_NOT_FOUND')
    this.collection(name).set(id, Object.assign({}, current, JSON.parse(JSON.stringify(patch))))
    return patch
  }

  async query(name, filter = {}, options = {}) {
    const values = [...this.collection(name).values()].filter(item => Object.entries(filter).every(([key, value]) => item[key] === value))
    return JSON.parse(JSON.stringify(values.slice(0, options.limit || 100)))
  }

  dump(name) {
    return [...this.collection(name).values()].map(value => JSON.parse(JSON.stringify(value)))
  }
}

module.exports = { MemoryStore }
