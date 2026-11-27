/**
 * 标的池管理页（市场情报自动化 Workflow，需求 §6 / 附录 C.8）
 *
 * 方向 Tab × 标的表格：星标关注 toggle / 代码 / 名称 / 类型 / 基准标记 / 删除；
 * 添加走 fundsuggest 联想（components/SymbolAddModal，防抖 300ms）+ 手输兜底。
 * 数据源 = 订阅配置 directions[].symbols（cron_config KV，整对象覆盖保存）。
 */
import { computed, defineComponent, onMounted, ref } from 'vue'
import { useI18n } from "vue-i18n";
import { Button, Switch, Table, Tabs, TabPane, Tag, message } from '@pkg/ui'
import { useModal, useTableAction } from '@pkg/core'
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
  order: 0,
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
    const { t } = useI18n();
    const activeKey = ref<string>(MARKET_DIRECTIONS[0].key)
    const subscription = ref<MarketSubscription | null>(null)
    const loading = ref(false)
    const saving = ref(false)
    const dirty = ref(false)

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
          successMsg: '已移出标的池，保存后生效',
          customContent: (r: { name: string; id: string }) => (
            <>{t("market.detail.events.symbols.removeConfirm", { name: r.name || r.id })}</>
          )
        },
        async () => {
          const dir = currentDirection.value
          if (!dir) return { success: false }
          dir.symbols = dir.symbols.filter(s => s.code !== symbol.code)
          markDirty()
          // commonDelete 对 undefined/null 返回值直接早退，必须返回 envelope 形态
          // （非 ResponseChain 按 res.success 判定）才能触发 successMsg 成功提示
          return { success: true }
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

    // 添加标的弹层：useModal 命令式承载（分级②三环节，禁止 showXxx ref + v-if 新模式）
    const openAddModal = () => {
      let modal: { close?: () => void } | null = null
      modal = useModal({
        title: '新增标的',
        width: 520,
        content: () => (
          <SymbolAddModal
            onConfirm={(symbols: MarketSymbol[]) => addSymbols(symbols)}
            onClose={() => modal?.close?.()}
          />
        )
      })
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
            // 计数取各自方向（2026-11-16 审查修复 #5：原用 currentDirection——
            // 所有 Tab 都显示当前激活方向的数量，切页后互相串）
            const dirSymbols = subscription.value?.directions.find(x => x.key === d.key)?.symbols ?? []
            return (
              <TabPane key={d.key} tab={`${dirMeta?.label ?? d.label ?? d.key}（${dirSymbols.length}）`}>
              <div class="ice-market-symbols__bar">
                <span class="ice-market-symbols__hint">
                  {t("market.detail.events.symbols.benchmarkHint", { name: dirMeta?.benchmarkName ?? '-', code: dirMeta?.benchmark ?? '-' })}
                </span>
                <div class="ice-market-symbols__actions">
                  <Button onClick={openAddModal}>{t("market.detail.events.symbols.addSymbol")}</Button>
                  <Button type="primary" disabled={!dirty.value} loading={saving.value} onClick={() => void handleSave()}>
                    {t("market.detail.events.symbols.saveCfg")}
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
                        <Tag class="ice-market-symbols__benchmark-tag">{t("market.detail.events.symbols.benchmarkTag")}</Tag>
                      ) : (
                        '-'
                      )
                  },
                  {
                    dataIndex: 'actions',
                    title: '操作',
                    width: 90,
                    customRender: ({ record }: { record: MarketSymbol }) =>
                      useTableAction({
                        // TableAction 消费 title/type 契约（label/danger:true 会静默失效）
                        list: [{ title: '删除', type: 'danger', onClick: () => removeSymbol(record) }]
                      })
                  }
                ]}
              />
            </TabPane>
            )
          })}
        </Tabs>
      </div>
    )
  }
})
