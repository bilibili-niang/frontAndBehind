<template>
  <ice-modal
    :open="open"
    title="确认删除"
    :footer="null"
    @cancel="handleCancel"
  >
    <p>确定要删除「{{ target?.name }}」吗？此操作无法撤销。</p>
    <div class="text-right">
      <Button @click="handleCancel">取消</Button>
      <Button danger type="primary" :loading="confirmLoading" @click="handleOk">
        删除
      </Button>
    </div>
  </ice-modal>
</template>

<script setup lang="ts">
import { Button, message } from '@pkg/ui'
import { configApi } from '@/api'

const props = defineProps<{
  open: boolean
  target: { id: number; name: string } | null
  confirmLoading: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  confirm: [id: number]
}>()

function handleCancel() {
  emit('update:open', false)
}

async function handleOk() {
  if (!props.target) return
  try {
    await configApi.deleteApiDoc(props.target.id)
    message.success('已删除')
    emit('confirm', props.target.id)
    emit('update:open', false)
  } catch {
    message.error('删除失败')
  }
}
</script>

<style scoped lang="scss">
.text-right {
  text-align: right;
}
</style>
