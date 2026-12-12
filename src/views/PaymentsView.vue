<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<!-- Every payment, newest first: an invoice and its NFS-e, or the half
     that exists so far. -->
<script setup>
import { onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { api } from '../services.js'
import { useDirectory } from '../stores/directory.js'
import { formatMoney } from '../lib/money.js'
import DanfseLink from '../components/DanfseLink.vue'
import ModalDialog from '../components/ModalDialog.vue'

const STATUSES = ['complete', 'missing_invoice', 'missing_nfse']
const { t, locale } = useI18n()
const directory = useDirectory()
const filters = reactive({ month: '', identity_id: '', payer_id: '', status: '' })
const payments = ref([])
const error = ref(null)
const details = ref(null)
const combining = ref(null)
const candidates = ref([])
const partner = ref(null)
const combineError = ref(null)

async function load() {
  error.value = null
  try {
    payments.value = (await api.get('/payments', { query: { ...filters } })).payments
  } catch (e) {
    error.value = e.message
  }
}

onMounted(() => Promise.all([directory.load(), load()]))
watch(filters, load)

// The identity's CNPJ, so the agent preselects its certificate.
const cnpjOf = (identity) => directory.identities.find((i) => i.id === identity?.id)?.document?.replace(/\D/g, '') || undefined
const money = (invoice) => formatMoney(invoice.total_cents, invoice.currency, locale.value)
const missing = (payment) => payment.status !== 'complete'

async function showDetails(payment) {
  details.value = (await api.get(`/payments/${payment.id}`)).payment
}

async function startCombining(payment) {
  combineError.value = null
  partner.value = null
  const query = { identity_id: payment.identity.id, payer_id: payment.payer.id }
  const list = (await api.get('/payments', { query })).payments
  candidates.value = list.filter((p) => p.id !== payment.id && p.identity.id === payment.identity.id &&
    p.payer.id === payment.payer.id && missing(p) && p.status !== payment.status)
  combining.value = payment
}

async function combine() {
  try {
    await api.post(`/payments/${combining.value.id}/combine`, { payment_id: partner.value })
    combining.value = null
    await load()
  } catch (e) {
    combineError.value = e.field?.('payment_id') ?? e.message
  }
}
</script>

<template>
  <section class="payments">
    <h1>{{ t('payments.title') }}</h1>
    <form class="filters" @submit.prevent>
      <label class="field"><span class="field-label">{{ t('payments.month') }}</span><input v-model="filters.month" type="month" name="month" /></label>
      <label class="field">
        <span class="field-label">{{ t('payments.identity') }}</span>
        <select v-model="filters.identity_id" name="identity_id">
          <option value="">{{ t('common.all') }}</option>
          <option v-for="i in directory.identities" :key="i.id" :value="String(i.id)">{{ i.name }}</option>
        </select>
      </label>
      <label class="field">
        <span class="field-label">{{ t('payments.payer') }}</span>
        <select v-model="filters.payer_id" name="payer_id">
          <option value="">{{ t('common.all') }}</option>
          <option v-for="p in directory.payers" :key="p.id" :value="String(p.id)">{{ p.name }}</option>
        </select>
      </label>
      <label class="field">
        <span class="field-label">{{ t('payments.status') }}</span>
        <select v-model="filters.status" name="status">
          <option value="">{{ t('common.all') }}</option>
          <option v-for="s in STATUSES" :key="s" :value="s">{{ t(`payments.statuses.${s}`) }}</option>
        </select>
      </label>
    </form>
    <p v-if="error" class="form-error" role="alert">{{ error }}</p>
    <table class="list">
      <thead>
        <tr>
          <th>{{ t('payments.date') }}</th><th>{{ t('payments.identity') }}</th><th>{{ t('payments.payer') }}</th>
          <th>{{ t('payments.invoice') }}</th><th>{{ t('payments.nfse') }}</th><th>{{ t('payments.status') }}</th>
          <th>{{ t('payments.actions') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="p in payments" :key="p.id" :class="`status-${p.status}`">
          <td>{{ p.date }}</td>
          <td>{{ p.identity?.name }}</td>
          <td>{{ p.payer?.name }}</td>
          <td><template v-if="p.invoice">{{ t('payments.invoice_number', { number: p.invoice.number }) }} · {{ money(p.invoice) }}</template></td>
          <td><template v-if="p.fiscal_statement">{{ p.fiscal_statement.nfse_number ?? p.fiscal_statement.dps_id }} · {{ t(`payments.statement_status.${p.fiscal_statement.status}`) }}</template></td>
          <td><span class="badge" :class="p.status">{{ t(`payments.statuses.${p.status}`) }}</span></td>
          <td class="actions">
            <button type="button" class="secondary details" @click="showDetails(p)">{{ t('payments.details') }}</button>
            <button v-if="missing(p)" type="button" class="secondary combine" @click="startCombining(p)">{{ t('payments.combine') }}</button>
          </td>
        </tr>
      </tbody>
    </table>
    <p v-if="payments.length === 0" class="empty">{{ t('payments.empty') }}</p>

    <ModalDialog v-if="details" :title="t('payments.details')" @close="details = null">
      <dl class="summary">
        <dt>{{ t('payments.date') }}</dt><dd>{{ details.date }}</dd>
        <dt>{{ t('payments.identity') }}</dt><dd>{{ details.identity?.name }}</dd>
        <dt>{{ t('payments.payer') }}</dt><dd>{{ details.payer?.name }}</dd>
        <dt>{{ t('payments.status') }}</dt><dd>{{ t(`payments.statuses.${details.status}`) }}</dd>
      </dl>
      <section v-if="details.invoice" class="details-invoice">
        <h3>{{ t('payments.invoice_number', { number: details.invoice.number }) }}</h3>
        <table class="list">
          <thead><tr><th>{{ t('invoice.description') }}</th><th>{{ t('invoice.quantity') }}</th><th>{{ t('invoice.unit_price') }}</th></tr></thead>
          <tbody>
            <tr v-for="(item, i) in details.invoice.items" :key="i">
              <td>{{ item.description }}</td><td>{{ item.quantity }}</td>
              <td>{{ formatMoney(item.unit_price_cents, details.invoice.currency, locale) }}</td>
            </tr>
          </tbody>
        </table>
        <p class="total"><span class="field-label">{{ t('invoice.total') }}</span> {{ money(details.invoice) }}</p>
        <a class="download" :href="`/api/invoices/${details.invoice.id}/pdf`">{{ t('invoice.download') }}</a>
      </section>
      <section v-if="details.fiscal_statement" class="details-statement">
        <h3>{{ t('payments.nfse') }} {{ details.fiscal_statement.nfse_number ?? '' }}</h3>
        <dl class="summary">
          <dt>{{ t('statement.summary.number') }}</dt><dd>{{ details.fiscal_statement.dps_id }}</dd>
          <dt>{{ t('payments.status') }}</dt><dd>{{ t(`payments.statement_status.${details.fiscal_statement.status}`) }}</dd>
          <dt>{{ t('statement.summary.competence') }}</dt><dd>{{ details.fiscal_statement.competence }}</dd>
          <dt>{{ t('statement.summary.amount') }}</dt><dd>{{ details.fiscal_statement.amount }}</dd>
          <dt>{{ t('statement.summary.description') }}</dt><dd>{{ details.fiscal_statement.description }}</dd>
          <template v-if="details.fiscal_statement.chave_acesso">
            <dt>{{ t('payments.key') }}</dt><dd>{{ details.fiscal_statement.chave_acesso }}</dd>
          </template>
        </dl>
        <ul v-if="details.fiscal_statement.messages?.length" class="messages">
          <li v-for="m in details.fiscal_statement.messages" :key="m">{{ m }}</li>
        </ul>
        <DanfseLink :statement="details.fiscal_statement" :cnpj="cnpjOf(details.identity)" @fetched="details.fiscal_statement.danfse = true" />
      </section>
    </ModalDialog>

    <ModalDialog v-if="combining" :title="t('payments.combine_title')" @close="combining = null">
      <form class="combine" @submit.prevent="combine">
        <p v-if="candidates.length === 0" class="empty">{{ t('payments.no_candidates') }}</p>
        <label v-for="c in candidates" :key="c.id" class="choice">
          <input v-model="partner" type="radio" name="payment_id" :value="c.id" />
          {{ c.date }} ·
          <template v-if="c.invoice">{{ t('payments.invoice_number', { number: c.invoice.number }) }}</template>
          <template v-else>{{ t('payments.nfse') }} {{ c.fiscal_statement.nfse_number ?? c.fiscal_statement.dps_id }}</template>
        </label>
        <p v-if="combineError" class="form-error" role="alert">{{ combineError }}</p>
        <div class="form-actions">
          <button type="button" class="secondary" @click="combining = null">{{ t('common.cancel') }}</button>
          <button type="submit" class="primary" :disabled="!partner">{{ t('payments.combine') }}</button>
        </div>
      </form>
    </ModalDialog>
  </section>
</template>
