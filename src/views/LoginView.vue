<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script setup>
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useSession } from '../stores/session.js'
import FormField from '../components/FormField.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const session = useSession()
const email = ref('')
const password = ref('')
const error = ref(null)
const busy = ref(false)

async function submit() {
  busy.value = true
  error.value = null
  try {
    await session.signIn(email.value, password.value)
    router.push(typeof route.query.redirect === 'string' ? route.query.redirect : { name: 'payments' })
  } catch (e) {
    error.value = e.code === 'unreachable' ? t('common.unreachable') : e.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="login">
    <form class="login-form" @submit.prevent="submit">
      <h1>{{ t('app.name') }}</h1>
      <h2>{{ t('login.title') }}</h2>
      <FormField :label="t('login.email')"><input v-model="email" type="email" name="email" autocomplete="username" required /></FormField>
      <FormField :label="t('login.password')"><input v-model="password" type="password" name="password" autocomplete="current-password" required /></FormField>
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      <button type="submit" class="primary" :disabled="busy">{{ t('login.submit') }}</button>
    </form>
  </section>
</template>
