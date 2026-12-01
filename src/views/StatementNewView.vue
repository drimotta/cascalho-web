<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<!-- A new NFS-e: the server builds the DPS, a preview shows what it says,
     and the agent signs and sends it. Whatever the agent answers is
     recorded on the server, including an outcome nobody knows yet. -->
<script setup>
import { computed, onMounted, provide, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { agent, api } from '../services.js'
import { issue, recover, settle } from '../lib/issuing.js'
import { contentOf, formTree, initialValues, valuesFrom } from '../lib/dps.js'
import { layout } from '../lib/layout.js'
import { ruleState } from '../lib/dps-rules.js'
import { checkMunicipalCode, findMunicipalCodes, municipalServiceCodes } from '../lib/municipal-codes.js'
import { toDecimal } from '../lib/money.js'
import { useDirectory } from '../stores/directory.js'
import DpsElement from '../components/DpsElement.vue'
import EntityPicker from '../components/EntityPicker.vue'
import FormField from '../components/FormField.vue'
import ModalDialog from '../components/ModalDialog.vue'

const AGENT_ERRORS = ['agent_not_running', 'pin', 'pin_locked', 'certificate_mismatch', 'token', 'cancelled', 'network']
const { t, locale } = useI18n()
const directory = useDirectory()

const tree = ref([])
const values = reactive({})
const form = reactive({ identity_id: null, payer_id: null, amount: '', competence: '', linkInvoice: false, invoice_id: '', reuse: false, reuse_id: '' })
const currentIdentity = computed(() => directory.identities.find((i) => i.id === form.identity_id) ?? null)
const environment = ref('staging')
// The municipality of the service, else the identity's (as for an export),
// and the competence (else today): what ADN is asked about.
const placeOfService = () => values.serv?.locPrest?.cLocPrestacao || currentIdentity.value?.municipality_code || ''
const competence = () => form.competence || new Date().toISOString().slice(0, 10)
const cnpj = () => currentIdentity.value?.document?.replace(/\D/g, '') || undefined

// The cTribMun codes offered (DpsElement): those the identity used before
// and those ADN gave for the municipality. A new list from ADN bumps
// codesVersion, which makes DpsElement ask again.
const codesVersion = ref(0)
const offered = ref([])
const adnList = ref(null)
provide('municipalServiceCodes', computed(() => {
  const identityId = form.identity_id
  const municipality = placeOfService()
  void codesVersion.value
  return async (cTribNac) => {
    const entries = await municipalServiceCodes(api, identityId, cTribNac, municipality, locale.value)
    offered.value = [...entries]
    adnList.value = entries.adn
    return entries
  }
}))
provide('findMunicipalCodes', async (cTribNac) => {
  const found = await findMunicipalCodes(agent, api, {
    environment: environment.value, municipality: placeOfService(), cTribNac, date: competence(), cnpj: cnpj()
  })
  codesVersion.value++
  return found
})
// Checking a cTribMun with the municipality, with the card.
provide('checkMunicipalCode', (cTribNac, cTribMun) => checkMunicipalCode(agent, {
  environment: environment.value, municipality: placeOfService(), cTribNac, cTribMun, date: competence(), cnpj: cnpj()
}))
const openInvoices = ref([])
const earlier = ref([])
const recovered = ref([])
const error = ref(null)
const pending = ref(null)

const built = ref(null) // the statement in the preview
const signing = ref(false)
const agentError = ref(null)
const result = ref(null) // {outcome, messages, statement}

onMounted(async () => {
  recover({ api, agent }).then((ids) => { recovered.value = ids }).catch(() => {})
  const [schema, , payments, statements] = await Promise.all([
    api.get('/dps_schema'), directory.load(),
    api.get('/payments', { query: { status: 'missing_nfse' } }), api.get('/fiscal_statements')
  ])
  tree.value = formTree(schema)
  environment.value = schema.environment
  Object.assign(values, initialValues(tree.value))
  openInvoices.value = payments.payments.filter((p) => p.invoice)
  earlier.value = statements.fiscal_statements.filter((s) => s.status === 'authorized')
})

// An earlier NFS-e XML (from the Emissor Nacional, say): the server reads
// it, takes or creates its identity and payer, and the form starts from
// its DPS fields and amount; the competence stays to be chosen.
const imported = ref(null)
const importError = ref(null)
async function importXml(event) {
  const file = event.target.files?.[0]
  if (!file) return
  importError.value = null
  imported.value = null
  try {
    const answer = await api.post('/nfse_imports', { xml: await file.text() })
    await directory.load()
    form.identity_id = answer.identity.id
    form.payer_id = answer.payer.id
    form.amount = answer.amount ?? ''
    form.reuse = false
    for (const key of Object.keys(values)) delete values[key]
    Object.assign(values, valuesFrom(tree.value, answer.content))
    imported.value = answer
  } catch (e) {
    importError.value = e.field?.('xml') ?? e.message
  }
}
const importedText = computed(() => {
  const a = imported.value
  if (!a) return ''
  const part = (kind, x) => t(`statement.import.${kind}_${x.created ? 'new' : 'kept'}`, { name: x.name })
  return [t('statement.import.done', { number: a.nfse_number ?? '' }), part('identity', a.identity), part('payer', a.payer)].join(' ')
})

// What the Anexo I rules (lib/dps-rules.js) look at: the whole form, the
// identity and payer chosen, and whether ADN said the municipality has an
// active convênio (when its codes were looked up there).
const dpsContext = computed(() => ({
  root: values,
  identity: currentIdentity.value,
  payer: directory.payers.find((p) => p.id === form.payer_id) ?? null,
  agreementActive: adnList.value ? Boolean(adnList.value.agreement) : undefined
}))
provide('dpsContext', dpsContext)

// The rate (pAliq) of the cTribMun chosen, from ADN, filled in where the
// rules ask for it and nobody has typed one; marked until it is changed.
const prefilled = reactive(new Set())
provide('prefilled', prefilled)
const PALIQ = 'valores/trib/tribMun/pAliq'
const adnRate = computed(() => {
  const tribMun = values.valores?.trib?.tribMun
  const entry = offered.value.find((e) => e.code === values.serv?.cServ?.cTribMun)
  if (!tribMun || entry?.rate == null || !ruleState(PALIQ, tribMun, dpsContext.value).shown) return null
  return entry.rate.toFixed(2)
})
watch(adnRate, (rate) => {
  const tribMun = values.valores?.trib?.tribMun
  if (rate === null || !tribMun || (tribMun.pAliq && !prefilled.has(PALIQ))) return
  tribMun.pAliq = rate
  prefilled.add(PALIQ)
})
watch(() => values.valores?.trib?.tribMun?.pAliq, (value) => {
  if (prefilled.has(PALIQ) && value !== adnRate.value) prefilled.delete(PALIQ)
})

// The DPS grouped like the government's form: people, service, amounts.
// A section whose parts the rules all leave out is hidden, but stays in
// the page so its fields can clear what they held.
const steps = computed(() => layout(tree.value, values))
const sectionShown = (section) =>
  section.always || section.entries.some((e) => !e.node.name || ruleState(`${e.prefix}${e.node.name}`, e.values, dpsContext.value).shown)

const invoices = computed(() => openInvoices.value.filter((p) =>
  p.identity?.id === form.identity_id && p.payer?.id === form.payer_id))
const fieldError = (name) => error.value?.field?.(name) ?? null
const generalError = computed(() => error.value && !Object.keys(error.value.fields ?? {}).length ? error.value.message : null)

function body() {
  const b = {
    identity_id: form.identity_id,
    payer_id: form.payer_id,
    amount: toDecimal(form.amount) ?? form.amount,
    competence: form.competence,
    content: contentOf(values)
  }
  if (form.linkInvoice && form.invoice_id) b.invoice_id = Number(form.invoice_id)
  if (form.reuse && form.reuse_id) b.reuse_id = Number(form.reuse_id)
  return b
}

async function preview() {
  error.value = null
  pending.value = null
  result.value = null
  try {
    built.value = (await api.post('/fiscal_statements', body())).fiscal_statement
    agentError.value = null
  } catch (e) {
    if (e.code === 'outcome_pending') {
      const { fiscal_statements: list } = await api.get('/fiscal_statements')
      pending.value = list.find((s) => s.dps_id === e.details.dps_id) ?? { dps_id: e.details.dps_id }
    } else {
      error.value = e
    }
  }
}

async function cancel() {
  if (built.value?.status === 'built') {
    try {
      await api.delete(`/fiscal_statements/${built.value.id}`)
    } catch {
      // Left built, it blocks nothing.
    }
  }
  built.value = null
}

function agentMessage(e) {
  if (AGENT_ERRORS.includes(e.code)) return t(`statement.errors.${e.code}`)
  return t('statement.errors.other', { message: e.message || e.code })
}

async function run(step, statement) {
  signing.value = true
  agentError.value = null
  try {
    const outcome = await step({ api, agent, statement })
    result.value = { ...outcome, statement: outcome.statement ?? statement }
    built.value = null
    pending.value = null
  } catch (e) {
    agentError.value = e.status !== undefined ? e.message : agentMessage(e)
  } finally {
    signing.value = false
  }
}

const submit = () => run(issue, built.value)
const lookUpPending = () => run(settle, pending.value)
const lookUp = () => run(settle, result.value.statement)
</script>

<template>
  <section class="statement-new">
    <h1>{{ t('statement.title') }}</h1>
    <p v-if="recovered.length" class="notice">{{ t('statement.recovered', { list: recovered.join(', ') }) }}</p>
    <div v-if="pending" class="notice warning" role="alert">
      <p>{{ t('statement.pending', { dps: pending.dps_id }) }}</p>
      <p v-if="agentError" class="form-error">{{ agentError }}</p>
      <button type="button" class="primary look-up" :disabled="signing" @click="lookUpPending">{{ t('statement.look_up') }}</button>
    </div>

    <div v-if="result" class="notice outcome" :class="result.outcome">
      <template v-if="result.outcome === 'authorized'">
        <p>{{ t('statement.outcomes.authorized', { key: result.statement.chave_acesso }) }}</p>
        <a class="danfse" :href="`/api/fiscal_statements/${result.statement.id}/danfse`">{{ t('statement.danfse') }}</a>
      </template>
      <template v-else-if="result.outcome === 'rejected'">
        <p>{{ t('statement.outcomes.rejected') }}</p>
        <ul class="messages"><li v-for="m in result.messages" :key="m">{{ m }}</li></ul>
      </template>
      <template v-else>
        <p>{{ t('statement.outcomes.unknown') }}</p>
        <p v-if="agentError" class="form-error" role="alert">{{ agentError }}</p>
        <button type="button" class="primary look-up" :disabled="signing" @click="lookUp">{{ t('statement.look_up') }}</button>
      </template>
    </div>

    <form class="statement" @submit.prevent="preview">
      <nav class="form-steps">
        <a v-for="(step, n) in steps" :key="step.id" :href="`#${step.id}`"><span class="step-number">{{ n + 1 }}</span><span class="step-name">{{ t(`statement.steps.${step.id}`) }}</span></a>
      </nav>

      <div v-for="step in steps" :id="step.id" :key="step.id" class="form-step">
        <h2>{{ t(`statement.steps.${step.id}`) }}</h2>
        <section v-for="section in step.sections" v-show="sectionShown(section)" :key="section.id" class="form-section" :data-section="section.id">
          <h3>{{ t(`statement.sections.${section.id}`) }}</h3>
          <template v-if="section.id === 'general'">
            <div class="dps-fields">
              <FormField :label="t('statement.competence')" :error="fieldError('competence')">
                <input v-model="form.competence" type="date" name="competence" />
              </FormField>
            </div>
            <div class="field reused">
              <label class="check"><input v-model="form.reuse" type="checkbox" name="reuse" /> {{ t('statement.reuse') }}</label>
              <select v-if="form.reuse" v-model="form.reuse_id" name="reuse_id">
                <option value="">{{ t('common.choose') }}</option>
                <option v-for="s in earlier" :key="s.id" :value="String(s.id)">
                  {{ t('statement.reuse_option', { number: s.nfse_number ?? s.dps_id, payer: s.payer?.name ?? '', competence: s.competence }) }}
                </option>
              </select>
              <p v-if="form.reuse" class="hint reuse-hint">{{ t('statement.dps_fields_reused') }}</p>
              <span v-if="fieldError('reuse_id')" class="field-error">{{ fieldError('reuse_id') }}</span>
            </div>

            <div class="field import-nfse">
              <label class="field-label" for="nfse_xml">{{ t('statement.import.label') }}</label>
              <input id="nfse_xml" type="file" name="nfse_xml" accept=".xml,text/xml,application/xml" @change="importXml" />
              <span v-if="imported" class="imported" role="status">{{ importedText }}</span>
              <span v-if="importError" class="field-error import-error" role="alert">{{ importError }}</span>
            </div>

            <div class="field linked">
              <label class="check"><input v-model="form.linkInvoice" type="checkbox" name="link_invoice" /> {{ t('statement.link_invoice') }}</label>
              <select v-if="form.linkInvoice" v-model="form.invoice_id" name="invoice_id">
                <option value="">{{ t('common.choose') }}</option>
                <option v-for="p in invoices" :key="p.invoice.id" :value="String(p.invoice.id)">
                  {{ t('statement.invoice_option', { number: p.invoice.number, date: p.invoice.due_on }) }}
                </option>
              </select>
              <span v-if="fieldError('invoice_id')" class="field-error">{{ fieldError('invoice_id') }}</span>
            </div>
          </template>
          <EntityPicker v-if="section.id === 'provider'" v-model="form.identity_id" kind="identity" :error="fieldError('identity_id')" />
          <EntityPicker v-if="section.id === 'taker'" v-model="form.payer_id" kind="payer" :error="fieldError('payer_id')" />
          <div class="dps-fields">
            <FormField v-if="section.id === 'values'" :label="t('statement.amount')" :error="fieldError('amount')">
              <input v-model="form.amount" name="amount" inputmode="decimal" />
            </FormField>
            <DpsElement v-for="(e, i) in section.entries" :key="`${e.prefix}${e.node.name ?? `choice${i}`}`" :node="e.node" :values="e.values" :prefix="e.prefix" flat />
          </div>
        </section>
      </div>
      <p v-if="fieldError('content')" class="field-error">{{ fieldError('content') }}</p>

      <p v-if="generalError" class="form-error" role="alert">{{ generalError }}</p>
      <button type="submit" class="primary preview">{{ t('statement.preview') }}</button>
    </form>

    <ModalDialog v-if="built" :title="t('statement.preview_title')" @close="cancel">
      <dl class="summary">
        <dt>{{ t('statement.summary.number') }}</dt><dd>{{ built.dps_id }}</dd>
        <dt>{{ t('statement.summary.taker') }}</dt><dd>{{ built.summary?.taker_name }}</dd>
        <dt>{{ t('statement.summary.amount') }}</dt><dd>{{ built.summary?.amount }}</dd>
        <dt>{{ t('statement.summary.competence') }}</dt><dd>{{ built.summary?.competence ?? built.competence }}</dd>
        <dt>{{ t('statement.summary.description') }}</dt><dd>{{ built.summary?.description }}</dd>
      </dl>
      <p v-if="signing" class="notice">{{ t('statement.signing') }}</p>
      <p v-if="agentError" class="form-error" role="alert">{{ agentError }}</p>
      <template #footer>
        <button type="button" class="secondary cancel" :disabled="signing" @click="cancel">{{ t('common.cancel') }}</button>
        <button type="button" class="primary submit" :disabled="signing" @click="submit">{{ t('statement.submit') }}</button>
      </template>
    </ModalDialog>
  </section>
</template>
