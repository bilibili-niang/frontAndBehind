<template>
  <div class="portkiller-container">
    <ice-card title="端口占用管理" :bordered="false">
      <template #extra>
        <ice-popover title="帮助">
          <template #content>
            <p>支持单个端口(如 3000)或端口范围(如 3000-3010)</p>
          </template>
          <QuestionCircleOutlined />
        </ice-popover>
      </template>

      <ice-row :gutter="16" align="middle">
        <ice-col :xs="24" :md="16">
          <ice-input
            v-model:value="portInput"
            placeholder="端口号或端口范围，例如: 3000 或 3000-3010"
            allow-clear
          >
            <template #prefix>
              <NodeIndexOutlined />
            </template>
          </ice-input>
        </ice-col>
        <ice-col :xs="24" :md="8">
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
        </ice-col>
      </ice-row>

      <!-- 扫描结果 -->
      <div v-if="scanResults.length > 0" class="mt-4">
        <ice-alert
          type="info"
          show-icon
          class="mb-3"
          :message="`找到 ${scanResults.length} 个占用端口的进程`"
        />

        <ice-table
          :dataSource="scanResults"
          :pagination="false"
          size="small"
          :scroll="{ x: 800 }"
        >
          <ice-table-column title="端口" dataIndex="port" width="100">
            <template #default="{ text }">
              <ice-tag color="blue">{{ text }}</ice-tag>
            </template>
          </ice-table-column>
          <ice-table-column title="PID" dataIndex="pid" width="100" />
          <ice-table-column title="进程名称" dataIndex="processName">
            <template #default="{ text }">
              <ice-tooltip :title="text">
                <span class="process-name-ellipsis">
                  {{ text }}
                </span>
              </ice-tooltip>
            </template>
          </ice-table-column>
          <ice-table-column title="协议" dataIndex="protocol" width="80" />
          <ice-table-column title="状态" dataIndex="state" width="100">
            <template #default="{ text }">
              <ice-tag :color="text === 'LISTENING' ? 'success' : 'warning'">{{ text }}</ice-tag>
            </template>
          </ice-table-column>
          <ice-table-column title="操作" width="120">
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
          </ice-table-column>
        </ice-table>
      </div>

      <!-- 无结果提示 -->
      <div v-if="scanned && scanResults.length === 0 && !loading" class="mt-4">
        <ice-alert type="success" show-icon message="指定端口范围内没有发现被占用的端口" />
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

        <ice-list v-if="killHistory.length > 0" :data-source="killHistory">
          <template #renderItem="{ item }">
            <ice-list-item>
              <template #actions>
                <span class="history-time">{{ item.time }}</span>
              </template>
              <CheckCircleOutlined class="history-ok-icon" />
              已结束端口 {{ item.port }} 的进程 (PID: {{ item.pid }}, {{ item.processName }})
            </ice-list-item>
          </template>
        </ice-list>

        <ice-empty v-else description="暂无操作记录" />
      </div>
    </ice-card>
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
  color: var(--color-text-secondary);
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
