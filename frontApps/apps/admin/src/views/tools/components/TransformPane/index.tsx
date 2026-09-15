import { defineComponent, computed, ref, type PropType } from 'vue'
import { Button, Input, Empty } from '@pkg/ui'
import { copyTextWithToast } from '../../utils/clipboard'

/**
 * 文本转换双栏面板（W2 json/yaml/xml 系工具共用，2+ 工具消费）：
 * 左输入右输出、输入即算、错误内联展示（FR-D7）、一键复制。
 */
export default defineComponent({
  name: 'ToolsTransformPane',
  props: {
    /** 输入占位文案 */
    placeholder: { type: String, default: '在此粘贴内容…' },
    /** 纯转换函数；抛错则输出区显示错误（FR-D7） */
    transform: {
      type: Function as PropType<(input: string) => string>,
      required: true
    },
    /** 结果为空时输出区占位 */
    emptyHint: { type: String, default: '转换结果将显示在这里' }
  },
  setup(props) {
    const input = ref('')

    const output = computed(() => {
      const raw = input.value
      if (!raw.trim()) return { ok: true as const, text: '' }
      try {
        return { ok: true as const, text: props.transform(raw) }
      } catch (e) {
        return { ok: false as const, text: (e as Error)?.message || String(e) }
      }
    })

    return () => (
      <div class="tool-plain__panel">
        <div class="transform-pane">
          <div class="transform-pane__col">
            <span class="tool-plain__label">输入</span>
            <Input type="textarea"
              value={input.value}
              placeholder={props.placeholder}
              autoSize={{ minRows: 10, maxRows: 22 }}
              onChange={(e: { target: { value: string } }) => (input.value = e.target.value)}
            />
          </div>
          <div class="transform-pane__col">
            <span class="tool-plain__label">输出</span>
            {output.value.ok ? (
              output.value.text ? (
                <Input type="textarea" value={output.value.text} readonly autoSize={{ minRows: 10, maxRows: 22 }} />
              ) : (
                <div class="transform-pane__placeholder">
                  <Empty description={props.emptyHint} />
                </div>
              )
            ) : (
              <div class="transform-pane__error" role="alert">
                解析失败：{output.value.text}
              </div>
            )}
          </div>
        </div>
        <div class="transform-pane__actions">
          <Button
            type="primary"
            disabled={!output.value.ok || !output.value.text}
            onClick={() => copyTextWithToast(output.value.ok ? output.value.text : '', '已复制结果')}
          >
            复制结果
          </Button>
        </div>
      </div>
    )
  }
})
