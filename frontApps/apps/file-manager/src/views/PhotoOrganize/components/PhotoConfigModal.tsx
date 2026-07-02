import { ref } from 'vue'
import { Form, Input, Switch, Button, Table, Space, Popconfirm, message } from '@pkg/ui'
import { useModal } from '@pkg/core'
import { photoApi } from '@/api'
import type { PhotoLibrary } from '@/api/modules/photo'
import './PhotoConfigModal.scss'

interface ConfigModalProps {
  libraries: PhotoLibrary[]
  onRefresh: () => Promise<void>
}

interface FormData {
  name: string
  path: string
}

export function openPhotoConfigModal(props: ConfigModalProps) {
  const { open, close } = useModal()

  const isEditing = ref(false)
  const editingId = ref<number | null>(null)
  const formData = ref<FormData>({ name: '', path: '' })
  const formRef = ref<any>(null)
  const loading = ref(false)
  const libraries = ref<PhotoLibrary[]>([...props.libraries])

  const rules = {
    name: [{ required: true, message: '请输入写真库名称', trigger: 'blur' }],
    path: [{ required: true, message: '请输入路径', trigger: 'blur' }]
  }

  const columns = [
    {
      title: '名称',
      dataIndex: 'name',
      key: 'name'
    },
    {
      title: '路径',
      dataIndex: 'path',
      key: 'path',
      ellipsis: true
    },
    {
      title: '状态',
      dataIndex: 'isEnabled',
      key: 'isEnabled',
      customRender: ({ record }: { record: PhotoLibrary }) => (
        <Switch
          checked={record.isEnabled}
          onUpdate:checked={async (val: boolean) => {
            const res = await photoApi.updateLibrary(record.id, { isEnabled: val })
            if (res.success) {
              message.success('状态已更新')
              await loadLibraries()
              await props.onRefresh()
            } else {
              message.error(res.error || '更新失败')
            }
          }}
        />
      )
    },
    {
      title: '文件数',
      dataIndex: 'fileCount',
      key: 'fileCount'
    },
    {
      title: '扫描状态',
      dataIndex: 'scanStatus',
      key: 'scanStatus',
      customRender: ({ record }: { record: PhotoLibrary }) => {
        const statusMap: Record<string, { color: string; text: string }> = {
          idle: { color: 'default', text: '空闲' },
          scanning: { color: 'processing', text: '扫描中' },
          completed: { color: 'success', text: '已完成' },
          error: { color: 'error', text: '错误' }
        }
        const status = statusMap[record.scanStatus] || statusMap.idle
        return (
          <span
            class={[
              'photo-status-tag',
              status.color === 'error' && 'photo-status-tag--error',
              status.color === 'success' && 'photo-status-tag--success',
              status.color === 'processing' && 'photo-status-tag--processing'
            ]}
          >
            {status.text}
          </span>
        )
      }
    },
    {
      title: '操作',
      key: 'actions',
      customRender: ({ record }: { record: PhotoLibrary }) => (
        <Space>
          <Button
            type="link"
            size="small"
            onClick={() => {
              isEditing.value = true
              editingId.value = record.id
              formData.value = { name: record.name, path: record.path }
            }}
          >
            编辑
          </Button>
          <Popconfirm
            title="确认删除"
            description="删除写真库将同时删除所有关联的条目数据，是否继续？"
            onConfirm={async () => {
              const res = await photoApi.deleteLibrary(record.id)
              if (res.success) {
                message.success('删除成功')
                await loadLibraries()
                await props.onRefresh()
              } else {
                message.error(res.error || '删除失败')
              }
            }}
          >
            <Button type="link" danger size="small">删除</Button>
          </Popconfirm>
        </Space>
      )
    }
  ]

  async function loadLibraries() {
    const res = await photoApi.getLibraries()
    if (res.success && res.data) {
      libraries.value = res.data
    }
  }

  async function handleSubmit() {
    const valid = await formRef.value?.validate()
    if (!valid) return

    loading.value = true

    try {
      if (isEditing.value && editingId.value) {
        const res = await photoApi.updateLibrary(editingId.value, formData.value)
        if (res.success) {
          message.success('更新成功')
          resetForm()
          await loadLibraries()
          await props.onRefresh()
        } else {
          message.error(res.error || '更新失败')
        }
      } else {
        const res = await photoApi.createLibrary(formData.value.name, formData.value.path)
        if (res.success) {
          message.success('创建成功')
          resetForm()
          await loadLibraries()
          await props.onRefresh()
        } else {
          message.error(res.error || '创建失败')
        }
      }
    } finally {
      loading.value = false
    }
  }

  function resetForm() {
    isEditing.value = false
    editingId.value = null
    formData.value = { name: '', path: '' }
    formRef.value?.resetFields()
  }

  const modalContent = () => (
    <div class="photo-config-modal">
      <div class="form-section">
        <Form
          ref={formRef}
          model={formData.value}
          rules={rules}
          layout="inline"
        >
          <Form.Item label="名称" name="name">
            <Input
              v-model:value={formData.value.name}
              placeholder="写真库名称"
              class="photo-config-width-150"
            />
          </Form.Item>
          <Form.Item label="路径" name="path">
            <Input
              v-model:value={formData.value.path}
              placeholder="文件夹路径"
              class="photo-config-width-250"
            />
          </Form.Item>
          <Form.Item>
            <Space>
              <Button
                type="primary"
                loading={loading.value}
                onClick={handleSubmit}
              >
                {isEditing.value ? '更新' : '添加'}
              </Button>
              {isEditing.value && (
                <Button onClick={resetForm}>取消</Button>
              )}
            </Space>
          </Form.Item>
        </Form>
      </div>

      <div class="table-section">
        <Table
          dataSource={libraries.value}
          columns={columns}
          rowKey="id"
          pagination={false}
          size="small"
        />
      </div>

      <div class="tips-section">
        <h4>使用说明：</h4>
        <ul>
          <li>写真库路径应为包含写真文件夹的根目录</li>
          <li>文件夹命名格式支持：[作者名] 作品名、作者名 - 作品名 等</li>
          <li>添加写真库后，点击"扫描"按钮开始索引文件</li>
          <li>支持图片格式：JPG、PNG、GIF、WEBP 等</li>
          <li>支持视频格式：MP4、AVI、MKV、MOV 等</li>
        </ul>
      </div>
    </div>
  )

  open({
    title: '写真库配置',
    width: 800,
    content: modalContent,
    footer: null,
    onCancel: () => {
      close()
    }
  })
}
