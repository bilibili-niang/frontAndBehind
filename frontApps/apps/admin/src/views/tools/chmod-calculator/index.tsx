import { defineComponent, computed, ref } from 'vue'
import { Button, Checkbox, Input } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'

export const routeMeta: RouteMeta = {
  title: '文件权限计算器',
  description: '勾选 rwx 权限，生成 chmod 数字（如 755）与命令行。',
  keywords: ['chmod', '权限', 'linux', 'rwx', '777'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

type Bit = 'read' | 'write' | 'exec'

const WHO: { key: 'owner' | 'group' | 'other'; label: string }[] = [
  { key: 'owner', label: '所有者 (owner)' },
  { key: 'group', label: '组 (group)' },
  { key: 'other', label: '其他 (other)' }
]

const BITS: { key: Bit; value: number; letter: string }[] = [
  { key: 'read', value: 4, letter: 'r' },
  { key: 'write', value: 2, letter: 'w' },
  { key: 'exec', value: 1, letter: 'x' }
]

/** 3×3 rwx 勾选 → chmod 八进制 + 命令 + 符号模式（W2） */
export default defineComponent({
  name: 'ToolsChmodCalculator',
  setup() {
    const perms = ref<Record<'owner' | 'group' | 'other', Record<Bit, boolean>>>({
      owner: { read: true, write: true, exec: false },
      group: { read: true, write: false, exec: false },
      other: { read: true, write: false, exec: false }
    })
    const path = ref('/path/to/file')

    const octal = computed(() =>
      WHO.map(({ key }) =>
        BITS.reduce((sum, bit) => (perms.value[key][bit.key] ? sum + bit.value : sum), 0)
      ).join('')
    )

    const symbolic = computed(() =>
      WHO.map(({ key }) =>
        BITS.map((bit) => (perms.value[key][bit.key] ? bit.letter : '-')).join('')
      ).join('')
    )

    const command = computed(() => `chmod ${octal.value} ${path.value.trim() || '<path>'}`)

    const toggle = (who: 'owner' | 'group' | 'other', bit: Bit, checked: boolean) => {
      perms.value = { ...perms.value, [who]: { ...perms.value[who], [bit]: checked } }
    }

    return () => (
      <ToolPageShell title="文件权限计算器" description="勾选各身份的 rwx 权限，实时生成 chmod 数字与命令。">
        <div class="tool-plain__panel">
          <div class="chmod-pane__grid">
            {WHO.map((who) => (
              <div key={who.key} class="chmod-pane__who">
                <span class="tool-plain__label">{who.label}</span>
                <div class="tool-plain__controls">
                  {BITS.map((bit) => (
                    <Checkbox
                      key={bit.key}
                      checked={perms.value[who.key][bit.key]}
                      onChange={(e: { target: { checked: boolean } }) => toggle(who.key, bit.key, e.target.checked)}
                    >
                      {bit.letter}（{bit.value}）
                    </Checkbox>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div class="tool-plain__divider" />
          <div class="unit-pane__grid">
            <button class="unit-pane__row" onClick={() => copyTextWithToast(octal.value, '已复制权限数字')}>
              <span class="unit-pane__row-name">权限数字</span>
              <span class="unit-pane__row-value">{octal.value}</span>
            </button>
            <button class="unit-pane__row" onClick={() => copyTextWithToast(symbolic.value, '已复制符号模式')}>
              <span class="unit-pane__row-name">符号模式</span>
              <span class="unit-pane__row-value">{symbolic.value}</span>
            </button>
          </div>
          <div class="tool-plain__divider" />
          <span class="tool-plain__label">目标路径</span>
          <Input
            value={path.value}
            placeholder="/path/to/file"
            onChange={(e: { target: { value: string } }) => (path.value = e.target.value)}
          />
          <div class="tool-plain__divider" />
          <div class="tool-plain__result">
            <span class="tool-plain__label">命令</span>
            <div class="tool-plain__result-row">
              <Input value={command.value} readonly onChange={() => {}} />
              <Button type="primary" onClick={() => copyTextWithToast(command.value, '已复制命令')}>
                复制命令
              </Button>
            </div>
          </div>
        </div>
      </ToolPageShell>
    )
  }
})
