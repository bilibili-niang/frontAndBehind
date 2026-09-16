import { defineComponent, computed, onMounted, ref } from 'vue'
import { Button, Input, InputNumber, Select, Tag } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'

export const routeMeta: RouteMeta = {
  title: '汇率转换器',
  description: '常用货币实时换算（站内后端代理 ECB 日更牌价，需联网）。',
  keywords: ['汇率', '货币', '美元', '换算', 'exchange'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

interface RatesPayload {
  base: string
  date: string
  rates: Record<string, number>
  fetchedAt: string
}

const COMMON_CURRENCIES = [
  'CNY', 'USD', 'EUR', 'JPY', 'GBP', 'HKD', 'KRW', 'SGD', 'AUD', 'CHF', 'THB', 'CAD', 'NZD', 'SEK', 'NOK', 'DKK'
]

const CURRENCY_NAMES: Record<string, string> = {
  CNY: '人民币', USD: '美元', EUR: '欧元', JPY: '日元', GBP: '英镑', HKD: '港币', KRW: '韩元',
  SGD: '新加坡元', AUD: '澳元', CHF: '瑞士法郎', THB: '泰铢', CAD: '加元', NZD: '新西兰元',
  SEK: '瑞典克朗', NOK: '挪威克朗', DKK: '丹麦克朗'
}

/**
 * 汇率转换器（W5 C 类）：消费站内后端代理接口（/tool/exchange-rates），
 * 禁前端直连外网（AGENTS.md §17.14）；后端内存缓存 1h。
 */
export default defineComponent({
  name: 'ToolsCurrencyConverter',
  setup() {
    const amount = ref(100)
    const from = ref('CNY')
    const to = ref('USD')
    const payload = ref<RatesPayload | null>(null)
    const loading = ref(false)
    const error = ref('')

    const fetchRates = async () => {
      loading.value = true
      error.value = ''
      try {
        const res = await fetch(`/api/tool/exchange-rates?base=${from.value}`)
        const json = (await res.json()) as { success: boolean; msg: string; data: RatesPayload }
        if (!json.success || !json.data) throw new Error(json.msg || '获取汇率失败')
        payload.value = json.data
      } catch (e) {
        error.value = (e as Error).message
      } finally {
        loading.value = false
      }
    }

    onMounted(fetchRates)

    const rate = computed(() => {
      if (!payload.value) return null
      if (to.value === payload.value.base) return 1
      return payload.value.rates[to.value] ?? null
    })

    const converted = computed(() => {
      if (!rate.value) return null
      return Number((amount.value * rate.value).toFixed(2))
    })

    const currencyOptions = (exclude: string) =>
      COMMON_CURRENCIES.filter((c) => c !== exclude).map((c) => ({
        label: `${c} ${CURRENCY_NAMES[c] ?? ''}`.trim(),
        value: c
      }))

    return () => (
      <ToolPageShell title="汇率转换器" description="站内后端代理 ECB 日更牌价（需联网），输入金额实时换算。">
        <div class="tool-plain__panel">
          <p class="tool-plain__label">⚠️ 此工具需联网获取数据（经站内服务器代理，浏览器不直连外部）。</p>
          <div class="tool-plain__controls">
            <div class="tool-plain__field">
              <span class="tool-plain__label">金额</span>
              <InputNumber
                value={amount.value}
                min={0}
                onChange={(v: number | string | null) => (amount.value = Math.max(0, Number(v) || 0))}
              />
            </div>
            <div class="tool-plain__field">
              <span class="tool-plain__label">从</span>
              <Select value={from.value} options={currencyOptions(to.value)} class="unit-pane__select"
                onChange={(v: string) => {
                  from.value = v
                  void fetchRates()
                }} />
            </div>
            <Button onClick={() => {
              const f = from.value
              from.value = to.value
              to.value = f
              void fetchRates()
            }}>⇄</Button>
            <div class="tool-plain__field">
              <span class="tool-plain__label">到</span>
              <Select value={to.value} options={currencyOptions(from.value)} class="unit-pane__select"
                onChange={(v: string) => (to.value = v)} />
            </div>
          </div>
          <div class="tool-plain__divider" />
          {error.value ? (
            <div class="transform-pane__error" role="alert">{error.value}</div>
          ) : loading.value ? (
            <p class="tool-plain__label">获取牌价中…</p>
          ) : converted.value !== null && rate.value ? (
            <>
              <span class="tool-plain__label">结果</span>
              <div class="tool-plain__result-row">
                <span class="tool-plain__big-number">{converted.value.toLocaleString('zh-CN')}</span>
                <span class="unit-pane__unit">{to.value}</span>
                <Button onClick={() => copyTextWithToast(`${amount.value} ${from.value} = ${converted.value} ${to.value}`, '已复制换算结果')}>
                  复制
                </Button>
              </div>
              <div class="tool-plain__divider" />
              <div class="tool-plain__controls">
                <Tag color="blue">1 {from.value} = {rate.value} {to.value}</Tag>
                {payload.value ? <Tag>牌价日 {payload.value.date}</Tag> : null}
              </div>
            </>
          ) : (
            <p class="tool-plain__label">暂无 {to.value} 牌价</p>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
