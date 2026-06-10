import { ref, onMounted } from 'vue'
import { message } from '@pkg/ui'
import QRCode from 'qrcode'
import { configApi } from '@/api'
import type { QrCodeHistoryItem, QrCodeConfig } from '@/views/QrCodeGenerator/types'

/**
 * 二维码生成器组合式函数
 * @returns 二维码生成相关状态和方法
 */
export function useQrCodeGenerator() {
  /** 基础链接 */
  const baseUrl = ref('http://172.19.102.166:8000/#/indexApp')
  /** 二维码大小 */
  const qrSize = ref(256)
  /** 纠错级别 */
  const errorCorrectionLevel = ref('M')
  /** 是否拼接时间参数 */
  const appendTime = ref(true)

  /** 二维码图片数据URL */
  const qrDataUrl = ref('')
  /** 生成的完整URL */
  const generatedUrl = ref('')
  /** 是否加载中 */
  const isLoading = ref(false)
  /** 错误信息 */
  const errorMessage = ref('')

  /** 生成历史记录 */
  const history = ref<QrCodeHistoryItem[]>([])
  /** 是否显示清空确认对话框 */
  const showClearDialog = ref(false)

  /**
   * 加载配置并生成二维码
   */
  async function loadConfigAndGenerate(): Promise<void> {
    try {
      isLoading.value = true
      const response = await configApi.getQrcodeConfig()
      if (response.success && response.config) {
        const config = response.config
        baseUrl.value = config.base_url || 'http://172.19.102.166:8000/#/indexApp'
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

  /**
   * 保存配置
   */
  async function saveConfig(): Promise<void> {
    try {
      await configApi.saveQrcodeConfig({
        base_url: baseUrl.value,
        append_time: appendTime.value,
        qr_size: qrSize.value,
        error_correction_level: errorCorrectionLevel.value
      })
    } catch (error) {
      console.error('保存配置失败:', error)
    }
  }

  /**
   * 生成动态二维码
   */
  async function generateDynamicQrCode(): Promise<void> {
    if (!baseUrl.value) return
    isLoading.value = true
    errorMessage.value = ''

    try {
      if (appendTime.value) {
        const timestamp = Date.now()
        generatedUrl.value = `${baseUrl.value}?time=${timestamp}`
        await generateQrImage(generatedUrl.value)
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

  /**
   * 生成二维码图片
   * @param url - 要编码的URL
   */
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

  /**
   * 下载二维码图片
   */
  function downloadQrCode(): void {
    if (!qrDataUrl.value) return
    const link = document.createElement('a')
    link.download = `qrcode-${Date.now()}.png`
    link.href = qrDataUrl.value
    link.click()
  }

  /**
   * 复制生成的URL到剪贴板
   */
  function copyUrl(): void {
    if (!generatedUrl.value) return
    navigator.clipboard.writeText(generatedUrl.value).then(() => {
      message.success('已复制到剪贴板')
    }).catch(() => {
      message.error('复制失败')
    })
  }

  /**
   * 加载历史记录
   */
  async function loadHistory(): Promise<void> {
    try {
      const response = await configApi.getQrcodeHistory(50)
      if (response.success) {
        history.value = Array.isArray(response.data?.records) ? response.data.records : []
      }
    } catch (error) {
      console.error('加载历史记录失败:', error)
      history.value = []
    }
  }

  /**
   * 保存历史记录
   * @param url - 要保存的URL
   */
  async function saveHistory(url: string): Promise<void> {
    try {
      await configApi.addQrcodeHistory({
        base_url: baseUrl.value,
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

  /**
   * 从历史记录加载配置
   * @param item - 历史记录项
   */
  async function loadFromHistory(item: QrCodeHistoryItem): Promise<void> {
    baseUrl.value = item.base_url
    appendTime.value = item.append_time
    qrSize.value = item.qr_size
    errorCorrectionLevel.value = item.error_correction_level
    generatedUrl.value = item.generated_url
    await generateQrImage(item.generated_url)
    message.info('已加载历史配置')
  }

  /**
   * 删除历史记录项
   * @param id - 记录ID
   */
  async function deleteHistoryItem(id: number): Promise<void> {
    try {
      await configApi.deleteQrcodeHistory(id)
      await loadHistory()
      message.success('已删除')
    } catch (error) {
      console.error('删除历史记录失败:', error)
      message.error('删除失败')
    }
  }

  /**
   * 清空所有历史记录
   */
  async function clearHistory(): Promise<void> {
    try {
      await configApi.clearQrcodeHistory()
      await loadHistory()
      message.success('历史记录已清空')
    } catch (error) {
      console.error('清空历史记录失败:', error)
      message.error('清空失败')
    }
  }

  /**
   * 确认清空历史记录
   */
  function confirmClear(): void {
    showClearDialog.value = false
    clearHistory()
  }

  /**
   * 复制历史记录中的URL
   * @param url - 要复制的URL
   */
  function copyHistoryUrl(url: string): void {
    navigator.clipboard.writeText(url).then(() => {
      message.success('已复制到剪贴板')
    }).catch(() => {
      message.error('复制失败')
    })
  }

  /**
   * 格式化历史记录时间
   * @param dateStr - 日期字符串
   * @returns 格式化后的时间字符串
   */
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

  /**
   * 手动生成二维码
   */
  async function handleManualGenerate(): Promise<void> {
    if (!baseUrl.value) return
    // 二维码生成速度很快，不需要 loading 状态
    errorMessage.value = ''

    try {
      let resultUrl = ''
      if (appendTime.value) {
        const timestamp = Date.now()
        resultUrl = `${baseUrl.value}?time=${timestamp}`
        await generateQrImage(resultUrl)
      } else {
        resultUrl = baseUrl.value
        await generateQrImage(resultUrl)
      }
      generatedUrl.value = resultUrl
      await saveHistory(resultUrl)
      await saveConfig()
    } catch {
      // 生成失败时不保存历史记录
    }
  }

  onMounted(() => {
    loadHistory()
    loadConfigAndGenerate()
  })

  return {
    // 状态
    baseUrl,
    qrSize,
    errorCorrectionLevel,
    appendTime,
    qrDataUrl,
    generatedUrl,
    isLoading,
    errorMessage,
    history,
    showClearDialog,
    // 方法
    loadConfigAndGenerate,
    saveConfig,
    generateDynamicQrCode,
    generateQrImage,
    downloadQrCode,
    copyUrl,
    loadHistory,
    saveHistory,
    loadFromHistory,
    deleteHistoryItem,
    clearHistory,
    confirmClear,
    copyHistoryUrl,
    formatHistoryTime,
    handleManualGenerate
  }
}
