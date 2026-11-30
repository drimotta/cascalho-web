// SPDX-License-Identifier: AGPL-3.0-only
// The user's identities and payers, kept in name order.
import { defineStore } from 'pinia'
import { api } from '../services.js'

const byName = (list) => [...list].sort((a, b) => a.name.localeCompare(b.name))

function put(list, record) {
  const i = list.findIndex((r) => r.id === record.id)
  if (i >= 0) list.splice(i, 1, record)
  else list.push(record)
}

export const useDirectory = defineStore('directory', {
  state: () => ({ identityList: [], payerList: [] }),
  getters: {
    identities: (s) => byName(s.identityList),
    payers: (s) => byName(s.payerList)
  },
  actions: {
    async loadIdentities() {
      this.identityList = (await api.get('/identities')).identities
    },
    async loadPayers() {
      this.payerList = (await api.get('/payers')).payers
    },
    load() {
      return Promise.all([this.loadIdentities(), this.loadPayers()])
    },
    async saveIdentity(attributes, id) {
      const { identity } = id ? await api.patch(`/identities/${id}`, attributes) : await api.post('/identities', attributes)
      put(this.identityList, identity)
      return identity
    },
    async savePayer(attributes, id) {
      const { payer } = id ? await api.patch(`/payers/${id}`, attributes) : await api.post('/payers', attributes)
      put(this.payerList, payer)
      return payer
    }
  }
})
