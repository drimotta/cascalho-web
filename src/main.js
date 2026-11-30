// SPDX-License-Identifier: AGPL-3.0-only
import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import { guard, routes } from './router.js'
import { createAppI18n, savedLocale } from './i18n.js'
import { setApiLocale } from './lib/api.js'
import './styles/index.css'

const locale = savedLocale()
setApiLocale(locale)
const i18n = createAppI18n(locale)
document.documentElement.lang = locale
document.title = i18n.global.t('app.name')

const router = createRouter({ history: createWebHistory(), routes })
const app = createApp(App).use(createPinia()).use(i18n)
guard(router)
app.use(router).mount('#app')
