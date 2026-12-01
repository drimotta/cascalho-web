<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<!-- A field that takes a code from a long official table (municipalities,
     services, NBS, countries...), searched by name or code as you type:
     an ARIA combobox with a listbox of "Name (UF) — code". Only the code
     is stored; a saved code that is not on the list is kept as it is. -->
<script setup>
import { computed, nextTick, onMounted, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { entryText, loadTable, MIN_LETTERS, search } from '../lib/code-tables.js'

const props = defineProps({
  table: { type: String, required: true },
  modelValue: { type: String, default: '' },
  id: { type: String, default: null },
  name: { type: String, default: null },
  label: { type: String, default: null }
})
const emit = defineEmits(['update:modelValue'])
const { t, locale } = useI18n()

const listId = `${props.id ?? useId()}-options`
const entries = ref([])
const text = ref('')
const open = ref(false)
const active = ref(-1)
const list = ref(null)

const current = computed(() => entries.value.find((e) => e.code === props.modelValue) ?? null)
const shown = () => (current.value ? entryText(current.value) : props.modelValue ?? '')
const results = computed(() => (open.value ? search(entries.value, text.value) : []))
const short = computed(() => {
  const typed = text.value.trim()
  return typed !== '' && !/\d/.test(typed) && typed.length < MIN_LETTERS
})
const status = computed(() => {
  if (!open.value || !text.value.trim()) return ''
  if (short.value) return t('combobox.type_more', { n: MIN_LETTERS })
  return results.value.length ? '' : t('combobox.nothing')
})
const optionId = (i) => `${listId}-${i}`

async function load() {
  entries.value = await loadTable(props.table, locale.value)
  if (!open.value) text.value = shown()
}
onMounted(load)
watch(() => [props.table, locale.value], load)
watch(() => props.modelValue, () => { if (!open.value) text.value = shown() })

function typed(event) {
  text.value = event.target.value
  open.value = true
  active.value = -1
}

function pick(entry) {
  open.value = false
  active.value = -1
  if (entry.code !== props.modelValue) emit('update:modelValue', entry.code)
  text.value = entryText(entry)
}

function close() {
  open.value = false
  active.value = -1
  text.value = shown()
}

async function move(step) {
  if (!open.value) open.value = true
  const n = results.value.length
  if (!n) return
  active.value = Math.min(Math.max(active.value + step, 0), n - 1)
  await nextTick()
  list.value?.querySelector(`#${CSS.escape(optionId(active.value))}`)?.scrollIntoView?.({ block: 'nearest' })
}

function keydown(event) {
  if (event.key === 'ArrowDown') move(1)
  else if (event.key === 'ArrowUp') move(-1)
  else if (event.key === 'Enter' && open.value && results.value[active.value]) pick(results.value[active.value])
  else if (event.key === 'Escape' && open.value) close()
  else return
  event.preventDefault()
}

// Leaving the field takes a code typed in full, clears it when emptied, and
// otherwise goes back to what was saved.
function leave() {
  if (!open.value) return
  const typed = text.value.trim()
  const exact = entries.value.find((e) => e.code.toLowerCase() === typed.replace(/[\s./-]/g, '').toLowerCase())
  if (!typed) {
    open.value = false
    if (props.modelValue) emit('update:modelValue', '')
  } else if (exact) {
    pick(exact)
  } else {
    close()
  }
}
</script>

<template>
  <div class="combobox">
    <input
      :id="id"
      :name="name"
      type="text"
      role="combobox"
      autocomplete="off"
      aria-autocomplete="list"
      :aria-label="label"
      :aria-expanded="String(open && results.length > 0)"
      :aria-controls="listId"
      :aria-activedescendant="open && active >= 0 ? optionId(active) : null"
      :value="text"
      @input="typed"
      @keydown="keydown"
      @blur="leave"
    />
    <ul v-if="open && results.length" :id="listId" ref="list" role="listbox" class="combobox-list">
      <li
        v-for="(entry, i) in results"
        :id="optionId(i)"
        :key="entry.code"
        role="option"
        class="combobox-option"
        :aria-selected="String(i === active)"
        @mousedown.prevent="pick(entry)"
      >{{ entryText(entry) }}</li>
    </ul>
    <span class="combobox-status" role="status">{{ status }}</span>
  </div>
</template>
