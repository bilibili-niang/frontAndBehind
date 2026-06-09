<template>
  <div class="network-mock">
    <a-card title="网络模拟服务" :bordered="false">
      <!-- 服务地址 -->
      <div class="server-address mb-4" @click="copyServerAddress">
        <ApiOutlined class="server-icon" />
        <span class="address-text">{{ serverAddress }}</span>
        <CopyOutlined class="copy-icon-inline" />
      </div>

      <a-divider />

      <!-- 添加路由 -->
      <div class="mb-4">
        <div class="section-title mb-2">添加模拟路由</div>
        <a-row :gutter="16" align="middle">
          <a-col :xs="24" :sm="8">
            <a-input v-model:value="newRoute.path" placeholder="/api/test" />
          </a-col>
          <a-col :xs="24" :sm="4">
            <a-select v-model:value="newRoute.method" class="w-full">
              <a-select-option value="GET">GET</a-select-option>
              <a-select-option value="POST">POST</a-select-option>
              <a-select-option value="PUT">PUT</a-select-option>
              <a-select-option value="DELETE">DELETE</a-select-option>
              <a-select-option value="PATCH">PATCH</a-select-option>
            </a-select>
          </a-col>
          <a-col :xs="24" :sm="8">
            <Button type="primary" :disabled="!newRoute.path" @click="addRoute">
              <template #icon>
                <PlusOutlined />
              </template>
              添加路由
            </Button>
          </a-col>
        </a-row>
      </div>

      <!-- 返回数据 -->
      <div class="mb-4">
        <a-textarea
          v-model:value="newRoute.response"
          placeholder='{"code": 200, "data": "success"}'
          :rows="4"
        />
      </div>

      <a-divider />

      <!-- 路由列表 -->
      <div class="section-title mb-2">已配置路由</div>

      <a-list v-if="routes.length > 0" :data-source="routes">
        <template #renderItem="{ item, index }">
          <a-list-item>
            <template #actions>
              <Button type="text" size="small" @click="openEditDialog(index)">
                <EditOutlined />
              </Button>
              <Button type="text" size="small" @click="toggleExpand(index)">
                <CodeOutlined />
              </Button>
              <Button type="text" danger size="small" @click="removeRoute(index)">
                <DeleteOutlined />
              </Button>
            </template>
            <a-list-item-meta>
              <template #avatar>
                <a-tag :color="getMethodColor(item.method)">{{ item.method }}</a-tag>
              </template>
              <template #title>
                <span class="route-path" @click="copyRoute(item)">{{ item.path }}</span>
              </template>
            </a-list-item-meta>
          </a-list-item>
          <a-collapse v-if="expandedIndex === index" class="w-full">
            <a-collapse-panel key="1" :header="'响应数据'">
              <template #extra>
                <Button type="text" size="small" @click="copyResponse(item.response)">
                  <CopyOutlined />
                </Button>
              </template>
              <pre class="response-content">{{ item.response }}</pre>
            </a-collapse-panel>
          </a-collapse>
        </template>
      </a-list>

      <a-alert v-else type="info" show-icon message="暂无配置的路由" />
    </a-card>

    <!-- 编辑路由对话框 -->
    <Modal
      v-model:open="editDialog.show"
      title="编辑路由"
      @ok="saveEdit"
      :confirmLoading="editDialog.saving"
    >
      <a-form layout="vertical">
        <a-row :gutter="16">
          <a-col :span="8">
            <a-form-item label="请求方式">
              <a-select v-model:value="editDialog.method">
                <a-select-option value="GET">GET</a-select-option>
                <a-select-option value="POST">POST</a-select-option>
                <a-select-option value="PUT">PUT</a-select-option>
                <a-select-option value="DELETE">DELETE</a-select-option>
                <a-select-option value="PATCH">PATCH</a-select-option>
              </a-select>
            </a-form-item>
          </a-col>
          <a-col :span="16">
            <a-form-item label="路由路径">
              <a-input v-model:value="editDialog.path" placeholder="/api/test" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-form-item label="返回数据 (JSON格式)" :validate-status="editDialog.responseError ? 'error' : ''" :help="editDialog.responseError">
          <a-textarea v-model:value="editDialog.response" :rows="6" placeholder='{"code": 200, "data": "success"}' />
        </a-form-item>
      </a-form>
    </Modal>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import {
  PlusOutlined,
  EditOutlined,
  DeleteOutlined,
  CopyOutlined,
  CodeOutlined,
  ApiOutlined
} from '@ant-design/icons-vue'
import { message } from '@pkg/ui'
import { mockApi, configApi } from '@/api'

const serverInfo = ref({ host: 'localhost', port: '3000' })
const localIp = ref('localhost')

const serverAddress = computed(() => `${localIp.value}:${serverInfo.value.port}`)

const newRoute = ref({
  path: '',
  method: 'GET',
  response: ''
})

const routes = ref<Array<{
  path: string
  method: string
  response: string
}>>([])

const expandedIndex = ref<number | null>(null)

const editDialog = ref({
  show: false,
  index: -1,
  method: '',
  path: '',
  response: '',
  saving: false,
  responseError: ''
})

function getMethodColor(method: string): string {
  const colorMap: Record<string, string> = {
    'GET': 'green',
    'POST': 'blue',
    'PUT': 'orange',
    'DELETE': 'red',
    'PATCH': 'purple'
  }
  return colorMap[method] || 'default'
}

async function loadRoutes(): Promise<void> {
  try {
    const result = await mockApi.getRoutes()
    if (result.success && result.routes) {
      routes.value = result.routes.map((route: any) => ({
        path: route.path,
        method: route.method,
        response: JSON.stringify(route.response, null, 2)
      }))
    }
  } catch (error) {
    console.error('加载路由列表失败:', error)
  }
}

function toggleExpand(index: number): void {
  expandedIndex.value = expandedIndex.value === index ? null : index
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

async function copyServerAddress(): Promise<void> {
  const success = await copyToClipboard(serverAddress.value)
  if (success) message.success('服务地址已复制')
  else message.error('复制失败')
}

async function copyRoute(route: { path: string; method: string }): Promise<void> {
  const fullUrl = `http://${localIp.value}:${serverInfo.value.port}${route.path}`
  const success = await copyToClipboard(fullUrl)
  if (success) message.success('URL已复制')
  else message.error('复制失败')
}

async function copyResponse(response: string): Promise<void> {
  const success = await copyToClipboard(response)
  if (success) message.success('响应数据已复制')
  else message.error('复制失败')
}

async function addRoute(): Promise<void> {
  if (!newRoute.value.path) return

  try {
    let responseData = null
    if (newRoute.value.response) {
      try {
        responseData = JSON.parse(newRoute.value.response)
      } catch {
        responseData = newRoute.value.response
      }
    }

    const result = await mockApi.addRoute({
      method: newRoute.value.method,
      path: newRoute.value.path,
      response: responseData
    })

    if (result.success) {
      routes.value.push({
        path: newRoute.value.path,
        method: newRoute.value.method,
        response: newRoute.value.response
      })
      newRoute.value.path = ''
      newRoute.value.response = ''
    }
  } catch (error) {
    console.error('添加路由失败:', error)
  }
}

async function removeRoute(index: number): Promise<void> {
  const route = routes.value[index]
  try {
    const result = await mockApi.deleteRoute(route.method, route.path)
    if (result.success) routes.value.splice(index, 1)
  } catch (error) {
    console.error('删除路由失败:', error)
  }
}

function openEditDialog(index: number): void {
  const route = routes.value[index]
  editDialog.value = {
    show: true,
    index,
    method: route.method,
    path: route.path,
    response: route.response,
    saving: false,
    responseError: ''
  }
}

function closeEditDialog(): void {
  editDialog.value.show = false
  editDialog.value.responseError = ''
}

async function saveEdit(): Promise<void> {
  if (!editDialog.value.path) return

  if (editDialog.value.response) {
    try {
      JSON.parse(editDialog.value.response)
      editDialog.value.responseError = ''
    } catch {
      editDialog.value.responseError = 'JSON 格式错误'
      return
    }
  }

  editDialog.value.saving = true

  try {
    let responseData = null
    if (editDialog.value.response) {
      try {
        responseData = JSON.parse(editDialog.value.response)
      } catch {
        responseData = editDialog.value.response
      }
    }

    const route = routes.value[editDialog.value.index]
    const result = await mockApi.updateRoute({
      oldMethod: route.method,
      oldPath: route.path,
      method: editDialog.value.method,
      path: editDialog.value.path,
      response: responseData
    })

    if (result.success) {
      routes.value[editDialog.value.index] = {
        method: editDialog.value.method,
        path: editDialog.value.path,
        response: editDialog.value.response
      }
      closeEditDialog()
      message.success('路由已更新')
    }
  } catch (error) {
    console.error('更新路由失败:', error)
    message.error('更新失败')
  } finally {
    editDialog.value.saving = false
  }
}

async function getLocalIp(): Promise<string> {
  try {
    const data = await configApi.healthCheck()
    if (data.ip) return data.ip
  } catch {}

  try {
    const pc = new RTCPeerConnection({ iceServers: [] })
    pc.createDataChannel('')
    await pc.createOffer().then((o) => pc.setLocalDescription(o))
    await new Promise<void>((resolve) => {
      pc.onicecandidate = (ice) => {
        if (!ice || !ice.candidate || !ice.candidate.candidate) {
          resolve()
          return
        }
        const ipMatch = /([0-9]{1,3}\.){3}[0-9]{1,3}/.exec(ice.candidate.candidate)
        if (ipMatch && ipMatch[0] !== '127.0.0.1') localIp.value = ipMatch[0]
        resolve()
      }
      setTimeout(resolve, 1000)
    })
    pc.close()
  } catch {}

  return window.location.hostname || 'localhost'
}

async function loadServerInfo(): Promise<void> {
  try {
    const data = await configApi.healthCheck()
    if (data.ip) {
      localIp.value = data.ip
      serverInfo.value.port = '3000'
    }
  } catch {
    localIp.value = window.location.hostname || 'localhost'
  }
}

onMounted(() => {
  loadServerInfo()
  loadRoutes()
})
</script>

<style scoped lang="scss">
@import './index.scss';

.server-address {
  display: flex;
  align-items: center;
  cursor: pointer;
  padding: $spacing-md $spacing-lg;
  background: var(--surface-color, #ffffff);
  border: 1px solid var(--border-color, rgba(5, 5, 5, 0.12));
  border-radius: $radius-md;

  .address-text {
    font-family: monospace;
    font-size: 14px;
  }
}

.section-title {
  font-weight: $font-weight-medium;
  font-size: $font-size-base;
  color: var(--text-color, rgba(0, 0, 0, 0.88));
}

.mb-2 {
  margin-bottom: $spacing-sm;
}

.mb-4 {
  margin-bottom: $spacing-lg;
}

.route-path {
  font-family: monospace;
  cursor: pointer;

  &:hover {
    color: rgb(var(--v-theme-primary));
  }
}

.response-content {
  white-space: pre-wrap;
  word-break: break-all;
  background: var(--surface-variant-color, #eef2f6);
  color: var(--text-color, rgba(0, 0, 0, 0.88));
  padding: $spacing-md;
  border-radius: $radius-sm;
  font-size: $font-size-sm;
  max-height: 200px;
  overflow-y: auto;
}

.server-icon {
  margin-right: $spacing-sm;
  color: rgb(var(--v-theme-primary));
}

.copy-icon-inline {
  margin-left: $spacing-sm;
  color: var(--text-secondary-color, rgba(0, 0, 0, 0.65));
  cursor: pointer;
}

.w-full {
  width: 100%;
}
</style>
