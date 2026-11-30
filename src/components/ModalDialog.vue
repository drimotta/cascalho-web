<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script setup>
import { useI18n } from 'vue-i18n'

defineProps({ title: { type: String, required: true } })
const emit = defineEmits(['close'])
const { t } = useI18n()
</script>

<template>
  <div class="modal-backdrop" @click.self="emit('close')" @keydown.esc="emit('close')">
    <div class="modal" role="dialog" aria-modal="true" :aria-label="title">
      <header class="modal-header">
        <h2>{{ title }}</h2>
        <button type="button" class="modal-close" :aria-label="t('common.close')" @click="emit('close')">×</button>
      </header>
      <div class="modal-body"><slot /></div>
      <footer v-if="$slots.footer" class="modal-footer"><slot name="footer" /></footer>
    </div>
  </div>
</template>
