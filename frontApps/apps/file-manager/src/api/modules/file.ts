import { request, requestBlob } from '../client'
import type {
  AvailableDrivesResponse,
  FileOpenConfig,
  FileOpenConfigsResponse
} from '../types'

function normalizeFilePath(filePath: string): string {
  const raw = String(filePath || '').trim().replace(/^"|"$/g, '')
  if (!raw) return ''

  const withBackslash = raw.replace(/\//g, '\\')
  const [drive, ...rest] = withBackslash.split('\\')
  const normalizedRest = rest.filter(Boolean).join('\\')
  return normalizedRest ? `${drive}\\${normalizedRest}` : drive
}

/**
 * 文件操作 API
 */
export const fileApi = {
  /**
   * 获取媒体文件流地址
   */
  getMediaUrl(filePath: string): string {
    const isDev = (import.meta as any).env?.DEV
    const apiBaseUrl = isDev ? '' : ((import.meta as any).env?.VITE_API_BASE_URL || 'http://localhost:30999')
    const normalizedPath = normalizeFilePath(filePath)
    return `${apiBaseUrl}/api/files/media?path=${encodeURIComponent(normalizedPath)}`
  },

  /**
   * 获取可用驱动器列表
   */
  async getAvailableDrives(): Promise<AvailableDrivesResponse> {
    return request({ path: '/api/files/drives' })
  },

  async getDirectoryTree(parent?: string): Promise<{ success: boolean; data: { nodes: Array<{ label: string; value: string; path: string; isLeaf: boolean }> } }> {
    return request({ path: '/api/files/directory-tree', params: { parent: parent || '' } })
  },

  /**
   * 获取全部文件打开配置
   */
  async getOpenConfigs(): Promise<FileOpenConfigsResponse> {
    return request({ path: '/api/files/open-configs' })
  },

  /**
   * 获取指定扩展名的打开配置
   */
  async getOpenConfig(extension: string): Promise<{ success: boolean; config: FileOpenConfig | null }> {
    return request({ path: `/api/files/open-config/${encodeURIComponent(extension)}` })
  },

  /**
   * 保存文件打开配置
   */
  async saveOpenConfig(data: {
    extension: string
    openMethod: string
    internalViewer: string | null
  }): Promise<{ success: boolean; message?: string }> {
    return request({
      path: '/api/files/open-config',
      method: 'POST',
      body: data
    })
  },

  /**
   * 打开文件
   * @param filePath - 文件路径
   */
  async openFile(filePath: string): Promise<{ success: boolean; message?: string }> {
    return request(
      {
        path: '/api/files/open',
        method: 'POST',
        body: { filePath }
      },
      { channel: 'openFile', args: [filePath] }
    )
  },

  /**
   * 在文件夹中显示文件
   * @param filePath - 文件路径
   */
  async showItemInFolder(filePath: string): Promise<{ success: boolean; message?: string }> {
    return request(
      {
        path: '/api/files/show-in-folder',
        method: 'POST',
        body: { filePath }
      },
      { channel: 'showItemInFolder', args: [filePath] }
    )
  },

  /**
   * 删除文件
   * @param filePath - 文件路径
   */
  async deleteFile(filePath: string): Promise<{ success: boolean; message?: string }> {
    return request(
      {
        path: '/api/files/delete',
        method: 'POST',
        body: { filePath }
      },
      { channel: 'deleteFile', args: [filePath] }
    )
  },

  /**
   * 解析 Docx 文件
   * @param filePath - 文件路径
   */
  async parseDocx(filePath: string): Promise<{ success: boolean; html?: string; text?: string; message?: string }> {
    return request(
      {
        path: '/api/files/parse-docx',
        method: 'POST',
        body: { filePath }
      },
      { channel: 'parseDocx', args: [filePath] }
    )
  },

  /**
   * 获取图片预览二进制
   */
  async getImage(filePath: string): Promise<Blob> {
    return requestBlob('/api/files/image', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ filePath })
    })
  },

  /**
   * 使用系统默认程序打开文件
   */
  async openWithSystem(filePath: string): Promise<{ success: boolean; message?: string }> {
    return request({
      path: '/api/files/open-system',
      method: 'POST',
      body: { filePath }
    })
  },

  /**
   * 保存文件
   * @param filePath - 文件路径
   * @param content - 文件内容
   */
  async saveFile(filePath: string, content: string): Promise<{ success: boolean; message?: string }> {
    return request(
      {
        path: '/api/files/save',
        method: 'POST',
        body: { filePath, content }
      },
      { channel: 'saveFile', args: [filePath, content] }
    )
  },

  async analyzeDedup(): Promise<{
    success: boolean
    groups: Array<{ groupHash: string; fileCount: number; reclaimableBytes: number; keeperId: number; files: Array<{ id: number; name: string; path: string; size: number; hash: string }> }>
    summary: { groupCount: number; duplicateFileCount: number; reclaimableBytes: number }
  }> {
    return request({ path: '/api/files/dedup/analyze', method: 'POST' })
  },

  async executeDedup(groups: Array<{ groupHash: string; keeperId: number; removeIds: number[] }>): Promise<{
    success: boolean
    successCount: number
    failedCount: number
    errorByCode: Record<string, number>
    errors: Array<{ id: number; code?: string; stage?: string; message: string }>
  }> {
    return request({ path: '/api/files/dedup/execute', method: 'POST', body: { groups } })
  }
}
