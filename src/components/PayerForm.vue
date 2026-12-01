<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<!-- A payer: the address the DPS needs, which differs for a Brazilian
     payer (CNPJ or CPF, IBGE code) and a foreign one (NIF, city). -->
<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDirectory } from '../stores/directory.js'
import { LOCALES } from '../i18n.js'
import { countryOptions } from '../lib/countries.js'
import FormField from './FormField.vue'
import CodeCombobox from './CodeCombobox.vue'

const props = defineProps({ payer: { type: Object, default: null } })
const emit = defineEmits(['saved', 'cancel'])
const { t, locale } = useI18n()
const directory = useDirectory()

const FIELDS = ['name', 'document_kind', 'document', 'no_nif_reason', 'country', 'municipality_code', 'postal_code',
  'city', 'state_region', 'street', 'number', 'complement', 'district', 'phone', 'email', 'language']
const given = props.payer ?? {}
const form = reactive(Object.fromEntries(FIELDS.map((f) => [f, given[f] ?? ''])))
if (!form.country) form.country = 'BR'
if (!form.language) form.language = 'pt-BR'
const countries = computed(() => countryOptions(locale.value, given.country ?? ''))

const brazilian = computed(() => form.country.trim().toUpperCase() === 'BR')
const kinds = computed(() => (brazilian.value ? ['cnpj', 'cpf'] : ['nif', 'none']))
watch(kinds, (list) => {
  if (!list.includes(form.document_kind)) form.document_kind = list[0]
}, { immediate: true })

const error = ref(null)
const saving = ref(false)
const fieldError = (name) => error.value?.field?.(name) ?? null

function body() {
  const shown = ['name', 'country', 'document_kind', 'postal_code', 'street', 'number', 'complement', 'district', 'phone', 'email', 'language']
  if (form.document_kind !== 'none') shown.push('document')
  if (form.document_kind === 'none') shown.push('no_nif_reason')
  if (brazilian.value) shown.push('municipality_code')
  else shown.push('city', 'state_region')
  return Object.fromEntries(shown.map((f) => [f, form[f]]))
}

async function save() {
  saving.value = true
  error.value = null
  try {
    emit('saved', await directory.savePayer(body(), props.payer?.id))
  } catch (e) {
    error.value = e
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form class="payer-form" @submit.prevent.stop="save">
    <FormField :label="t('payer.name')" :error="fieldError('name')"><input v-model="form.name" name="name" /></FormField>
    <FormField :label="t('payer.country')" :error="fieldError('country')">
      <select v-model="form.country" name="country">
        <option v-for="c in countries" :key="c.code" :value="c.code">{{ c.name }}</option>
      </select>
    </FormField>
    <FormField :label="t('payer.document_kind')" :error="fieldError('document_kind')">
      <select v-model="form.document_kind" name="document_kind">
        <option v-for="k in kinds" :key="k" :value="k">{{ t(`payer.document_kinds.${k}`) }}</option>
      </select>
    </FormField>
    <FormField v-if="form.document_kind !== 'none'" :label="t('payer.document')" :error="fieldError('document')">
      <input v-model="form.document" name="document" />
    </FormField>
    <FormField v-else :label="t('payer.no_nif_reason')" :error="fieldError('no_nif_reason')">
      <select v-model="form.no_nif_reason" name="no_nif_reason">
        <option value="">{{ t('common.choose') }}</option>
        <option v-for="r in ['0', '1', '2']" :key="r" :value="r">{{ t(`payer.no_nif_reasons.${r}`) }}</option>
      </select>
    </FormField>
    <FormField v-if="brazilian" :label="t('payer.municipality_code')" :error="fieldError('municipality_code')">
      <CodeCombobox v-model="form.municipality_code" name="municipality_code" table="municipalities" :label="t('payer.municipality_code')" />
    </FormField>
    <template v-else>
      <FormField :label="t('payer.city')" :error="fieldError('city')"><input v-model="form.city" name="city" /></FormField>
      <FormField :label="t('payer.state_region')" :error="fieldError('state_region')"><input v-model="form.state_region" name="state_region" /></FormField>
    </template>
    <FormField :label="t('payer.postal_code')" :error="fieldError('postal_code')"><input v-model="form.postal_code" name="postal_code" /></FormField>
    <FormField :label="t('payer.street')" :error="fieldError('street')"><input v-model="form.street" name="street" /></FormField>
    <FormField :label="t('payer.number')" :error="fieldError('number')"><input v-model="form.number" name="number" /></FormField>
    <FormField :label="t('payer.complement')" :error="fieldError('complement')"><input v-model="form.complement" name="complement" /></FormField>
    <FormField :label="t('payer.district')" :error="fieldError('district')"><input v-model="form.district" name="district" /></FormField>
    <FormField :label="t('payer.phone')" :error="fieldError('phone')"><input v-model="form.phone" name="phone" type="tel" /></FormField>
    <FormField :label="t('payer.email')" :error="fieldError('email')"><input v-model="form.email" name="email" type="email" /></FormField>
    <FormField :label="t('payer.language')" :error="fieldError('language')">
      <select v-model="form.language" name="language">
        <option v-for="l in LOCALES" :key="l" :value="l">{{ t(`languages.${l}`) }}</option>
      </select>
    </FormField>
    <p v-if="error && !Object.keys(error.fields ?? {}).length" class="form-error" role="alert">{{ error.message }}</p>
    <div class="form-actions">
      <button type="button" class="secondary" @click="emit('cancel')">{{ t('common.cancel') }}</button>
      <button type="submit" class="primary" :disabled="saving">{{ t('common.save') }}</button>
    </div>
  </form>
</template>
