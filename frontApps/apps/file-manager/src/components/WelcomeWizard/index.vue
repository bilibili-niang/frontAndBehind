<template>
  <Modal
    :open="show"
    :footer="null"
    centered
    :closable="false"
    :maskClosable="false"
    width="100vw"
    :bodyStyle="null"
    class="welcome-wizard-modal"
  >
    <div class="welcome-wizard">
      <!-- 步骤条 -->
      <ice-steps :current="currentStep - 1" class="wizard-steps" size="small">
        <ice-step title="欢迎" />
        <ice-step title="数据库配置" />
        <ice-step title="完成" />
      </ice-steps>

      <!-- 步骤内容 -->
      <div class="wizard-content">
        <!-- 步骤 1: 欢迎 -->
        <div v-show="currentStep === 1" class="step-content">
          <SearchOutlined class="welcome-icon" />
          <h1 class="welcome-title">欢迎使用 SuperUtils</h1>
          <p class="welcome-desc">
            这是一个强大的本地文件搜索工具，帮助你快速找到电脑上的任何文件。
          </p>
          <p class="welcome-hint">
            首次使用需要配置数据库，让我们开始吧！
          </p>
          <Button type="primary" size="large" class="mt-6" @click="nextStep">
            开始配置
            <RightOutlined />
          </Button>
        </div>

        <!-- 步骤 2: 数据库配置 -->
        <div v-show="currentStep === 2" class="step-content">
          <DatabaseOutlined class="step-icon" />
          <h2 class="step-title">数据库配置</h2>
          <p class="step-desc">
            请配置 MySQL 数据库连接信息，用于存储文件索引数据。
          </p>

          <ice-card class="config-form" :bordered="false">
            <ice-form layout="vertical">
              <ice-form-item label="主机" :rules="[{ required: true, message: '请输入主机地址' }]">
                <ice-input v-model:value="config.host" placeholder="localhost" />
              </ice-form-item>

              <ice-form-item label="端口" :rules="[{ required: true, message: '请输入端口号' }]">
                <ice-input-number v-model:value="config.port" :min="1" :max="65535" style="width: 100%" />
              </ice-form-item>

              <ice-form-item label="用户名" :rules="[{ required: true, message: '请输入用户名' }]">
                <ice-input v-model:value="config.username" placeholder="root" />
              </ice-form-item>

              <ice-form-item label="密码">
                <ice-input-password v-model:value="config.password" placeholder="请输入密码" />
              </ice-form-item>

              <ice-form-item label="数据库" :rules="[{ required: true, message: '请输入数据库名' }]">
                <ice-input v-model:value="config.database" placeholder="superutils_file_manager" />
              </ice-form-item>

              <Button
                type="default"
                :loading="testing"
                block
                class="mt-2"
                @click="testConnection"
              >
                <template #icon>
                  <ApiOutlined />
                </template>
                测试连接
              </Button>
            </ice-form>
          </ice-card>

          <div class="step-actions">
            <Button @click="prevStep">返回</Button>
            <Button
              type="primary"
              :disabled="!connectionSuccess"
              @click="saveAndContinue"
            >
              保存并继续
              <RightOutlined />
            </Button>
          </div>
        </div>

        <!-- 步骤 3: 完成 -->
        <div v-show="currentStep === 3" class="step-content">
          <CheckCircleOutlined class="success-icon" />
          <h2 class="success-title">配置完成！</h2>
          <p class="step-desc">
            数据库连接已成功配置。
          </p>
          <p class="welcome-hint mb-4">
            现在你可以开始使用 SuperUtils 搜索文件了。
          </p>
          <ice-alert
            type="info"
            show-icon
            class="mb-4"
          >
            <template #message>
              <span>提示：首次使用建议先进行文件索引，这样才能搜索到文件。</span>
            </template>
          </ice-alert>
          <Button type="primary" size="large" @click="finish">
            开始使用
            <RocketOutlined />
          </Button>
        </div>
      </div>
    </div>
  </Modal>
</template>

<script setup lang="ts">
import { ref, reactive, computed } from 'vue'
import {
  SearchOutlined,
  DatabaseOutlined,
  CheckCircleOutlined,
  RightOutlined,
  ApiOutlined,
  RocketOutlined
} from '@ant-design/icons-vue'
import { message } from '@pkg/ui'
import { configApi } from '@/api'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'complete': []
}>()

const show = computed({
  get: () => props.modelValue,
  set: (value) => emit('update:modelValue', value)
})

const currentStep = ref(1)
const testing = ref(false)
const connectionSuccess = ref(false)

const config = reactive({
  host: 'localhost',
  port: 3306,
  username: 'root',
  password: '',
  database: 'superutils_file_manager'
})

function nextStep() {
  if (currentStep.value === 1) currentStep.value = 2
  else if (currentStep.value === 2) currentStep.value = 3
}

function prevStep() {
  if (currentStep.value === 2) currentStep.value = 1
  else if (currentStep.value === 3) currentStep.value = 2
}

async function testConnection() {
  testing.value = true
  try {
    const result = await configApi.testDatabaseConnection(config)

    connectionSuccess.value = result.success
    if (result.success) {
      message.success('连接成功')
      await saveConfig()
    } else {
      message.error('连接失败: ' + (result.message || '数据库连接失败'))
    }
  } catch (error) {
    let errorMessage = '未知错误'
    if (error instanceof Error) {
      errorMessage = error.message
    } else if (typeof error === 'object' && error !== null) {
      errorMessage = (error as any).message || (error as any).error || JSON.stringify(error)
    } else if (typeof error === 'string') {
      errorMessage = error
    }

    message.error('测试连接时出错: ' + errorMessage)
  } finally {
    testing.value = false
  }
}

async function saveConfig() {
  try {
    const fullConfig = {
      mysql: {
        ...config
      },
      indexing: {
        excludeC: true,
        excludeNodeModules: true,
        lastIndexed: null,
        schedule: ''
      }
    }

    await configApi.saveConfig(fullConfig as any)
  } catch (error) {
    console.error('Save config error:', error)
  }
}

function saveAndContinue() {
  nextStep()
}

function finish() {
  show.value = false
  emit('complete')
}
</script>

<style scoped lang="scss">
@import './index.scss';

.welcome-wizard-modal {
  :deep(.ice-modal-content) {
    background: linear-gradient(135deg, var(--ice-color-primary) 0%, var(--ice-color-primary-700) 100%);
    padding: 0;
    height: 100vh;
  }
}

.welcome-wizard {
  display: flex;
  flex-direction: column;
  align-items: center;
  min-height: calc(100vh - 100px);
  padding: 40px 20px;
}

.wizard-steps {
  max-width: 500px;
  margin-bottom: 60px;
  background: transparent;

  :deep(.ice-steps-item-title) {
    color: var(--ice-color-bg-300) !important;
  }

  :deep(.ice-steps-item-description) {
    color: color-mix(in srgb, var(--ice-color-bg-300) 65%, transparent) !important;
  }

  :deep(.ice-steps-item-icon) {
    background: color-mix(in srgb, var(--ice-color-bg-300) 20%, transparent);
    border-color: color-mix(in srgb, var(--ice-color-bg-300) 50%, transparent);
  }

  :deep(.ice-steps-item-process .ice-steps-item-icon) {
    background: var(--ice-color-bg-300);
    border-color: var(--ice-color-bg-300);
  }

  :deep(.ice-steps-item-finish .ice-steps-item-icon) {
    background: #4caf50;
    border-color: #4caf50;
  }

  :deep(.ice-steps-item-finish .ice-steps-item-icon .ice-steps-icon) {
    color: var(--ice-color-bg-300);
  }

  :deep(.ice-steps-item-tail::after) {
    background-color: color-mix(in srgb, var(--ice-color-bg-300) 30%, transparent);
  }
}

.wizard-content {
  width: 100%;
  max-width: 500px;
}

.step-content {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.welcome-icon,
.step-icon {
  font-size: 80px;
  color: var(--ice-color-bg-300);
  margin-bottom: 24px;
}

.welcome-title,
.step-title,
.success-title {
  color: var(--ice-color-bg-300);
  font-size: 32px;
  font-weight: 600;
  margin-bottom: 16px;
}

.welcome-desc,
.step-desc {
  color: color-mix(in srgb, var(--ice-color-bg-300) 85%, transparent);
  font-size: 16px;
  max-width: 500px;
  margin-bottom: 8px;
}

.welcome-hint {
  color: color-mix(in srgb, var(--ice-color-bg-300) 65%, transparent);
  font-size: 14px;
}

.success-icon {
  font-size: 80px;
  color: #4caf50;
  margin-bottom: 24px;
}

.config-form {
  width: 100%;
  background: color-mix(in srgb, var(--ice-color-bg-300) 95%, transparent);
  border-radius: var(--radius-md);
}

.step-actions {
  display: flex;
  justify-content: center;
  gap: 16px;
  margin-top: 24px;
}

.mt-6 {
  margin-top: 24px;
}

.mb-4 {
  margin-bottom: 16px;
}
</style>
