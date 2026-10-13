/**
 * 文章管理页（后台，2026-10-13 博客功能）
 * 仅 editor/admin 角色可见（routeMeta.role → 菜单显隐 + 路由守卫）；列表只出本人文章（后端强制）
 */
import { defineComponent } from 'vue'
import { useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { DeleteOutlined, EditOutlined, PlusOutlined, SendOutlined, StopOutlined } from '@ant-design/icons-vue'
import { Button, message, Modal, Tag } from '@pkg/ui'
import { useSearchTable, useTableAction } from '@pkg/core'
import { deleteBlogArticle, getBlogManageDetail, updateBlogArticle } from '@/api/blog'
import type { BlogArticleSummary } from '@/api/blog'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '文章管理',
  order: 30,
  requiresAuth: true,
  role: ['editor', 'admin'],
  fillHeight: true
}

export default defineComponent({
  name: 'BlogManage',
  setup() {
    const router = useRouter()

    // ========== 发布/下架（回读详情拿全文后全量 PUT） ==========
    const togglePublish = async (record: BlogArticleSummary) => {
      const next: 0 | 1 = record.status === 1 ? 0 : 1
      const detailRes = await getBlogManageDetail(record.id)
      if (!detailRes?.isSuccess()) {
        message.error('获取文章详情失败')
        return
      }
      const detail = detailRes.getData()
      const res = await updateBlogArticle(record.id, {
        title: detail.title,
        content: detail.content,
        status: next,
        summary: detail.summary ?? undefined,
        coverUrl: detail.coverUrl ?? undefined
      }).reqToast({ successMsg: next === 1 ? '已发布' : '已下架' })
      if (res) refresh()
    }

    // ========== 删除（二次确认） ==========
    const removeArticle = (record: BlogArticleSummary) => {
      Modal.confirm({
        title: '删除文章',
        content: `确定删除文章「${record.title}」吗？C 端立即不可见。`,
        okText: '删除',
        okType: 'danger',
        cancelText: '取消',
        onOk: async () => {
          const res = await deleteBlogArticle(record.id).reqToast({ successMsg: '已删除' })
          if (res) refresh()
        }
      })
    }

    const { Table, refresh } = useSearchTable(
      {
        key: 'blog-manage',
        title: '文章管理',
        className: 'blog-manage',
        requestURL: '/api/blog/manage/articles',
        filter: {
          list: [
            { key: 'keyword', label: '标题', type: 'input', fixed: true, flex: 4, minWidth: 220 },
            {
              key: 'status',
              label: '状态',
              type: 'select',
              autoSearchOnChange: true,
              fixed: true,
              flex: 2,
              minWidth: 140,
              config: {
                options: [
                  { label: '草稿', value: 0 },
                  { label: '已发布', value: 1 }
                ],
                placeholder: '全部'
              }
            }
          ]
        },
        onInterceptRequest: (params: any) => ({
          current: params.current,
          size: params.size,
          keyword: params.keyword || undefined,
          status:
            params.status !== undefined && params.status !== null && params.status !== ''
              ? Number(params.status)
              : undefined
        }),
        table: () => ({
          columns: [
            {
              dataIndex: 'title',
              title: '标题',
              minWidth: 220
            },
            {
              dataIndex: 'status',
              title: '状态',
              width: 96,
              customRender: ({ record }: any) => (
                <Tag color={record.status === 1 ? 'primary' : 'default'}>
                  {record.status === 1 ? '已发布' : '草稿'}
                </Tag>
              )
            },
            {
              dataIndex: 'readCount',
              title: '阅读',
              width: 90
            },
            {
              dataIndex: 'publishedAt',
              title: '发布时间',
              width: 160,
              customRender: ({ record }: any) =>
                record.publishedAt ? dayjs(record.publishedAt).format('YYYY-MM-DD HH:mm') : '-'
            },
            {
              dataIndex: 'updatedAt',
              title: '更新时间',
              width: 160,
              customRender: ({ record }: any) => dayjs(record.updatedAt).format('YYYY-MM-DD HH:mm')
            },
            {
              title: '操作',
              width: 190,
              fixed: 'right',
              customRender: ({ record }: any) =>
                useTableAction({
                  list: [
                    {
                      key: 'edit',
                      label: '编辑',
                      icon: <EditOutlined />,
                      onClick: () => router.push(`/blog/edit?id=${record.id}`)
                    },
                    record.status === 1
                      ? {
                          key: 'unpublish',
                          label: '下架',
                          icon: <StopOutlined />,
                          onClick: () => togglePublish(record)
                        }
                      : {
                          key: 'publish',
                          label: '发布',
                          icon: <SendOutlined />,
                          onClick: () => togglePublish(record)
                        },
                    {
                      key: 'delete',
                      label: '删除',
                      icon: <DeleteOutlined />,
                      danger: true,
                      onClick: () => removeArticle(record)
                    }
                  ]
                })
            }
          ]
        })
      },
      {
        toolbar: () => (
          <div class="blog-manage__toolbar">
            <Button type="primary" icon={<PlusOutlined />} onClick={() => router.push('/blog/edit')}>
              新建文章
            </Button>
          </div>
        )
      }
    )

    return () => <Table />
  }
})
