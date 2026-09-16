import { defineComponent, computed, ref } from 'vue'
import { Input, Tag } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../components/ToolPageShell/index'
import '../tool-plain.scss'
import { copyTextWithToast } from '../utils/clipboard'
import { EMOJI_GROUPS, emojiCodePoints, type EmojiEntry } from '../utils/emojiDict'

export const routeMeta: RouteMeta = {
  title: '表情符号选择器',
  description: 'Emoji 搜索与分类浏览，点击复制，展示名称与码点。',
  keywords: ['emoji', '表情', '符号', '复制'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** Emoji 选择器（W3）：搜索过滤 + 分类网格 + 码点/代理对展示，字典见 utils/emojiDict.ts */
export default defineComponent({
  name: 'ToolsEmojiPicker',
  setup() {
    const query = ref('')
    const activeGroup = ref('全部')
    const selected = ref<EmojiEntry | null>(null)

    const groups = computed(() => ['全部', ...EMOJI_GROUPS.map((g) => g.group)])

    const filtered = computed(() => {
      const q = query.value.trim().toLowerCase()
      return EMOJI_GROUPS.filter((g) => activeGroup.value === '全部' || g.group === activeGroup.value)
        .map((g) => ({
          group: g.group,
          items: g.items.filter(
            (item) => !q || item.name.includes(q) || item.keywords.toLowerCase().includes(q) || item.emoji === q
          )
        }))
        .filter((g) => g.items.length > 0)
    })

    const detail = computed(() => (selected.value ? emojiCodePoints(selected.value.emoji) : null))

    return () => (
      <ToolPageShell title="表情符号选择器" description="点击 Emoji 复制并查看名称、码点与代理对。">
        <div class="tool-plain__panel">
          <div class="tool-plain__controls">
            <Input
              value={query.value}
              placeholder="搜索名称或关键词，如 猫 / fire…"
              onChange={(e: { target: { value: string } }) => (query.value = e.target.value)}
            />
          </div>
          <div class="tool-plain__divider" />
          <div class="tool-plain__controls">
            {groups.value.map((group) => (
              <Tag
                key={group}
                color={activeGroup.value === group ? 'blue' : undefined}
                class="emoji-pane__tag"
                onClick={() => (activeGroup.value = group)}
              >
                {group}
              </Tag>
            ))}
          </div>
          <div class="tool-plain__divider" />
          {selected.value && detail.value ? (
            <div class="emoji-pane__detail">
              <button class="emoji-pane__big" onClick={() => copyTextWithToast(selected.value?.emoji ?? '', '已复制 Emoji')}>
                {selected.value.emoji}
              </button>
              <div class="unit-pane__grid">
                <div class="unit-pane__row-static">
                  <span class="unit-pane__row-name">名称</span>
                  <span class="unit-pane__row-value">{selected.value.name}</span>
                </div>
                <button
                  class="unit-pane__row"
                  onClick={() => copyTextWithToast(detail.value?.codePoints ?? '', '已复制码点')}
                >
                  <span class="unit-pane__row-name">码点</span>
                  <span class="unit-pane__row-value">{detail.value.codePoints}</span>
                </button>
                <button
                  class="unit-pane__row"
                  onClick={() => copyTextWithToast(detail.value?.surrogate ?? '', '已复制代理对转义')}
                >
                  <span class="unit-pane__row-name">UTF-16 代理对</span>
                  <span class="unit-pane__row-value">{detail.value.surrogate}</span>
                </button>
              </div>
            </div>
          ) : null}
          <div class="tool-plain__divider" />
          {filtered.value.length ? (
            filtered.value.map((group) => (
              <div key={group.group} class="emoji-pane__group">
                <span class="tool-plain__label">{group.group}</span>
                <div class="emoji-pane__grid">
                  {group.items.map((item) => (
                    <button
                      key={item.emoji + item.name}
                      class={`emoji-pane__item ${selected.value?.emoji === item.emoji ? 'emoji-pane__item--active' : ''}`}
                      title={item.name}
                      onClick={() => {
                        selected.value = item
                        copyTextWithToast(item.emoji, `已复制 ${item.emoji}`)
                      }}
                    >
                      {item.emoji}
                    </button>
                  ))}
                </div>
              </div>
            ))
          ) : (
            <p class="tool-plain__label">没有匹配的 Emoji</p>
          )}
        </div>
      </ToolPageShell>
    )
  }
})
