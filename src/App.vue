<!-- SPDX-License-Identifier: AGPL-3.0-only -->
<script setup>
import { useRoute } from 'vue-router'
import AppLayout from './components/AppLayout.vue'

const route = useRoute()
</script>

<template>
  <router-view v-if="route.meta.public" />
  <AppLayout v-else><router-view /></AppLayout>
</template>
