import { defineComponent, ref, onBeforeUnmount } from 'vue'
import { useResumeStore } from '@pkg/resume'
import { Icon } from '@pkg/ui'
import { MarkdownRender } from '@pkg/markdown'
import type { MarkdownConfig } from '@pkg/resume'

const renderText = (txt?: string) => {
  const t = String(txt || '').trim()
  if (!t) return null
  const lines = t.split(/\r?\n/).filter(Boolean)
  return <div class="text">{lines.map((l) => <div>{l}</div>)}</div>
}

// 合并 Markdown 配置：章节级别配置优先于全局配置
const mergeMarkdownConfig = (globalConfig: MarkdownConfig, itemStyle?: Partial<MarkdownConfig>): MarkdownConfig => {
  if (!itemStyle) return globalConfig

  return {
    ...globalConfig,
    ...itemStyle,
    padding: {
      ...globalConfig.padding,
      ...itemStyle.padding
    },
    heading: {
      h1: { ...globalConfig.heading.h1, ...itemStyle.heading?.h1 },
      h2: { ...globalConfig.heading.h2, ...itemStyle.heading?.h2 },
      h3: { ...globalConfig.heading.h3, ...itemStyle.heading?.h3 },
      h4: { ...globalConfig.heading.h4, ...itemStyle.heading?.h4 }
    },
    list: {
      ...globalConfig.list,
      ...itemStyle.list
    },
    code: {
      ...globalConfig.code,
      ...itemStyle.code
    },
    blockquote: {
      ...globalConfig.blockquote,
      ...itemStyle.blockquote
    },
    link: {
      ...globalConfig.link,
      ...itemStyle.link
    },
    hr: {
      ...globalConfig.hr,
      ...itemStyle.hr
    }
  }
}

const BasicInfo = (p: any, markdownConfig: any) => {
  const hasAny = !!(p?.name || p?.phone || p?.email || p?.location || p?.summary || p?.avatar)
  if (!hasAny) return null
  const isMarkdown = p.summaryRenderMode === 'markdown';
  return (
    <div class="widget widget-basic-info" style={{display:'grid',gridTemplateColumns:'100px 1fr',gap:'12px',alignItems:'center'}}>
      <div class="avatar">{p.avatar && <img src={p.avatar} style={{width:'90px',height:'90px',objectFit:'cover'}}/>}</div>
      <div>
        {p.name && <div class="title">{p.name}</div>}
        <div class="meta">{[p.phone, p.email, p.location].filter(Boolean).join(' / ')}</div>
        {isMarkdown && markdownConfig ? (
          <MarkdownRender content={p.summary || ''} config={markdownConfig} />
        ) : (
          renderText(p.summary)
        )}
      </div>
    </div>
  )
}
const Summary = (p: any, markdownConfig: any) => {
  const isMarkdown = p.renderMode === 'markdown';
  return (
    <div class="widget widget-summary">
      <div class="section-title">个人总结</div>
      {isMarkdown && markdownConfig ? (
        <MarkdownRender content={p.text || ''} config={markdownConfig} />
      ) : (
        renderText(p.text)
      )}
    </div>
  )
}
const PlainSection = (label: string, p: any, markdownConfig: any) => {
  const isMarkdown = p.renderMode === 'markdown';
  return (
    <div class="widget widget-section">
      <div class="section-title">{label}</div>
      {isMarkdown && markdownConfig ? (
        <MarkdownRender content={p.text || ''} config={markdownConfig} />
      ) : (
        renderText(p.text)
      )}
    </div>
  )
}

const labelMap: Record<string, string> = {
  'basic-info': '基本信息',
  summary: '个人总结',
  education: '教育经历',
  work: '工作经历',
  project: '项目经历',
  skills: '专业技能',
  award: '获奖',
  awards: '获奖'
}

// 模块组长按拖拽排序：长按 260ms 激活（与左栏 ExpandList 子项排序同款交互）
const LONG_PRESS_MS = 260

export default defineComponent({
  setup() {
    const store = useResumeStore()
    const onSelect = (id: string, type: string) => store.setActiveModule(id, type)

    // ---- 模块组长按拖拽排序（写回 layout.order） ----
    const pageRef = ref<HTMLElement | null>(null)
    const dragIndex = ref(-1)
    const overIndex = ref(-1)
    const dragDy = ref(0)
    let pressTimer: ReturnType<typeof setTimeout> | null = null
    let dragActive = false
    let suppressClick = false
    let startClientY = 0
    let baseTops: number[] = []
    let groupHeights: number[] = []

    const groupEls = (): HTMLElement[] =>
      pageRef.value ? (Array.from(pageRef.value.querySelectorAll('.module-group')) as HTMLElement[]) : []

    const endDrag = (fire: boolean) => {
      const from = dragIndex.value
      const to = overIndex.value
      const groups = groupEls()
      dragActive = false
      dragIndex.value = -1
      overIndex.value = -1
      dragDy.value = 0
      document.body.style.userSelect = ''
      if (pressTimer) {
        clearTimeout(pressTimer)
        pressTimer = null
      }
      if (fire) {
        // 吞掉松手后的首次 click，防止误选中/误取消选中
        suppressClick = true
        setTimeout(() => { suppressClick = false }, 0)
      }
      if (!fire || from < 0 || to < 0 || from === to || from >= groups.length) return

      const moved = groups[from]?.dataset.key
      if (!moved) return
      // 期望 DOM 顺序：取出被拖键再插回目标槽位；按新顺序重建 order
      // （order 中存在但 DOM 高度为空的键也会渲染占位组，不会丢失）
      const seq = groups.map(el => el.dataset.key as string)
      seq.splice(from, 1)
      seq.splice(to, 0, moved)
      const order = store.content.layout.order
      const next = seq.filter(k => order.includes(k) || k === moved)
      store.updateLayoutOrder(next)
    }

    const onPageClickCapture = (e: MouseEvent) => {
      if (!suppressClick) return
      e.stopPropagation()
      e.preventDefault()
      suppressClick = false
    }

    const onGroupPointerDown = (e: PointerEvent, index: number) => {
      if (e.button !== 0) return
      // 块操作按钮（删除/上下移）不触发模块拖拽
      if ((e.target as HTMLElement).closest('.ctrl-btn')) return
      const groups = groupEls()
      if (groups.length < 2) return
      const el = groups[index]
      if (!el) return

      startClientY = e.clientY
      pressTimer = setTimeout(() => {
        dragActive = true
        dragIndex.value = index
        overIndex.value = index
        document.body.style.userSelect = 'none'
        const pageRect = pageRef.value!.getBoundingClientRect()
        baseTops = groups.map(g => g.getBoundingClientRect().top - pageRect.top)
        groupHeights = groups.map(g => g.offsetHeight)
        try {
          el.setPointerCapture(e.pointerId)
        } catch { /* 部分环境无 capture，降级 window 监听已覆盖 */ }
      }, LONG_PRESS_MS)

      const onMove = (ev: PointerEvent) => {
        if (!dragActive) return
        ev.preventDefault()
        dragDy.value = ev.clientY - startClientY
        // 目标槽位：被拖组的视觉中心越过哪组的中点
        const center = baseTops[dragIndex.value] + groupHeights[dragIndex.value] / 2 + dragDy.value
        let target = dragIndex.value
        if (dragDy.value > 0) {
          for (let i = dragIndex.value + 1; i < baseTops.length; i++) {
            if (center > baseTops[i] + groupHeights[i] / 2) target = i
            else break
          }
        } else if (dragDy.value < 0) {
          for (let i = dragIndex.value - 1; i >= 0; i--) {
            if (center < baseTops[i] + groupHeights[i] / 2) target = i
            else break
          }
        }
        overIndex.value = target
        // 视口边缘自动滚动（baseTops 为内容坐标，滚动不失效）
        const stage = pageRef.value?.closest('.resume-center')
        if (stage) {
          const rect = stage.getBoundingClientRect()
          if (ev.clientY < rect.top + 80) stage.scrollTop -= 10
          else if (ev.clientY > rect.bottom - 80) stage.scrollTop += 10
        }
      }
      const onUp = () => {
        const wasDragging = dragActive
        if (pressTimer) {
          clearTimeout(pressTimer)
          pressTimer = null
        }
        if (wasDragging) endDrag(true)
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        window.removeEventListener('pointercancel', onUp)
      }
      window.addEventListener('pointermove', onMove, { passive: false })
      window.addEventListener('pointerup', onUp)
      window.addEventListener('pointercancel', onUp)
    }

    /** 非拖动组的让位偏移：被拖组跨过的区间整体平移一个组位 */
    const offsetFor = (index: number): number => {
      if (!dragActive || dragIndex.value < 0 || index === dragIndex.value) return 0
      const from = dragIndex.value
      const to = overIndex.value
      const height = groupHeights[dragIndex.value] || 0
      if (from < to && index > from && index <= to) return -height
      if (to < from && index >= to && index < from) return height
      return 0
    }

    const groupStyle = (index: number) => ({
      transform: `translateY(${dragIndex.value === index ? dragDy.value : offsetFor(index)}px)`
    })

    onBeforeUnmount(() => endDrag(false))

    // 创建 registry，在 setup 内部以便访问 store
    const registry: Record<string, (p: any, layout?: string, showTitle?: boolean) => any> = {
      'basic-info': (p: any) => BasicInfo(p, store.themeConfig.markdownConfig),
      summary: (p: any) => Summary(p, store.themeConfig.markdownConfig),
      education: (p, layout, showTitle = true) => {
        const isMarkdown = p.renderMode === 'markdown';
        const config = mergeMarkdownConfig(store.themeConfig.markdownConfig, p.markdownStyle);
        return (
          <div class={['widget', 'widget-education', layout === 'horizontal' && 'layout-horizontal']}>
            {showTitle && <div class="section-title">教育经历</div>}
            <div class="education-content">
              <div class="meta">{[p.school, p.major, p.degree].filter(Boolean).join(' | ')}</div>
              <div class="meta">{[p.startDate, p.endDate].filter(Boolean).join(' - ')}</div>
              {isMarkdown ? (
                <MarkdownRender
                  content={p.description || ''}
                  config={config}
                />
              ) : (
                renderText(p.description)
              )}
            </div>
          </div>
        )
      },
      work: (p, _layout, showTitle = true) => {
        const isMarkdown = p.renderMode === 'markdown';
        const config = mergeMarkdownConfig(store.themeConfig.markdownConfig, p.markdownStyle);
        return (
          <div class="widget widget-work">
            {showTitle && <div class="section-title">工作经历</div>}
            <div class="meta">{[p.company, p.position].filter(Boolean).join(' | ')}</div>
            <div class="meta">{[p.startDate, p.endDate].filter(Boolean).join(' - ')}</div>
            {isMarkdown ? (
              <MarkdownRender
                content={p.description || ''}
                config={config}
              />
            ) : (
              renderText(p.description)
            )}
          </div>
        )
      },
      project: (p, _layout, showTitle = true) => {
        const isMarkdown = p.renderMode === 'markdown';
        const config = mergeMarkdownConfig(store.themeConfig.markdownConfig, p.markdownStyle);
        return (
          <div class="widget widget-project">
            {showTitle && <div class="section-title">项目经历</div>}
            <div class="meta">{[p.name, p.role].filter(Boolean).join(' | ')}</div>
            <div class="meta">{[p.startDate, p.endDate].filter(Boolean).join(' - ')}</div>
            {isMarkdown ? (
              <MarkdownRender
                content={p.description || ''}
                config={config}
              />
            ) : (
              renderText(p.description)
            )}
          </div>
        )
      },
      skills: (p, _layout, showTitle = true) => {
        const isMarkdown = p.renderMode === 'markdown';
        const config = mergeMarkdownConfig(store.themeConfig.markdownConfig, p.markdownStyle);
        return (
          <div class="widget widget-skills">
            {showTitle && <div class="section-title">专业技能</div>}
            {isMarkdown ? (
              <MarkdownRender
                content={p.name || ''}
                config={config}
              />
            ) : (
              <div class="text">{p.name}</div>
            )}
          </div>
        )
      },
      award: (p, _layout, showTitle = true) => {
        const isMarkdown = p.renderMode === 'markdown';
        return (
          <div class="widget widget-award">
            {showTitle && <div class="section-title">获奖</div>}
            <div class="meta">{[p.name, p.level].filter(Boolean).join(' | ')}</div>
            <div class="meta">{[p.org, p.date].filter(Boolean).join(' / ')}</div>
            {isMarkdown ? (
              <MarkdownRender
                content={p.detail || ''}
                config={store.themeConfig.markdownConfig}
              />
            ) : (
              renderText(p.detail)
            )}
          </div>
        )
      },
      awards: (p, _layout, showTitle = true) => {
        const isMarkdown = p.renderMode === 'markdown';
        return (
          <div class="widget widget-award">
            {showTitle && <div class="section-title">获奖</div>}
            <div class="meta">{[p.name, p.level].filter(Boolean).join(' | ')}</div>
            <div class="meta">{[p.org, p.date].filter(Boolean).join(' / ')}</div>
            {isMarkdown ? (
              <MarkdownRender
                content={p.detail || ''}
                config={store.themeConfig.markdownConfig}
              />
            ) : (
              renderText(p.detail)
            )}
          </div>
        )
      }
    }

    const renderBlockControls = (listKey: string, item: any, data: any[]) => (
      <div class="a4-block-controls" onClick={(e) => e.stopPropagation()}>
        <div class="ctrl-btn delete" onClick={() => { store.removeListItem(listKey as any, item.id) }}><Icon name="delete" /></div>
        <div class="ctrl-btn" onClick={() => {
          // 键不在布局顺序时（兜底获奖组）先收编再移动
          if (!store.content.layout.order.includes(listKey)) {
            store.updateLayoutOrder([...store.content.layout.order, listKey])
          }
          if (Array.isArray(data) && data.length <= 1) {
            store.moveModule(listKey, 'up')
          } else {
            store.moveListItem(listKey as any, item.id, 'up')
          }
        }}><Icon name="arrow-up" /></div>
        <div class="ctrl-btn" onClick={() => {
          if (!store.content.layout.order.includes(listKey)) {
            store.updateLayoutOrder([...store.content.layout.order, listKey])
          }
          if (Array.isArray(data) && data.length <= 1) {
            store.moveModule(listKey, 'down')
          } else {
            store.moveListItem(listKey as any, item.id, 'down')
          }
        }}><Icon name="arrow-down" /></div>
      </div>
    )

    // 单个键的模块内容（可能为 null：空组仅渲染占位壳，保证 DOM 组与 layout.order 一一对应）
    const renderModuleByKey = (key: string) => {
      // 获取模块数据（兼容旧键名 'award' 映射到 'awards'）
      let data: any = store.content[key as keyof typeof store.content] as any
      if (key === 'award' && !Array.isArray(data)) {
        data = (store.content as any).awards
      }

      // 对象类型（Profile），渲染单个
      if (key === 'profile') {
        const node = registry['basic-info']?.(data)
        if (!node) return null
        return (
          <div
            class={['a4-block', store.activeModuleId === 'profile' && 'is-active']}
            style={{
              padding: `${store.themeConfig.blockPadding ?? 16}px`,
              marginBottom: `${store.themeConfig.blockGap ?? 12}px`
            }}
            onClick={(e) => { e.stopPropagation(); onSelect('profile', 'profile') }}
          >
            {node}
            {store.themeConfig.blockDividerEnabled !== false && (
              <div class="block-divider" style={{ height: `${store.themeConfig.blockDividerWidth ?? 1}px`, background: store.themeConfig.blockDividerColor ?? 'rgba(0,0,0,0.06)' }} />
            )}
          </div>
        )
      }

      // 数组类型（教育、经历、技能等），渲染整个列表
      if (Array.isArray(data)) {
        const typeMap: Record<string, string> = {
          educations: 'education',
          experiences: 'work',
          projects: 'project',
          awards: 'award',
          award: 'award',
          skills: 'skills',
          customModules: 'custom'
        }
        const itemType = typeMap[key] || key
        if (data.length === 0) return null

        return (
          <div>
            {data.map((item: any, index: number) => (
              <div
                key={item.id}
                class={['a4-block', store.activeModuleId === item.id && 'is-active']}
                style={{
                  padding: `${store.themeConfig.blockPadding ?? 16}px`,
                  marginBottom: `${store.themeConfig.blockGap ?? 12}px`
                }}
                onClick={(e) => { e.stopPropagation(); onSelect(item.id, itemType) }}
              >
                {registry[itemType]?.(item, itemType === 'education' ? store.themeConfig.educationLayout : undefined, index === 0) || null}
                {store.themeConfig.blockDividerEnabled !== false && index === data.length - 1 && (
                  <div class="block-divider" style={{ height: `${store.themeConfig.blockDividerWidth ?? 1}px`, background: store.themeConfig.blockDividerColor ?? 'rgba(0,0,0,0.06)' }} />
                )}
                {store.activeModuleId === item.id && renderBlockControls(key, item, data)}
              </div>
            ))}
          </div>
        )
      }

      return null
    }

    return () => {
      const order = store.content.layout.order
      const awardsData = (store.content as any).awards
      // awards 不在布局顺序但有数据时兜底渲染在末尾，可被拖拽收编进 order
      const showAwardsFallback = !order.includes('awards') && Array.isArray(awardsData) && awardsData.length > 0

      return (
        <div
          class="a4-page"
          ref={(el) => (pageRef.value = el as HTMLElement)}
          style={{ color: '#333', padding: `${store.themeConfig.pagePadding ?? 24}px` }}
          onClick={() => store.setActiveModule(null, null)}
          onClickCapture={onPageClickCapture}
        >
          {order.map((key: string, index: number) => (
            <div
              class={['module-group', dragIndex.value === index && 'is-dragging']}
              data-key={key}
              key={key}
              style={groupStyle(index)}
              onPointerdown={(e: PointerEvent) => onGroupPointerDown(e, index)}
            >
              {renderModuleByKey(key)}
            </div>
          ))}
          {showAwardsFallback && (
            <div
              class={['module-group', dragIndex.value === order.length && 'is-dragging']}
              data-key="awards"
              style={groupStyle(order.length)}
              onPointerdown={(e: PointerEvent) => onGroupPointerDown(e, order.length)}
            >
              {awardsData.map((item: any, index: number) => (
                  <div
                    key={item.id}
                    class={['a4-block', store.activeModuleId === item.id && 'is-active']}
                    style={{
                      padding: `${store.themeConfig.blockPadding ?? 16}px`,
                      marginBottom: `${store.themeConfig.blockGap ?? 12}px`
                    }}
                    onClick={(e) => { e.stopPropagation(); onSelect(item.id, 'award') }}
                  >
                    {registry['award']?.(item, undefined, index === 0) || null}
                    {store.themeConfig.blockDividerEnabled !== false && (
                      <div class="block-divider" style={{ height: `${store.themeConfig.blockDividerWidth ?? 1}px`, background: store.themeConfig.blockDividerColor ?? 'rgba(0,0,0,0.06)' }} />
                    )}
                    {store.activeModuleId === item.id && renderBlockControls('awards', item, awardsData)}
                  </div>
                ))}
            </div>
          )}
        </div>
      )
    }
  }
})
