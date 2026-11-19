/**
 * 订阅设置页（需求 §6 / 附录 C.9 #4）
 *
 * 订阅配置表单：maxAmount（档位提示）/ 邮件接收人 / 默认源开关 / 主源 / 方向级 enabled；
 * 标的池增删在「标的池」页；PUT subscription 整对象覆盖保存。
 */
import { defineComponent, onMounted, reactive, ref } from 'vue'
import { Button, InputNumber, Select, Switch, Tag, message } from '@pkg/ui'
import { fetchLlmUsageToday, getSubscription, putSubscription, type LlmUsageToday, type MarketSubscription } from '@/api/market'
import { AMOUNT_LADDER, MAX_AMOUNT, SOURCE_NAME_META } from '@/constants/market'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '订阅设置',
  order: 60,
  requiresAuth: true,
  role: 'admin'
}

export default defineComponent({
  name: 'MarketSettings',
  setup() {
    const loading = ref(false)
    const saving = ref(false)
    const llmUsage = ref<LlmUsageToday | null>(null)
    const form = reactive<MarketSubscription>({
      maxAmount: MAX_AMOUNT,
      mail: { to: [] },
      sources: [],
      primarySource: 'eastmoney',
      directions: []
    })

    const load = async () => {
      loading.value = true
      try {
        const res = await getSubscription()
        const data = res?.getData()
        if (data) {
          Object.assign(form, data)
        } else {
          message.error('订阅配置读取失败')
        }
      } finally {
        loading.value = false
      }
    }
    onMounted(() => void load())
    // T2-12：今日 LLM 用量（估算值，cron_config llm_usage:{date} 单一数据源）
    onMounted(() => {
      void fetchLlmUsageToday().then(r => {
        llmUsage.value = r?.getData() ?? null
      })
    })

    const toggleSource = (key: string, on: boolean) => {
      const set = new Set(form.sources)
      if (on) set.add(key)
      else set.delete(key)
      form.sources = Array.from(set)
      if (!set.has(form.primarySource)) {
        form.primarySource = Array.from(set)[0] ?? 'eastmoney'
      }
    }

    const handleSave = async () => {
      saving.value = true
      try {
        const res = await putSubscription({ ...form })
        if (res?.isSuccess()) {
          message.success('订阅配置已保存')
        }
      } finally {
        saving.value = false
      }
    }

    return () => (
      <div class="ice-market-settings">
        {llmUsage.value && (
          <div class="ice-market-settings__section ice-market-settings__usage">
            <div class="ice-market-settings__title">LLM 用量（今日 {llmUsage.value.date} · 估算值）</div>
            <div class="ice-market-settings__usage-row">
              <span>调用 <b>{llmUsage.value.calls}</b> 次</span>
              <span>tokens <b>{llmUsage.value.totalTokens.toLocaleString('zh-CN')}</b></span>
              <span>估算费用 <b>≈{llmUsage.value.costEstimate} 元</b></span>
              {Object.entries(llmUsage.value.byProvider).map(([k, v]) => (
                <span key={k}>{k}: {v.calls} 次 / {v.totalTokens.toLocaleString('zh-CN')} tk</span>
              ))}
            </div>
          </div>
        )}
        <div class="ice-market-settings__section">
          <div class="ice-market-settings__title">金额与推送</div>
          <div class="ice-market-settings__row">
            <span class="ice-market-settings__label">单笔金额上限</span>
            <InputNumber
              min={0}
              max={MAX_AMOUNT}
              step={500}
              value={form.maxAmount}
              onUpdate:value={(v: number) => (form.maxAmount = v)}
            />
            <span class="ice-market-settings__hint">
              档位：{AMOUNT_LADDER.join(' / ')}（超上限收敛到 {MAX_AMOUNT}，其余吸附最近档位）
            </span>
          </div>
          <div class="ice-market-settings__row">
            <span class="ice-market-settings__label">邮件接收人</span>
            <Select
              class="ice-market-settings__mail"
              mode="tags"
              tokenSeparators={[',', ';']}
              value={form.mail.to}
              placeholder="输入邮箱后回车（可多个）"
              onUpdate:value={(v: string[]) => (form.mail.to = v)}
              options={form.mail.to.map(v => ({ value: v, label: v }))}
            />
          </div>
        </div>

        <div class="ice-market-settings__section">
          <div class="ice-market-settings__title">数据源开关</div>
          <div class="ice-market-settings__sources">
            {Object.keys(SOURCE_NAME_META).map(k => (
              <div class="ice-market-settings__source" key={k}>
                <Switch size="small" checked={form.sources.includes(k)} onChange={(checked: any) => toggleSource(k, !!checked)} />
                <span class="ice-market-settings__source-name">{SOURCE_NAME_META[k]}</span>
                {form.primarySource === k && <Tag color="red">主源</Tag>}
              </div>
            ))}
          </div>
          <div class="ice-market-settings__row">
            <span class="ice-market-settings__label">主源</span>
            <Select
              class="ice-market-settings__primary"
              value={form.primarySource}
              onUpdate:value={(v: string) => (form.primarySource = v)}
              options={form.sources.map(k => ({ value: k, label: SOURCE_NAME_META[k] ?? k }))}
            />
          </div>
        </div>

        <div class="ice-market-settings__section">
          <div class="ice-market-settings__title">方向开关（标的池在「标的池」页维护）</div>
          {form.directions.map(d => (
            <div class="ice-market-settings__row" key={d.key}>
              <Switch size="small" checked={d.enabled} onChange={(checked: any) => { d.enabled = !!checked }} />
              <span class="ice-market-settings__source-name">{d.label ?? d.key}</span>
              <span class="ice-market-settings__hint">
                标的 {d.symbols.length} 个（关注 {d.symbols.filter(s => s.watched).length}）｜行情源 {d.quoteSources.length}｜新闻源 {(d.newsSources ?? []).length}
              </span>
            </div>
          ))}
        </div>

        <div class="ice-market-settings__footer">
          <Button type="primary" loading={saving.value} onClick={() => void handleSave()}>
            保存配置
          </Button>
        </div>
      </div>
    )
  }
})
