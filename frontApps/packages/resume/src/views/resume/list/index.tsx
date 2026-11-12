import { defineComponent } from 'vue'
import { useRouter } from 'vue-router'
import { useSearchTable, useTableAction, $resumeDelete, formatDate } from '@pkg/core'
import { Image } from '@pkg/ui'
import { commonDelete } from '@pkg/utils'

export default defineComponent({
  setup() {
    const router = useRouter()

    // 函数式列配置: 每次渲染重建, 操作列闭包引用下方 refresh (2026-11-12: 删除动态列死代码, 补操作列)
    const buildColumns = () => [
      { dataIndex: 'id', title: 'ID', width: 100 },
      { dataIndex: 'title', title: '标题', width: 200 },
      {
        dataIndex: 'img',
        title: '封面',
        width: 120,
        customRender: ({ text }: any) => (text ? <Image src={text} width={60}/> : '-')
      },
      {
        dataIndex: 'createdAt',
        title: '创建时间',
        width: 180,
        customRender: ({ text }: any) => formatDate(text || '')
      },
      {
        title: '操作',
        key: 'action',
        width: 140,
        fixed: 'right' as const,
        customRender: ({ record }: any) =>
          useTableAction({
            list: [
              { title: '编辑', onClick: () => router.push(`/resume/create?id=${record.id}`) },
              {
                title: '删除',
                type: 'danger',
                onClick: () =>
                  commonDelete(
                    { name: record.title || '未命名简历', id: record.id, tip: '删除简历' },
                    $resumeDelete,
                    refresh
                  )
              }
            ]
          })
      }
    ]

    const { Table, refresh } = useSearchTable({
      requestURL: '/api/resume/list',
      title: '简历列表',
      table: () => ({ columns: buildColumns() })
    })

    return () => <Table/>
  }
})
