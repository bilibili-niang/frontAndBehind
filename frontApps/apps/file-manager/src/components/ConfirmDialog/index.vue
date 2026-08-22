<template>
  <Modal
    :open="dialogVisible"
    :title="null"
    :footer="null"
    :width="450"
    :mask-closable="!loading"
    :closable="!loading"
    @cancel="handleCancel"
    class="confirm-dialog"
  >
    <div class="confirm-dialog-content">
      <!-- 标题区域 -->
      <div v-if="title" class="confirm-dialog-header">
        <Icon v-if="titleIcon" :name="getIconName(titleIcon)" :class="['confirm-dialog-icon', titleColor]" />
        <span class="confirm-dialog-title">{{ title }}</span>
      </div>

      <!-- 内容区域 -->
      <div class="confirm-dialog-body">
        <p class="confirm-dialog-message">{{ message }}</p>

        <!-- 提示信息 -->
        <ice-alert
          v-if="hint"
          :message="hint"
          :type="hintTypeMap[hintType || 'warning']"
          show-icon
          class="confirm-dialog-hint"
        />

        <!-- 项目列表 -->
        <div v-if="items && items.length > 0" class="confirm-dialog-items">
          <div v-for="(item, index) in items" :key="index" class="confirm-dialog-item">
            <Icon name="settings-fill" class="confirm-dialog-item-icon" />
            <span class="text-truncate">{{ item }}</span>
          </div>
        </div>
      </div>

      <!-- 操作按钮 -->
      <div class="confirm-dialog-footer">
        <Button :loading="loading" @click="handleCancel" :disabled="loading">
          {{ cancelText }}
        </Button>
        <Button
          :type="confirmColor === 'error' ? 'primary' : 'primary'"
          :danger="confirmColor === 'error'"
          :loading="loading"
          @click="handleConfirm"
        >
          {{ confirmText }}
        </Button>
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Icon } from '@pkg/ui'

interface Props {
  open: boolean
  title?: string
  titleIcon?: string
  titleColor?: string
  message: string
  hint?: string
  hintType?: 'info' | 'warning' | 'error' | 'success'
  confirmText?: string
  confirmColor?: string
  cancelText?: string
  loading?: boolean
  items?: string[]
}

const props = withDefaults(defineProps<Props>(), {
  title: '确认操作',
  titleIcon: 'settings-fill',
  titleColor: 'primary',
  hintType: 'warning',
  confirmText: '确认',
  confirmColor: 'primary',
  cancelText: '取消',
  loading: false,
  items: () => []
})

const emit = defineEmits<{
  'update:open': [value: boolean]
  'confirm': []
  'cancel': []
}>()

const dialogVisible = computed({
  get: () => props.open,
  set: (value) => emit('update:open', value)
})

const hintTypeMap: Record<string, string> = {
  'info': 'info',
  'warning': 'warning',
  'error': 'error',
  'success': 'success'
}

function getIconName(icon: string): string {
  const iconMap: Record<string, string> = {
    'help': 'help',
    'error': 'alert-circle',
    'check': 'check-circle',
    'info': 'info-circle'
  }
  return iconMap[icon] || 'help'
}

function handleConfirm() {
  emit('confirm')
}

function handleCancel() {
  emit('cancel')
  dialogVisible.value = false
}
</script>

<style scoped lang="scss">
.confirm-dialog {
  :deep(.ice-modal-content) {
    border-radius: var(--radius-md);
    overflow: hidden;
  }
}

.confirm-dialog-content {
  display: flex;
  flex-direction: column;
}

.confirm-dialog-header {
  display: flex;
  align-items: center;
  padding: 16px 24px;
  border-bottom: 1px solid var(--color-border-base);
}

.confirm-dialog-icon {
  font-size: 20px;
  margin-right: 12px;

  &.primary {
    color: var(--ice-color-primary-700);
  }

  &.error {
    color: var(--ice-color-danger);
  }

  &.warning {
    color: #faad14;
  }

  &.success {
    color: #52c41a;
  }
}

.confirm-dialog-title {
  font-size: 16px;
  font-weight: 500;
  color: var(--color-text-base);
}

.confirm-dialog-body {
  padding: 24px;
}

.confirm-dialog-message {
  font-size: 14px;
  color: var(--color-text-secondary);
  margin: 0 0 16px;
  line-height: 1.5;
}

.confirm-dialog-hint {
  margin-bottom: 16px;
}

.confirm-dialog-items {
  background: var(--ice-color-bg-200);
  border-radius: var(--radius-sm);
  padding: 8px 12px;
  max-height: 200px;
  overflow-y: auto;
}

.confirm-dialog-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
  font-size: 12px;
  color: var(--color-text-secondary);
}

.confirm-dialog-item-icon {
  font-size: 14px;
  color: var(--color-text-disabled);
  flex-shrink: 0;
}

.confirm-dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 16px 24px;
  border-top: 1px solid var(--color-border-base);
}
</style>
