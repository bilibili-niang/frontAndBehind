<script setup lang="ts">
import type { Tab } from '@/stores/tabs'
import TextView from './text/TextView.vue'
import MarkdownView from './markdown/MarkdownView.vue'
import CsvView from './csv/CsvView.vue'
import SheetView from './sheet/SheetView.vue'
import WordView from './word/WordView.vue'
import XmindView from './xmind/XmindView.vue'
import PdfView from './pdf/PdfView.vue'
import ImageView from './image/ImageView.vue'
import HexView from './hex/HexView.vue'
import MediaView from './media/MediaView.vue'
import ModelView from './model/ModelView.vue'

const props = defineProps<{ tab: Tab }>()
</script>

<template>
  <div class="viewer-host">
    <TextView v-if="props.tab.kind === 'text'" :tab="props.tab" />
    <MarkdownView v-else-if="props.tab.kind === 'markdown'" :tab="props.tab" />
    <CsvView v-else-if="props.tab.kind === 'csv'" :tab="props.tab" />
    <SheetView v-else-if="props.tab.kind === 'sheet'" :tab="props.tab" />
    <WordView v-else-if="props.tab.kind === 'word'" :tab="props.tab" />
    <XmindView v-else-if="props.tab.kind === 'xmind'" :tab="props.tab" />
    <PdfView v-else-if="props.tab.kind === 'pdf'" :tab="props.tab" />
    <ImageView v-else-if="props.tab.kind === 'image'" :tab="props.tab" />
    <MediaView v-else-if="props.tab.kind === 'media'" :tab="props.tab" />
    <ModelView v-else-if="props.tab.kind === 'model'" :tab="props.tab" />
    <HexView v-else-if="props.tab.kind === 'binary'" :tab="props.tab" />
    <div v-else class="pending">
      <p class="pending-title">{{ props.tab.name }}</p>
      <p v-if="props.tab.error" class="pending-sub error">{{ props.tab.error }}</p>
    </div>
  </div>
</template>

<style scoped lang="scss">
@use './ViewerHost.scss';
</style>
