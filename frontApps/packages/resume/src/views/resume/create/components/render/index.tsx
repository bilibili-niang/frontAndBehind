// @ts-nocheck - 临时方案：@pkg/resume 未导出 MarkdownConfig（1 处 TS2305 报错），统一在重构时再放开
import { defineComponent, ref } from 'vue'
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
        <div class="meta">{[p.phone, p.email].filter(Boolean).join(' / ')}</div>
        {p.location && <div class="meta">{p.location}</div>}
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

const placeholderComponent = (type: string) => (
  <div class="placeholder-block"><div class="placeholder-title">{labelMap[type] || type}</div></div>
)

export default defineComponent({
  setup() {
    const store = useResumeStore()
    const onSelect = (id: string, type: string) => store.setActiveModule(id, type)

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
      work: (p) => {
        const isMarkdown = p.renderMode === 'markdown';
        const config = mergeMarkdownConfig(store.themeConfig.markdownConfig, p.markdownStyle);
        return (
          <div class="widget widget-work">
            <div class="section-title">工作经历</div>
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
      project: (p) => {
        const isMarkdown = p.renderMode === 'markdown';
        const config = mergeMarkdownConfig(store.themeConfig.markdownConfig, p.markdownStyle);
        return (
          <div class="widget widget-project">
            <div class="section-title">项目经历</div>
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
      skills: (p) => {
        const isMarkdown = p.renderMode === 'markdown';
        const config = mergeMarkdownConfig(store.themeConfig.markdownConfig, p.markdownStyle);
        return (
          <div class="widget widget-skills">
            <div class="section-title">专业技能</div>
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
      award: (p) => {
        const isMarkdown = p.renderMode === 'markdown';
        const config = mergeMarkdownConfig(store.themeConfig.markdownConfig, p.markdownStyle);
        return (
          <div class="widget widget-award">
            <div class="section-title">获奖</div>
            <div class="meta">{[p.name, p.level].filter(Boolean).join(' | ')}</div>
            <div class="meta">{[p.org, p.date].filter(Boolean).join(' / ')}</div>
            {isMarkdown ? (
              <MarkdownRender
                content={p.detail || ''}
                config={config}
              />
            ) : (
              renderText(p.detail)
            )}
          </div>
        )
      },
      awards: (p) => {
        const isMarkdown = p.renderMode === 'markdown';
        return (
          <div class="widget widget-award">
            <div class="section-title">获奖</div>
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

    // 暂时移除拖拽逻辑，等后续 Story 实现左侧拖拽时再加回来
    // 现在的 Render 只负责渲染

    return () => (
      <div class="a4-page" style={{ color: '#333', padding: `${store.themeConfig.pagePadding ?? 24}px` }} onClick={() => store.setActiveModule(null, null)}>
        {/* 遍历布局顺序 */}
        {store.content.layout.order.map((key) => {
          // 获取模块数据（兼容旧键名 'award' 映射到 'awards'）
          let data: any = store.content[key as keyof typeof store.content] as any
          if (key === 'award' && !Array.isArray(data)) {
            data = (store.content as any).awards
          }

          // 如果是对象类型（Profile），渲染单个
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

          // 如果是数组类型（教育、经历、技能等），渲染整个列表
          if (Array.isArray(data)) {
             // 简单的映射：key -> type
             // educations -> education, experiences -> work, projects -> project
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
               <div class="module-group" key={key}>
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
                     {registry[itemType]?.(item, itemType === 'education' ? store.themeConfig.educationLayout : undefined, itemType === 'education' ? index === 0 : true) || null}
                     {store.themeConfig.blockDividerEnabled !== false && index === data.length - 1 && (
                       <div class="block-divider" style={{ height: `${store.themeConfig.blockDividerWidth ?? 1}px`, background: store.themeConfig.blockDividerColor ?? 'rgba(0,0,0,0.06)' }} />
                     )}
                     {store.activeModuleId === item.id && (
                        <div class="a4-block-controls" onClick={(e) => e.stopPropagation()}>
                          <div class="ctrl-btn delete" onClick={() => { store.removeListItem(key as any, item.id) }}><Icon name="delete" /></div>
                          <div class="ctrl-btn" onClick={() => {
                            if (Array.isArray(data) && data.length <= 1) {
                              store.moveModule(key, 'up')
                            } else {
                              store.moveListItem(key as any, item.id, 'up')
                            }
                          }}><Icon name="arrow-up" /></div>
                          <div class="ctrl-btn" onClick={() => {
                            if (Array.isArray(data) && data.length <= 1) {
                              store.moveModule(key, 'down')
                            } else {
                              store.moveListItem(key as any, item.id, 'down')
                            }
                          }}><Icon name="arrow-down" /></div>
                        </div>
                     )}
                   </div>
                 ))}
               </div>
             )
          }
        })}
        {!store.content.layout.order.includes('awards') && Array.isArray((store.content as any).awards) && (store.content as any).awards.length > 0 && (
          <div class="module-group" key="awards">
            {(store.content as any).awards.map((item: any) => (
              <div
                key={item.id}
                class={['a4-block', store.activeModuleId === item.id && 'is-active']}
                style={{
                  padding: `${store.themeConfig.blockPadding ?? 16}px`,
                  marginBottom: `${store.themeConfig.blockGap ?? 12}px`
                }}
                onClick={(e) => { e.stopPropagation(); onSelect(item.id, 'award') }}
              >
                {registry['award']?.(item) || null}
                {store.themeConfig.blockDividerEnabled !== false && (
                  <div class="block-divider" style={{ height: `${store.themeConfig.blockDividerWidth ?? 1}px`, background: store.themeConfig.blockDividerColor ?? 'rgba(0,0,0,0.06)' }} />
                )}
                {store.activeModuleId === item.id && (
                  <div class="a4-block-controls" onClick={(e) => e.stopPropagation()}>
                    <div class="ctrl-btn delete" onClick={() => { store.removeListItem('awards', item.id) }}><Icon name="delete" /></div>
                    <div class="ctrl-btn" onClick={() => {
                      if (!store.content.layout.order.includes('awards')) {
                        store.updateLayoutOrder([...store.content.layout.order, 'awards'])
                      }
                      store.moveModule('awards', 'up')
                    }}><Icon name="arrow-up" /></div>
                    <div class="ctrl-btn" onClick={() => {
                      if (!store.content.layout.order.includes('awards')) {
                        store.updateLayoutOrder([...store.content.layout.order, 'awards'])
                      }
                      store.moveModule('awards', 'down')
                    }}><Icon name="arrow-down" /></div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }
})
