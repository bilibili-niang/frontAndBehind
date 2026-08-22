<template>
  <div class="countdown-container">
    <ice-card>
      <template #title>
        <div class="d-flex justify-space-between align-center">
          <span>我的倒计时</span>
          <div class="d-flex align-center gap-2">
            <ice-tag color="blue">{{ countdowns.length }} 个倒计时</ice-tag>
            <Button type="primary" size="small" @click="openAddDialog">
              <template #icon>
                <PlusOutlined />
              </template>
              新建倒计时
            </Button>
          </div>
        </div>
      </template>

      <div v-if="countdowns.length === 0" class="text-center py-8">
        <FieldTimeOutlined class="empty-icon" />
        <p class="empty-hint">暂无倒计时，请添加第一个倒计时</p>
      </div>

      <ice-row v-else :gutter="[16, 16]">
        <ice-col v-for="countdown in sortedCountdowns" :key="countdown.id" :xs="24" :sm="12" :md="8" :lg="6">
          <ice-card
            class="countdown-item"
            :class="{ 'is-expired': countdown.remaining < 0 }"
          >
            <div class="countdown-header">
              <div class="countdown-title">{{ countdown.title }}</div>
              <div class="countdown-actions">
                <Button type="text" size="small" @click="openEditDialog(countdown)">
                  <EditOutlined />
                </Button>
                <Button type="text" danger size="small" @click="openDeleteDialog(countdown.id)">
                  <DeleteOutlined />
                </Button>
              </div>
            </div>

            <ice-tag v-if="countdown.repeat && countdown.repeat !== 'none'" color="blue" class="mb-2">
              <template #icon>
                <ReloadOutlined />
              </template>
              {{ getRepeatLabel(countdown.repeat) }}
            </ice-tag>

            <div class="countdown-display">
              <template v-if="countdown.remaining !== null">
                <template v-if="countdown.remaining >= 0">
                  <div class="remaining-label">距离还有</div>
                  <template v-if="countdown.time">
                    <div class="time-display">
                      <span class="time-value">{{ countdown.remainingHours }}</span>
                      <span class="time-unit">时</span>
                      <span class="time-value">{{ countdown.remainingMinutes }}</span>
                      <span class="time-unit">分</span>
                      <span class="time-value">{{ countdown.remainingSeconds }}</span>
                      <span class="time-unit">秒</span>
                    </div>
                  </template>
                  <template v-else>
                    <span class="days-value">{{ countdown.remaining ?? 0 }}</span>
                    <span class="days-unit">天</span>
                  </template>
                </template>
                <template v-else>
                  <div class="remaining-label">已过去</div>
                  <template v-if="countdown.time">
                    <div class="time-display">
                      <span class="time-value">{{ Math.abs(countdown.remainingHours ?? 0) }}</span>
                      <span class="time-unit">时</span>
                      <span class="time-value">{{ Math.abs(countdown.remainingMinutes ?? 0) }}</span>
                      <span class="time-unit">分</span>
                      <span class="time-value">{{ Math.abs(countdown.remainingSeconds ?? 0) }}</span>
                      <span class="time-unit">秒</span>
                    </div>
                  </template>
                  <template v-else>
                    <span class="days-value">{{ Math.abs(countdown.remaining ?? 0) }}</span>
                    <span class="days-unit">天</span>
                  </template>
                </template>
              </template>
            </div>

            <div class="countdown-info">
              <div v-if="countdown.date" class="info-item">
                <CalendarOutlined /> {{ countdown.date }}
              </div>
              <div v-if="countdown.time" class="info-item">
                <ClockCircleOutlined /> {{ countdown.time }}
              </div>
              <div v-if="countdown.nextOccurrence" class="info-item">
                <InfoCircleOutlined /> 下次：{{ countdown.nextOccurrence }}
              </div>
            </div>
          </ice-card>
        </ice-col>
      </ice-row>
    </ice-card>

    <!-- 添加/编辑倒计时对话框 -->
    <Modal
      v-model:open="formDialog.show"
      :title="formDialog.isEdit ? '编辑倒计时' : '新建倒计时'"
      @ok="saveForm"
      :okButtonProps="{ disabled: !canSaveForm }"
    >
      <ice-form layout="vertical">
        <ice-form-item label="倒计时标题">
          <ice-input
            v-model:value="formData.title"
            placeholder="例如：春节、生日、会议等"
          />
        </ice-form-item>

        <ice-form-item label="倒计时类型">
          <ice-radio-group v-model:value="formData.type">
            <ice-radio value="date">日期</ice-radio>
            <ice-radio value="time">时间</ice-radio>
          </ice-radio-group>
        </ice-form-item>

        <ice-form-item v-if="formData.type === 'date'" label="目标日期">
          <input
            type="date"
            :value="formData.dateValue"
            class="countdown-native-input"
            @input="(e: Event) => formData.dateValue = (e.target as HTMLInputElement).value || null"
          />
        </ice-form-item>

        <ice-form-item v-if="formData.type === 'time'" label="目标时间 (24小时制)">
          <input
            type="time"
            :value="formData.timeValue"
            class="countdown-native-input"
            @input="(e: Event) => formData.timeValue = (e.target as HTMLInputElement).value || null"
          />
        </ice-form-item>

        <ice-form-item label="重复提醒">
          <ice-select v-model:value="formData.repeat">
            <ice-select-option value="none">不重复</ice-select-option>
            <ice-select-option value="daily">每天</ice-select-option>
            <ice-select-option value="weekly">每周</ice-select-option>
            <ice-select-option value="monthly">每月</ice-select-option>
            <ice-select-option value="yearly">每年</ice-select-option>
          </ice-select>
        </ice-form-item>
      </ice-form>
    </Modal>

    <!-- 删除确认对话框 -->
    <Modal
      v-model:open="deleteDialog.show"
      title="确认删除"
      :footer="null"
    >
      <p>确定要删除倒计时 "{{ deleteDialog.title }}" 吗？此操作无法撤销。</p>
      <div class="text-right">
        <Button @click="deleteDialog.show = false">取消</Button>
        <Button danger type="primary" @click="confirmDelete">删除</Button>
      </div>
    </Modal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, onDeactivated, onActivated } from 'vue'
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  ReloadOutlined,
  FieldTimeOutlined,
  CalendarOutlined,
  ClockCircleOutlined,
  InfoCircleOutlined
} from '@ant-design/icons-vue'
import { configApi } from '@/api'

interface CountdownItem {
  id: number
  title: string
  date: string | null
  time: string | null
  repeat: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly'
  remaining: number | null
  remainingHours: number | null
  remainingMinutes: number | null
  remainingSeconds: number | null
  nextOccurrence?: string
}

const countdowns = ref<CountdownItem[]>([])
const timerInterval = ref<number | null>(null)

const formDialog = ref({
  show: false,
  isEdit: false,
  editId: null as number | null
})

const deleteDialog = ref({
  show: false,
  id: null as number | null,
  title: ''
})

const formData = ref({
  title: '',
  type: 'date' as 'date' | 'time',
  dateValue: null as string | null,
  timeValue: null as string | null,
  repeat: 'none' as 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly'
})

const sortedCountdowns = computed(() => {
  return [...countdowns.value].sort((a, b) => {
    if (a.remaining === null) return 1
    if (b.remaining === null) return -1
    const aValue = a.time ? (a.remainingHours ?? Infinity) : a.remaining
    const bValue = b.time ? (b.remainingHours ?? Infinity) : b.remaining
    return aValue - bValue
  })
})

const allRepeatOptions = [
  { value: 'none', title: '不重复' },
  { value: 'daily', title: '每天' },
  { value: 'weekly', title: '每周' },
  { value: 'monthly', title: '每月' },
  { value: 'yearly', title: '每年' }
]

const canSaveForm = computed(() => {
  if (!formData.value.title.trim()) return false
  if (formData.value.type === 'date') {
    return !!formData.value.dateValue
  } else {
    return !!formData.value.timeValue
  }
})

function getRepeatLabel(repeat: string): string {
  const option = allRepeatOptions.find(opt => opt.value === repeat)
  return option ? option.title : repeat
}

function openDeleteDialog(id: number) {
  const countdown = countdowns.value.find(c => c.id === id)
  if (countdown) {
    deleteDialog.value.id = id
    deleteDialog.value.title = countdown.title
    deleteDialog.value.show = true
  }
}

async function confirmDelete() {
  if (deleteDialog.value.id !== null) {
    try {
      await configApi.deleteCountdown(deleteDialog.value.id)
      const index = countdowns.value.findIndex(c => c.id === deleteDialog.value.id)
      if (index !== -1) countdowns.value.splice(index, 1)
    } catch (error) {
      console.error('删除倒计时失败:', error)
    }
    deleteDialog.value.show = false
  }
}

function openAddDialog() {
  formDialog.value.isEdit = false
  formDialog.value.editId = null
  formData.value = {
    title: '',
    type: 'date',
    dateValue: null,
    timeValue: null,
    repeat: 'none'
  }
  formDialog.value.show = true
}

function openEditDialog(countdown: CountdownItem) {
  formDialog.value.isEdit = true
  formDialog.value.editId = countdown.id
  formData.value = {
    title: countdown.title,
    type: countdown.date ? 'date' : 'time',
    dateValue: countdown.date,
    timeValue: countdown.time,
    repeat: countdown.repeat
  }
  formDialog.value.show = true
}

async function saveForm() {
  if (!canSaveForm.value) return

  const dateStr = formData.value.type === 'date' && formData.value.dateValue
    ? formData.value.dateValue
    : null
  const timeStr = formData.value.type === 'time' && formData.value.timeValue
    ? formData.value.timeValue
    : null

  if (formDialog.value.isEdit && formDialog.value.editId) {
    try {
      await configApi.updateCountdown(formDialog.value.editId, {
        title: formData.value.title.trim(),
        date: dateStr,
        time: timeStr,
        repeat: formData.value.repeat
      })
      const index = countdowns.value.findIndex(c => c.id === formDialog.value.editId)
      if (index !== -1) {
        countdowns.value[index] = {
          ...countdowns.value[index],
          title: formData.value.title.trim(),
          date: dateStr,
          time: timeStr,
          repeat: formData.value.repeat
        }
        updateCountdownDetails(countdowns.value[index])
      }
    } catch (error) {
      console.error('更新倒计时失败:', error)
    }
  } else {
    try {
      const result = await configApi.addCountdown({
        title: formData.value.title.trim(),
        date: dateStr,
        time: timeStr,
        repeat: formData.value.repeat
      })
      const countdown: CountdownItem = {
        id: result.id,
        title: formData.value.title.trim(),
        date: dateStr,
        time: timeStr,
        repeat: formData.value.repeat,
        remaining: null,
        remainingHours: null,
        remainingMinutes: null,
        remainingSeconds: null,
        nextOccurrence: undefined
      }
      countdowns.value.push(countdown)
      updateCountdownDetails(countdown)
    } catch (error) {
      console.error('添加倒计时失败:', error)
    }
  }

  formDialog.value.show = false
}

function calculateNextOccurrence(countdown: CountdownItem) {
  const now = new Date()
  now.setHours(0, 0, 0, 0)

  if (!countdown.date && !countdown.time) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, dateString: '' }
  }

  let target: Date

  if (countdown.date) {
    target = new Date(countdown.date)
    target.setHours(0, 0, 0, 0)
  } else {
    const [hours, minutes] = countdown.time!.split(':').map(Number)
    target = new Date()
    target.setHours(hours, minutes, 0, 0)
    if (target.getTime() < now.getTime()) target.setDate(target.getDate() + 1)
  }

  if (countdown.repeat !== 'none') {
    while (target.getTime() <= now.getTime()) {
      switch (countdown.repeat) {
        case 'daily': target.setDate(target.getDate() + 1); break
        case 'weekly': target.setDate(target.getDate() + 7); break
        case 'monthly': target.setMonth(target.getMonth() + 1); break
        case 'yearly': target.setFullYear(target.getFullYear() + 1); break
      }
    }
  }

  const diffMs = target.getTime() - now.getTime()
  const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24))

  const currentNow = new Date()
  const exactDiffMs = target.getTime() - currentNow.getTime()
  const hours = Math.floor(exactDiffMs / (1000 * 60 * 60))
  const minutes = Math.floor((exactDiffMs % (1000 * 60 * 60)) / (1000 * 60))
  const seconds = Math.floor((exactDiffMs % (1000 * 60)) / 1000)

  const month = String(target.getMonth() + 1).padStart(2, '0')
  const day = String(target.getDate()).padStart(2, '0')
  const hoursStr = String(target.getHours()).padStart(2, '0')
  const minutesStr = String(target.getMinutes()).padStart(2, '0')

  let dateString = `${month}-${day}`
  if (countdown.time) dateString += ` ${hoursStr}:${minutesStr}`

  return { days, hours, minutes, seconds, dateString }
}

function updateCountdownDetails(countdown: CountdownItem) {
  const { days, hours, minutes, seconds, dateString } = calculateNextOccurrence(countdown)
  countdown.remaining = days
  countdown.remainingHours = hours
  countdown.remainingMinutes = minutes
  countdown.remainingSeconds = seconds
  countdown.nextOccurrence = dateString
}

function updateAllCountdowns() {
  countdowns.value.forEach(countdown => updateCountdownDetails(countdown))
}

async function loadCountdowns() {
  try {
    const result = await configApi.getCountdowns()
    if (result.success && result.data?.records) {
      countdowns.value = result.data.records.map(item => ({
        ...item,
        remaining: null,
        remainingHours: null,
        remainingMinutes: null,
        remainingSeconds: null,
        nextOccurrence: undefined
      }))
      updateAllCountdowns()
    }
  } catch (error) {
    console.error('加载倒计时失败:', error)
  }
}

function startTimer() {
  if (timerInterval.value) clearInterval(timerInterval.value)
  timerInterval.value = window.setInterval(() => updateAllCountdowns(), 1000)
}

function stopTimer() {
  if (timerInterval.value) {
    clearInterval(timerInterval.value)
    timerInterval.value = null
  }
}

onMounted(() => {
  loadCountdowns()
  startTimer()
})

onActivated(() => {
  startTimer()
})

onDeactivated(() => {
  stopTimer()
})

onUnmounted(() => {
  stopTimer()
})
</script>

<style scoped lang="scss">
.empty-icon {
  font-size: 64px;
  color: var(--color-text-secondary);
  margin-bottom: 16px;
}

.empty-hint {
  color: var(--color-text-secondary);
}

.w-full {
  width: 100%;
}

.text-right {
  text-align: right;
}

.d-flex {
  display: flex;
}

.justify-space-between {
  justify-content: space-between;
}

.align-center {
  align-items: center;
}

.gap-2 {
  gap: 8px;
}

.countdown-item {
  transition: all 0.3s;

  &.is-expired {
    opacity: 0.7;
    background: rgba(255, 77, 79, 0.08);
  }
}

.countdown-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 8px;
}

.countdown-title {
  font-size: 16px;
  font-weight: 500;
  color: var(--color-text-base);
}

.countdown-actions {
  display: flex;
  gap: 4px;
}

.countdown-display {
  text-align: center;
  padding: 24px 0;
}

.remaining-label {
  font-size: 12px;
  color: var(--color-text-secondary);
  margin-bottom: 4px;
}

.time-display {
  display: flex;
  justify-content: center;
  align-items: baseline;
  gap: 4px;
}

.time-value {
  font-size: 24px;
  font-weight: 600;
  color: var(--ice-color-primary);
}

.time-unit {
  font-size: 12px;
  color: var(--color-text-secondary);
}

.days-value {
  font-size: 48px;
  font-weight: 600;
  color: var(--ice-color-primary);
}

.days-unit {
  font-size: 16px;
  color: var(--color-text-secondary);
  margin-left: 4px;
}

.countdown-info {
  font-size: 12px;
  color: var(--color-text-secondary);
}

.info-item {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 4px;
}

.countdown-native-input {
  width: 100%;
  height: 32px;
  padding: 4px 11px;
  border: 1px solid var(--color-border-base);
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--color-text-base);
  font-size: 14px;
  outline: none;
  transition: border-color 0.2s;

  &:hover {
    border-color: var(--ice-color-primary);
  }

  &:focus {
    border-color: var(--ice-color-primary);
    box-shadow: 0 0 0 2px var(--ice-color-primary-02);
  }

  &::-webkit-calendar-picker-indicator {
    filter: invert(0.7);
  }
}
</style>
