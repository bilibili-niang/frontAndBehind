import { defineComponent, computed, ref } from 'vue'
import { Input, Tag } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import '@/components/ToolPageShell/toolPlain.scss'
import { validateIban } from '../utils/lookupTables'

export const routeMeta: RouteMeta = {
  title: '国际银行账号校验',
  description: 'IBAN 校验与解析：国家识别、长度规范、mod-97 校验位、格式化展示。',
  keywords: ['iban', '银行账号', '校验', '国际转账'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** IBAN 校验（W5），内核见 utils/lookupTables.ts（ISO 13616 mod-97） */
export default defineComponent({
  name: 'ToolsIbanValidatorAndParser',
  setup() {
    const input = ref('DE89 3704 0044 0532 0130 00')

    const result = computed(() => {
      if (!input.value.trim()) return null
      return validateIban(input.value)
    })

    return () => (
      <ToolPageShell title="国际银行账号校验" description="粘贴 IBAN，本地校验格式与校验位（不联网）。">
        <div class="tool-plain__panel">
          <Input
            value={input.value}
            placeholder="如 DE89 3704 0044 0532 0130 00"
            onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          {!result.value ? (
            <p class="tool-plain__label">输入后自动校验</p>
          ) : (
            <>
              <div class="tool-plain__controls">
                <Tag color={result.value.valid ? 'green' : 'red'}>
                  {result.value.valid ? '校验通过' : '校验未通过'}
                </Tag>
                {result.value.countryCode ? <Tag>{result.value.countryName}（{result.value.countryCode}）</Tag> : null}
                <Tag color={result.value.mod97Ok ? 'green' : undefined}>mod-97 {result.value.mod97Ok ? '通过' : '未过'}</Tag>
                <Tag color={result.value.lengthOk ? 'green' : undefined}>长度 {result.value.lengthOk ? '合规' : '不符'}</Tag>
              </div>
              <div class="tool-plain__divider" />
              <div class="unit-pane__grid">
                <div class="unit-pane__row-static unit-pane__row--wide">
                  <span class="unit-pane__row-name">格式化</span>
                  <span class="unit-pane__row-value">{result.value.formatted}</span>
                </div>
                <div class="unit-pane__row-static">
                  <span class="unit-pane__row-name">国家代码</span>
                  <span class="unit-pane__row-value">{result.value.countryCode}</span>
                </div>
                <div class="unit-pane__row-static">
                  <span class="unit-pane__row-name">校验位</span>
                  <span class="unit-pane__row-value">{result.value.checkDigits}</span>
                </div>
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
            </>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
