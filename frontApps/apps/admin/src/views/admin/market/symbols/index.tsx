/**
 * 标的池管理页（市场情报自动化 Workflow，需求 §6 / 附录 C.8）
 *
 * 方向 Tab × 标的表格：星标关注 toggle / 代码 / 名称 / 类型 / 基准标记 / 删除；
 * 添加走 fundsuggest 联想（components/SymbolAddModal，防抖 300ms）+ 手输兜底。
 * 数据源 = 订阅配置 directions[].symbols（cron_config KV，整对象覆盖保存）。
 */
import { computed, defineComponent, onMounted, ref } from 'vue'
import { Button, Switch, Table, Tabs, TabPane, Tag, message } from '@pkg/ui'
import { commonDelete } from '@pkg/utils'
import {
  getSubscription,
  putSubscription,
  type MarketSubscription,
  type MarketSymbol
} from '@/api/market'
import { MARKET_DIRECTIONS, DIRECTION_META } from '@/constants/market'
import type { RouteMeta } from '@/router/routeMeta'
import SymbolAddModal from './components/SymbolAddModal'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '标的池',
  order: 43,
  requiresAuth: true,
  role: 'admin'
}

/** 类型 → antd 语义色（Tag color prop，非 CSS 值） */
const TYPE_TAG_COLOR: Record<string, string> = {
  etf: 'blue',
  fund: 'green',
  stock: 'orange',
  rate: 'purple'
}

export default defineComponent({
  name: 'MarketSymbols',
  setup() {
    const activeKey = ref<string>(MARKET_DIRECTIONS[0].key)
    const subscription = ref<MarketSubscription | null>(null)
    const loading = ref(false)
    const saving = ref(false)
    const dirty = ref(false)
    const showAdd = ref(false)

    const currentDirection = computed(
      () => subscription.value?.directions.find(d => d.key === activeKey.value) ?? null
    )

    const load = async () => {
      loading.value = true
      try {
        const res = await getSubscription()
        const data = res?.getData()
        if (data) {
          subscription.value = data
        } else {
          message.error('订阅配置读取失败')
        }
      } finally {
        loading.value = false
      }
    }
    onMounted(() => void load())

    const markDirty = () => {
      dirty.value = true
    }

    const toggleWatched = (symbol: MarketSymbol) => {
      symbol.watched = !symbol.watched
      markDirty()
    }

    const removeSymbol = (symbol: MarketSymbol) => {
      // commonDelete：统一确认 + 高危防线；真实删除在本地数组（保存时整对象覆盖 PUT）
      commonDelete(
        {
          name: symbol.name || symbol.code,
          id: symbol.code,
          tip: '移除标的',
          successMsg: '',
          customContent: (r: { name: string; id: string }) => (
            <>确定要将「{r.name || r.id}」移出标的池吗？保存后生效。</>
          )
        },
        async () => {
          const dir = currentDirection.value
          if (!dir) return
          dir.symbols = dir.symbols.filter(s => s.code !== symbol.code)
          markDirty()
        },
        () => {}
      )
    }

    const addSymbols = (symbols: MarketSymbol[]) => {
      const dir = currentDirection.value
      if (!dir) return
      let added = 0
      for (const s of symbols) {
        if (dir.symbols.some(x => x.code === s.code)) {
          message.info(`标的 ${s.code} 已在池中，已跳过`)
          continue
        }
        dir.symbols.push(s)
        added += 1
      }
      if (added > 0) markDirty()
    }

    const handleSave = async () => {
      if (!subscription.value || !dirty.value) return
      saving.value = true
      try {
        const res = await putSubscription(subscription.value)
        if (res?.isSuccess()) {
          dirty.value = false
        }
      } finally {
        saving.value = false
      }
    }

    return () => (
      <div class="ice-market-symbols">
        <Tabs v-model:activeKey={activeKey.value}>
          {MARKET_DIRECTIONS.map(d => {
            const dirMeta = DIRECTION_META[d.key]
            return (
              <TabPane key={d.key} tab={`${dirMeta?.label ?? d.label ?? d.key}（${currentDirection.value?.symbols.length ?? 0}）`}>
              <div class="ice-market-symbols__bar">
                <span class="ice-market-symbols__hint">
                  基准：{dirMeta?.benchmarkName ?? '-'}（{dirMeta?.benchmark ?? '-'}）；星标关注 = 进入 LLM 逐标的重点研判
                </span>
                <div class="ice-market-symbols__actions">
                  <Button
                    onClick={() => {
                      showAdd.value = true
                    }}
                  >
                    + 添加标的
                  </Button>
                  <Button type="primary" disabled={!dirty.value} loading={saving.value} onClick={() => void handleSave()}>
                    保存配置
                  </Button>
                </div>
              </div>
              <Table
                dataSource={currentDirection.value?.symbols ?? []}
                rowKey="code"
                loading={loading.value}
                pagination={false}
                columns={[
                  {
                    dataIndex: 'watched',
                    title: '关注',
                    width: 80,
                    customRender: ({ record }: { record: MarketSymbol }) => (
                      <Switch
                        checked={record.watched}
                        size="small"
                        onChange={() => toggleWatched(record)}
                      />
                    )
                  },
                  { dataIndex: 'code', title: '代码', width: 140 },
                  {
                    dataIndex: 'name',
                    title: '名称',
                    minWidth: 160,
                    customRender: ({ record }: { record: MarketSymbol }) => record.name || '-'
                  },
                  {
                    dataIndex: 'type',
                    title: '类型',
                    width: 90,
                    customRender: ({ record }: { record: MarketSymbol }) => (
                      <Tag color={TYPE_TAG_COLOR[record.type ?? ''] ?? 'default'}>{record.type || '-'}</Tag>
                    )
                  },
                  {
                    dataIndex: 'benchmark',
                    title: '基准',
                    width: 90,
                    customRender: ({ record }: { record: MarketSymbol }) =>
                      record.code === currentDirection.value?.benchmark ? (
                        <Tag class="ice-market-symbols__benchmark-tag">基准</Tag>
                      ) : (
                        '-'
                      )
                  },
                  {
                    dataIndex: 'actions',
                    title: '操作',
                    width: 90,
                    customRender: ({ record }: { record: MarketSymbol }) => (
                      <Button type="text" danger onClick={() => removeSymbol(record)}>
                        删除
                      </Button>
                    )
                  }
                ]}
              />
            </TabPane>
            )
          })}
        </Tabs>

        {showAdd.value && (
          <SymbolAddModal
            onConfirm={(symbols: MarketSymbol[]) => {
              addSymbols(symbols)
              showAdd.value = false
            }}
            onClose={() => {
              showAdd.value = false
            }}
          />
        )}
      </div>
    )
  }
})
