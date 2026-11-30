<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<!-- An identity or a payer: the only one there is, or a dropdown, and a
     way to create a new one in a modal. -->
<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDirectory } from '../stores/directory.js'
import ModalDialog from './ModalDialog.vue'
import IdentityForm from './IdentityForm.vue'
import PayerForm from './PayerForm.vue'

const props = defineProps({
  kind: { type: String, required: true, validator: (k) => ['identity', 'payer'].includes(k) },
  modelValue: { type: Number, default: null },
  error: { type: String, default: null }
})
const emit = defineEmits(['update:modelValue'])
const { t } = useI18n()
const directory = useDirectory()
const creating = ref(false)

const items = computed(() => (props.kind === 'identity' ? directory.identities : directory.payers))
const label = computed(() => (props.kind === 'identity' ? t('invoice.identity') : t('invoice.payer')))
const newTitle = computed(() => (props.kind === 'identity' ? t('identity.new') : t('payer.new')))

watch(items, (list) => {
  if (props.modelValue === null && list.length === 1) emit('update:modelValue', list[0].id)
}, { immediate: true })

function pick(event) {
  emit('update:modelValue', event.target.value ? Number(event.target.value) : null)
}

function created(record) {
  creating.value = false
  emit('update:modelValue', record.id)
}
</script>

<template>
  <div class="field entity-picker" :class="{ invalid: error }">
    <span class="field-label">{{ label }}</span>
    <div class="entity-picker-row">
      <select v-if="items.length > 1" :name="`${kind}_id`" :value="modelValue ?? ''" @change="pick">
        <option value="">{{ t('common.choose') }}</option>
        <option v-for="item in items" :key="item.id" :value="item.id">{{ item.name }}</option>
      </select>
      <span v-else-if="items.length === 1" class="entity-only">{{ items[0].name }}</span>
      <span v-else class="entity-none">{{ t('common.none') }}</span>
      <button type="button" class="create-new" @click="creating = true">{{ t('common.create_new') }}</button>
    </div>
    <span v-if="error" class="field-error">{{ error }}</span>
    <ModalDialog v-if="creating" :title="newTitle" @close="creating = false">
      <IdentityForm v-if="kind === 'identity'" @saved="created" @cancel="creating = false" />
      <PayerForm v-else @saved="created" @cancel="creating = false" />
    </ModalDialog>
  </div>
</template>
