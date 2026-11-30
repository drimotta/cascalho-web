<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script setup>
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDirectory } from '../stores/directory.js'
import ModalDialog from '../components/ModalDialog.vue'
import PayerForm from '../components/PayerForm.vue'

const { t } = useI18n()
const directory = useDirectory()
// null: closed; {}: a new one; else the payer being edited.
const editing = ref(null)

onMounted(() => directory.loadPayers())
</script>

<template>
  <section class="payers">
    <header class="screen-header">
      <h1>{{ t('payer.title') }}</h1>
      <button type="button" class="primary create-new" @click="editing = {}">{{ t('common.create_new') }}</button>
    </header>
    <table class="list">
      <thead><tr><th>{{ t('payer.name') }}</th><th>{{ t('payer.document') }}</th><th>{{ t('payments.actions') }}</th></tr></thead>
      <tbody>
        <tr v-for="payer in directory.payers" :key="payer.id">
          <td>{{ payer.name }}</td>
          <td>{{ payer.document }}</td>
          <td><button type="button" class="secondary edit" @click="editing = payer">{{ t('common.edit') }}</button></td>
        </tr>
      </tbody>
    </table>
    <p v-if="directory.payers.length === 0" class="empty">{{ t('common.none') }}</p>
    <ModalDialog v-if="editing" :title="editing.id ? editing.name : t('payer.new')" @close="editing = null">
      <PayerForm :payer="editing.id ? editing : null" @saved="editing = null" @cancel="editing = null" />
    </ModalDialog>
  </section>
</template>
