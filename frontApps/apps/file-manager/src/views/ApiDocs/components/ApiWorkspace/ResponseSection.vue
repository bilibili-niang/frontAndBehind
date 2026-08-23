<template>
  <div class="response-section">
    <ResponseViewer :response="response" :error="error" />
  </div>
</template>

<script setup lang="ts">
import ResponseViewer from '../ResponseViewer/index.vue'

defineProps<{
  response: any
  error: string
}>()
</script>

<style scoped lang="scss">
.response-section {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
}
</style>
