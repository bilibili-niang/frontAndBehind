import {
  defineComponent,
  ref,
  computed,
  onMounted
} from 'vue'
import { fileShareApi, type ShareFile } from '@/api'
import {
  Button,
  Modal,
  message,
  Image,
  Progress
} from '@pkg/ui'
import {
  formatFileSize,
  downloadByUrl
} from '@/utils'
import {
  useSearchTable,
  useTableAction
} from '@pkg/core'
import QRCode from 'qrcode'
import { useIndexingStore } from '@/stores/indexing'
import ConfirmDialog from '@/components/ConfirmDialog/index.vue'
import UploadDialog from '@/components/UploadDialog/index.vue'
import UploadProgressDialog from '@/components/UploadProgressDialog/index.vue'
import TextRecordDialog from '@/components/TextRecordDialog/index.vue'
import ShareDialog from '@/components/ShareDialog/index.vue'
import FileIcon from '@/components/FileIcon/index.vue'
import '@/views/FileShare/index.scss'

/**
 * 图片文件扩展名列表
 */
const imageExtensions = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg']

/**
 * FileShare 页面组件
 * 文件共享页面，支持文件上传、下载、预览、二维码分享、文本记录管理等功能
 */
export default defineComponent({
  name: 'FileShare',
  setup() {
    // ==================== 状态定义 ====================

    /** 文件列表加载状态 */
    const loading = ref(false)
    /** 当前文件夹路径 */
    const folderPath = ref('')
    /** 文件列表数据 */
    const files = ref<ShareFile[]>([])

    // 分享相关状态
    /** 是否显示分享对话框 */
    const showShareDialog = ref(false)
    /** 分享信息 */
    const shareInfo = ref({ url: '', ip: '', port: 0 })
    /** 分享加载状态 */
    const shareLoading = ref(false)
    /** 分享二维码 DataURL */
    const shareQrCode = ref('')

    // 图片预览相关状态
    /** 是否显示图片预览 */
    const showImagePreview = ref(false)
    /** 预览图片 URL */
    const previewImageUrl = ref('')
    /** 预览文件名 */
    const previewFileName = ref('')

    // 上传相关状态
    /** 是否显示上传对话框 */
    const showUploadDialog = ref(false)
    /** 是否正在上传 */
    const uploading = ref(false)
    /** 上传进度（百分比） */
    const uploadProgress = ref(0)
    /** 当前上传文件名 */
    const uploadingFileName = ref('')
    /** 已上传字节数 */
    const uploadedBytes = ref(0)
    /** 总字节数 */
    const uploadTotalBytes = ref(0)
    /** 上传速度（MB/s） */
    const uploadSpeed = ref(0)
    /** 上传开始时间戳 */
    const uploadStartTime = ref(0)
    /** 当前 XMLHttpRequest */
    let currentXhr: XMLHttpRequest | null = null
    /** 上传队列 */
    const uploadQueue = ref<File[]>([])
    /** 当前上传索引 */
    const currentUploadIndex = ref(0)
    /** 总上传文件数 */
    const totalUploadCount = ref(0)
    /** 总上传字节数 */
    const totalUploadBytes = ref(0)
    /** 已完成上传的总字节数 */
    const totalUploadedBytes = ref(0)
    /** 当前文件开始时间 */
    const currentFileStartTime = ref(0)
    /** 是否显示上传进度对话框 */
    const showUploadProgress = ref(false)

    // 删除相关状态
    /** 是否显示删除确认对话框 */
    const showDeleteDialog = ref(false)
    /** 待删除的文件 */
    const fileToDelete = ref<ShareFile | null>(null)
    /** 是否正在删除 */
    const deleting = ref(false)
    /** 待删除的文本记录 */
    const textToDelete = ref<ShareFile | null>(null)

    // 文本记录相关状态
    /** 是否显示文本记录对话框 */
    const showTextRecordDialog = ref(false)
    /** 是否为编辑模式 */
    const isEditingText = ref(false)
    /** 编辑中的文本记录 ID */
    const editingTextId = ref<string | null>(null)
    /** 文本记录表单 */
    const textRecordForm = ref({ displayName: '', content: '' })
    /** 文本记录加载状态 */
    const textRecordLoading = ref(false)

    // 索引状态相关
    /** 是否显示扫描详情面板 */
    const showScanDetail = ref(false)

    // 索引 Store
    const indexingStore = useIndexingStore()

    // ==================== 计算属性 ====================

    /**
     * 索引状态
     * @returns 索引进度相关信息
     */
    const indexStatus = computed(() => ({
      isIndexing: indexingStore.isIndexing,
      totalFiles: indexingStore.totalFiles,
      indexedFiles: indexingStore.currentFile,
      currentPath: indexingStore.currentPath
    }))

    /**
     * 进度百分比
     * @returns 索引进度百分比
     */
    const progressPercentage = computed(() => indexingStore.progress)

    /**
     * 总体上传进度
     * @returns 批量上传时的总体进度百分比
     */
    const overallUploadProgress = computed(() => {
      if (totalUploadCount.value <= 1) return uploadProgress.value
      const completedBytes = totalUploadedBytes.value
      const currentFileBytes = uploadTotalBytes.value * (uploadProgress.value / 100)
      const totalProg = ((completedBytes + currentFileBytes) / totalUploadBytes.value) * 100
      return Math.min(Math.round(totalProg * 10) / 10, 100)
    })

    /**
     * 预估剩余时间（秒）
     * @returns 根据当前速度计算的剩余时间
     */
    const remainingTime = computed(() => {
      if (uploadSpeed.value <= 0) return 0
      const remainingCurrentFile = uploadTotalBytes.value - uploadedBytes.value
      const remainingFiles = totalUploadCount.value - currentUploadIndex.value - 1
      const remainingBytes = remainingCurrentFile + (remainingFiles * (totalUploadBytes.value / totalUploadCount.value))
      const bytesPerSecond = uploadSpeed.value * 1024 * 1024
      return Math.ceil(remainingBytes / bytesPerSecond)
    })

    // ==================== 文件操作方法 ====================

    /**
     * 加载文件列表
     * @returns Promise<void>
     */
    async function loadFiles(): Promise<void> {
      try {
        loading.value = true
        const response = await fileShareApi.getFileList()
        if (response.success) {
          files.value = response.data?.records || []
          folderPath.value = response.folder || ''
        }
      } catch (error) {
        console.error('Load files error:', error)
        message.error('加载文件列表失败')
      } finally {
        loading.value = false
      }
    }

    /**
     * 下载文件
     * @param file - 要下载的文件
     */
    function downloadFile(file: ShareFile): void {
      const url = fileShareApi.getDownloadUrl(file.name)
      downloadByUrl(url, file.name)
    }

    /**
     * 预览图片
     * @param file - 要预览的文件
     */
    function previewImage(file: ShareFile): void {
      if (imageExtensions.includes(file.extension.toLowerCase())) {
        previewImageUrl.value = fileShareApi.getDownloadUrl(file.name)
        previewFileName.value = file.name
        showImagePreview.value = true
      }
    }

    /**
     * 打开删除确认对话框
     * @param file - 要删除的文件
     */
    function deleteFile(file: ShareFile): void {
      fileToDelete.value = file
      showDeleteDialog.value = true
    }

    /**
     * 确认删除文件
     * @returns Promise<void>
     */
    async function confirmDelete(): Promise<void> {
      if (!fileToDelete.value) return
      try {
        deleting.value = true
        const result = await fileShareApi.deleteFile(fileToDelete.value.name)
        if (result.success) {
          message.success('删除成功')
          showDeleteDialog.value = false
          fileToDelete.value = null
          await loadFiles()
        } else {
          message.error(result.error || '删除失败')
        }
      } catch (error) {
        console.error('Delete error:', error)
        message.error('删除失败')
      } finally {
        deleting.value = false
      }
    }

    // ==================== 文本记录方法 ====================

    /**
     * 打开文本记录编辑对话框
     * @param file - 要编辑的文本记录
     */
    function editTextRecord(file: ShareFile): void {
      isEditingText.value = true
      editingTextId.value = file.name
      textRecordForm.value = {
        displayName: file.displayName || file.name,
        content: file.content || ''
      }
      showTextRecordDialog.value = true
    }

    /**
     * 保存文本记录（创建或更新）
     * @returns Promise<void>
     */
    async function saveTextRecord(): Promise<void> {
      if (!textRecordForm.value.displayName.trim()) {
        message.warning('请输入标题')
        return
      }
      textRecordLoading.value = true
      try {
        if (isEditingText.value && editingTextId.value) {
          await fileShareApi.updateTextRecord(editingTextId.value, {
            displayName: textRecordForm.value.displayName,
            content: textRecordForm.value.content
          })
          message.success('更新成功')
        } else {
          await fileShareApi.createTextRecord({
            displayName: textRecordForm.value.displayName,
            content: textRecordForm.value.content
          })
          message.success('创建成功')
        }
        showTextRecordDialog.value = false
        await loadFiles()
        await refresh()
      } catch {
        message.error('保存失败')
      } finally {
        textRecordLoading.value = false
      }
    }

    /**
     * 打开文本记录删除确认对话框
     * @param file - 要删除的文本记录
     */
    function deleteTextRecord(file: ShareFile): void {
      textToDelete.value = file
      showDeleteDialog.value = true
    }

    /**
     * 确认删除文本记录
     * @returns Promise<void>
     */
    async function confirmDeleteTextRecord(): Promise<void> {
      if (!textToDelete.value) return
      try {
        deleting.value = true
        await fileShareApi.deleteTextRecord(textToDelete.value.name)
        message.success('删除成功')
        showDeleteDialog.value = false
        textToDelete.value = null
        await loadFiles()
      } catch {
        message.error('删除失败')
      } finally {
        deleting.value = false
      }
    }

    // ==================== 上传方法 ====================

    /**
     * 取消上传
     * 终止当前上传请求并重置上传状态
     */
    function cancelUpload(): void {
      if (currentXhr) {
        currentXhr.abort()
        currentXhr = null
      }
      uploadQueue.value = []
      showUploadProgress.value = false
      uploading.value = false
      totalUploadCount.value = 0
      currentUploadIndex.value = 0
      message.info('上传已取消')
    }

    /**
     * 上传单个文件
     * @param file - 要上传的文件
     * @returns Promise<void>
     */
    async function uploadSingleFile(file: File): Promise<void> {
      return new Promise((resolve, reject) => {
        uploading.value = true
        showUploadProgress.value = true
        uploadingFileName.value = file.name
        uploadTotalBytes.value = file.size
        uploadProgress.value = 0
        uploadedBytes.value = 0
        uploadSpeed.value = 0
        currentFileStartTime.value = Date.now()

        const { promise, xhr } = fileShareApi.uploadFile(file, (progress) => {
          uploadProgress.value = progress
          uploadedBytes.value = Math.round((progress / 100) * file.size)
          const elapsedSeconds = (Date.now() - currentFileStartTime.value) / 1000
          if (elapsedSeconds > 0) {
            const bytesPerSecond = uploadedBytes.value / elapsedSeconds
            uploadSpeed.value = Math.round((bytesPerSecond / 1024 / 1024) * 10) / 10
          }
        })

        currentXhr = xhr

        promise
          .then((result) => {
            if (result.success) resolve()
            else {
              message.error(`${file.name}: ${result.error || '上传失败'}`)
              resolve()
            }
          })
          .catch((error) => {
            console.error('Upload error:', error)
            if ((error as Error).message !== '上传已取消') {
              message.error(`${file.name}: 上传失败`)
            }
            reject(error)
          })
          .finally(() => {
            currentXhr = null
          })
      })
    }

    /**
     * 开始上传队列
     * @param files - 要上传的文件数组
     * @returns Promise<void>
     */
    async function startUploadQueue(files: File[]): Promise<void> {
      if (files.length === 0) return
      uploadQueue.value = files
      totalUploadCount.value = files.length
      currentUploadIndex.value = 0
      totalUploadBytes.value = files.reduce((sum, file) => sum + file.size, 0)
      totalUploadedBytes.value = 0
      uploadStartTime.value = Date.now()

      for (let i = 0; i < files.length; i++) {
        currentUploadIndex.value = i
        const file = files[i]
        await uploadSingleFile(file)
        totalUploadedBytes.value += file.size
      }

      showUploadProgress.value = false
      uploading.value = false
      uploadQueue.value = []
      currentUploadIndex.value = 0
      totalUploadCount.value = 0
      message.success(`成功上传 ${files.length} 个文件`)
      await loadFiles()
      await refresh()
    }

    // ==================== 分享方法 ====================

    /**
     * 打开分享对话框
     * 获取分享信息并生成二维码
     * @returns Promise<void>
     */
    async function openShareDialog(): Promise<void> {
      try {
        shareLoading.value = true
        const res = await fileShareApi.getAccessInfo()
        if (res.success) {
          const frontendPort = window.location.port || '5173'
          const shareUrl = `http://${res.ip}:${frontendPort}/#/fileShare`
          shareInfo.value = {
            url: shareUrl,
            ip: res.ip,
            port: Number(frontendPort)
          }
          try {
            shareQrCode.value = await QRCode.toDataURL(shareUrl, {
              width: 180,
              margin: 2,
              color: {
                dark: '#000000',
                light: '#ffffff'
              }
            })
          } catch (qrError) {
            console.error('Generate QR code failed:', qrError)
            shareQrCode.value = ''
          }
          showShareDialog.value = true
        } else {
          message.error('获取分享信息失败')
        }
      } catch (error) {
        console.error('Get share info error:', error)
        message.error('获取分享信息失败')
      } finally {
        shareLoading.value = false
      }
    }

    /**
     * 复制分享链接到剪贴板
     */
    function copyShareUrl(): void {
      navigator.clipboard.writeText(shareInfo.value.url)
      message.success('已复制到剪贴板')
    }

    // ==================== 初始化方法 ====================

    /**
     * 初始化索引状态
     * @returns Promise<void>
     */
    async function initIndexStatus(): Promise<void> {
      await indexingStore.initialize()
    }

    // ==================== 生命周期 ====================

    onMounted(() => {
      loadFiles()
      initIndexStatus()
    })

    // ==================== SearchTable 配置 ====================

    const {
      Table: SearchTableComponent,
      refresh
    } = useSearchTable({
      title: '文件共享',
      requestURL: '/api/file-share/list',
      toolbar: (
        <div class="toolbar-container">
          <Button type="primary" onClick={() => { showUploadDialog.value = true }}>
            上传文件
          </Button>
          <Button onClick={() => openShareDialog()}>
            生成分享二维码
          </Button>
        </div>
      ),
      filter: {
        list: [
          {
            key: 'name',
            label: '文件名',
            type: 'input',
            fixed: true,
            config: { placeholder: '请输入文件名搜索' }
          },
          {
            key: 'type',
            label: '类型',
            type: 'select',
            fixed: true,
            config: {
              options: [
                { label: '全部', value: '' },
                { label: '文件', value: 'file' },
                { label: '文本', value: 'text' }
              ]
            }
          }
        ]
      },
      table: {
        columns: [
          {
            key: 'name',
            dataIndex: 'name',
            title: '文件名',
            customRender: ({ record }: { record: ShareFile }) => (
              <div class="file-name-cell">
                {record.type === 'text'
                  ? <span class="file-text-icon" />
                  : <FileIcon extension={record.extension} size={20} />
                }
                <span class="file-name-text">{record.displayName || record.name}</span>
              </div>
            )
          },
          {
            key: 'size',
            dataIndex: 'size',
            title: '大小',
            customRender: ({ record }: { record: ShareFile }) =>
              record.type === 'text' ? `${record.size} 字符` : formatFileSize(record.size)
          },
          {
            key: 'modifiedTime',
            dataIndex: 'modifiedTime',
            title: '修改时间',
            customRender: ({ record }: { record: ShareFile }) => {
              const date = new Date(record.modifiedTime)
              return date.toLocaleString('zh-CN')
            }
          },
          {
            key: 'actions',
            dataIndex: 'actions',
            title: '操作',
            width: 150,
            customRender: ({ record }: { record: ShareFile }) => {
              const actions = [
                {
                  title: '下载',
                  icon: 'download',
                  onClick: () => downloadFile(record)
                },
                {
                  title: record.type === 'text' ? '编辑' : '预览',
                  icon: record.type === 'text' ? 'edit' : 'eye',
                  onClick: () => {
                    if (record.type === 'text') editTextRecord(record)
                    else previewImage(record)
                  }
                },
                {
                  title: '删除',
                  icon: 'DeleteOutlined',
                  type: 'danger' as const,
                  onClick: () => {
                    textToDelete.value = record
                    showDeleteDialog.value = true
                  }
                }
              ]
              return useTableAction({ list: actions })
            }
          }
        ]
      }
    })

    // ==================== 渲染 ====================

    return () => (
      <div class="file-share-container">
        <SearchTableComponent />

        {/* 上传对话框 */}
        <UploadDialog
          modelValue={showUploadDialog.value}
          onUpdate:modelValue={(value: boolean) => { showUploadDialog.value = value }}
          uploading={uploading.value}
          onUpload={(file: File) => {
            showUploadDialog.value = false
            startUploadQueue([file])
          }}
        />

        {/* 删除确认对话框 */}
        <ConfirmDialog
          open={showDeleteDialog.value}
          title="确认删除"
          message={textToDelete.value
            ? `确定要删除文本记录 "${textToDelete.value.displayName || textToDelete.value.name}" 吗？`
            : `确定要删除文件 "${fileToDelete.value?.name}" 吗？`
          }
          confirmText="删除"
          confirmColor="error"
          loading={deleting.value}
          onConfirm={() => textToDelete.value ? confirmDeleteTextRecord() : confirmDelete()}
          onCancel={() => {
            textToDelete.value = null
            fileToDelete.value = null
          }}
        />

        {/* 文本记录对话框 */}
        <TextRecordDialog
          modelValue={showTextRecordDialog.value}
          onUpdate:modelValue={(value: boolean) => { showTextRecordDialog.value = value }}
          displayName={textRecordForm.value.displayName}
          content={textRecordForm.value.content}
          isEditing={isEditingText.value}
          loading={textRecordLoading.value}
          onSave={(displayName: string, content: string) => {
            textRecordForm.value.displayName = displayName
            textRecordForm.value.content = content
            saveTextRecord()
          }}
        />

        {/* 图片预览对话框 */}
        <Modal
          open={showImagePreview.value}
          title={previewFileName.value}
          footer={null}
          width="90vw"
        >
          <div class="image-preview-container">
            <Image
              src={previewImageUrl.value}
              alt={previewFileName.value}
              class="preview-image"
            />
          </div>
        </Modal>

        {/* 上传进度对话框 */}
        <UploadProgressDialog
          modelValue={showUploadProgress.value}
          onUpdate:modelValue={(value: boolean) => { showUploadProgress.value = value }}
          fileName={uploadingFileName.value}
          progress={uploadProgress.value}
          uploadedBytes={uploadedBytes.value}
          totalBytes={uploadTotalBytes.value}
          speed={uploadSpeed.value}
          currentIndex={currentUploadIndex.value}
          totalCount={totalUploadCount.value}
          overallProgress={overallUploadProgress.value}
          remainingTime={remainingTime.value}
          onCancel={cancelUpload}
        />

        {/* 分享对话框 */}
        <ShareDialog
          modelValue={showShareDialog.value}
          onUpdate:modelValue={(value: boolean) => { showShareDialog.value = value }}
          url={shareInfo.value.url}
          ip={shareInfo.value.ip}
          port={shareInfo.value.port}
          qrCode={shareQrCode.value}
          onCopy={copyShareUrl}
        />

        {/* 文件索引进度条 */}
        {indexStatus.value.isIndexing && (
          <div
            class="scan-progress-bar"
            onMouseenter={() => { showScanDetail.value = true }}
            onMouseleave={() => { showScanDetail.value = false }}
          >
            <div class="progress-container">
              <Progress percent={progressPercentage.value} size="small" />
            </div>
            {showScanDetail.value && (
              <div class="scan-detail-panel">
                <div class="detail-content">
                  <div class="detail-header">文件索引进行中</div>
                  <div class="detail-stats">
                    <span>已索引: {indexStatus.value.indexedFiles.toLocaleString()}</span>
                    <span>总数: {indexStatus.value.totalFiles.toLocaleString()}</span>
                    <span>进度: {progressPercentage.value.toFixed(1)}%</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    )
  }
})
