<template>
  <div class="qr-code-generator">
    <a-row :gutter="16">
      <!-- 左侧：配置和预览 -->
      <a-col :xs="24" :md="12" :lg="10">
        <a-card class="qr-card">
          <a-form layout="vertical">
            <a-form-item label="基础链接">
              <a-input
                v-model:value="baseUrl"
                placeholder="http://172.19.102.166:8000/#/indexApp"
              />
            </a-form-item>

            <a-form-item label="时间接口地址">
              <a-input
                v-model:value="timeApiUrl"
                placeholder="http://172.19.102.166:8000/client/system/datetime"
                :disabled="!appendTime"
              />
            </a-form-item>

            <a-form-item>
              <a-switch v-model:checked="appendTime" />
              <span class="ml-2">拼接时间参数</span>
            </a-form-item>

            <a-row :gutter="8">
              <a-col :span="12">
                <a-form-item label="二维码大小(px)">
                  <a-input-number
                    v-model:value="qrSize"
                    :min="100"
                    :max="1000"
                    class="w-full"
                  />
                </a-form-item>
              </a-col>
              <a-col :span="12">
                <a-form-item label="纠错级别">
                  <a-select v-model:value="errorCorrectionLevel">
                    <a-select-option value="L">低 (L)</a-select-option>
                    <a-select-option value="M">中 (M)</a-select-option>
                    <a-select-option value="Q">高 (Q)</a-select-option>
                    <a-select-option value="H">最高 (H)</a-select-option>
                  </a-select>
                </a-form-item>
              </a-col>
            </a-row>
          </a-form>

          <div class="qr-preview">
            <div v-if="qrDataUrl" class="qr-preview__container">
              <img :src="qrDataUrl" :width="qrSize" :height="qrSize" alt="二维码" class="qr-preview__image" />
            </div>
            <div v-else class="qr-preview__placeholder">
              <QrcodeOutlined class="preview-icon" />
              <p class="qr-preview__text">点击生成按钮创建二维码</p>
            </div>
          </div>

          <div v-if="generatedUrl" class="qr-url">
            <a-input-group compact>
              <a-input v-model:value="generatedUrl" readonly class="generated-url-input" />
              <Button type="primary" @click="copyUrl">复制</Button>
            </a-input-group>
          </div>

          <a-alert
            v-if="errorMessage"
            type="error"
            show-icon
            closable
            class="mt-2"
            :message="errorMessage"
            @close="errorMessage = ''"
          />
        </a-card>

        <a-space class="mt-3">
          <Button type="primary" :loading="isLoading" @click="handleManualGenerate">
            <template #icon>
              <ReloadOutlined />
            </template>
            生成二维码
          </Button>
          <Button :disabled="!qrDataUrl" @click="downloadQrCode">
            <template #icon>
              <DownloadOutlined />
            </template>
            下载二维码
          </Button>
        </a-space>
      </a-col>

      <!-- 右侧：历史记录 -->
      <a-col :xs="24" :md="12" :lg="14">
        <a-card class="history-card" :bodyStyle="{ height: '100%', display: 'flex', flexDirection: 'column' }">
          <template #title>
            <div class="d-flex justify-space-between align-center">
              <span>生成历史</span>
              <Button
                v-if="history.length > 0"
                type="text"
                danger
                size="small"
                @click="showClearDialog = true"
              >
                <template #icon>
                  <DeleteOutlined />
                </template>
              </Button>
            </div>
          </template>

          <div v-if="history.length === 0" class="text-center py-8">
            <HistoryOutlined class="history-empty-icon" />
            <p class="history-empty-text">暂无生成历史</p>
          </div>

          <a-list v-else :data-source="history" class="history-list">
            <template #renderItem="{ item }">
              <a-list-item>
                <div class="history-content">
                  <div class="history-time">{{ formatHistoryTime(item.created_at) }}</div>
                  <div class="history-url" :title="item.generated_url">{{ item.generated_url }}</div>
                </div>
                <template #actions>
                  <Button type="text" size="small" @click="copyHistoryUrl(item.generated_url)">
                    <CopyOutlined />
                  </Button>
                  <Button type="text" size="small" @click="loadFromHistory(item)">
                    <ReloadOutlined />
                  </Button>
                  <Button type="text" danger size="small" @click="deleteHistoryItem(item.id)">
                    <DeleteOutlined />
                  </Button>
                </template>
              </a-list-item>
            </template>
          </a-list>
        </a-card>
      </a-col>
    </a-row>

    <!-- 清空历史确认对话框 -->
    <Modal
      v-model:open="showClearDialog"
      title="确认清空"
      :footer="null"
    >
      <p>确定要清空所有生成历史吗？此操作无法撤销。</p>
      <div class="text-right">
        <Button @click="showClearDialog = false">取消</Button>
        <Button danger type="primary" @click="confirmClear">清空</Button>
      </div>
    </Modal>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, inject } from 'vue'
import {
  QrcodeOutlined,
  CopyOutlined,
  DeleteOutlined,
  ReloadOutlined,
  DownloadOutlined,
  HistoryOutlined
} from '@ant-design/icons-vue'
import { message } from '@pkg/ui'
import QRCode from 'qrcode'
import { configApi } from '@/api'

const baseUrl = ref('http://172.19.102.166:8000/#/indexApp')
const timeApiUrl = ref('http://172.19.102.166:8000/client/system/datetime')
const qrSize = ref(256)
const errorCorrectionLevel = ref('M')
const appendTime = ref(true)

const qrDataUrl = ref('')
const generatedUrl = ref('')
const isLoading = ref(false)
const errorMessage = ref('')

const history = ref<Array<{
  id: number
  base_url: string
  time_api_url: string
  generated_url: string
  append_time: boolean
  qr_size: number
  error_correction_level: string
  created_at: string
}>>([])

const showClearDialog = ref(false)

async function loadConfigAndGenerate() {
  try {
    isLoading.value = true
    const response = await configApi.getQrcodeConfig()
    if (response.success && response.config) {
      const config = response.config
      baseUrl.value = config.base_url || 'http://172.19.102.166:8000/#/indexApp'
      timeApiUrl.value = config.time_api_url || 'http://172.19.102.166:8000/client/system/datetime'
      appendTime.value = config.append_time !== false
      qrSize.value = config.qr_size || 256
      errorCorrectionLevel.value = config.error_correction_level || 'M'
    }
    await generateDynamicQrCode()
  } catch (error) {
    console.error('加载配置失败:', error)
    await generateDynamicQrCode()
  } finally {
    isLoading.value = false
  }
}

async function saveConfig() {
  try {
    await configApi.saveQrcodeConfig({
      base_url: baseUrl.value,
      time_api_url: timeApiUrl.value,
      append_time: appendTime.value,
      qr_size: qrSize.value,
      error_correction_level: errorCorrectionLevel.value
    })
  } catch (error) {
    console.error('保存配置失败:', error)
  }
}

async function generateDynamicQrCode(): Promise<void> {
  if (!baseUrl.value) return
  isLoading.value = true
  errorMessage.value = ''

  try {
    if (appendTime.value) {
      await generateQrWithTimestamp()
    } else {
      generatedUrl.value = baseUrl.value
      await generateQrImage(generatedUrl.value)
    }
  } catch {
    // 页面加载时生成失败不显示错误
  } finally {
    isLoading.value = false
  }
}

async function generateQrWithTimestamp(): Promise<string> {
  if (!timeApiUrl.value) {
    errorMessage.value = '请输入时间接口地址'
    throw new Error('请输入时间接口地址')
  }

  try {
    const response = await fetch(timeApiUrl.value, {
      method: 'GET',
      mode: 'cors',
      headers: { 'Accept': 'application/json' }
    })
    const result = await response.json()

    if (result.code === 200 && result.data) {
      const timestamp = result.data
      const url = `${baseUrl.value}?time=${timestamp}`
      await generateQrImage(url)
      return url
    } else {
      errorMessage.value = '获取时间戳失败: ' + JSON.stringify(result)
      throw new Error('获取时间戳失败')
    }
  } catch (error) {
    const errMsg = error instanceof Error ? error.message : String(error)
    if (errMsg.includes('CORS') || errMsg.includes('Failed to fetch')) {
      errorMessage.value = '跨域请求被阻止,请检查后端是否允许跨域访问'
      return await useLocalTimestamp()
    } else {
      errorMessage.value = '生成二维码失败: ' + errMsg
      throw error
    }
  }
}

async function generateQrImage(url: string): Promise<void> {
  try {
    const dataUrl = await QRCode.toDataURL(url, {
      width: qrSize.value,
      margin: 2,
      errorCorrectionLevel: errorCorrectionLevel.value as 'L' | 'M' | 'Q' | 'H',
      type: 'image/png'
    })
    qrDataUrl.value = dataUrl
  } catch (error) {
    errorMessage.value = '生成二维码失败: ' + (error instanceof Error ? error.message : String(error))
  }
}

async function useLocalTimestamp(): Promise<string> {
  const timestamp = Date.now()
  const url = `${baseUrl.value}?time=${timestamp}`
  await generateQrImage(url)
  return url
}

function downloadQrCode(): void {
  if (!qrDataUrl.value) return
  const link = document.createElement('a')
  link.download = `qrcode-${Date.now()}.png`
  link.href = qrDataUrl.value
  link.click()
}

function copyUrl(): void {
  if (!generatedUrl.value) return
  navigator.clipboard.writeText(generatedUrl.value).then(() => {
    message.success('已复制到剪贴板')
  }).catch(() => {
    message.error('复制失败')
  })
}

async function loadHistory() {
  try {
    const response = await configApi.getQrcodeHistory(50)
    if (response.success) {
      history.value = response.history
    }
  } catch (error) {
    console.error('加载历史记录失败:', error)
  }
}

async function saveHistory(url: string) {
  try {
    await configApi.addQrcodeHistory({
      base_url: baseUrl.value,
      time_api_url: timeApiUrl.value,
      generated_url: url,
      append_time: appendTime.value,
      qr_size: qrSize.value,
      error_correction_level: errorCorrectionLevel.value
    })
    await loadHistory()
  } catch (error) {
    console.error('保存历史记录失败:', error)
  }
}

async function loadFromHistory(item: typeof history.value[0]) {
  baseUrl.value = item.base_url
  timeApiUrl.value = item.time_api_url
  appendTime.value = item.append_time
  qrSize.value = item.qr_size
  errorCorrectionLevel.value = item.error_correction_level
  generatedUrl.value = item.generated_url
  await generateQrImage(item.generated_url)
  message.info('已加载历史配置')
}

async function deleteHistoryItem(id: number) {
  try {
    await configApi.deleteQrcodeHistory(id)
    await loadHistory()
    message.success('已删除')
  } catch (error) {
    console.error('删除历史记录失败:', error)
    message.error('删除失败')
  }
}

async function clearHistory() {
  try {
    await configApi.clearQrcodeHistory()
    await loadHistory()
    message.success('历史记录已清空')
  } catch (error) {
    console.error('清空历史记录失败:', error)
    message.error('清空失败')
  }
}

function confirmClear() {
  showClearDialog.value = false
  clearHistory()
}

function copyHistoryUrl(url: string) {
  navigator.clipboard.writeText(url).then(() => {
    message.success('已复制到剪贴板')
  }).catch(() => {
    message.error('复制失败')
  })
}

function formatHistoryTime(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const yesterday = new Date(today.getTime() - 86400000)
  const dateOnly = new Date(date.getFullYear(), date.getMonth(), date.getDate())

  let dateStr2 = ''
  if (dateOnly.getTime() === today.getTime()) {
    dateStr2 = '今天'
  } else if (dateOnly.getTime() === yesterday.getTime()) {
    dateStr2 = '昨天'
  } else {
    dateStr2 = `${date.getMonth() + 1}-${date.getDate()}`
  }

  return `${dateStr2} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
}

async function handleManualGenerate() {
  if (!baseUrl.value) return
  isLoading.value = true
  errorMessage.value = ''

  try {
    let resultUrl = ''
    if (appendTime.value) {
      resultUrl = await generateQrWithTimestamp()
    } else {
      resultUrl = baseUrl.value
      await generateQrImage(resultUrl)
    }
    generatedUrl.value = resultUrl
    await saveHistory(resultUrl)
    await saveConfig()
  } catch {
    // 生成失败时不保存历史记录
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  loadHistory()
  loadConfigAndGenerate()
})
</script>

<style lang="scss">
@import './index.scss';

.d-flex {
  display: flex;
}

.justify-space-between {
  justify-content: space-between;
}

.align-center {
  align-items: center;
}

.mt-2 {
  margin-top: $spacing-sm;
}

.mt-3 {
  margin-top: $spacing-md;
}

.qr-preview {
  text-align: center;
  padding: $spacing-xl;
  background: var(--surface-color, #ffffff);
  border: 1px solid var(--border-color, rgba(5, 5, 5, 0.12));
  border-radius: $radius-md;
  margin: $spacing-lg 0;
}

.qr-preview__container {
  display: inline-block;
}

.qr-preview__placeholder {
  padding: $spacing-xxxl;
}

.qr-preview__text {
  margin-top: $spacing-sm;
  color: var(--text-secondary-color, rgba(0, 0, 0, 0.65));
}

.qr-url {
  margin-top: $spacing-lg;
}

.history-card {
  height: 100%;
}

.history-content {
  flex: 1;
  min-width: 0;
}

.history-time {
  font-size: $font-size-sm;
  color: var(--text-secondary-color, rgba(0, 0, 0, 0.65));
  margin-bottom: $spacing-xs;
}

.history-url {
  font-size: $font-size-base;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.w-full {
  width: 100%;
}

.preview-icon {
  font-size: 48px;
  color: var(--text-secondary-color, rgba(0, 0, 0, 0.65));
}

.generated-url-input {
  width: calc(100% - 80px);
}

.history-empty-icon {
  font-size: 32px;
  color: var(--text-secondary-color, rgba(0, 0, 0, 0.65));
  margin-bottom: $spacing-sm;
}

.history-empty-text {
  color: var(--text-secondary-color, rgba(0, 0, 0, 0.65));
}

.history-list {
  flex: 1;
  overflow-y: auto;
}

.text-right {
  text-align: right;
}
</style>
