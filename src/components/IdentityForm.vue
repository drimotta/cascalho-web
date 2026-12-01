<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script setup>
import { reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDirectory } from '../stores/directory.js'
import FormField from './FormField.vue'
import CodeCombobox from './CodeCombobox.vue'

const props = defineProps({ identity: { type: Object, default: null } })
const emit = defineEmits(['saved', 'cancel'])
const { t } = useI18n()
const directory = useDirectory()

const BANKING = ['holder', 'location', 'bank', 'bank_address', 'swift', 'iban', 'routing', 'branch', 'account']
const SIMPLES = ['1', '2', '3']
// regEspTrib; and regApTribSN, which only a ME/EPP has (Anexo I E0166).
const REGIMES = ['0', '1', '2', '3', '4', '5', '6', '9']
const SETTLEMENTS = ['1', '2', '3']

const given = props.identity ?? {}
const form = reactive({
  name: given.name ?? '',
  address: (given.address ?? []).join('\n'),
  document: given.document ?? '',
  municipal_registration: given.municipal_registration ?? '',
  municipality_code: given.municipality_code ?? '',
  simples_nacional: given.simples_nacional ?? '1',
  simples_settlement: given.simples_settlement ?? '',
  special_regime: given.special_regime ?? '0',
  banking: Object.fromEntries(BANKING.map((k) => [k, given.banking?.[k] ?? '']))
})
const logo = ref(null)
const error = ref(null)
const saving = ref(false)

async function readLogo(event) {
  const file = event.target.files?.[0]
  logo.value = file ? await file.text() : null
}

async function save() {
  saving.value = true
  error.value = null
  const body = { ...form, address: form.address.split('\n').map((l) => l.trim()).filter(Boolean), banking: { ...form.banking } }
  if (logo.value !== null) body.logo_svg = logo.value
  try {
    emit('saved', await directory.saveIdentity(body, props.identity?.id))
  } catch (e) {
    error.value = e
  } finally {
    saving.value = false
  }
}

const fieldError = (name) => error.value?.field?.(name) ?? null
</script>

<template>
  <form class="identity-form" @submit.prevent.stop="save">
    <fieldset>
      <legend>{{ t('identity.title') }}</legend>
      <FormField :label="t('identity.name')" :error="fieldError('name')"><input v-model="form.name" name="name" /></FormField>
      <FormField :label="t('identity.address')" :error="fieldError('address')"><textarea v-model="form.address" name="address" rows="3" /></FormField>
      <FormField :label="t('identity.document')" :error="fieldError('document')"><input v-model="form.document" name="document" /></FormField>
      <FormField :label="t('identity.municipal_registration')" :error="fieldError('municipal_registration')"><input v-model="form.municipal_registration" name="municipal_registration" /></FormField>
      <FormField :label="t('identity.municipality_code')" :error="fieldError('municipality_code')"><CodeCombobox v-model="form.municipality_code" name="municipality_code" table="municipalities" :label="t('identity.municipality_code')" /></FormField>
      <FormField :label="t('identity.simples_nacional')" :error="fieldError('simples_nacional')">
        <select v-model="form.simples_nacional" name="simples_nacional">
          <option v-for="o in SIMPLES" :key="o" :value="o">{{ t(`identity.simples_nacional_options.${o}`) }}</option>
        </select>
      </FormField>
      <FormField v-if="form.simples_nacional === '3'" :label="t('identity.simples_settlement')" :error="fieldError('simples_settlement')">
        <select v-model="form.simples_settlement" name="simples_settlement">
          <option value="">{{ t('common.choose') }}</option>
          <option v-for="o in SETTLEMENTS" :key="o" :value="o">{{ t(`identity.simples_settlement_options.${o}`) }}</option>
        </select>
      </FormField>
      <FormField :label="t('identity.special_regime')" :error="fieldError('special_regime')">
        <select v-model="form.special_regime" name="special_regime">
          <option v-for="o in REGIMES" :key="o" :value="o">{{ t(`identity.special_regime_options.${o}`) }}</option>
        </select>
      </FormField>
      <FormField :label="t('identity.logo')" :error="fieldError('logo_svg')">
        <input type="file" name="logo_svg" accept="image/svg+xml,.svg" @change="readLogo" />
      </FormField>
    </fieldset>
    <fieldset>
      <legend>{{ t('identity.banking') }}</legend>
      <FormField v-for="k in BANKING" :key="k" :label="t(`identity.banking_fields.${k}`)" :error="fieldError(`banking.${k}`)">
        <input v-model="form.banking[k]" :name="`banking.${k}`" />
      </FormField>
    </fieldset>
    <p v-if="error && !Object.keys(error.fields ?? {}).length" class="form-error" role="alert">{{ error.message }}</p>
    <div class="form-actions">
      <button type="button" class="secondary" @click="emit('cancel')">{{ t('common.cancel') }}</button>
      <button type="submit" class="primary" :disabled="saving">{{ t('common.save') }}</button>
    </div>
  </form>
</template>
