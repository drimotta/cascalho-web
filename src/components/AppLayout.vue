<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<!-- Two columns: the menu, which folds away, and the screen. -->
<script setup>
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useSession } from '../stores/session.js'
import { LOCALES, saveLocale } from '../i18n.js'
import { setApiLocale } from '../lib/api.js'

const { t, locale } = useI18n()
const router = useRouter()
const session = useSession()
const collapsed = ref(false)

function changeLocale(event) {
  locale.value = event.target.value
  saveLocale(locale.value)
  setApiLocale(locale.value)
}

async function signOut() {
  await session.signOut()
  router.push({ name: 'login' })
}
</script>

<template>
  <div class="layout" :class="{ collapsed }">
    <aside class="sidebar">
      <button type="button" class="sidebar-toggle" :aria-expanded="!collapsed" :aria-label="t('nav.menu')" @click="collapsed = !collapsed">☰</button>
      <nav class="sidebar-nav">
        <router-link :to="{ name: 'invoice-new' }">{{ t('nav.new_invoice') }}</router-link>
        <router-link :to="{ name: 'statement-new' }">{{ t('nav.new_statement') }}</router-link>
        <router-link :to="{ name: 'payments' }">{{ t('nav.payments') }}</router-link>
        <router-link :to="{ name: 'identities' }">{{ t('nav.identities') }}</router-link>
        <router-link :to="{ name: 'payers' }">{{ t('nav.payers') }}</router-link>
      </nav>
      <div class="sidebar-footer">
        <label class="field">
          <span class="field-label">{{ t('nav.language') }}</span>
          <select name="locale" :value="locale" @change="changeLocale">
            <option v-for="l in LOCALES" :key="l" :value="l">{{ t(`languages.${l}`) }}</option>
          </select>
        </label>
        <span v-if="session.user" class="sidebar-user">{{ session.user.email }}</span>
        <button type="button" class="secondary sign-out" @click="signOut">{{ t('nav.sign_out') }}</button>
      </div>
    </aside>
    <main class="content"><slot /></main>
  </div>
</template>
