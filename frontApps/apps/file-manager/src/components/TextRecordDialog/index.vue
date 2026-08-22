<template>
  <Modal
    :open="modelValue"
    :title="isEditing ? '编辑文本' : '新建文本'"
    :width="600"
    :footer="null"
    centered
    @cancel="handleCancel"
    class="text-record-modal"
  >
    <ice-form layout="vertical">
      <ice-form-item label="标题">
        <ice-input
          v-model:value="localDisplayName"
          placeholder="请输入标题"
        />
      </ice-form-item>

      <ice-form-item label="内容">
        <ice-textarea
          v-model:value="localContent"
          placeholder="请输入内容"
          :rows="8"
        />
      </ice-form-item>
    </ice-form>

    <template #footer>
      <Button @click="handleCancel">取消</Button>
      <Button type="primary" :loading="loading" @click="handleSave">保存</Button>
    </template>
  </Modal>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'

interface Props {
  modelValue: boolean
  displayName?: string
  content?: string
  isEditing?: boolean
  loading?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  displayName: '',
  content: '',
  isEditing: false,
  loading: false
})

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  save: [displayName: string, content: string]
  cancel: []
}>()

const localDisplayName = ref(props.displayName)
const localContent = ref(props.content)

watch(() => props.modelValue, (val) => {
  if (val) {
    localDisplayName.value = props.displayName
    localContent.value = props.content
  }
})

function handleSave() {
  emit('save', localDisplayName.value, localContent.value)
}

function handleCancel() {
  emit('cancel')
  emit('update:modelValue', false)
}
</script>

<style scoped lang="scss">
.text-record-modal {
  :deep(.ice-form-item-label > label) {
    font-weight: 500;
  }
}
</style>
