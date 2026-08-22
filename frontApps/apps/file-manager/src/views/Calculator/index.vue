<template>
  <div class="calculator-container">
    <ice-row :gutter="16">
      <ice-col :xs="24" :md="16" :lg="12">
        <ice-card class="calculator-card">
          <div class="calculator-display">
            <div class="expression">{{ expression }}</div>
            <div class="result">{{ display }}</div>
          </div>

          <div class="calculator-buttons">
            <ice-row :gutter="[8, 8]">
              <ice-col v-for="btn in buttons" :key="btn.value" :span="6">
                <Button
                  :class="[
                    'calc-btn',
                    { 'operator': btn.type === 'operator' },
                    { 'equals': btn.type === 'equals' },
                    { 'clear': btn.type === 'clear' },
                    { 'function': btn.type === 'function' }
                  ]"
                  size="large"
                  block
                  @click="handleButton(btn)"
                >
                  {{ btn.label }}
                </Button>
              </ice-col>
            </ice-row>
          </div>
        </ice-card>
      </ice-col>

      <ice-col :xs="24" :md="8" :lg="12">
        <ice-card
          class="history-card"
        >
          <template #title>
            <div class="d-flex justify-space-between align-center">
              <span>计算历史</span>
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
            <p class="history-empty-text">暂无计算历史</p>
          </div>

          <ice-list v-else :data-source="history" class="history-list">
            <template #renderItem="{ item }">
              <ice-list-item>
                <div class="history-content">
                  <div class="history-time">{{ formatHistoryTime(item.created_at) }}</div>
                  <div class="history-calc">
                    <span class="history-expression">{{ item.expression }}</span>
                    <span class="history-equals">=</span>
                    <span class="history-result">{{ item.result }}</span>
                  </div>
                </div>
                <template #actions>
                  <Button type="text" size="small" @click="copyResult(item.result)">
                    <CopyOutlined />
                  </Button>
                  <Button type="text" danger size="small" @click="deleteHistoryItem(item.id)">
                    <DeleteOutlined />
                  </Button>
                </template>
              </ice-list-item>
            </template>
          </ice-list>
        </ice-card>
      </ice-col>
    </ice-row>

    <!-- 清空历史确认对话框 -->
    <Modal
      v-model:open="showClearDialog"
      title="确认清空"
      :footer="null"
    >
      <p>确定要清空所有计算历史吗？此操作无法撤销。</p>
      <div class="text-right">
        <Button @click="showClearDialog = false">取消</Button>
        <Button danger type="primary" @click="confirmClear">清空</Button>
      </div>
    </Modal>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { CopyOutlined, DeleteOutlined, HistoryOutlined } from '@ant-design/icons-vue'
import { message } from '@pkg/ui'
import { configApi } from '@/api'

const display = ref('0')
const expression = ref('')
const showClearDialog = ref(false)
const history = ref<Array<{
  id: number
  expression: string
  result: string
  created_at: string
}>>([])

const buttons = [
  { label: 'C', value: 'C', type: 'clear', color: 'error' },
  { label: '±', value: '±', type: 'function', color: 'default' },
  { label: '%', value: '%', type: 'function', color: 'default' },
  { label: '÷', value: '/', type: 'operator', color: 'primary' },
  { label: '7', value: '7', type: 'number', color: 'default' },
  { label: '8', value: '8', type: 'number', color: 'default' },
  { label: '9', value: '9', type: 'number', color: 'default' },
  { label: '×', value: '*', type: 'operator', color: 'primary' },
  { label: '4', value: '4', type: 'number', color: 'default' },
  { label: '5', value: '5', type: 'number', color: 'default' },
  { label: '6', value: '6', type: 'number', color: 'default' },
  { label: '-', value: '-', type: 'operator', color: 'primary' },
  { label: '1', value: '1', type: 'number', color: 'default' },
  { label: '2', value: '2', type: 'number', color: 'default' },
  { label: '3', value: '3', type: 'number', color: 'default' },
  { label: '+', value: '+', type: 'operator', color: 'primary' },
  { label: '0', value: '0', type: 'number', color: 'default' },
  { label: '.', value: '.', type: 'number', color: 'default' },
  { label: '⌫', value: '⌫', type: 'function', color: 'default' },
  { label: '=', value: '=', type: 'equals', color: 'primary' }
]

function handleButton(btn: any) {
  if (btn.type === 'number') handleNumber(btn.value)
  else if (btn.type === 'operator') handleOperator(btn.value)
  else if (btn.type === 'function') handleFunction(btn.value)
  else if (btn.type === 'equals') calculate()
  else if (btn.type === 'clear') clear()
}

function handleNumber(value: string) {
  if (display.value === '0' && value !== '.') {
    display.value = value
  } else {
    if (value === '.' && display.value.includes('.')) return
    display.value += value
  }
}

function handleOperator(value: string) {
  if (expression.value && display.value) calculate()
  expression.value = display.value + ' ' + value + ' '
  display.value = '0'
}

function handleFunction(value: string) {
  if (value === '±') {
    if (display.value !== '0') {
      display.value = display.value.startsWith('-')
        ? display.value.substring(1)
        : '-' + display.value
    }
  } else if (value === '%') {
    display.value = String(parseFloat(display.value) / 100)
  } else if (value === '⌫') {
    if (display.value.length > 1) {
      display.value = display.value.substring(0, display.value.length - 1)
    } else {
      display.value = '0'
    }
  }
}

function calculate() {
  try {
    let fullExpression = expression.value + display.value
    fullExpression = fullExpression.replace(/×/g, '*').replace(/÷/g, '/')
    const result = eval(fullExpression)

    if (isNaN(result) || !isFinite(result)) throw new Error('Invalid result')

    const formattedResult = formatNumber(result)
    const finalExpression = expression.value + display.value
    display.value = formattedResult
    expression.value = ''
    saveHistory(finalExpression, formattedResult)
  } catch {
    message.error('计算错误')
    display.value = 'Error'
    expression.value = ''
  }
}

function formatNumber(num: number): string {
  if (Number.isInteger(num)) return String(num)
  return parseFloat(num.toPrecision(12)).toString()
}

function clear() {
  display.value = '0'
  expression.value = ''
}

async function loadHistory() {
  try {
    const response = await configApi.getCalculatorHistory(50)
    if (response.success) history.value = response.history
  } catch (error) {
    console.error('加载历史记录失败:', error)
  }
}

async function saveHistory(expression: string, result: string) {
  try {
    await configApi.addCalculatorHistory(expression, result)
    await loadHistory()
  } catch (error) {
    console.error('保存历史记录失败:', error)
    message.error('保存历史记录失败')
  }
}

async function deleteHistoryItem(id: number) {
  try {
    await configApi.deleteCalculatorHistory(id)
    await loadHistory()
    message.success('已删除')
  } catch (error) {
    console.error('删除失败:', error)
    message.error('删除失败')
  }
}

async function clearHistory() {
  try {
    await configApi.clearCalculatorHistory()
    await loadHistory()
    message.success('历史记录已清空')
  } catch (error) {
    console.error('清空失败:', error)
    message.error('清空失败')
  }
}

function confirmClear() {
  showClearDialog.value = false
  clearHistory()
}

function copyResult(result: string) {
  navigator.clipboard.writeText(result).then(() => {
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
  if (dateOnly.getTime() === today.getTime()) dateStr2 = '今天'
  else if (dateOnly.getTime() === yesterday.getTime()) dateStr2 = '昨天'
  else dateStr2 = `${date.getMonth() + 1}-${date.getDate()}`

  return `${dateStr2} ${date.getHours().toString().padStart(2, '0')}:${date.getMinutes().toString().padStart(2, '0')}`
}

onMounted(() => {
  loadHistory()
})
</script>

<style scoped lang="scss">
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

.calculator-card {
  max-width: 400px;
  margin: 0 auto;
}

.calculator-display {
  text-align: right;
  padding: 20px;
  background: var(--ice-color-bg-300);
  border: 1px solid var(--color-border-base);
  border-radius: var(--radius-md);
  margin-bottom: 16px;

  .expression {
    font-size: 16px;
    color: var(--color-text-secondary);
    min-height: 24px;
  }

  .result {
    font-size: 32px;
    font-weight: 500;
    color: var(--color-text-base);
  }
}

.calculator-buttons {
  :deep(.ice-btn) {
    height: 56px;
    font-size: 20px;
  }

  :deep(.operator) {
    background: color-mix(in srgb, var(--ice-color-primary) 10%, transparent);
    border-color: color-mix(in srgb, var(--ice-color-primary) 30%, transparent);
  }

  :deep(.equals) {
    background: var(--ice-color-primary);
    border-color: var(--ice-color-primary);
    color: var(--ice-color-bg-300);
  }

  :deep(.clear) {
    background: color-mix(in srgb, var(--ice-color-danger) 10%, transparent);
    border-color: color-mix(in srgb, var(--ice-color-danger) 30%, transparent);
    color: var(--ice-color-danger);
  }
}

.history-card {
  height: calc(100vh - 32px);
}

.history-content {
  flex: 1;
  min-width: 0;
}

.history-time {
  font-size: 12px;
  color: var(--color-text-secondary);
  margin-bottom: 2px;
}

.history-calc {
  font-size: 14px;
}

.history-expression {
  color: var(--color-text-secondary);
}

.history-equals {
  margin: 0 4px;
  color: var(--color-text-secondary);
}

.history-result {
  font-weight: 500;
  color: var(--color-text-base);
}
</style>
