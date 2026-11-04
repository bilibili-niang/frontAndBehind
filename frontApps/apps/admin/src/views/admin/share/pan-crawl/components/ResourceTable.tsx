import { defineComponent } from 'vue'
import { Empty, Pagination, Spin, Tag } from '@pkg/ui'
import { usePanCrawlStore } from '@/store/pan-crawl'
import { PLATFORM_TAG_LABEL } from '@/constants/share'
import type { PanCrawlTaskProgress } from '@/api/pan-crawl'

/** 空态文案透出去重语义：提取了但全与库内重复时，不再笼统说「未命中」（2026-10-09） */
// 入参放宽 null：store.currentProgress 为 PanCrawlTaskProgress | null，函数体走可选链无空值风险
const emptyResultText = (progress?: PanCrawlTaskProgress | null): string => {
  const extracted = progress?.extractedCount ?? 0
  const duplicate = progress?.duplicateCount ?? 0
  if (extracted > 0 && duplicate > 0) {
    return `本次提取 ${extracted} 条，其中 ${duplicate} 条与库内已有资源重复；未新增资源`
  }
  return '本次任务未命中资源'
}

export default defineComponent({
  name: 'ResourceTable',
  setup() {
    const store = usePanCrawlStore()

    const changePage = (current: number) => {
      void store.changeResourcePage(current)
    }

    return () => (
      <section class="pan-crawl-panel pan-crawl-resource-table">
        <div class="pan-crawl-panel__heading">
          <div>
            <h3>爬取结果</h3>
            <p class="pan-crawl-muted">{store.currentTaskId ? `当前任务共 ${store.resourceTotal} 条资源` : '选择任务后查看结果'}</p>
          </div>
        </div>
        <Spin spinning={store.resourceListLoading}>
          {!store.currentTaskId ? <Empty description="在左侧选择任务查看结果" /> : store.resources.length === 0 ? (
            <Empty description={store.currentProgress?.status === 'pending' ? '任务等待执行，暂未产生结果' : emptyResultText(store.currentProgress)} />
          ) : (
            <div class="pan-crawl-resource-list">
              {store.resources.map(item => (
                <article key={item.id} class="pan-crawl-resource-item">
                  <div class="pan-crawl-resource-item__main">
                    <strong>{item.title}</strong>
                    {item.searchQuery && <span>搜索词：{item.searchQuery}</span>}
                  </div>
                  <Tag color={PLATFORM_TAG_LABEL[item.platform]?.color || 'default'}>
                    {PLATFORM_TAG_LABEL[item.platform]?.label || item.platform}
                  </Tag>
                  <a href={item.url} target="_blank" rel="noreferrer">打开链接</a>
                </article>
              ))}
            </div>
          )}
        </Spin>
        {store.currentTaskId && store.resourceTotal > store.resourceSize && (
          <Pagination
            class="pan-crawl-resource-list__pagination"
            current={store.resourceCurrent}
            pageSize={store.resourceSize}
            total={store.resourceTotal}
            size="small"
            simple
            onChange={changePage}
          />
        )}
      </section>
    )
  }
})
