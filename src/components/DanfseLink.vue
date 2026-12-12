<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<!-- An authorized statement's DANFSe: a link to the stored PDF or, when the
     agent could not fetch it with the NFS-e, a button to fetch it again
     through the agent. Emits fetched with the statement the server now has. -->
<script setup>
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { agent, api } from '../services.js'
import { fetchDanfse } from '../lib/issuing.js'
import { failureMessage } from '../lib/agent-messages.js'

const props = defineProps({
  statement: { type: Object, required: true },
  // The identity's CNPJ, so the agent preselects its certificate.
  cnpj: { type: String, default: undefined }
})
const emit = defineEmits(['fetched'])
const { t } = useI18n()
// Kept here too, so the link shows even when the parent keeps its copy.
const stored = ref(Boolean(props.statement.danfse))
watch(() => props.statement.danfse, (v) => { stored.value = Boolean(v) })
const fetching = ref(false)
const error = ref(null)

async function fetchAgain() {
  fetching.value = true
  error.value = null
  try {
    const saved = await fetchDanfse({ api, agent, statement: props.statement, cnpj: props.cnpj })
    stored.value = true
    emit('fetched', saved)
  } catch (e) {
    error.value = failureMessage(t, e)
  } finally {
    fetching.value = false
  }
}
</script>

<template>
  <template v-if="statement.status === 'authorized'">
    <a v-if="stored" class="danfse" :href="`/api/fiscal_statements/${statement.id}/danfse`">{{ t('statement.danfse') }}</a>
    <div v-else class="danfse-missing">
      <p>{{ t('statement.danfse_missing') }}</p>
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      <button type="button" class="secondary fetch-danfse" :disabled="fetching" @click="fetchAgain">{{ t('statement.fetch_danfse') }}</button>
    </div>
  </template>
</template>
