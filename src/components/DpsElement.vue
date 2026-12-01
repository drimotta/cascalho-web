<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<!-- One element of the DPS layout and what is inside it. `values` is the
     object of the group it belongs to; `prefix` names its inputs.
     Each element is named once: a choice is a picker beside its input (or
     above the chosen group's fields), and an optional element's checkbox
     carries its name. The official description shows while a field has
     focus. -->
<script setup>
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { addRepeat, choose, chosen, isChoice, isRepeated, setIncluded } from '../lib/dps.js'

const props = defineProps({
  node: { type: Object, required: true },
  values: { type: Object, required: true },
  prefix: { type: String, default: '' },
  required: { type: Boolean, default: false }
})
const { t, te } = useI18n()

// A field's label in the page language, else its XSD name.
const label = (node) => (te(`dps_fields.${node.name}`) ? t(`dps_fields.${node.name}`) : node.name)
const isLeaf = (node) => node.items.length === 0

const path = computed(() => (isChoice(props.node) ? `${props.prefix}choice` : `${props.prefix}${props.node.name}`))
const optional = computed(() => !isChoice(props.node) && !props.required && props.node.min === 0)
const present = computed(() => isChoice(props.node) || !optional.value || props.node.name in props.values)
const leaf = computed(() => !isChoice(props.node) && isLeaf(props.node))
const repeated = computed(() => !isChoice(props.node) && isRepeated(props.node))

// The chosen member of a choice, if any.
const picked = computed(() =>
  isChoice(props.node) ? props.node.choice.find((c) => c.name in props.values) ?? null : null
)
const pickedLeaf = computed(() => picked.value && isLeaf(picked.value) && !isRepeated(picked.value))

function list() {
  return props.values[props.node.name]
}
</script>

<template>
  <div v-if="isChoice(node)" class="dps-choice">
    <div class="dps-choice-row">
      <select :name="path" :aria-label="t('statement.choose_one')" :value="chosen(node, values)" @change="choose(node, values, $event.target.value)">
        <option v-if="node.optional" value="">{{ t('common.none') }}</option>
        <option v-for="c in node.choice" :key="c.name" :value="c.name">{{ label(c) }}</option>
      </select>
      <input v-if="pickedLeaf" :name="`${prefix}${picked.name}`" :aria-label="label(picked)" :value="values[picked.name]" @input="values[picked.name] = $event.target.value" />
    </div>
    <small v-if="pickedLeaf && picked.doc" class="field-hint">{{ picked.doc }}</small>
    <template v-else-if="picked && isRepeated(picked)">
      <DpsElement :node="picked" :values="values" :prefix="prefix" required />
    </template>
    <div v-else-if="picked" class="dps-choice-fields">
      <DpsElement v-for="(child, i) in picked.items" :key="child.name ?? `choice${i}`" :node="child" :values="values[picked.name]" :prefix="`${prefix}${picked.name}/`" />
    </div>
  </div>

  <div v-else-if="leaf && !repeated" class="field dps-field">
    <label v-if="optional" class="dps-include">
      <input type="checkbox" :name="`${path}/include`" :checked="present" @change="setIncluded(node, values, $event.target.checked)" />
      {{ label(node) }}
    </label>
    <label v-else :for="path" class="field-label">{{ label(node) }}</label>
    <template v-if="present">
      <input :id="path" :name="path" :aria-label="optional ? label(node) : null" :value="values[node.name]" @input="values[node.name] = $event.target.value" />
      <small v-if="node.doc" class="field-hint">{{ node.doc }}</small>
    </template>
  </div>

  <div v-else-if="repeated" class="field dps-repeated">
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
          <DpsElement v-for="(child, j) in node.items" :key="child.name ?? `choice${j}`" :node="child" :values="item" :prefix="`${path}[${i}]/`" />
        </fieldset>
        <button v-if="list().length > Math.max(node.min, 1)" type="button" class="secondary remove" @click="list().splice(i, 1)">{{ t('common.remove') }}</button>
      </div>
      <button v-if="list().length < node.max" type="button" class="secondary add-another" @click="addRepeat(node, values)">{{ t('statement.add_another') }}</button>
    </template>
  </div>

  <fieldset v-else class="dps-group" :class="{ collapsed: !present }">
    <legend :title="node.doc || null">
      <label v-if="optional" class="dps-include">
        <input type="checkbox" :name="`${path}/include`" :checked="present" @change="setIncluded(node, values, $event.target.checked)" />
        {{ label(node) }}
      </label>
      <template v-else>{{ label(node) }}</template>
    </legend>
    <template v-if="present">
      <DpsElement v-for="(child, i) in node.items" :key="child.name ?? `choice${i}`" :node="child" :values="values[node.name]" :prefix="`${path}/`" />
    </template>
  </fieldset>
</template>
