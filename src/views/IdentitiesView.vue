<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script setup>
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDirectory } from '../stores/directory.js'
import ModalDialog from '../components/ModalDialog.vue'
import IdentityForm from '../components/IdentityForm.vue'

const { t } = useI18n()
const directory = useDirectory()
// null: closed; {}: a new one; else the identity being edited.
const editing = ref(null)

onMounted(() => directory.loadIdentities())
</script>

<template>
  <section class="identities">
    <header class="screen-header">
      <h1>{{ t('identity.title') }}</h1>
      <button type="button" class="primary create-new" @click="editing = {}">{{ t('common.create_new') }}</button>
    </header>
    <table class="list">
      <thead><tr><th>{{ t('identity.name') }}</th><th>{{ t('identity.document') }}</th><th>{{ t('payments.actions') }}</th></tr></thead>
      <tbody>
        <tr v-for="identity in directory.identities" :key="identity.id">
          <td>{{ identity.name }}</td>
          <td>{{ identity.document }}</td>
          <td><button type="button" class="secondary edit" @click="editing = identity">{{ t('common.edit') }}</button></td>
        </tr>
      </tbody>
    </table>
    <p v-if="directory.identities.length === 0" class="empty">{{ t('common.none') }}</p>
    <ModalDialog v-if="editing" :title="editing.id ? editing.name : t('identity.new')" @close="editing = null">
      <IdentityForm :identity="editing.id ? editing : null" @saved="editing = null" @cancel="editing = null" />
    </ModalDialog>
  </section>
</template>
