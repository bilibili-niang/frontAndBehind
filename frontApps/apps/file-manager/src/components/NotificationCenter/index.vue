<template>
  <div class="notification-center">

    <!-- 加载状态 -->
    <div v-if="loading" class="notification-loading">加载中...</div>

    <!-- 空状态 -->
    <div v-else-if="messages.length === 0" class="notification-empty">
      暂无通知
    </div>

    <!-- 消息列表 -->
    <div v-else class="notification-list">
      <div
        v-for="item in messages"
        :key="item.id"
        class="notification-item"
        :class="{
          'notification-item--unread': !item.is_read,
          [`notification-item--${item.level}`]: true
        }"
        @click="handleItemClick(item)"
      >
        <div class="notification-item__indicator"></div>
        <div class="notification-item__content">
          <div class="notification-item__header">
            <span class="notification-item__title">{{ item.title }}</span>
            <Tag :color="getLevelColor(item.level)" class="notification-item__level">
              {{ getLevelLabel(item.level) }}
            </Tag>
          </div>
          <div v-if="item.summary" class="notification-item__summary">{{ item.summary }}</div>
          <div class="notification-item__time">{{ formatTime(item.created_at) }}</div>

          <!-- 详情展开 -->
          <div v-if="expandedId === item.id && item.payload_json" class="notification-item__detail">
            <div v-if="parsedPayload(item).errorByCode" class="detail-section">
              <div class="detail-title">错误统计</div>
              <div
                v-for="(count, code) in parsedPayload(item).errorByCode"
                :key="code"
                class="detail-row"
              >
                <Tag color="red">{{ code }}</Tag>
                <span>{{ count }} 次</span>
              </div>
            </div>
            <div v-if="parsedPayload(item).detail?.errors?.length" class="detail-section">
              <div class="detail-title">失败明细（共 {{ parsedPayload(item).detail.errors.length }} 项）</div>
              <div class="detail-errors">
                <div
                  v-for="(err, idx) in parsedPayload(item).detail.errors"
                  :key="idx"
                  class="detail-error-item"
                >
                  <span class="detail-error-id">ID: {{ err.id }}</span>
                  <span class="detail-error-text">{{ err.error }}</span>
                  <Tag v-if="err.code" color="orange">{{ err.code }}</Tag>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 分页 -->
    <div v-if="total > 20" class="notification-pagination">
      <Button
        size="small"
        :disabled="current <= 1"
        @click="handlePageChange(current - 1)"
      >
        上一页
      </Button>
      <span class="pagination-info">{{ current }} / {{ Math.ceil(total / 20) }}</span>
      <Button
        size="small"
        :disabled="current >= Math.ceil(total / 20)"
        @click="handlePageChange(current + 1)"
      >
        下一页
      </Button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { Button, Tag } from '@pkg/ui'
import { useNotificationStore } from '@/stores/notifications'
import type { NotificationMessage } from '@/api'
import { computed } from 'vue'

const store = useNotificationStore()

const messages = computed(() => store.messages)
const unreadCount = computed(() => store.unreadCount)
const total = computed(() => store.total)
const current = computed(() => store.current)
const loading = computed(() => store.loading)

const expandedId = ref<number | null>(null)

function parsedPayload(item: NotificationMessage): any {
  if (!item.payload_json) return {}
  try {
    return JSON.parse(item.payload_json)
  } catch {
    return {}
  }
}

function formatTime(timeStr: string): string {
  if (!timeStr) return ''
  const d = new Date(timeStr)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

function getLevelColor(level: string): string {
  const map: Record<string, string> = {
    success: 'green',
    warning: 'orange',
    error: 'red',
    info: 'blue'
  }
  return map[level] || 'default'
}

function getLevelLabel(level: string): string {
  const map: Record<string, string> = {
    success: '成功',
    warning: '部分失败',
    error: '失败',
    info: '信息'
  }
  return map[level] || level
}

function handleItemClick(item: NotificationMessage) {
  if (expandedId.value === item.id) {
    expandedId.value = null
  } else {
    expandedId.value = item.id
    if (!item.is_read) {
      store.markRead(item.id)
    }
  }
}

function handleMarkAllRead() {
  store.markAllRead()
}

function handleClearRead() {
  store.clearRead()
}

function handlePageChange(page: number) {
  store.fetchMessages(page)
}
</script>

<style lang="scss" scoped>
.notification-center {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.notification-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 16px;
  border-bottom: 1px solid rgba(128, 128, 128, 0.2);
  flex-shrink: 0;
}

.notification-title {
  font-size: 16px;
  font-weight: 600;
}

.notification-actions {
  display: flex;
  gap: 8px;
}

.notification-loading,
.notification-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 32px;
  color: var(--text-secondary-color, rgba(255, 255, 255, 0.62));
  flex: 1;
}

.notification-list {
  flex: 1;
  overflow-y: auto;
}

.notification-item {
  display: flex;
  padding: 8px 10px;
  border-bottom: 1px solid rgba(128, 128, 128, 0.08);
  cursor: pointer;
  transition: background-color 0.15s;

  &:hover {
    background-color: rgba(128, 128, 128, 0.05);
  }

  &--unread {
    background-color: rgba(25, 118, 210, 0.04);

    &:hover {
      background-color: rgba(25, 118, 210, 0.08);
    }
  }
}

.notification-item__indicator {
  width: 4px;
  border-radius: 2px;
  margin-right: 8px;
  flex-shrink: 0;

  .notification-item--success & { background-color: #52c41a; }
  .notification-item--warning & { background-color: #faad14; }
  .notification-item--error & { background-color: #ff4d4f; }
  .notification-item--info & { background-color: #1677ff; }
}

.notification-item__content {
  flex: 1;
  min-width: 0;
}

.notification-item__header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
}

.notification-item__title {
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  word-break: break-all;
}

.notification-item__level {
  flex-shrink: 0;
}

.notification-item__summary {
  font-size: 12px;
  color: var(--text-secondary-color, rgba(255, 255, 255, 0.62));
  margin-top: 4px;
}

.notification-item__time {
  font-size: 11px;
  color: var(--text-tertiary-color, rgba(255, 255, 255, 0.48));
  margin-top: 4px;
}

.notification-item__detail {
  margin-top: 10px;
  padding: 10px;
  background-color: rgba(128, 128, 128, 0.04);
  border-radius: 4px;
  max-height: 300px;
  overflow-y: auto;
}

.detail-section {
  margin-bottom: 8px;

  &:last-child {
    margin-bottom: 0;
  }
}

.detail-title {
  font-size: 12px;
  font-weight: 600;
  margin-bottom: 6px;
  color: var(--text-secondary-color, rgba(255, 255, 255, 0.62));
}

.detail-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  margin-bottom: 2px;
}

.detail-errors {
  max-height: 200px;
  overflow-y: auto;
}

.detail-error-item {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  padding: 3px 0;
  border-bottom: 1px solid rgba(128, 128, 128, 0.06);
}

.detail-error-id {
  flex-shrink: 0;
  color: var(--text-secondary-color, rgba(255, 255, 255, 0.62));
  min-width: 50px;
}

.detail-error-text {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.notification-pagination {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-top: 1px solid rgba(128, 128, 128, 0.2);
  flex-shrink: 0;
}

.pagination-info {
  font-size: 12px;
  color: var(--text-secondary-color, rgba(255, 255, 255, 0.62));
}
</style>
