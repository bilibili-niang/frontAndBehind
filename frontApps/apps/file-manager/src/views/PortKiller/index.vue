<template>
  <div class="portkiller-container">
    <a-card title="端口占用管理" :bordered="false">
      <template #extra>
        <a-popover title="帮助">
          <template #content>
            <p>支持单个端口(如 3000)或端口范围(如 3000-3010)</p>
          </template>
          <QuestionCircleOutlined />
        </a-popover>
      </template>

      <a-row :gutter="16" align="middle">
        <a-col :xs="24" :md="16">
          <a-input
            v-model:value="portInput"
            placeholder="端口号或端口范围，例如: 3000 或 3000-3010"
            allow-clear
          >
            <template #prefix>
              <NodeIndexOutlined />
            </template>
          </a-input>
        </a-col>
        <a-col :xs="24" :md="8">
          <Button
            type="primary"
            :loading="loading"
            :disabled="!portInput.trim()"
            @click="scanPorts"
            block
          >
            <template #icon>
              <SearchOutlined />
            </template>
            扫描端口
          </Button>
        </a-col>
      </a-row>

      <!-- 扫描结果 -->
      <div v-if="scanResults.length > 0" class="mt-4">
        <a-alert
          type="info"
          show-icon
          class="mb-3"
          :message="`找到 ${scanResults.length} 个占用端口的进程`"
        />

        <a-table
          :dataSource="scanResults"
          :pagination="false"
          size="small"
          :scroll="{ x: 800 }"
        >
          <a-table-column title="端口" dataIndex="port" width="100">
            <template #default="{ text }">
              <a-tag color="blue">{{ text }}</a-tag>
            </template>
          </a-table-column>
          <a-table-column title="PID" dataIndex="pid" width="100" />
          <a-table-column title="进程名称" dataIndex="processName">
            <template #default="{ text }">
              <a-tooltip :title="text">
                <span class="process-name-ellipsis">
                  {{ text }}
                </span>
              </a-tooltip>
            </template>
          </a-table-column>
          <a-table-column title="协议" dataIndex="protocol" width="80" />
          <a-table-column title="状态" dataIndex="state" width="100">
            <template #default="{ text }">
              <a-tag :color="text === 'LISTENING' ? 'success' : 'warning'">{{ text }}</a-tag>
            </template>
          </a-table-column>
          <a-table-column title="操作" width="120">
            <template #default="{ record }">
              <Button
                danger
                size="small"
                :loading="killingPid === record.pid"
                @click="killProcess(record.pid)"
              >
                <template #icon>
                  <CloseCircleOutlined />
                </template>
                结束
              </Button>
            </template>
          </a-table-column>
        </a-table>
      </div>

      <!-- 无结果提示 -->
      <div v-if="scanned && scanResults.length === 0 && !loading" class="mt-4">
        <a-alert type="success" show-icon message="指定端口范围内没有发现被占用的端口" />
      </div>

      <!-- 历史记录 -->
      <div class="mt-6">
        <div class="d-flex justify-space-between align-center mb-2">
          <span class="history-title">操作历史</span>
          <Button
            size="small"
            type="text"
            :disabled="killHistory.length === 0"
            @click="clearHistory"
          >
            清空
          </Button>
        </div>

        <a-list v-if="killHistory.length > 0" :data-source="killHistory">
          <template #renderItem="{ item }">
            <a-list-item>
              <template #actions>
                <span class="history-time">{{ item.time }}</span>
              </template>
              <CheckCircleOutlined class="history-ok-icon" />
              已结束端口 {{ item.port }} 的进程 (PID: {{ item.pid }}, {{ item.processName }})
            </a-list-item>
          </template>
        </a-list>

        <a-empty v-else description="暂无操作记录" />
      </div>
    </a-card>
  </div>
</template>

<script setup lang="ts">
import { ref, inject } from 'vue'
import {
  SearchOutlined,
  NodeIndexOutlined,
  CloseCircleOutlined,
  CheckCircleOutlined,
  QuestionCircleOutlined
} from '@ant-design/icons-vue'
import { message } from '@pkg/ui'

interface PortInfo {
  port: number
  pid: number
  processName: string
  protocol: string
  state: string
}

interface KillHistoryItem {
  port: number
  pid: number
  processName: string
  time: string
}

const portInput = ref('')
const loading = ref(false)
const scanned = ref(false)
const scanResults = ref<PortInfo[]>([])
const killingPid = ref<number | null>(null)
const killHistory = ref<KillHistoryItem[]>([])

function parsePorts(input: string): number[] {
  const ports: number[] = []
  const trimmed = input.trim()

  if (trimmed.includes('-')) {
    const parts = trimmed.split('-')
    if (parts.length === 2) {
      const start = parseInt(parts[0], 10)
      const end = parseInt(parts[1], 10)
      if (!isNaN(start) && !isNaN(end) && start <= end && start > 0 && end <= 65535) {
        for (let i = start; i <= end; i++) ports.push(i)
      }
    }
  } else {
    const port = parseInt(trimmed, 10)
    if (!isNaN(port) && port > 0 && port <= 65535) ports.push(port)
  }

  return ports
}

async function scanPorts() {
  const ports = parsePorts(portInput.value)
  if (ports.length === 0) return

  loading.value = true
  scanned.value = false
  scanResults.value = []

  try {
    const result = await window.electronAPI.scanPorts(ports)
    if (result && result.success) {
      scanResults.value = result.ports || []
    }
  } catch (error) {
    console.error('Scan ports error:', error)
  } finally {
    loading.value = false
    scanned.value = true
  }
}

async function killProcess(pid: number) {
  if (killingPid.value !== null) return

  killingPid.value = pid
  try {
    const result = await window.electronAPI.killProcess(pid)
    if (result && result.success) {
      const killedItem = scanResults.value.find(p => p.pid === pid)
      if (killedItem) {
        killHistory.value.unshift({
          port: killedItem.port,
          pid: killedItem.pid,
          processName: killedItem.processName,
          time: new Date().toLocaleString()
        })
      }
      scanResults.value = scanResults.value.filter(p => p.pid !== pid)
      message.success(`已结束进程 (PID: ${pid})`)
    }
  } catch (error) {
    console.error('Kill process error:', error)
    message.error('结束进程失败')
  } finally {
    killingPid.value = null
  }
}

function clearHistory() {
  killHistory.value = []
}
</script>

<style scoped lang="scss">
.portkiller-container {
  padding: 0;
}

.mt-4 {
  margin-top: 16px;
}

.mt-6 {
  margin-top: 24px;
}

.mb-2 {
  margin-bottom: 8px;
}

.mb-3 {
  margin-bottom: 12px;
}

.process-name-ellipsis {
  max-width: 200px;
  display: inline-block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.history-title {
  font-weight: 500;
}

.history-time {
  color: var(--text-secondary-color, rgba(0, 0, 0, 0.65));
  font-size: 12px;
}

.history-ok-icon {
  color: #52c41a;
  margin-right: 8px;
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
</style>
