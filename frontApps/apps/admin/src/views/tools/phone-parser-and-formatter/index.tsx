import { defineComponent, computed, ref } from 'vue'
import { Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import '@/components/ToolPageShell/toolPlain.scss'
import { parsePhone } from '../utils/lookupTables'

export const routeMeta: RouteMeta = {
  title: '电话号码解析',
  description: '电话号码格式解析：国家区号、E.164 格式、国内格式与运营商参考。',
  keywords: ['电话', '号码', 'e164', '区号', '解析'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** 电话解析（W5）：简化版（常见国家 + 中国运营商号段参考），内核见 utils/lookupTables.ts */
export default defineComponent({
  name: 'ToolsPhoneParserAndFormatter',
  setup() {
    const input = ref('+86 138 1234 5678')

    const result = computed(() => {
      if (!input.value.trim()) return null
      return parsePhone(input.value)
    })

    return () => (
      <ToolPageShell title="电话号码解析" description="解析国家、格式化为 E.164 与国内格式（本地解析）。">
        <div class="tool-plain__panel">
          <Input
            value={input.value}
            placeholder="如 +8613812345678 / 13812345678 / +852 1234 5678"
            onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          {!result.value ? (
            <p class="tool-plain__label">输入后自动解析</p>
          ) : (
            <>
              <div class="unit-pane__grid">
                {[
                  { label: 'E.164', value: result.value.e164 },
                  { label: '国家/地区', value: `${result.value.countryName}（${result.value.countryCallingCode}）` },
                  { label: '国内号码', value: result.value.nationalNumber },
                  { label: '国内格式', value: result.value.formattedNational },
                  { label: '运营商', value: result.value.carrier || '—' }
                ].map((row) => (
                  <div key={row.label} class="unit-pane__row-static unit-pane__row--wide">
                    <span class="unit-pane__row-name">{row.label}</span>
                    <span class="unit-pane__row-value">{row.value}</span>
                  </div>
                ))}
              </div>
              {result.value.issues.length ? (
                <>
                  <div class="tool-plain__divider" />
                  <ul class="pwd-pane__issues">
                    {result.value.issues.map((issue) => (
                      <li key={issue}>{issue}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              <p class="tool-plain__label">
                说明：简化解析（常见国家区号 + 中国号段运营商参考），非 libphonenumber 全量库；携号转网后运营商仅供参考。
              </p>
            </>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
