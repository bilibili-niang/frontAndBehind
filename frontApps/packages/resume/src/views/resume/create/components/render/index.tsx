import { defineComponent, ref, computed, watch, nextTick, onMounted, onBeforeUnmount, Teleport } from 'vue'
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

const labelMap: Record<string, string> = {
  'basic-info': '基本信息',
  profile: '基本信息',
  summary: '个人总结',
  educations: '教育经历',
  education: '教育经历',
  experiences: '工作经历',
  work: '工作经历',
  projects: '项目经历',
  project: '项目经历',
  skills: '专业技能',
  award: '获奖',
  awards: '获奖'
}

// A4 页面常量：794×1123 px（96dpi 下的 210×297mm）
const PAGE_W = 794
const PAGE_H = 1123
// 模块组长按拖拽排序：长按 260ms 激活（与左栏 ExpandList 子项排序同款交互）
const LONG_PRESS_MS = 260

/** 分页流中的单个块（列表条目或基本信息） */
type FlowBlock = {
  moduleKey: string
  item?: any
  index: number
  data: any[]
  blockKey: string
}

/** 分页块 + 页内均衡后的渲染元数据 */
type PageBlockMeta = FlowBlock & { marginBottomPx?: string }

export default defineComponent({
  setup() {
    const store = useResumeStore()
    const onSelect = (id: string, type: string) => store.setActiveModule(id, type)

    // ---- 分页状态：测量树离屏量高，块按容量装箱进多页 A4 ----
    const measureRef = ref<HTMLElement | null>(null)
    const pagesHostRef = ref<HTMLElement | null>(null)
    const pages = ref<{ blocks: PageBlockMeta[]; stretched: boolean }[]>([])

    const contentWidth = computed(() => PAGE_W - 2 * (store.themeConfig.pagePadding ?? 24))

    /** 当前内容对应的扁平块流（拖拽中的模块临时移出流，其余内容实时回流） */
    const buildFlow = (): FlowBlock[] => {
      const flow: FlowBlock[] = []
      for (const key of store.content.layout.order) {
        if (key === 'profile') {
          flow.push({ moduleKey: 'profile', index: 0, data: [], blockKey: 'profile' })
          continue
        }
        let data: any = store.content[key as keyof typeof store.content] as any
        if (key === 'award' && !Array.isArray(data)) {
          data = (store.content as any).awards
        }
        if (Array.isArray(data)) {
          data.forEach((item: any, i: number) =>
            flow.push({ moduleKey: key, item, index: i, data, blockKey: `${key}:${item.id}` })
          )
        }
      }
      return flow
    }

    const repaginate = async () => {
      await nextTick()
      const container = measureRef.value
      if (!container) return
      const els = Array.from(container.children) as HTMLElement[]
      const flow = buildFlow()
      const blockGap = store.themeConfig.blockGap ?? 12
      const capacity = PAGE_H - 2 * (store.themeConfig.pagePadding ?? 24)

      // 流按模块分组（保序），装箱以模块为决策单元
      const modules: { key: string; blocks: { b: FlowBlock; h: number }[] }[] = []
      els.forEach((el, i) => {
        const b = flow[i]
        if (!b) return
        const last = modules[modules.length - 1]
        if (last && last.key === b.moduleKey) last.blocks.push({ b, h: el.offsetHeight })
        else modules.push({ key: b.moduleKey, blocks: [{ b, h: el.offsetHeight }] })
      })

      const pagesCalc: { blocks: PageBlockMeta[]; stretched: boolean; remaining: number }[] = []
      let cur: PageBlockMeta[] = []
      let remaining = capacity
      const flush = () => {
        if (cur.length) pagesCalc.push({ blocks: cur, stretched: false, remaining })
        cur = []
        remaining = capacity
      }

      for (const mod of modules) {
        const modH = mod.blocks.reduce((s, x) => s + x.h, 0)
        if (modH <= remaining) {
          // ① 模块整体放入当前页（不跨页）
          mod.blocks.forEach(x => { cur.push(x.b); remaining -= x.h + blockGap })
          continue
        }

        if (modH <= capacity) {
          // ② 整页放得下但当前页放不下：页面填满优先——拆（至少放得下首块才拆），否则整体推下页
          const firstH = mod.blocks[0].h
          if (firstH <= remaining) {
            let i = 0
            while (i < mod.blocks.length && mod.blocks[i].h <= remaining) {
              cur.push(mod.blocks[i].b)
              remaining -= mod.blocks[i].h + blockGap
              i++
            }
            flush()
            mod.blocks.slice(i).forEach(x => { cur.push(x.b); remaining -= x.h + blockGap })
            continue
          }
          flush()
          mod.blocks.forEach(x => { cur.push(x.b); remaining -= x.h + blockGap })
          continue
        }

        // ③ 大模块（> 整页容量）：逐条贪心跨页填满
        let i = 0
        while (i < mod.blocks.length) {
          const x = mod.blocks[i]
          if (x.h > capacity) {
            // 单块超页：独占一页并撑高
            flush()
            pagesCalc.push({ blocks: [x.b], stretched: true, remaining: 0 })
            i++
            continue
          }
          if (x.h <= remaining) {
            cur.push(x.b)
            remaining -= x.h + blockGap
            i++
          } else {
            flush()
          }
        }
      }
      flush()
      if (!pagesCalc.length) pagesCalc.push({ blocks: [], stretched: false, remaining: capacity })

      // 页内垂直均衡：非末页把剩余空白均摊进块间距（每间隙上限 24px），页底对齐
      const fill = store.themeConfig.pageFill !== false
      pages.value = pagesCalc.map((pg, idx) => {
        const isLast = idx === pagesCalc.length - 1
        let extra = 0
        if (fill && !isLast && !pg.stretched && pg.blocks.length >= 2) {
          extra = Math.min(pg.remaining / (pg.blocks.length - 1), 24)
        }
        const blocks = pg.blocks.map((b, i) => ({
          ...b,
          marginBottomPx: `${blockGap + (extra > 0.5 && i < pg.blocks.length - 1 ? extra : 0)}px`
        }))
        return { blocks, stretched: pg.stretched }
      })
    }

    // 内容或主题（页边距/块间距等影响块高与容量的字段）变化 → 重新量高分页
    watch(
      () => JSON.stringify(store.content) + '|' + JSON.stringify(store.themeConfig),
      () => { repaginate() }
    )
    onMounted(() => { repaginate() })

    // 分页流中的模块顺序（去重保序），供拖拽落点高亮与写回换算
    const flowModules = computed(() => {
      const keys: string[] = []
      pages.value.forEach(pg => pg.blocks.forEach(b => {
        if (!keys.includes(b.moduleKey)) keys.push(b.moduleKey)
      }))
      return keys
    })

    // ---- 模块长按拖拽（跨页）：被拖模块移出流，幽灵跟手，插入位高亮 ----
    const dragModule = ref('')
    const dropSlot = ref(-1)

    /** 拖拽插入位所在的模块键（该模块首块顶部显示插入线） */
    const dropTargetKey = computed(() => (dropSlot.value >= 0 ? flowModules.value[dropSlot.value] : ''))

    const ghostX = ref(0)
    const ghostY = ref(0)
    let pressTimer: ReturnType<typeof setTimeout> | null = null
    let dragActive = false
    let suppressClick = false
    let startClientY = 0
    let flowModuleRects: { key: string; top: number; bottom: number }[] = []

    const refreshFlowRects = () => {
      const blocks = Array.from(pagesHostRef.value?.querySelectorAll('[data-module-key]') || []) as HTMLElement[]
      const map: Record<string, { top: number; bottom: number }> = {}
      blocks.forEach(el => {
        const k = el.dataset.moduleKey as string
        const r = el.getBoundingClientRect()
        if (!map[k]) map[k] = { top: r.top, bottom: r.bottom }
        else map[k].bottom = r.bottom
      })
      flowModuleRects = Object.entries(map).map(([key, v]) => ({ key, ...v }))
    }

    const slotFor = (clientY: number): number => {
      let slot = flowModuleRects.length
      for (let i = 0; i < flowModuleRects.length; i++) {
        const mid = flowModuleRects[i].top + (flowModuleRects[i].bottom - flowModuleRects[i].top) / 2
        if (clientY < mid) { slot = i; break }
      }
      return slot
    }

    const endDrag = (fire: boolean) => {
      const key = dragModule.value
      const slot = dropSlot.value
      dragActive = false
      dragModule.value = ''
      dropSlot.value = -1
      document.body.style.userSelect = ''
      if (pressTimer) {
        clearTimeout(pressTimer)
        pressTimer = null
      }
      if (fire) {
        suppressClick = true
        setTimeout(() => { suppressClick = false }, 0)
      }
      if (!fire || !key || slot < 0) {
        repaginate()
        return
      }
      const order = store.content.layout.order.filter(k => k !== key)
      order.splice(Math.min(slot, order.length), 0, key)
      store.updateLayoutOrder(order)
      repaginate()
    }

    const onPageClickCapture = (e: MouseEvent) => {
      if (!suppressClick) return
      e.stopPropagation()
      e.preventDefault()
      suppressClick = false
    }

    const onBlockPointerDown = (e: PointerEvent, moduleKey: string) => {
      if (e.button !== 0) return
      if ((e.target as HTMLElement).closest('.ctrl-btn')) return
      if (flowModules.value.length < 2) return

      startClientY = e.clientY
      pressTimer = setTimeout(async () => {
        dragActive = true
        dragModule.value = moduleKey
        dropSlot.value = flowModules.value.indexOf(moduleKey)
        document.body.style.userSelect = 'none'
        ghostX.value = e.clientX + 14
        ghostY.value = e.clientY + 10
        await repaginate()
        refreshFlowRects()
        try {
          (e.currentTarget as HTMLElement)?.setPointerCapture?.(e.pointerId)
        } catch { /* 部分环境无 capture，降级 window 监听已覆盖 */ }
      }, LONG_PRESS_MS)

      const onMove = (ev: PointerEvent) => {
        if (!dragActive) return
        ev.preventDefault()
        ghostX.value = ev.clientX + 14
        ghostY.value = ev.clientY + 10
        const slot = slotFor(ev.clientY)
        if (slot !== dropSlot.value) dropSlot.value = slot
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

    /** 分页流单块渲染（基本信息或列表条目）；showTitle 仅模块首条 */
    const renderFlowBlock = (b: PageBlockMeta) => {
      const blockMargin = b.marginBottomPx ?? `${store.themeConfig.blockGap ?? 12}px`
      if (b.moduleKey === 'profile') {
        const p: any = store.content.profile
        const node = registry['basic-info']?.(p)
        if (!node) return null
        return (
          <div
            key={b.blockKey}
            class={[
              'a4-block',
              store.activeModuleId === 'profile' && 'is-active',
              dropTargetKey.value === 'profile' && 'drop-before'
            ]}
            data-module-key="profile"
            onPointerdown={(e: PointerEvent) => onBlockPointerDown(e, 'profile')}
            style={{
              padding: `${store.themeConfig.blockPadding ?? 16}px`,
              marginBottom: blockMargin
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

      const typeMap: Record<string, string> = {
        educations: 'education',
        experiences: 'work',
        projects: 'project',
        awards: 'award',
        award: 'award',
        skills: 'skills',
        customModules: 'custom'
      }
      const itemType = typeMap[b.moduleKey] || b.moduleKey
      const item = b.item
      return (
        <div
          key={b.blockKey}
          class={[
            'a4-block',
            store.activeModuleId === item.id && 'is-active',
            dropTargetKey.value === b.moduleKey && b.index === 0 && 'drop-before'
          ]}
          data-module-key={b.moduleKey}
          onPointerdown={(e: PointerEvent) => onBlockPointerDown(e, b.moduleKey)}
          style={{
            padding: `${store.themeConfig.blockPadding ?? 16}px`,
            marginBottom: blockMargin
          }}
          onClick={(e) => { e.stopPropagation(); onSelect(item.id, itemType) }}
        >
          {registry[itemType]?.(item, itemType === 'education' ? store.themeConfig.educationLayout : undefined, b.index === 0) || null}
          {store.themeConfig.blockDividerEnabled !== false && b.index === b.data.length - 1 && (
            <div class="block-divider" style={{ height: `${store.themeConfig.blockDividerWidth ?? 1}px`, background: store.themeConfig.blockDividerColor ?? 'rgba(0,0,0,0.06)' }} />
          )}
          {store.activeModuleId === item.id && renderBlockControls(b.moduleKey, item, b.data)}
        </div>
      )
    }

    return () => {
      const order = store.content.layout.order
      const awardsData = (store.content as any).awards
      // awards 不在布局顺序但有数据时兜底渲染在末尾，可被拖拽收编进 order
      const showAwardsFallback = !order.includes('awards') && Array.isArray(awardsData) && awardsData.length > 0
      const flow = buildFlow().concat(
        showAwardsFallback
          ? awardsData.map((item: any, index: number) => ({ moduleKey: 'awards', item, index, data: awardsData, blockKey: `awards:${item.id}` }) as FlowBlock)
          : []
      )
      const dropKey = dropSlot.value >= 0 ? flowModules.value[dropSlot.value] : ''
      const dragCount = flow.filter(b => b.moduleKey === dragModule.value).length

      return (
        <div>
          {/* 隐藏测量树：与分页树同宽渲染全部块，供量高分页 */}
          <div
            class="a4-measure"
            ref={(el) => (measureRef.value = el as HTMLElement)}
            style={{ width: `${contentWidth.value}px` }}
          >
            {flow.map(b => renderFlowBlock(b))}
          </div>
          <div class="a4-pages" ref={(el) => (pagesHostRef.value = el as HTMLElement)}>
            {pages.value.map((pg, pi) => (
              <div
                class={['a4-page', pg.stretched && 'is-stretched']}
                key={pi}
                style={{ padding: `${store.themeConfig.pagePadding ?? 24}px` }}
              >
                {pg.blocks.map(b => renderFlowBlock(b))}
              </div>
            ))}
          </div>
          {dragModule.value && (
            <Teleport to="body">
              <div class="canvas-drag-ghost" style={{ left: `${ghostX.value}px`, top: `${ghostY.value}px` }}>
                {labelMap[dragModule.value] || dragModule.value}{dragCount > 1 ? `（${dragCount} 项）` : ''}
              </div>
            </Teleport>
          )}
        </div>
      )
    }
  }
})
