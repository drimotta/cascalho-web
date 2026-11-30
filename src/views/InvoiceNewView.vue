<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script setup>
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { api } from '../services.js'
import { useDirectory } from '../stores/directory.js'
import { formatMoney, toCents } from '../lib/money.js'
import EntityPicker from '../components/EntityPicker.vue'
import FormField from '../components/FormField.vue'

const CURRENCIES = ['BRL', 'USD', 'EUR']
const { t, locale } = useI18n()
const directory = useDirectory()

const blankItem = () => ({ description: '', unit_price: '', quantity: '1', discount: '' })
const form = reactive({ identity_id: null, payer_id: null, currency: '', due_on: '', notes: '', items: [blankItem()] })
const error = ref(null)
const created = ref(null)
const saving = ref(false)

onMounted(() => directory.load())

const quantityOf = (item) => (/^\d+$/.test(String(item.quantity).trim()) ? Number(item.quantity) : null)
const lineTotal = (item) => (toCents(item.unit_price) ?? 0) * (quantityOf(item) ?? 0) - (toCents(item.discount) ?? 0)
const total = computed(() => form.items.reduce((sum, item) => sum + lineTotal(item), 0))
const totalText = computed(() => formatMoney(total.value, form.currency || 'BRL', locale.value))
const fieldError = (name) => error.value?.field?.(name) ?? null

function body() {
  return {
    identity_id: form.identity_id,
    payer_id: form.payer_id,
    currency: form.currency,
    due_on: form.due_on,
    notes: form.notes,
    items: form.items.map((item) => ({
      description: item.description,
      unit_price_cents: toCents(item.unit_price),
      quantity: quantityOf(item),
      discount_cents: String(item.discount).trim() === '' ? 0 : toCents(item.discount)
    }))
  }
}

async function submit() {
  saving.value = true
  error.value = null
  created.value = null
  try {
    created.value = (await api.post('/invoices', body())).invoice
    form.due_on = ''
    form.notes = ''
    form.items = [blankItem()]
  } catch (e) {
    error.value = e
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="invoice-new">
    <h1>{{ t('invoice.title') }}</h1>
    <p v-if="created" class="notice success">
      {{ t('invoice.created', { number: created.number }) }}
      <a class="download" :href="`/api/invoices/${created.id}/pdf`">{{ t('invoice.download') }}</a>
    </p>
    <form class="invoice" @submit.prevent="submit">
      <EntityPicker v-model="form.identity_id" kind="identity" :error="fieldError('identity_id')" />
      <EntityPicker v-model="form.payer_id" kind="payer" :error="fieldError('payer_id')" />
      <FormField :label="t('invoice.currency')" :error="fieldError('currency')">
        <select v-model="form.currency" name="currency">
          <option value="">{{ t('common.choose') }}</option>
          <option v-for="c in CURRENCIES" :key="c" :value="c">{{ c }}</option>
        </select>
      </FormField>
      <FormField :label="t('invoice.due_on')" :error="fieldError('due_on')">
        <input v-model="form.due_on" type="date" name="due_on" />
      </FormField>
      <fieldset class="items">
        <legend>{{ t('invoice.items') }}</legend>
        <p v-if="fieldError('items')" class="field-error">{{ fieldError('items') }}</p>
        <div v-for="(item, i) in form.items" :key="i" class="item">
          <FormField :label="t('invoice.description')" :error="fieldError(`items[${i}].description`)">
            <input v-model="item.description" :name="`items[${i}].description`" />
          </FormField>
          <FormField :label="t('invoice.unit_price')" :error="fieldError(`items[${i}].unit_price_cents`)">
            <input v-model="item.unit_price" :name="`items[${i}].unit_price`" inputmode="decimal" />
          </FormField>
          <FormField :label="t('invoice.quantity')" :error="fieldError(`items[${i}].quantity`)">
            <input v-model="item.quantity" :name="`items[${i}].quantity`" inputmode="numeric" />
          </FormField>
          <FormField :label="t('invoice.discount')" :error="fieldError(`items[${i}].discount_cents`)">
            <input v-model="item.discount" :name="`items[${i}].discount`" inputmode="decimal" />
          </FormField>
          <button v-if="form.items.length > 1" type="button" class="secondary remove-item" @click="form.items.splice(i, 1)">{{ t('invoice.remove_item') }}</button>
        </div>
        <button type="button" class="secondary add-item" @click="form.items.push(blankItem())">{{ t('invoice.add_item') }}</button>
      </fieldset>
      <p class="total"><span class="field-label">{{ t('invoice.total') }}</span> {{ totalText }}</p>
      <FormField :label="t('invoice.notes')" :error="fieldError('notes')">
        <textarea v-model="form.notes" name="notes" rows="3" />
      </FormField>
      <p v-if="error && !Object.keys(error.fields ?? {}).length" class="form-error" role="alert">{{ error.message }}</p>
      <button type="submit" class="primary" :disabled="saving">{{ t('invoice.create') }}</button>
    </form>
  </section>
</template>
