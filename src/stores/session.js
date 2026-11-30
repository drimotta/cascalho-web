// SPDX-License-Identifier: AGPL-3.0-only
import { defineStore } from 'pinia'
import { api } from '../services.js'

export const useSession = defineStore('session', {
  state: () => ({ user: null, checked: false }),
  actions: {
    async check() {
      try {
        this.user = (await api.get('/session')).user
      } catch {
        this.user = null
      }
      this.checked = true
    },
    async signIn(email, password) {
      this.user = (await api.post('/session', { email, password })).user
      this.checked = true
    },
    async signOut() {
      await api.delete('/session')
      this.user = null
    }
  }
})
