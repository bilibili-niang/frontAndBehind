import { defineComponent } from 'vue'
import { Empty, Pagination, Spin, Tag } from '@pkg/ui'
import { usePanCrawlStore } from '@/store/pan-crawl'
import { PLATFORM_LABELS } from '@/constants/share'

// 平台标签色：仅作身份区分，语义色仍保留给状态
const PLATFORM_TAG_COLOR: Record<string, string> = {
  QUARK: 'blue',
  ALIYUN: 'cyan',
  BAIDU: 'geekblue',
  XUNLEI: 'purple',
  PAN_115: 'gold',
  PAN_123: 'lime',
  LANZOU: 'volcano'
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
            <Empty description={store.currentProgress?.status === 'pending' ? '任务等待执行，暂未产生结果' : '本次任务未命中资源'} />
          ) : (
            <div class="pan-crawl-resource-list">
              {store.resources.map(item => (
                <article key={item.id} class="pan-crawl-resource-item">
                  <div class="pan-crawl-resource-item__main">
                    <strong>{item.title}</strong>
                    {item.searchQuery && <span>搜索词：{item.searchQuery}</span>}
                  </div>
                  <Tag color={PLATFORM_TAG_COLOR[item.platform] || 'default'}>
                    {PLATFORM_LABELS[item.platform] || item.platform}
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
