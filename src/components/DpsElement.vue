<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<!-- One element of the DPS layout and what is inside it. `values` is the
     object of the group it belongs to; `prefix` names its inputs. -->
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

const path = computed(() => (isChoice(props.node) ? `${props.prefix}choice` : `${props.prefix}${props.node.name}`))
const optional = computed(() => !isChoice(props.node) && !props.required && props.node.min === 0)
const present = computed(() => isChoice(props.node) || !optional.value || props.node.name in props.values)
const leaf = computed(() => !isChoice(props.node) && props.node.items.length === 0)
const repeated = computed(() => !isChoice(props.node) && isRepeated(props.node))

function list() {
  return props.values[props.node.name]
}
</script>

<template>
  <fieldset v-if="isChoice(node)" class="dps-choice">
    <legend>{{ t('statement.choose_one') }}</legend>
    <select :name="path" :value="chosen(node, values)" @change="choose(node, values, $event.target.value)">
      <option v-if="node.optional" value="">{{ t('common.none') }}</option>
      <option v-for="c in node.choice" :key="c.name" :value="c.name">{{ label(c) }}</option>
    </select>
    <template v-for="c in node.choice" :key="c.name">
      <DpsElement v-if="c.name in values" :node="c" :values="values" :prefix="prefix" required />
    </template>
  </fieldset>
  <div v-else class="dps-element" :class="{ optional }">
    <label v-if="optional" class="dps-include">
      <input type="checkbox" :name="`${path}/include`" :checked="present" @change="setIncluded(node, values, $event.target.checked)" />
      {{ t('statement.add_optional', { name: label(node) }) }}
    </label>
    <template v-if="present">
      <label v-if="leaf && !repeated" class="field dps-field">
        <span class="field-label">{{ label(node) }}</span>
        <input :name="path" :value="values[node.name]" @input="values[node.name] = $event.target.value" />
        <small v-if="node.doc" class="field-hint">{{ node.doc }}</small>
      </label>
      <div v-else-if="repeated" class="field dps-repeated">
        <span class="field-label">{{ label(node) }}</span>
        <small v-if="node.doc" class="field-hint">{{ node.doc }}</small>
        <div v-for="(item, i) in list()" :key="i" class="dps-repeated-item">
          <input v-if="leaf" :name="`${path}[${i}]`" :value="item" @input="list()[i] = $event.target.value" />
          <fieldset v-else class="dps-group">
            <legend>{{ label(node) }} {{ i + 1 }}</legend>
            <DpsElement v-for="(child, j) in node.items" :key="child.name ?? `choice${j}`" :node="child" :values="item" :prefix="`${path}[${i}]/`" />
          </fieldset>
          <button v-if="list().length > Math.max(node.min, 1)" type="button" class="secondary remove" @click="list().splice(i, 1)">{{ t('common.remove') }}</button>
        </div>
        <button v-if="list().length < node.max" type="button" class="secondary add-another" @click="addRepeat(node, values)">{{ t('statement.add_another') }}</button>
      </div>
      <fieldset v-else class="dps-group">
        <legend :title="node.doc || null">{{ label(node) }}</legend>
        <DpsElement v-for="(child, i) in node.items" :key="child.name ?? `choice${i}`" :node="child" :values="values[node.name]" :prefix="`${path}/`" />
      </fieldset>
    </template>
  </div>
</template>
