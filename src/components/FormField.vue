<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<!-- A label around one input, with the server's objection under it. -->
<script setup>
defineProps({ label: { type: String, required: true }, error: { type: String, default: null } })
</script>

<template>
  <label class="field" :class="{ invalid: error }">
    <span class="field-label">{{ label }}</span>
    <slot />
    <span v-if="error" class="field-error">{{ error }}</span>
  </label>
</template>
