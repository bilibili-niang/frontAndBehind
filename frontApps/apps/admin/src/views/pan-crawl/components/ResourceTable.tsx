/**
 * ResourceTable - 网盘爬取结果列表组件
 */

import { defineComponent } from 'vue'
import { Empty, Spin } from '@pkg/ui'
import { usePanCrawlStore } from '@/store/pan-crawl'

export default defineComponent({
  name: 'ResourceTable',
  setup() {
    const store = usePanCrawlStore()

    return () => (
      <div class="pan-crawl-resource-table">
        <Spin spinning={store.resourceListLoading}>
          {store.resources.length === 0
            ? <Empty description="暂无爬取结果" />
            : (
              <div>
                {store.resources.map((item) => (
                  <div key={item.id} class="pan-crawl-resource-item">
                    <div>{item.movieName}</div>
                    <div>{item.platform}</div>
                    <div>{item.panUrl}</div>
                  </div>
                ))}
              </div>
            )}
        </Spin>
      </div>
    )
  }
})
