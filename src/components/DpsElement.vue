<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<!-- One element of the DPS layout and what is inside it. `values` is the
     object of the group it belongs to; `prefix` names its inputs.
     Each element is named once: a choice is a picker beside its input (or
     above the chosen group's fields), and an optional element's checkbox
     carries its name. A field with a few codes is a question with radio
     buttons, one with many a list by meaning, one whose code comes from a
     long official table (municipality, service, NBS, country, IBS/CBS) a
     search by name or code, the municipal service code (cTribMun) a search
     in the codes used before for the national one, and one that can only
     have one code is not asked. `flat` is for an
     element that has a section of its own: no box, and an optional one is
     a yes-or-no question. The official description shows while a field
     has focus. -->
<script setup>
import { computed, inject, ref, unref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { addRepeat, choose, chosen, isChoice, isRepeated, setIncluded } from '../lib/dps.js'
import { codeOptions } from '../lib/codes.js'
import { tableFor } from '../lib/code-tables.js'
import { ruleState } from '../lib/dps-rules.js'
import CodeCombobox from './CodeCombobox.vue'

const props = defineProps({
  node: { type: Object, required: true },
  values: { type: Object, required: true },
  prefix: { type: String, default: '' },
  required: { type: Boolean, default: false },
  flat: { type: Boolean, default: false }
})
const { t, te, locale } = useI18n()

// A field's label in the page language, else its XSD name; a question
// where the government's form asks one.
const label = (node) => (te(`dps_fields.${node.name}`) ? t(`dps_fields.${node.name}`) : node.name)
const question = (node) => (te(`dps_questions.${node.name}`) ? t(`dps_questions.${node.name}`) : label(node))
const isLeaf = (node) => node.items.length === 0

const RADIOS = 4
const LONG_TEXT = ['TSDesc2000', 'TSDescInfCompl']
// Tables whose names are long descriptions, given the whole row.
const LONG_NAMES = ['services', 'nbs', 'cclasstrib', 'indop']

const path = computed(() => (isChoice(props.node) ? `${props.prefix}choice` : `${props.prefix}${props.node.name}`))
// What Anexo I's rules say of this element in this DPS (lib/dps-rules.js):
// hidden, its value gone (or fixed), when it does not apply; asked
// without an opt-in, and started, when required.
const dpsContext = inject('dpsContext', null)
const context = computed(() => unref(dpsContext) ?? { root: props.values })
const rule = computed(() => (isChoice(props.node) ? { shown: true, required: false } : ruleState(path.value, props.values, context.value)))
const hidden = computed(() => !rule.value.shown)
watch(hidden, (h) => {
  if (!h || !props.values) return
  if (rule.value.otherwise !== undefined) props.values[props.node.name] = rule.value.otherwise
  else delete props.values[props.node.name]
}, { immediate: true })
const ruleRequired = computed(() => rule.value.required)
const missing = computed(() => ruleRequired.value && props.values && !(props.node.name in props.values))
watch(missing, (m) => { if (m) setIncluded(props.node, props.values, true) }, { immediate: true })

const optional = computed(() => !isChoice(props.node) && !props.required && !ruleRequired.value && props.node.min === 0)
const present = computed(() => isChoice(props.node) || !optional.value || props.node.name in props.values)
const leaf = computed(() => !isChoice(props.node) && isLeaf(props.node))
const repeated = computed(() => !isChoice(props.node) && isRepeated(props.node))
const fixed = computed(() => leaf.value && props.node.codes?.length === 1 && !optional.value)

// [{value, text}] for a field picked from a list, else null.
const options = computed(() => (leaf.value && props.node.codes?.length ? codeOptions(props.node.codes, locale.value) : null))
// The official table a field is searched in, else null.
const table = computed(() => (leaf.value ? tableFor(props.node) : null))

// cTribMun: each municipality has its own codes and no API lists them, so
// the form offers those the identity used before for the cTribNac beside
// it (cTribNac => Promise<entries>, from the page) and takes a new one.
const MUNICIPAL_CODE = /^(?!000)\d{3}$/
const usedCodes = inject('municipalServiceCodes', null)
const municipal = computed(() => leaf.value && props.node.name === 'cTribMun' && unref(usedCodes) !== null)
const municipalOptions = ref([])
watch(() => [municipal.value && unref(usedCodes), props.values?.cTribNac], async ([lookup, cTribNac]) => {
  municipalOptions.value = lookup ? await lookup(cTribNac ?? '').catch(() => []) : []
}, { immediate: true })

// Finding the municipality's codes on ADN (one PIN, through the agent):
// the page keeps them and offers them from then on.
const findCodes = inject('findMunicipalCodes', null)
const findable = computed(() => municipal.value && unref(findCodes) && /^\d{6}$/.test(props.values?.cTribNac ?? ''))
const finding = ref(null) // null, {state: 'finding'} or what findMunicipalCodes says
watch(() => props.values?.cTribNac, () => { finding.value = null })
async function findWithAdn() {
  finding.value = { state: 'finding' }
  finding.value = await unref(findCodes)(props.values?.cTribNac ?? '')
}
const findText = computed(() => {
  const f = finding.value
  if (!f) return ''
  if (f.state === 'found') return t('municipal_find.found', { n: f.count }, f.count)
  if (f.state === 'unavailable') {
    const why = te(`municipal_check.reasons.${f.reason}`) ? t(`municipal_check.reasons.${f.reason}`) : f.reason
    return t('municipal_find.unavailable', { reason: why })
  }
  return t('municipal_find.finding')
})

// Values the page filled in from ADN, by path.
const prefilled = inject('prefilled', null)
const fromAdn = computed(() => Boolean(prefilled?.has(path.value)))

// Checking the code with the municipality (ADN, through the agent) asks
// for the card's PIN, so it waits for the button; its answer is advice.
const checkCode = inject('checkMunicipalCode', null)
const checkable = computed(() => municipal.value && unref(checkCode) && MUNICIPAL_CODE.test(props.values?.cTribMun ?? ''))
const check = ref(null) // null, {state: 'checking'} or what checkMunicipalCode says
watch(() => [props.values?.cTribNac, props.values?.cTribMun], () => { check.value = null })
async function checkWithMunicipality() {
  check.value = { state: 'checking' }
  check.value = await unref(checkCode)(props.values?.cTribNac ?? '', props.values?.cTribMun)
}
const checkText = computed(() => {
  const c = check.value
  if (!c) return ''
  if (c.state === 'accepted') {
    if (!c.incidence) return t('municipal_check.accepted_no_iss')
    if (c.rate === null) return t('municipal_check.accepted')
    const rate = new Intl.NumberFormat(locale.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(c.rate)
    return t('municipal_check.accepted_rate', { rate })
  }
  if (c.state === 'unavailable') {
    const why = te(`municipal_check.reasons.${c.reason}`) ? t(`municipal_check.reasons.${c.reason}`) : c.reason
    return t('municipal_check.unavailable', { reason: why })
  }
  return t(`municipal_check.${c.state}`)
})
const radios = computed(() => options.value && props.node.codes?.length > 0 && options.value.length <= RADIOS)
const longText = computed(() => LONG_TEXT.includes(props.node.type) || LONG_NAMES.includes(table.value))

// The chosen member of a choice, if any.
const picked = computed(() =>
  isChoice(props.node) ? props.node.choice.find((c) => c.name in props.values) ?? null : null
)
const pickedLeaf = computed(() => picked.value && isLeaf(picked.value) && !isRepeated(picked.value))
const pickedTable = computed(() => (pickedLeaf.value ? tableFor(picked.value) : null))

function list() {
  return props.values[props.node.name]
}

function set(value) {
  props.values[props.node.name] = value
}
</script>

<template>
  <template v-if="hidden" />

  <div v-else-if="isChoice(node)" class="dps-choice">
    <div class="dps-choice-row">
      <select :name="path" :aria-label="t('statement.choose_one')" :value="chosen(node, values)" @change="choose(node, values, $event.target.value)">
        <option v-if="node.optional" value="">{{ t('common.none') }}</option>
        <option v-for="c in node.choice" :key="c.name" :value="c.name">{{ label(c) }}</option>
      </select>
      <CodeCombobox v-if="pickedTable" :key="picked.name" :name="`${prefix}${picked.name}`" :table="pickedTable" :label="label(picked)" :model-value="values[picked.name] ?? ''" @update:model-value="values[picked.name] = $event" />
      <input v-else-if="pickedLeaf" :name="`${prefix}${picked.name}`" :aria-label="label(picked)" :value="values[picked.name]" @input="values[picked.name] = $event.target.value" />
      <span v-if="pickedLeaf && picked.doc" class="help-tip" tabindex="0" :aria-label="picked.doc">?<small class="field-hint" role="tooltip">{{ picked.doc }}</small></span>
    </div>
    <template v-if="picked && isRepeated(picked)">
      <DpsElement :node="picked" :values="values" :prefix="prefix" required />
    </template>
    <div v-else-if="picked" class="dps-choice-fields dps-fields">
      <DpsElement v-for="(child, i) in picked.items" :key="child.name ?? `choice${i}`" :node="child" :values="values[picked.name]" :prefix="`${prefix}${picked.name}/`" />
    </div>
  </div>

  <template v-else-if="fixed" />

  <div v-else-if="leaf && !repeated" class="field dps-field" :class="{ wide: radios || longText, 'dps-question': radios }">
    <div class="field-head">
      <label v-if="optional" class="dps-include">
        <input type="checkbox" :name="`${path}/include`" :checked="present" @change="setIncluded(node, values, $event.target.checked)" />
        {{ question(node) }}
      </label>
      <span v-else-if="radios" class="field-label">{{ question(node) }}</span>
      <label v-else :for="path" class="field-label">{{ question(node) }}</label>
      <span v-if="node.doc && !options" class="help-tip" tabindex="0" :aria-label="node.doc">?<small class="field-hint" role="tooltip">{{ node.doc }}</small></span>
    </div>
    <template v-if="present">
      <div v-if="radios" class="dps-radios" role="radiogroup" :aria-label="question(node)">
        <label v-for="o in options" :key="o.value" class="choice">
          <input type="radio" :name="path" :value="o.value" :checked="values[node.name] === o.value" @change="set(o.value)" />
          {{ o.text }}
        </label>
      </div>
      <select v-else-if="options" :id="path" :name="path" :value="values[node.name]" @change="set($event.target.value)">
        <option v-if="!values[node.name]" value="">{{ t('common.choose') }}</option>
        <option v-for="o in options" :key="o.value" :value="o.value">{{ o.text }}</option>
      </select>
      <template v-else-if="municipal">
        <CodeCombobox :id="path" :name="path" :options="municipalOptions" :accept="MUNICIPAL_CODE" :label="optional ? label(node) : null" :model-value="values[node.name] ?? ''" @update:model-value="set" />
        <div v-if="findable" class="municipal-check-row">
          <button type="button" class="secondary municipal-find" :disabled="finding?.state === 'finding'" @click="findWithAdn">{{ t('municipal_find.button') }}</button>
          <span v-if="finding" class="municipal-find-result" role="status">{{ findText }}</span>
        </div>
        <div v-if="checkable" class="municipal-check-row">
          <button type="button" class="secondary municipal-check" :disabled="check?.state === 'checking'" @click="checkWithMunicipality">{{ t('municipal_check.button') }}</button>
          <span v-if="check" class="municipal-check-result" :class="`municipal-check-${check.state}`" role="status">{{ checkText }}</span>
        </div>
      </template>
      <CodeCombobox v-else-if="table" :id="path" :name="path" :table="table" :label="optional ? label(node) : null" :model-value="values[node.name] ?? ''" @update:model-value="set" />
      <textarea v-else-if="longText" :id="path" :name="path" rows="4" :value="values[node.name]" @input="set($event.target.value)" />
      <input v-else :id="path" :name="path" :aria-label="optional ? label(node) : null" :value="values[node.name]" @input="set($event.target.value)" />
      <small v-if="fromAdn" class="prefilled">{{ t('municipal_find.prefilled') }}</small>
    </template>
  </div>

  <div v-else-if="repeated" class="field dps-repeated wide">
    <label v-if="optional" class="dps-include">
      <input type="checkbox" :name="`${path}/include`" :checked="present" @change="setIncluded(node, values, $event.target.checked)" />
      {{ label(node) }}
    </label>
    <span v-else class="field-label">{{ label(node) }}</span>
    <template v-if="present">
      <div v-for="(item, i) in list()" :key="i" class="dps-repeated-item">
        <input v-if="leaf" :name="`${path}[${i}]`" :aria-label="`${label(node)} ${i + 1}`" :value="item" @input="list()[i] = $event.target.value" />
        <fieldset v-else class="dps-group">
          <legend>{{ label(node) }} {{ i + 1 }}</legend>
          <div class="dps-fields">
            <DpsElement v-for="(child, j) in node.items" :key="child.name ?? `choice${j}`" :node="child" :values="item" :prefix="`${path}[${i}]/`" />
          </div>
        </fieldset>
        <button v-if="list().length > Math.max(node.min, 1)" type="button" class="secondary remove" @click="list().splice(i, 1)">{{ t('common.remove') }}</button>
      </div>
      <button v-if="list().length < node.max" type="button" class="secondary add-another" @click="addRepeat(node, values)">{{ t('statement.add_another') }}</button>
    </template>
  </div>

  <div v-else-if="flat" class="dps-flat wide">
    <div v-if="optional" class="field dps-question">
      <span class="field-label">{{ question(node) }}</span>
      <div class="dps-radios" role="radiogroup" :aria-label="question(node)">
        <label class="choice"><input type="radio" :name="`${path}/include`" value="yes" :checked="present" @change="setIncluded(node, values, true)" /> {{ t('common.yes') }}</label>
        <label class="choice"><input type="radio" :name="`${path}/include`" value="no" :checked="!present" @change="setIncluded(node, values, false)" /> {{ t('common.no') }}</label>
      </div>
    </div>
    <div v-if="present" class="dps-fields">
      <DpsElement v-for="(child, i) in node.items" :key="child.name ?? `choice${i}`" :node="child" :values="values[node.name]" :prefix="`${path}/`" />
    </div>
  </div>

  <fieldset v-else class="dps-group wide" :class="{ collapsed: !present }">
    <legend :title="node.doc || null">
      <label v-if="optional" class="dps-include">
        <input type="checkbox" :name="`${path}/include`" :checked="present" @change="setIncluded(node, values, $event.target.checked)" />
        {{ label(node) }}
      </label>
      <template v-else>{{ label(node) }}</template>
    </legend>
    <div v-if="present" class="dps-fields">
      <DpsElement v-for="(child, i) in node.items" :key="child.name ?? `choice${i}`" :node="child" :values="values[node.name]" :prefix="`${path}/`" />
    </div>
  </fieldset>
</template>
