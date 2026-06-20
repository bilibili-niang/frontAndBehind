import { ref, inject } from 'vue'
import { fileApi, searchApi } from '@/api'
import { message } from '@pkg/ui'

const imageExtensions = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg']
const docxExtensions = ['docx']
const pdfExtensions = ['pdf']
// 预留：音频/视频扩展名列表（当前未使用，保留供后续预览功能使用）
// const audioExtensions = ['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a']
// const videoExtensions = ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm']

export function useFilePreview() {
  const showFileEditor = ref(false)
  const showImagePreview = ref(false)
  const showDocxPreview = ref(false)
  const showMediaPlayer = ref(false)
  const showPdfPreview = ref(false)

  const currentFile = ref({
    path: '',
    name: '',
    content: '',
    size: 0
  })

  const showSnackbar =
    inject('showSnackbar', null) as
      | ((message: string, type?: 'success' | 'error' | 'warning' | 'info') => void)
      | null

  const notify = (text: string, type: 'success' | 'error' | 'warning' | 'info' = 'info') => {
    if (showSnackbar) {
      showSnackbar(text, type)
      return
    }
    if (type === 'success') message.success(text)
    else if (type === 'error') message.error(text)
    else if (type === 'warning') message.warning(text)
    else message.info(text)
  }

  function openImagePreview(filePath: string) {
    // console.log('[FilePreview] 打开图片预览:', filePath)
    const fileName = filePath.split('\\').pop() || ''
    currentFile.value = {
      path: filePath,
      name: fileName,
      content: '',
      size: 0
    }
    showImagePreview.value = true
  }

  function openPdfPreview(filePath: string) {
    // console.log('[FilePreview] 打开 PDF 预览:', filePath)
    const fileName = filePath.split('\\').pop() || ''
    currentFile.value = {
      path: filePath,
      name: fileName,
      content: '',
      size: 0
    }
    showPdfPreview.value = true
  }

  function openDocxPreview(filePath: string) {
    // console.log('[FilePreview] 打开 DOCX 预览:', filePath)
    const fileName = filePath.split('\\').pop() || ''
    currentFile.value = {
      path: filePath,
      name: fileName,
      content: '',
      size: 0
    }
    showDocxPreview.value = true
  }

  function openMediaPlayer(filePath: string, fileSize?: number) {
    // console.log('[FilePreview] 打开媒体播放器:', filePath)
    const fileName = filePath.split('\\').pop() || ''
    currentFile.value = {
      path: filePath,
      name: fileName,
      content: '',
      size: fileSize || 0
    }
    showMediaPlayer.value = true
  }

  async function openFileEditor(dirPath: string, fileName: string) {
    // console.log('[FilePreview] 打开文件:', dirPath, fileName)

    const filePath = `${dirPath}\\${fileName}`
    // console.log('[FilePreview] 完整文件路径:', filePath)

    const ext = fileName.split('.').pop()?.toLowerCase() || ''

    if (imageExtensions.includes(ext)) {
      // console.log('[FilePreview] 打开图片预览:', fileName)
      currentFile.value = {
        path: filePath,
        name: fileName,
        content: '',
        size: 0
      }
      showImagePreview.value = true
      return
    }

    if (docxExtensions.includes(ext)) {
      // console.log('[FilePreview] 打开 docx 预览:', fileName)
      currentFile.value = {
        path: filePath,
        name: fileName,
        content: '',
        size: 0
      }
      showDocxPreview.value = true
      return
    }

    if (pdfExtensions.includes(ext)) {
      // console.log('[FilePreview] 打开 PDF 预览:', fileName)
      currentFile.value = {
        path: filePath,
        name: fileName,
        content: '',
        size: 0
      }
      showPdfPreview.value = true
      return
    }

    try {
      // console.log('[FilePreview] 读取文本文件:', filePath)
      const result = window.electronAPI?.readFile
        ? await window.electronAPI.readFile(filePath)
        : await searchApi.openFile(filePath)
      // console.log('[FilePreview] 读取文件结果:', result)

      if (result.success) {
        currentFile.value = {
          path: filePath,
          name: fileName,
          content: result.content || '',
          size: 0
        }
        showFileEditor.value = true
      } else {
        notify('无法打开文件: ' + ((result as any).error || result.message || ''), 'error')
      }
    } catch (error) {
      console.error('打开文件失败:', error)
      notify('打开文件失败: ' + (error as Error).message, 'error')
    }
  }

  async function handleFileSave(content: string) {
    // console.log('[FilePreview] 保存文件内容:', content.substring(0, 100) + '...')

    try {
      const result = await fileApi.saveFile(currentFile.value.path, content)
      if (result.success) {
        notify('文件已保存', 'success')
      } else {
        notify('保存失败', 'error')
      }
    } catch (error) {
      console.error('保存文件失败:', error)
      notify('保存文件失败: ' + (error as Error).message, 'error')
    }
  }

  return {
    showFileEditor,
    showImagePreview,
    showDocxPreview,
    showMediaPlayer,
    showPdfPreview,
    currentFile,
    openImagePreview,
    openPdfPreview,
    openDocxPreview,
    openMediaPlayer,
    openFileEditor,
    handleFileSave
  }
}
