/**
 * 文章管理页（后台，2026-10-13 博客功能）
 * 仅 editor/admin 角色可见（routeMeta.role → 菜单显隐 + 路由守卫）；列表只出本人文章（后端强制）
 */
import { defineComponent } from 'vue'
import { useRouter } from 'vue-router'
import { DeleteOutlined, EditOutlined, PlusOutlined, SendOutlined, StopOutlined } from '@ant-design/icons-vue'
import { Button, message, Tag } from '@pkg/ui'
import { useSearchTable, useTableAction, formatDate } from '@pkg/core'
import { commonDelete } from '@pkg/utils'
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
      try {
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
      } catch {
        // reqResolve 失败 reject（updateBlogArticle 挂 reqToast 失败 resolve null 不会走到这里）
        message.error('获取文章详情失败')
      }
    }

    // ========== 删除（二次确认走 commonDelete：高危防线 + 提示 + 刷新统一） ==========
    const removeArticle = (record: BlogArticleSummary) => {
      commonDelete(
        {
          name: record.title,
          id: record.id,
          tip: '删除文章',
          successMsg: '已删除',
          customContent: (r: { name: string }) => (
            <>
              确定删除文章「{r.name}」吗？C 端立即不可见。
            </>
          )
        },
        deleteBlogArticle,
        refresh
      )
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
        onInterceptRequest: (params) => ({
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
              customRender: ({ record }: { record: BlogArticleSummary }) => (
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
              customRender: ({ record }: { record: BlogArticleSummary }) =>
                record.publishedAt ? formatDate(record.publishedAt, 'YYYY-MM-DD HH:mm') : '-'
            },
            {
              dataIndex: 'updatedAt',
              title: '更新时间',
              width: 160,
              customRender: ({ record }: { record: BlogArticleSummary }) => formatDate(record.updatedAt, 'YYYY-MM-DD HH:mm')
            },
            {
              title: '操作',
              width: 190,
              fixed: 'right',
              customRender: ({ record }: { record: BlogArticleSummary }) =>
                useTableAction({
                  list: [
                    {
                      title: '编辑',
                      icon: <EditOutlined />,
                      onClick: () => router.push(`/blog/edit?id=${record.id}`)
                    },
                    record.status === 1
                      ? {
                          title: '下架',
                          icon: <StopOutlined />,
                          onClick: () => togglePublish(record)
                        }
                      : {
                          title: '发布',
                          icon: <SendOutlined />,
                          onClick: () => togglePublish(record)
                        },
                    {
                      title: '删除',
                      icon: <DeleteOutlined />,
                      type: 'danger',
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
