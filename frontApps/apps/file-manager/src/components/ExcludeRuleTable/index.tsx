import { useSearchTable, useTableAction } from '@pkg/core/src/components/search-table'
import { Button, Tag, Switch } from '@pkg/ui'
import { configApi } from '@/api'

export interface ExcludeRule {
  id: number
  rule_type: 'directory' | 'path_pattern'
  pattern: string
  description: string
  is_regex: boolean
  is_enabled: boolean
  priority: number
}

export interface ExcludeRuleTableOptions {
  data: () => ExcludeRule[]
  onToggleEnabled: (rule: ExcludeRule, enabled: boolean) => void
  onDelete: (id: number) => void
  onAdd?: () => void
}

export function createExcludeRuleTable(options: ExcludeRuleTableOptions) {
  const columns = [
    {
      key: 'is_enabled',
      title: '启用',
      width: '80px',
      customRender: ({ record }: { record: ExcludeRule }) => (
        <Switch
          checked={!!record.is_enabled}
          onChange={(checked: any) => options.onToggleEnabled(record, Boolean(checked))}
          size="small"
        />
      )
    },
    {
      key: 'rule_type',
      title: '类型',
      width: '100px',
      customRender: ({ record }: { record: ExcludeRule }) => (
        <Tag color={record.rule_type === 'directory' ? 'blue' : 'default'}>
          {record.rule_type === 'directory' ? '目录' : '路径模式'}
        </Tag>
      )
    },
    {
      key: 'pattern',
      title: '模式',
      customRender: ({ record }: { record: ExcludeRule }) => record.pattern
    },
    {
      key: 'description',
      title: '描述',
      customRender: ({ record }: { record: ExcludeRule }) => record.description || '-'
    },
    {
      key: 'is_regex',
      title: '匹配方式',
      width: '100px',
      customRender: ({ record }: { record: ExcludeRule }) => (
        <Tag color={record.is_regex ? 'orange' : 'green'}>
          {record.is_regex ? '正则' : '普通'}
        </Tag>
      )
    },
    {
      key: 'actions',
      title: '操作',
      width: '80px',
      customRender: ({ record }: { record: ExcludeRule }) => useTableAction({
        list: [
          {
            title: '删除',
            icon: 'delete',
            type: 'danger',
            onClick: () => options.onDelete(record.id)
          }
        ]
      })
    }
  ]

  const { Table, refresh } = useSearchTable({
    title: '索引排除规则',
    defaultDescs: '',
    titleBehind: (
      <span style="font-size:14px;color:var(--text-secondary-color, rgba(0,0,0,.65));font-weight:400;">
        支持普通字符串匹配或正则表达式。目录规则匹配目录名，路径模式匹配完整路径。
      </span>
    ),
    toolbar: options.onAdd ? (
      <Button type="primary" onClick={options.onAdd}>
        新增规则
      </Button>
    ) : null,
    filter: {
      list: [
        {
          key: 'keyword',
          label: '关键词',
          type: 'input',
          config: {
            placeholder: '按模式/描述搜索'
          }
        }
      ],
      default: {
        keyword: ''
      }
    },
    table: { columns },
    customRequest: async (params: any) => {
      const query = new URLSearchParams()
      if (params.current) query.set('current', String(params.current))
      if (params.size) query.set('size', String(params.size))
      if (params.descs) query.set('descs', params.descs)
      if (params.ascs) query.set('ascs', params.ascs)
      if (params.keyword) query.set('keyword', params.keyword)

      const res = await configApi.getExcludeRules(query.toString())
      return {
        code: 200,
        data: {
          records: res?.data?.records || [],
          total: res?.data?.total || 0,
          size: res?.data?.size || 20,
          current: res?.data?.current || 1,
          pages: res?.data?.pages || 1,
        }
      }
    }
  })

  return {
    Table,
    refresh
  }
}
