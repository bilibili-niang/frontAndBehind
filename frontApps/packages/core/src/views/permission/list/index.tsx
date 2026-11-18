import { defineComponent, ref, type PropType } from 'vue'
import { useSearchTable, useTableAction } from '../../../components/search-table'
import { Button, Tag, Input, Select, message } from '@pkg/ui'
import useModal from '../../../hooks/useModal'
import {
  getPermissionList,
  updatePermissionStatus,
  createManualPermission,
  syncFrontendManifest,
  type FrontendPermissionManifest
} from '../../../api/permission'
import './index.scss'

/** type → 展示（Tag 色用 antd 合法预设，勿用 danger 等非法值） */
const TYPE_META: Record<number, { color: string; text: string }> = {
  1: { color: 'blue', text: '页面' },
  2: { color: 'cyan', text: '区域' },
  3: { color: 'geekblue', text: '按钮' },
  4: { color: 'orange', text: '接口' }
}

const TYPE_OPTIONS = [
  { label: '页面 page', value: 1 },
  { label: '区域 section', value: 2 },
  { label: '按钮 action', value: 3 },
  { label: '接口 api', value: 4 }
]

const STATUS_OPTIONS = [
  { label: '启用', value: 1 },
  { label: '停用', value: 0 }
]

/**
 * 权限点管理页（P2-4，需求 §7.3）
 * 定位：运维排查——查码 / 看 source / 启停 / 手工补码 / 同步前端清单；不做完整 CRUD。
 * manifest 由 app 层路由壳注入（构建期内联的 permission-manifest.json，与产物同源）。
 */
export default defineComponent({
  name: 'PermissionList',
  props: {
    manifest: {
      type: Object as PropType<FrontendPermissionManifest>,
      required: true
    }
  },
  setup(props) {
    const { Table, refresh } = useSearchTable({
      key: 'permission-list',
      requestURL: '/api/permission/list',
      // 数字枚举显式转换、空串剔除（§17.3 后端参数规范化）
      onInterceptRequest: (params) => {
        const next = { ...params }
        for (const k of ['type', 'status']) {
          if (next[k] === '' || next[k] === null || next[k] === undefined) {
            delete next[k]
          } else {
            next[k] = Number(next[k])
          }
        }
        if (next.module === '') delete next.module
        if (next.code === '') delete next.code
        return next
      },
      toolbar: (
        <>
          <Button
            type="primary"
            onClick={() => {
              openCreateModal()
            }}
          >
            手工补充
          </Button>
          <Button
            onClick={async () => {
              const res = await syncFrontendManifest(props.manifest)
              if (res?.isSuccess?.()) refresh()
            }}
          >
            同步前端清单
          </Button>
        </>
      ),
      filter: {
        list: [
          { key: 'code', label: '权限码', type: 'input', fixed: true, config: { placeholder: '如 user:create' } },
          { key: 'module', label: '域', type: 'input', config: { placeholder: '如 user' } },
          { key: 'type', label: '类型', type: 'select', config: { options: TYPE_OPTIONS, placeholder: '全部' } },
          { key: 'status', label: '状态', type: 'select', config: { options: STATUS_OPTIONS, placeholder: '全部' } }
        ]
      },
      table: {
        columns: [
          {
            title: '权限码',
            dataIndex: 'code',
            width: 220,
            customRender: ({ text }) => (text ? <code class="perm-list-code">{text}</code> : '-')
          },
          {
            title: '显示名',
            dataIndex: 'name',
            width: 160,
            customRender: ({ text }) => text || '-'
          },
          {
            title: '域',
            dataIndex: 'module',
            width: 110,
            customRender: ({ text }) => text || '-'
          },
          {
            title: '类型',
            dataIndex: 'type',
            width: 90,
            customRender: ({ text }) => {
              const meta = TYPE_META[text as number]
              return meta ? <Tag color={meta.color}>{meta.text}</Tag> : <Tag>{String(text)}</Tag>
            }
          },
          {
            title: '来源',
            dataIndex: 'source',
            width: 90,
            customRender: ({ text }) =>
              text === 2 ? <Tag color="purple">手动</Tag> : <Tag color="default">自动</Tag>
          },
          {
            title: '状态',
            dataIndex: 'status',
            width: 90,
            customRender: ({ text }) =>
              text === 1 ? <Tag color="success">启用</Tag> : <Tag color="default">停用</Tag>
          },
          {
            title: '备注',
            dataIndex: 'remark',
            ellipsis: true,
            customRender: ({ text }) => text || '-'
          },
          {
            title: '操作',
            width: 100,
            fixed: 'right',
            customRender: ({ record }) => {
              return useTableAction({
                list: [
                  {
                    // 启停影响用户码并集（后端清缓存）；停用点仍保留存量授权
                    title: record.status === 1 ? '停用' : '启用',
                    type: record.status === 1 ? 'danger' : 'default',
                    onClick: async () => {
                      const res = await updatePermissionStatus(record.id, record.status === 1 ? 0 : 1)
                      if (res?.isSuccess?.()) refresh()
                    }
                  }
                ]
              })
            }
          }
        ]
      }
    })

    // 手工补码（轻量弹窗，source=manual；module 由后端取码前缀）
    const openCreateModal = () => {
      const code = ref('')
      const name = ref('')
      const type = ref<number>(3)
      const remark = ref('')
      const submitting = ref(false)
      let modal: { destroy?: () => void } | null = null
      // §17.10 actions 渲染函数范式：Modal.open 的 footer 只认 footer/actions（okText/onOk 不出按钮）
      const doSubmit = async () => {
        if (submitting.value) return
        if (!code.value.trim() || !name.value.trim()) {
          message.warning('请填写权限码与显示名')
          return
        }
        submitting.value = true
        try {
          const res = await createManualPermission({
            code: code.value.trim(),
            name: name.value.trim(),
            type: type.value,
            remark: remark.value.trim() || undefined
          })
          if (res?.isSuccess?.()) {
            refresh()
            modal?.destroy?.()
          }
          // 失败：api 层 reqToast 已提示，保持弹窗
        } finally {
          submitting.value = false
        }
      }
      modal = useModal({
        title: '手工补充权限点',
        width: 480,
        content: () => (
          <div class="perm-list-create">
            <div class="perm-list-create-row">
              <span class="perm-list-create-label">权限码</span>
              <Input v-model:value={code.value} placeholder="如 user:create（域:动作，全小写）" />
            </div>
            <div class="perm-list-create-row">
              <span class="perm-list-create-label">显示名</span>
              <Input v-model:value={name.value} placeholder="如 创建用户" />
            </div>
            <div class="perm-list-create-row">
              <span class="perm-list-create-label">类型</span>
              <Select
                class="perm-list-create-select"
                modelValue={type.value}
                onUpdate:modelValue={(v: number) => (type.value = v)}
                options={TYPE_OPTIONS}
              />
            </div>
            <div class="perm-list-create-row">
              <span class="perm-list-create-label">备注</span>
              <Input v-model:value={remark.value} placeholder="可选（api 型可记 METHOD /path）" />
            </div>
          </div>
        ),
        actions: () => (
          <>
            <Button type="primary" loading={submitting.value} onClick={doSubmit}>
              补充
            </Button>
            <Button onClick={() => modal?.destroy?.()}>取消</Button>
          </>
        )
      })
    }

    return () => (
      <>
        <Table />
      </>
    )
  }
})
