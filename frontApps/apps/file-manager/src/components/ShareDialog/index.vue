<template>
  <Modal
    :open="modelValue"
    title="分享文件"
    :width="450"
    :footer="null"
    centered
    @cancel="handleClose"
    class="share-modal"
  >
    <div class="share-content">
      <p class="share-hint">扫描二维码或复制链接访问</p>

      <div class="qrcode-container">
        <img
          v-if="qrCode"
          :src="qrCode"
          alt="QR Code"
          width="180"
          height="180"
        />
        <div v-else class="qrcode-placeholder">
          <ice-spin size="large" />
        </div>
      </div>

      <ice-input-group compact class="url-input">
        <ice-input :value="url" readonly style="width: calc(100% - 80px)" />
        <Button type="primary" @click="handleCopy">
          复制
        </Button>
      </ice-input-group>

      <div class="share-info">
        IP: {{ ip }}:{{ port }}
      </div>
    </div>

    <template #footer>
      <Button @click="handleClose">关闭</Button>
    </template>
  </Modal>
</template>

<script setup lang="ts">
import { message } from '@pkg/ui'

interface Props {
  modelValue: boolean
  url: string
  ip: string
  port: number | string
  qrCode: string
}

withDefaults(defineProps<Props>(), {
  url: '',
  ip: '',
  port: 0,
  qrCode: ''
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  copy: []
}>()

async function handleCopy() {
  try {
    await navigator.clipboard.writeText(window.location.href)
    message.success('链接已复制')
    emit('copy')
  } catch {
    message.error('复制失败')
  }
}

function handleClose() {
  emit('update:modelValue', false)
}
</script>

<style scoped lang="scss">
.share-content {
  text-align: center;
}

.share-hint {
  color: var(--color-text-disabled);
  margin-bottom: 16px;
}

.qrcode-container {
  display: flex;
  justify-content: center;
  margin-bottom: 16px;
}

.qrcode-placeholder {
  width: 180px;
  height: 180px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--ice-color-bg-200);
  border-radius: var(--radius-md);
}

.url-input {
  margin-bottom: 12px;
}

.share-info {
  color: var(--color-text-disabled);
  font-size: 12px;
}
</style>
