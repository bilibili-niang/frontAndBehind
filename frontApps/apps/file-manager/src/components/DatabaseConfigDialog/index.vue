<template>
  <Modal
    :open="dialog"
    title="数据库配置"
    :width="500"
    :footer="null"
    @cancel="dialog = false"
    class="database-config-dialog"
  >
    <ice-form
      ref="formRef"
      :model="formData"
      layout="vertical"
      class="database-form"
    >
      <ice-form-item label="主机地址" name="host">
        <ice-input v-model:value="formData.host" placeholder="localhost" />
      </ice-form-item>

      <ice-form-item label="端口" name="port">
        <ice-input-number
          v-model:value="formData.port"
          :min="1"
          :max="65535"
          style="width: 100%"
          placeholder="3306"
        />
      </ice-form-item>

      <ice-form-item label="用户名" name="username">
        <ice-input v-model:value="formData.username" placeholder="root" />
      </ice-form-item>

      <ice-form-item label="密码" name="password">
        <ice-input-password v-model:value="formData.password" placeholder="请输入密码" />
      </ice-form-item>

      <ice-divider />

      <div class="form-actions">
        <Button @click="dialog = false">取消</Button>
        <Button type="primary" @click="saveConfig">
          保存配置
        </Button>
      </div>
    </ice-form>
  </Modal>
</template>

<script setup lang="ts">
import { ref, reactive, watch } from 'vue'
import { message } from '@pkg/ui'
import { useConfigStore, type Config } from '@/stores/config'

interface Form {
  host: string
  port: number
  username: string
  password: string
}

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const configStore = useConfigStore()

// 默认值
const defaultForm: Form = {
  host: 'localhost',
  port: 3306,
  username: 'root',
  password: '123456'
}

const formData = reactive<Form>({ ...defaultForm })
const formRef = ref<any>()
const dialog = ref(false)
const isFirstOpen = ref(true)

watch(() => props.open, (val) => {
  dialog.value = val
  if (val && isFirstOpen.value) {
    isFirstOpen.value = false
    loadConfig()
  }
})

watch(dialog, (val) => {
  emit('update:open', val)
})

async function loadConfig() {
  await configStore.loadConfig()
  if (configStore.config && configStore.config.mysql) {
    Object.assign(formData, {
      host: configStore.config.mysql.host || defaultForm.host,
      port: configStore.config.mysql.port || defaultForm.port,
      username: configStore.config.mysql.username || defaultForm.username,
      password: configStore.config.mysql.password || defaultForm.password
    })
  } else {
    Object.assign(formData, defaultForm)
  }
}

async function saveConfig() {
  try {
    const config: Config = {
      mysql: {
        host: formData.host,
        port: formData.port,
        username: formData.username,
        password: formData.password,
        database: 'superutils_file_manager'
      },
      indexing: configStore.config?.indexing || {
        excludeC: true,
        excludeNodeModules: true,
        lastIndexed: null,
        schedule: ''
      }
    }

    await configStore.saveConfig(config)
    dialog.value = false
    message.success('数据库配置已保存')
  } catch (error) {
    console.error('Save config failed:', error)
    message.error('保存配置失败：' + (error as Error).message)
  }
}
</script>

<style scoped lang="scss">
.database-config-dialog {
  :deep(.ice-modal-content) {
    border-radius: var(--radius-md);
  }
}

.database-form {
  padding-top: 8px;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
