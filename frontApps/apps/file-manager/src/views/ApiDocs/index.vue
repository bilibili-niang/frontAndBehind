<template>
  <div class="api-docs">
    <!-- 顶部工具栏 -->
    <div class="toolbar">
      <div class="toolbar-left">
        <Button type="primary" @click="showImportDialog = true">
          <template #icon>
            <UploadOutlined />
          </template>
          导入文档
        </Button>
      </div>

      <div class="toolbar-center">
        <a-input
          v-model:value="searchQuery"
          placeholder="搜索所有服务..."
          allow-clear
          :disabled="docList.length === 0"
          class="api-search-input"
        >
          <template #prefix>
            <SearchOutlined />
          </template>
        </a-input>
      </div>

      <div class="toolbar-right">
        <a-tooltip title="设置 Base URL">
          <Button type="text" @click="showBaseUrlDialog = true">
            <SettingOutlined />
          </Button>
        </a-tooltip>
      </div>
    </div>

    <!-- 服务 Tab 栏 -->
    <div class="service-tabs-wrapper" v-if="docList.length > 0">
      <a-tabs v-model:activeKey="activeServiceKey" type="card">
        <a-tab-pane v-for="doc in docList" :key="doc.id">
          <template #tab>
            <span>
              {{ doc.name }}
              <Button
                type="text"
                danger
                size="small"
                @click.stop="confirmDelete(doc)"
              >
                <CloseOutlined />
              </Button>
            </span>
          </template>
        </a-tab-pane>
      </a-tabs>
    </div>

    <!-- 文档内容区域 -->
    <div class="docs-content" v-if="currentDocData">
      <a-card class="docs-info-card" :bordered="false">
        <template #title>
          <ApiOutlined class="mr-2" />
          {{ currentDocData.openapiDoc.info?.title || "API 文档" }}
          <a-tag class="ml-2" type="outline">{{
            currentDocData.openapiDoc.info?.version
          }}</a-tag>
        </template>
        <p v-if="currentDocData.openapiDoc.info?.description">
          {{ currentDocData.openapiDoc.info.description }}
        </p>
      </a-card>

      <!-- 标签分组 -->
      <div class="tag-row">
        <a-radio-group
          v-model:value="activeTag"
          option-type="button"
          button-style="solid"
        >
          <a-radio-button value="all">全部</a-radio-button>
          <a-radio-button
            v-for="tag in currentDocData.tags"
            :key="tag"
            :value="tag"
          >
            {{ tag }}
          </a-radio-button>
        </a-radio-group>
        <span v-if="searchQuery" class="search-results-count">
          找到 <strong>{{ currentApiCount }}</strong> 个匹配结果
        </span>
      </div>

      <!-- API 列表 -->
      <div class="api-list">
        <a-collapse v-model:activeKey="expandedApis" :accordion="false">
          <a-collapse-panel v-for="(methods, path) in filteredApis" :key="path">
            <template #header>
              <div class="api-header">
                <a-tag
                  v-for="method in Object.keys(methods)"
                  :key="method"
                  :color="getMethodColor(String(method))"
                >
                  {{ String(method).toUpperCase() }}
                </a-tag>
                <span class="api-path">{{ path }}</span>
              </div>
            </template>
            <template v-for="(api, method) in methods" :key="method">
              <div class="api-method-block">
                <div class="api-summary" v-if="api.summary">
                  <strong>{{ api.summary }}</strong>
                  <a-tag
                    :color="getMethodColor(String(method))"
                    size="small"
                    class="ml-2"
                    >{{ String(method).toUpperCase() }}</a-tag
                  >
                </div>
                <div class="api-description" v-if="api.description">
                  {{ api.description }}
                </div>

                <!-- 操作按钮 -->
                <div class="api-actions mb-3">
                  <Button
                    size="small"
                    @click="copyCurl(String(path), String(method), api)"
                  >
                    <template #icon>
                      <CodeOutlined />
                    </template>
                    cURL
                  </Button>
                  <Button size="small" @click="copyFullUrl(String(path))"
                    >复制 URL</Button
                  >
                  <Button size="small" @click="copyPath(String(path))"
                    >复制路径</Button
                  >
                  <Button
                    size="small"
                    type="primary"
                    @click="openDebugRequest(String(path), String(method))"
                  >
                    <template #icon>
                      <ApiOutlined />
                    </template>
                    调试
                  </Button>
                </div>

                <!-- 参数 -->
                <div v-if="api.parameters?.length" class="api-params mb-3">
                  <div class="params-title">参数</div>
                  <a-table
                    :dataSource="api.parameters"
                    :pagination="false"
                    size="small"
                  >
                    <a-table-column title="名称" dataIndex="name">
                      <template #default="{ text }">
                        <code>{{ text }}</code>
                      </template>
                    </a-table-column>
                    <a-table-column title="位置" dataIndex="in" />
                    <a-table-column title="类型" dataIndex="schema">
                      <template #default="{ text }">
                        <code>{{ text?.type || "string" }}</code>
                      </template>
                    </a-table-column>
                    <a-table-column title="必填" dataIndex="required">
                      <template #default="{ text }">
                        <CheckOutlined v-if="text" class="status-success" />
                        <CloseOutlined v-else class="status-muted" />
                      </template>
                    </a-table-column>
                    <a-table-column title="说明" dataIndex="description" />
                  </a-table>
                </div>

                <!-- 请求体 -->
                <div v-if="api.requestBody" class="api-request-body mb-3">
                  <div class="params-title">请求体</div>
                  <pre class="request-body-schema">{{
                    formatJson(api.requestBody)
                  }}</pre>
                </div>

                <!-- 响应 -->
                <div v-if="api.responses" class="api-responses">
                  <div class="params-title">响应</div>
                  <div
                    v-for="(response, code) in api.responses"
                    :key="code"
                    class="response-item mb-2"
                  >
                    <a-tag :color="getResponseColor(String(code))">{{
                      String(code)
                    }}</a-tag>
                    <span>{{ response.description || "-" }}</span>
                  </div>
                </div>

                <a-divider v-if="Object.keys(methods).length > 1" />
              </div>
            </template>
          </a-collapse-panel>
        </a-collapse>
      </div>
      <section
        v-if="debugRequest.selectedOperation.value"
        class="api-debug-workspace"
      >
        <div class="debug-workspace-header">
          <div>
            <strong
              >{{ debugRequest.selectedMethod.value }}
              {{ debugRequest.selectedPath.value }}</strong
            >
            <span class="debug-workspace-url">{{
              debugRequest.requestUrl.value
            }}</span>
          </div>
          <Button
            type="text"
            @click="debugRequest.selectedOperation.value = null"
            >关闭调试</Button
          >
        </div>
        <RequestEditor
          :method="debugRequest.selectedMethod.value"
          :url="debugRequest.requestUrl.value"
          :parameters="debugRequest.parameters.value"
          :path-params="debugRequest.pathParams.value"
          :query="debugRequest.query.value"
          :headers="debugRequest.headers.value"
          :auth="debugRequest.auth.value"
          :body="debugRequest.body.value"
          :is-executing="debugRequest.isExecuting.value"
          @update:method="debugRequest.selectedMethod.value = $event"
          @update:url="debugRequest.setBaseUrl($event)"
          @update:body="debugRequest.body.value = $event"
          @update:path-params="debugRequest.pathParams.value = $event"
          @update:query="debugRequest.query.value = $event"
          @update:headers="debugRequest.headers.value = $event"
          @update:auth="debugRequest.auth.value = $event"
          @execute="debugRequest.execute(activeService || undefined)"
          @cancel="debugRequest.cancel"
        />
        <ResponseViewer
          :response="debugRequest.response.value"
          :error="debugRequest.error.value"
        />
      </section>
    </div>

    <div v-else class="empty-state">
      <ApiOutlined class="empty-icon" />
      <h3>暂无 API 文档</h3>
      <p class="empty-hint">导入 OpenAPI JSON 文档开始使用</p>
      <Button type="primary" @click="showImportDialog = true">
        <template #icon>
          <UploadOutlined />
        </template>
        导入文档
      </Button>
    </div>

    <!-- 导入对话框 -->
    <Modal
      v-model:open="showImportDialog"
      title="导入 API 文档"
      @ok="handleImport"
      :confirmLoading="isImporting"
    >
      <a-form layout="vertical">
        <a-form-item label="服务名称">
          <a-input
            v-model:value="importFormData.name"
            placeholder="例如：级联服务"
          />
        </a-form-item>

        <a-form-item label="选择文件">
          <a-upload
            multiple
            accept=".json,application/json"
            :before-upload="handleFileChange"
            :showUploadList="false"
          >
            <Button> <UploadOutlined /> 选择 JSON 文件 </Button>
          </a-upload>
          <div v-if="importFiles.length" class="import-file-list">
            <div
              v-for="file in importFiles"
              :key="file.fileName"
              class="import-file-item"
            >
              <div class="import-file-info">
                <strong>{{ file.fileName }}</strong>
                <span v-if="file.error" class="import-file-error">{{
                  file.error
                }}</span>
                <span v-else
                  >{{ file.title }} | 版本: {{ file.version }} | 接口数量:
                  {{ file.pathCount }}</span
                >
              </div>
              <Button
                type="text"
                size="small"
                :disabled="isImporting"
                @click="removeImportFile(file.fileName)"
              >
                <CloseOutlined />
              </Button>
            </div>
          </div>
        </a-form-item>

        <a-alert
          v-if="importError"
          type="error"
          show-icon
          class="mt-2"
          :message="importError"
        />
      </a-form>
    </Modal>

    <!-- Base URL 配置对话框 -->
    <Modal
      v-model:open="showBaseUrlDialog"
      title="设置 Base URL"
      :footer="null"
    >
      <a-form layout="vertical">
        <a-form-item label="Base URL">
          <a-input
            v-model:value="baseUrl"
            placeholder="http://localhost:8080"
          />
        </a-form-item>
        <div v-if="currentDocData?.baseUrl" class="base-url-hint">
          文档中定义: {{ currentDocData.baseUrl }}
        </div>
      </a-form>
    </Modal>

    <!-- 删除确认对话框 -->
    <Modal v-model:open="showDeleteDialog" title="确认删除" :footer="null">
      <p>确定要删除「{{ deleteTarget?.name }}」吗？此操作无法撤销。</p>
      <div class="text-right">
        <Button @click="showDeleteDialog = false">取消</Button>
        <Button danger type="primary" @click="handleDelete">删除</Button>
      </div>
    </Modal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from "vue";
import {
  UploadOutlined,
  SearchOutlined,
  SettingOutlined,
  CloseOutlined,
  ApiOutlined,
  CodeOutlined,
  CheckOutlined,
  // CopyOutlined 预留供后续复制功能使用
} from "@ant-design/icons-vue";
import { message } from "@pkg/ui";
import { configApi } from "@/api";
import RequestEditor from "./components/RequestEditor/index.vue";
import ResponseViewer from "./components/ResponseViewer/index.vue";
import { useApiDebugRequest } from "./composables/useApiDebugRequest";
import { getServerUrl, normalizeBaseUrl } from "./composables/useApiDocParser";

const docList = ref<
  Array<{
    id: number;
    name: string;
    source_file: string;
    created_at: string;
    updated_at: string;
  }>
>([]);

const allDocs = ref<
  Record<
    number,
    {
      openapiDoc: any;
      baseUrl: string;
      tags: string[];
    }
  >
>({});

const activeService = ref<number | null>(null);
const activeServiceKey = ref<string>("");
const activeTag = ref("all");
const expandedApis = ref<string[]>([]);
const showImportDialog = ref(false);
const showDeleteDialog = ref(false);
const deleteTarget = ref<any>(null);
const isImporting = ref(false);
const importError = ref("");
const baseUrl = ref("");
const showBaseUrlDialog = ref(false);
const searchQuery = ref("");
const debugRequest = useApiDebugRequest();

const importFormData = ref({ name: "" });
type ImportFile = {
  fileName: string;
  openapiData: string | null;
  title: string;
  version: string;
  pathCount: number;
  error: string;
};
const importFiles = ref<ImportFile[]>([]);

const currentDocData = computed(() => {
  if (!activeService.value) return null;
  return allDocs.value[activeService.value] || null;
});

const currentApiCount = computed(() => {
  let count = 0;
  Object.values(filteredApis.value).forEach((methods: any) => {
    count += Object.keys(methods).length;
  });
  return count;
});

const filteredApis = computed(() => {
  if (!currentDocData.value?.openapiDoc?.paths) return {};

  const paths = currentDocData.value.openapiDoc.paths;
  const query = searchQuery.value?.toLowerCase().trim();
  const isTagFilter = activeTag.value && activeTag.value !== "all";

  const result: Record<string, any> = {};
  Object.entries(paths).forEach(([path, pathMethods]: [string, any]) => {
    Object.entries(pathMethods).forEach(([method, details]: [string, any]) => {
      if (isTagFilter && !details.tags?.includes(activeTag.value)) return;
      if (query) {
        const pathMatch = path.toLowerCase().includes(query);
        const summaryMatch = details.summary?.toLowerCase().includes(query);
        const descMatch = details.description?.toLowerCase().includes(query);
        if (!pathMatch && !summaryMatch && !descMatch) return;
      }
      if (!result[path]) result[path] = {};
      result[path][method] = { ...details, method };
    });
  });
  return result;
});

watch(searchQuery, (query) => {
  if (query && query.trim()) {
    expandedApis.value = Object.keys(filteredApis.value);
  } else {
    expandedApis.value = Object.keys(filteredApis.value).slice(0, 1);
  }
});

watch(activeServiceKey, (newId) => {
  const id = parseInt(newId);
  if (id) {
    activeService.value = id;
    activeTag.value = "all";
    if (allDocs.value[id]?.baseUrl) {
      baseUrl.value = allDocs.value[id].baseUrl;
    }
    setTimeout(() => {
      if (searchQuery.value?.trim()) {
        expandedApis.value = Object.keys(filteredApis.value);
      } else {
        const firstPath = Object.keys(filteredApis.value)[0];
        expandedApis.value = firstPath ? [firstPath] : [];
      }
    }, 0);
  }
});

function openDebugRequest(path: string, method: string) {
  if (!currentDocData.value) return;
  debugRequest.selectOperation(
    currentDocData.value.openapiDoc,
    path,
    method,
    activeService.value || undefined,
  );
  debugRequest.setBaseUrl(
    normalizeBaseUrl(
      baseUrl.value || getServerUrl(currentDocData.value.openapiDoc),
    ),
  );
  expandedApis.value = [path];
}

function getMethodColor(method: string) {
  const colors: Record<string, string> = {
    get: "green",
    post: "blue",
    put: "orange",
    delete: "red",
    patch: "purple",
  };
  return colors[method.toLowerCase()] || "default";
}

function getResponseColor(code: string) {
  if (code.startsWith("2")) return "green";
  if (code.startsWith("4")) return "orange";
  if (code.startsWith("5")) return "red";
  return "default";
}

function formatJson(obj: any) {
  try {
    return JSON.stringify(obj, null, 2);
  } catch {
    return String(obj);
  }
}

async function copyPath(path: string) {
  try {
    await navigator.clipboard.writeText(path);
    message.success("路径已复制");
  } catch {
    message.error("复制失败");
  }
}

async function copyFullUrl(path: string) {
  const url = `${baseUrl.value}${path}`;
  try {
    await navigator.clipboard.writeText(url);
    message.success("URL 已复制");
  } catch {
    message.error("复制失败");
  }
}

function generateCurl(path: string, method: string, api: any): string {
  const url = `${baseUrl.value}${path}`;
  const queryParams =
    api.parameters
      ?.filter((p: any) => p.in === "query")
      .map((p: any) => `${p.name}=${p.schema?.example ?? `{${p.name}}`}`) ?? [];
  let curl = `curl -X ${method.toUpperCase()} "${url}${queryParams.length ? "?" + queryParams.join("&") : ""}"`;
  const contentType = api.requestBody
    ? ' -H "Content-Type: application/json"'
    : "";
  curl += contentType;
  if (api.requestBody?.content?.["application/json"]?.example) {
    const body = JSON.stringify(
      api.requestBody.content["application/json"].example,
      null,
      2,
    );
    curl += ` \\\n  -d '${body}'`;
  } else if (["post", "put", "patch"].includes(method.toLowerCase())) {
    curl += ` \\\n  -d '{}'`;
  }
  return curl;
}

async function copyCurl(path: string, method: string, api: any) {
  const curl = generateCurl(path, method, api);
  try {
    await navigator.clipboard.writeText(curl);
    message.success("cURL 已复制");
  } catch {
    message.error("复制失败");
  }
}

function parseTags(openapiDoc: any): string[] {
  const tagSet = new Set<string>();
  Object.values(openapiDoc.paths || {}).forEach((pathMethods: any) => {
    Object.values(pathMethods).forEach((method: any) => {
      if (method.tags?.length)
        method.tags.forEach((tag: string) => tagSet.add(tag));
    });
  });
  return Array.from(tagSet);
}

async function loadDocList() {
  try {
    const response = await configApi.getApiDocs();
    if (response.success) {
      docList.value = response.data?.records || [];
      for (const doc of docList.value) {
        if (!allDocs.value[doc.id]) await loadDocDetail(doc.id);
      }
      if (docList.value.length > 0) {
        const activeDocExists =
          activeService.value &&
          docList.value.some((doc) => doc.id === activeService.value);
        if (!activeDocExists) {
          const firstDoc = docList.value[0];
          activeService.value = firstDoc.id;
          activeServiceKey.value = String(firstDoc.id);
        }
      } else {
        activeService.value = null;
        activeServiceKey.value = "";
      }
    }
  } catch (error) {
    console.error("加载文档列表失败:", error);
  }
}

async function loadDocDetail(id: number) {
  try {
    const response = await configApi.getApiDocById(id);
    if (response.success && response.data) {
      const openapiDoc = JSON.parse(response.data.openapi_data);
      const baseUrlVal = normalizeBaseUrl(getServerUrl(openapiDoc));
      allDocs.value[id] = {
        openapiDoc,
        baseUrl: baseUrlVal,
        tags: parseTags(openapiDoc),
      };
      if (!baseUrl.value && baseUrlVal) baseUrl.value = baseUrlVal;
    }
  } catch (error) {
    console.error("加载文档详情失败:", error);
  }
}

function handleFileChange(file: any) {
  const fileName = file.name as string;
  if (importFiles.value.some((item) => item.fileName === fileName))
    return false;

  const importFile: ImportFile = {
    fileName,
    openapiData: null,
    title: "",
    version: "",
    pathCount: 0,
    error: "",
  };
  importFiles.value.push(importFile);

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const content = e.target?.result as string;
      const json = JSON.parse(content);
      if (!json.openapi && !json.swagger) {
        importFile.error = "无效的 OpenAPI 文档格式";
        return;
      }
      importFile.openapiData = content;
      importFile.title = json.info?.title || "未命名";
      importFile.version = json.info?.version || "未知版本";
      importFile.pathCount = Object.keys(json.paths || {}).length;
      if (
        importFiles.value.length === 1 &&
        !importFormData.value.name &&
        json.info?.title
      ) {
        importFormData.value.name = json.info.title;
      }
    } catch {
      importFile.error = "JSON 解析失败";
    }
  };
  reader.readAsText(file);
  return false;
}

function removeImportFile(fileName: string) {
  importFiles.value = importFiles.value.filter(
    (file) => file.fileName !== fileName,
  );
}

function getImportName(file: ImportFile) {
  if (importFiles.value.length === 1 && importFormData.value.name.trim()) {
    return importFormData.value.name.trim();
  }
  return file.title || file.fileName.replace(/\.json$/i, "");
}

async function handleImport() {
  const validFiles = importFiles.value.filter(
    (file) => file.openapiData && !file.error,
  );
  if (!validFiles.length) {
    importError.value = "请至少选择一个有效的 OpenAPI JSON 文件";
    return;
  }
  if (importFiles.value.length === 1 && !importFormData.value.name.trim()) {
    importError.value = "请输入服务名称";
    return;
  }

  isImporting.value = true;
  importError.value = "";
  const importedNames: string[] = [];
  const failedNames: string[] = [];
  const invalidNames = importFiles.value
    .filter((file) => file.error)
    .map((file) => file.fileName);
  try {
    for (const file of validFiles) {
      try {
        await configApi.addApiDoc({
          name: getImportName(file),
          source_file: file.fileName,
          openapi_data: file.openapiData as string,
        });
        importedNames.push(getImportName(file));
      } catch (error) {
        console.error(`导入 ${file.fileName} 失败:`, error);
        failedNames.push(file.fileName);
      }
    }

    const allFailedNames = [...failedNames, ...invalidNames];
    if (allFailedNames.length) {
      message.warning(
        `成功导入 ${importedNames.length} 个，${allFailedNames.length} 个失败: ${allFailedNames.join("、")}`,
      );
    } else {
      message.success(`成功导入 ${importedNames.length} 个文档`);
    }
    closeImportDialog();
    await loadDocList();
    const latestImportedName = importedNames[importedNames.length - 1];
    const newDoc = docList.value.find((d) => d.name === latestImportedName);
    if (newDoc) {
      activeService.value = newDoc.id;
      activeServiceKey.value = String(newDoc.id);
      await loadDocDetail(newDoc.id);
    }
  } catch (error) {
    console.error("批量导入失败:", error);
    message.error("导入失败");
  } finally {
    isImporting.value = false;
  }
}

function closeImportDialog() {
  showImportDialog.value = false;
  importFormData.value.name = "";
  importFiles.value = [];
  importError.value = "";
}

function confirmDelete(doc: any) {
  deleteTarget.value = doc;
  showDeleteDialog.value = true;
}

async function handleDelete() {
  if (!deleteTarget.value) return;
  try {
    await configApi.deleteApiDoc(deleteTarget.value.id);
    message.success("已删除");
    const deletedId = deleteTarget.value.id;
    delete allDocs.value[deletedId];
    if (activeService.value === deletedId) {
      const firstDoc = docList.value.find((d) => d.id !== deletedId);
      activeService.value = firstDoc?.id || null;
      activeServiceKey.value = activeService.value
        ? String(activeService.value)
        : "";
    }
    await loadDocList();
  } catch (error) {
    console.error("删除失败:", error);
    message.error("删除失败");
  } finally {
    showDeleteDialog.value = false;
    deleteTarget.value = null;
  }
}

onMounted(async () => {
  await loadDocList();
});
</script>

<style scoped lang="scss">
.api-docs {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
  padding: 0;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 16px 10px;
  background: var(--ice-color-bg-300);
  border-bottom: 1px solid var(--color-border-base);
}

.toolbar-left {
  flex-shrink: 0;
}
.toolbar-center {
  display: flex;
  align-items: center;
  flex: 1;
}
.toolbar-right {
  flex-shrink: 0;
}

.service-tabs-wrapper {
  background: var(--ice-color-bg-300);
  border-bottom: 1px solid var(--color-border-base);
  padding: 0 var(--file-manager-tab-content-padding);
}

.docs-content {
  flex: 1;
  overflow-y: auto;
  padding: var(--file-manager-tab-content-padding);
}

.docs-info-card {
  margin-bottom: 16px;
}

.tag-row {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 16px;
}

.search-results-count {
  font-size: 16px;
  color: var(--color-text-secondary);

  strong {
    color: var(--ice-color-primary);
  }
}

.api-search-input {
  min-width: 200px;
}

.api-debug-workspace {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
  margin-top: var(--spacing-md);
  padding: var(--spacing-md);
  border-top: 1px solid var(--color-border-base);
}

.debug-workspace-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacing-md);
}

.debug-workspace-header > div {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-xs);
  min-width: 0;
}

.debug-workspace-url {
  overflow: hidden;
  color: var(--color-text-secondary);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.import-file-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 8px;
  max-height: 240px;
  overflow-y: auto;
}

.import-file-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px;
  border: 1px solid var(--color-border-base);
  border-radius: var(--radius-sm);
  background: var(--ice-color-bg-200);
}

.import-file-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  color: var(--color-text-secondary);
  font-size: 12px;
}

.import-file-info strong {
  overflow: hidden;
  color: var(--color-text-base);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.import-file-error {
  color: var(--ice-color-error);
}

.status-success {
  color: #52c41a;
}

.status-muted {
  color: var(--color-text-secondary);
}

.empty-icon {
  font-size: 80px;
  color: var(--ice-color-primary);
  margin-bottom: 16px;
}

.empty-hint {
  color: var(--color-text-secondary);
}

.base-url-hint {
  color: var(--color-text-secondary);
  font-size: 14px;
}

.text-right {
  text-align: right;
}

.api-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.api-header {
  display: flex;
  align-items: center;
  gap: 8px;
}

.api-path {
  font-family: "Roboto Mono", monospace;
  font-size: 16px;
}

.api-method-block {
  padding: 8px 0;
}

.api-summary {
  margin-bottom: 8px;
}

.api-description {
  color: var(--color-text-secondary);
  margin-bottom: 12px;
}

.api-actions {
  display: flex;
  gap: 8px;
}

.api-params,
.api-request-body,
.api-responses {
  margin-bottom: 12px;
}

.params-title {
  font-weight: 500;
  margin-bottom: 8px;
}

.request-body-schema {
  background: var(--ice-color-bg-200);
  border: 1px solid var(--color-border-base);
  color: var(--color-text-base);
  padding: 12px;
  border-radius: var(--radius-sm);
  font-size: 14px;
  white-space: pre-wrap;
  word-break: break-all;
  max-height: 200px;
  overflow-y: auto;
}

.response-item {
  display: flex;
  align-items: center;
  gap: 8px;
}

.empty-state {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  text-align: center;
  padding: 48px;
}

.mb-3 {
  margin-bottom: 12px;
}

.ml-2 {
  margin-left: 8px;
}
</style>
