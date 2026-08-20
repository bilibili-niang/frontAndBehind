import { ref, computed } from 'vue'
import { configApi } from '@/api'
import { message } from '@pkg/ui'
import { useApiDocWorkspace } from './useApiDocWorkspace'
import { getServerUrl, normalizeBaseUrl } from './useApiDocParser'

export interface ApiDocItem {
  id: number
  name: string
  source_file: string
  created_at: string
  updated_at: string
}

export interface ParsedApiDoc {
  openapiDoc: any
  baseUrl: string
  tags: string[]
}

export interface ImportFile {
  fileName: string
  openapiData: string | null
  title: string
  version: string
  pathCount: number
  error: string
}

export function useApiDocManager() {
  const workspace = useApiDocWorkspace()

  const docList = ref<ApiDocItem[]>([])
  const allDocs = ref<Record<number, ParsedApiDoc>>({})
  const collapsedTags = ref(new Set<string>())
  const favorites = ref(new Set<string>())
  const searchQuery = ref('')
  const baseUrl = ref('')
  const importFiles = ref<ImportFile[]>([])
  const importFormData = ref({ name: '' })
  const importError = ref('')
  const isImporting = ref(false)

  const currentDocData = computed(() => {
    const activeId = workspace.activeServiceId.value
    if (!activeId) return null
    return allDocs.value[activeId] || null
  })

  async function loadDocList() {
    const response = await configApi.getApiDocs()
    if (response.success) {
      docList.value = response.data?.records || []
      for (const doc of docList.value) {
        if (!allDocs.value[doc.id]) await loadDocDetail(doc.id)
      }
      if (docList.value.length > 0 && !workspace.activeServiceId.value) {
        const firstDoc = docList.value[0]
        workspace.setActiveService(firstDoc.id)
        if (firstDoc.baseUrl) baseUrl.value = firstDoc.baseUrl
      }
    }
  }

  async function loadDocDetail(id: number) {
    const response = await configApi.getApiDocById(id)
    if (response.success && response.data) {
      const openapiDoc = JSON.parse(response.data.openapi_data)
      const baseUrlVal = normalizeBaseUrl(getServerUrl(openapiDoc))
      allDocs.value[id] = {
        openapiDoc,
        baseUrl: baseUrlVal,
        tags: parseTags(openapiDoc)
      }
      if (!baseUrl.value && baseUrlVal) baseUrl.value = baseUrlVal
    }
  }

  function parseTags(openapiDoc: any): string[] {
    const tagSet = new Set<string>()
    Object.values(openapiDoc.paths || {}).forEach((pathMethods: any) => {
      Object.values(pathMethods).forEach((method: any) => {
        if (method.tags?.length) method.tags.forEach((tag: string) => tagSet.add(tag))
      })
    })
    return Array.from(tagSet)
  }

  function handleFileChange(file: any) {
    const fileName = file.name as string
    if (importFiles.value.some((item) => item.fileName === fileName)) return false

    const importFile: ImportFile = {
      fileName,
      openapiData: null,
      title: '',
      version: '',
      pathCount: 0,
      error: ''
    }
    importFiles.value.push(importFile)

    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        const content = e.target?.result as string
        const json = JSON.parse(content)
        if (!json.openapi && !json.swagger) {
          importFile.error = '无效的 OpenAPI 文档格式'
          return
        }
        importFile.openapiData = content
        importFile.title = json.info?.title || '未命名'
        importFile.version = json.info?.version || '未知版本'
        importFile.pathCount = Object.keys(json.paths || {}).length
        if (
          importFiles.value.length === 1 &&
          !importFormData.value.name &&
          json.info?.title
        ) {
          importFormData.value.name = json.info.title
        }
      } catch {
        importFile.error = 'JSON 解析失败'
      }
    }
    reader.readAsText(file)
    return false
  }

  function removeImportFile(fileName: string) {
    importFiles.value = importFiles.value.filter((file) => file.fileName !== fileName)
  }

  async function submitImport(name: string, files: ImportFile[]) {
    const validFiles = files.filter((file) => file.openapiData && !file.error)
    if (!validFiles.length) {
      importError.value = '请至少选择一个有效的 OpenAPI JSON 文件'
      return
    }

    isImporting.value = true
    importError.value = ''
    try {
      for (const file of validFiles) {
        await configApi.addApiDoc({
          name: name || file.title,
          source_file: file.fileName,
          openapi_data: file.openapiData
        })
      }
      message.success(`成功导入 ${validFiles.length} 个文档`)
      importFiles.value = []
      importFormData.value = { name: '' }
      await loadDocList()
    } catch {
      message.error('导入失败')
    } finally {
      isImporting.value = false
    }
  }

  async function confirmDelete(id: number) {
    await configApi.deleteApiDoc(id)
    message.success('已删除')
    delete allDocs.value[id]
    if (workspace.activeServiceId.value === id) {
      const firstDoc = docList.value.find((doc) => doc.id !== id)
      workspace.setActiveService(firstDoc?.id || null)
    }
    await loadDocList()
  }

  function selectMethod(docId: number, path: string, method: string) {
    workspace.setActiveService(docId)
    workspace.openMethod(docId, path, method)
    return { docId, path, method, baseUrl: baseUrl.value, doc: allDocs.value[docId] }
  }

  return {
    workspace,
    docList,
    allDocs,
    collapsedTags,
    favorites,
    searchQuery,
    baseUrl,
    importFiles,
    importFormData,
    importError,
    isImporting,
    currentDocData,
    loadDocList,
    loadDocDetail,
    handleFileChange,
    removeImportFile,
    submitImport,
    confirmDelete,
    selectMethod,
    toggleTag: (tagKey: string) => workspace.toggleCollapsedTag(tagKey),
    toggleFavorite: (tabId: string) => workspace.toggleFavorite(tabId)
  }
}
