import './index.scss'
import { defineComponent, computed, ref, watch } from 'vue'
import { Button, DatePicker, Input, Textarea, Select, InputNumber, Slider, Switch, ColorPicker, UploadImage, Icon } from '@pkg/ui'
import { useResumeStore } from '@pkg/resume'
import { requestUploadFile } from '@pkg/core'
import { FONT_PRESETS } from '../../../../../constants/fonts'
import PolishButton from './components/polishButton'

/** 模板清单 (2026-11-12 扩展③): 与 ThemeConfig.templateId 取值对齐 */
const TEMPLATE_LIST = [
  { id: 'modern', label: '现代' },
  { id: 'classic', label: '经典' },
  { id: 'minimal', label: '极简' }
] as const

/** 字体选项 (2026-11-17 样式补全): 值为完整 font-family 栈，单源见 constants/fonts.ts */
const FONT_OPTIONS = FONT_PRESETS.map((p: { value: string; label: string }) => ({ value: p.value, label: p.label }))

/**
 * 日期字段 (2026-11-17 编写打磨①): YYYY.MM 日历选择替代手输，与存量 45 个日期值格式一致。
 * allowPresent 用于 endDate——「至今」勾选写 '至今'（存量 3 处自动呈现勾选态），
 * 取消勾选清空重选。原生 checkbox 与编辑器质量弹窗 radio 同先例。
 */
const DateField = ({ value, onChange, allowPresent = false }: {
  value?: string
  onChange: (v: string) => void
  allowPresent?: boolean
}) => {
  const isPresent = allowPresent && value === '至今'
  return (
    <div class="date-field">
      <DatePicker
        class="date-field__picker"
        value={isPresent ? undefined : value || undefined}
        format="YYYY.MM"
        valueFormat="YYYY.MM"
        placeholder="选择日期"
        allowClear
        disabled={isPresent}
        onChange={(v: string | null) => onChange(v ?? '')}
      />
      {allowPresent && (
        <label class="date-field__present">
          <input
            type="checkbox"
            checked={isPresent}
            onChange={(e: Event) => onChange((e.target as HTMLInputElement).checked ? '至今' : '')}
          />
          <span>至今</span>
        </label>
      )}
    </div>
  )
}
// 必须显式声明 props (2026-11-17 实测 bug)：函数组件不声明时 Vue 把父级 value/onChange/
// allowPresent 全部当 attrs fallthrough 到根 div——父级 onChange 变成原生 change 监听，
// checkbox 的 change 冒泡触发后父 update 直接收到 Event 对象（画布出现 [object Event]、
// picker 显示 Invalid Date）。声明为组件 props 后不再落到 DOM。
;(DateField as any).props = {
  value: { type: String },
  onChange: { type: Function, required: true },
  allowPresent: { type: Boolean, default: false }
}

export default defineComponent({
  name: 'resume-right',
  setup() {
    const store = useResumeStore()

    // 技能模块级行文本视图: 本地态承载输入 (光标稳定), 每次输入直写 store 同步画布/左栏
    const skillsText = ref('')
    watch(
      () => store.activeModuleId,
      (id) => {
        if (id === 'skills') skillsText.value = store.getSkillsText()
      },
      { immediate: true }
    )
    const onSkillsInput = (v: any) => {
      skillsText.value = String(v ?? '')
      store.setSkillsFromText(skillsText.value)
    }

    // 获取当前选中的数据
    const currentData = computed(() => {
      const { activeModuleId, activeModuleType, content } = store
      if (!activeModuleId) return null

      if (activeModuleType === 'style') {
        return { pagePadding: store.themeConfig.pagePadding }
      }

      if (activeModuleId === 'profile') return content.profile
      if (activeModuleId === 'skills') return { detail: store.getSkillsText() } // 模块级行文本视图

      // 列表型数据
      const listMap: Record<string, keyof typeof content> = {
        education: 'educations',
        work: 'experiences',
        project: 'projects',
        award: 'awards',
        skills: 'skills'
      }
      const listKey = listMap[activeModuleType || '']
      if (listKey && Array.isArray(content[listKey])) {
        return (content[listKey] as any[]).find(item => item.id === activeModuleId)
      }
      return null
    })

    // 更新字段通用方法
    const update = (key: string, val: any) => {
      const { activeModuleId, activeModuleType } = store
      if (!activeModuleId) return

      if (activeModuleId === 'profile') {
        store.updateModuleData('profile', { [key]: val })
        return
      }

      if (activeModuleType === 'style') {
        store.updateTheme({ [key]: val })
        return
      }

      if (activeModuleId === 'skills') {
        // 模块级视图统一走 store 技能读写入口 (行文本经 setSkillsFromText 映射为 SkillItem[])
        if (key === 'detail') store.setSkillsFromText(val)
        return
      }

      const listMap: Record<string, any> = {
        education: 'educations',
        work: 'experiences',
        project: 'projects',
        award: 'awards',
        skills: 'skills'
      }
      const listKey = listMap[activeModuleType || '']
      if (listKey) {
        store.updateListItem(listKey, activeModuleId, { [key]: val })
      }
    }

    // 更新章节级别的 Markdown 样式配置
    const updateMarkdownStyle = (path: string, val: any) => {
      const { activeModuleId, activeModuleType } = store
      if (!activeModuleId) return

      const listMap: Record<string, 'educations' | 'experiences' | 'projects' | 'awards' | 'skills'> = {
        education: 'educations',
        work: 'experiences',
        project: 'projects',
        award: 'awards',
        skills: 'skills'
      }
      const listKey = listMap[activeModuleType || '']
      if (!listKey) return

      const currentItem = (store.content[listKey] as any[]).find(item => item.id === activeModuleId)
      if (!currentItem) return

      const keys = path.split('.')
      const newStyle = { ...(currentItem.markdownStyle || {}) }
      let target: any = newStyle

      for (let i = 0; i < keys.length - 1; i++) {
        if (!target[keys[i]]) {
          target[keys[i]] = {}
        }
        target = target[keys[i]]
      }
      target[keys[keys.length - 1]] = val

      store.updateListItem(listKey, activeModuleId, { markdownStyle: newStyle })
    }

    // 获取章节级别的 Markdown 样式值
    const getMarkdownStyleValue = (path: string, defaultValue: any) => {
      const currentItem = currentData.value
      if (!currentItem?.markdownStyle) return defaultValue

      const keys = path.split('.')
      let target: any = currentItem.markdownStyle

      for (const key of keys) {
        if (target === undefined || target === null) return defaultValue
        target = target[key]
      }

      return target !== undefined ? target : defaultValue
    }

    // 渲染模式切换组件
    const RenderModeToggle = ({ value, onChange }: { value: string; onChange: (v: 'normal' | 'markdown') => void }) => (
      <div class="render-mode-toggle">
        <div
          class={['mode-btn', value !== 'markdown' && 'active']}
          onClick={() => onChange('normal')}
        >
          常规
        </div>
        <div
          class={['mode-btn', value === 'markdown' && 'active']}
          onClick={() => onChange('markdown')}
        >
          Markdown
        </div>
      </div>
    )

    // Markdown 样式配置常量
    const MARKDOWN_STYLE_LIMITS = {
      min: 0,
      max: 20
    } as const

    // Markdown 样式配置组件
    const MarkdownStyleConfig = () => {
      const defaultConfig = store.themeConfig.markdownConfig
      return (
        <div class="field-section">
          <div class="field-section-title">Markdown 样式</div>
          <div class="markdown-style-grid">
            <div class="field-block">
              <div class="field-label">上边距 (px)</div>
              <InputNumber 
                min={MARKDOWN_STYLE_LIMITS.min} 
                max={MARKDOWN_STYLE_LIMITS.max} 
                value={getMarkdownStyleValue('padding.top', defaultConfig.padding.top)} 
                onUpdate:value={(v: any) => updateMarkdownStyle('padding.top', Number(v) || 0)} 
              />
            </div>
            <div class="field-block">
              <div class="field-label">下边距 (px)</div>
              <InputNumber 
                min={MARKDOWN_STYLE_LIMITS.min} 
                max={MARKDOWN_STYLE_LIMITS.max} 
                value={getMarkdownStyleValue('padding.bottom', defaultConfig.padding.bottom)} 
                onUpdate:value={(v: any) => updateMarkdownStyle('padding.bottom', Number(v) || 0)} 
              />
            </div>
            <div class="field-block">
              <div class="field-label">左边距 (px)</div>
              <InputNumber 
                min={MARKDOWN_STYLE_LIMITS.min} 
                max={MARKDOWN_STYLE_LIMITS.max} 
                value={getMarkdownStyleValue('padding.left', defaultConfig.padding.left)} 
                onUpdate:value={(v: any) => updateMarkdownStyle('padding.left', Number(v) || 0)} 
              />
            </div>
            <div class="field-block">
              <div class="field-label">右边距 (px)</div>
              <InputNumber 
                min={MARKDOWN_STYLE_LIMITS.min} 
                max={MARKDOWN_STYLE_LIMITS.max} 
                value={getMarkdownStyleValue('padding.right', defaultConfig.padding.right)} 
                onUpdate:value={(v: any) => updateMarkdownStyle('padding.right', Number(v) || 0)} 
              />
            </div>
            <div class="field-block">
              <div class="field-label">段落间距 (px)</div>
              <InputNumber 
                min={MARKDOWN_STYLE_LIMITS.min} 
                max={MARKDOWN_STYLE_LIMITS.max} 
                value={getMarkdownStyleValue('paragraphGap', defaultConfig.paragraphGap)} 
                onUpdate:value={(v: any) => updateMarkdownStyle('paragraphGap', Number(v) || 0)} 
              />
            </div>
          </div>
        </div>
      )
    }

    return () => (
      <div class="resume-right">
        {!currentData.value && (
          <div class="panel-empty">
            <div class="panel-empty-title">未选中组件</div>
            <div class="panel-empty-hint">在左侧选择组件，<br />或直接点击画布中的模块进行编辑</div>
          </div>
        )}

        {currentData.value && (
          <div class="panel">
            {/* 基本信息表单 */}
            {store.activeModuleType === 'profile' && (
              <div class="field-group">
                <div class="field-block"><div class="field-label">头像</div>
                  <UploadImage 
                    value={currentData.value.avatar} 
                    size={90}
                    onUpload={async (file: File) => {
                      const res: any = await requestUploadFile(file)
                      return res?.data?.url || ''
                    }}
                    onUpdate:value={(url: string) => update('avatar', url)}
                  />
                </div>
                <div class="field-block"><div class="field-label">姓名</div><Input value={currentData.value.name} onUpdate:modelValue={(v: any) => update('name', v)} /></div>
                <div class="field-block"><div class="field-label">职位/头衔</div><Input value={currentData.value.title} onUpdate:modelValue={(v: any) => update('title', v)} /></div>
                <div class="field-block"><div class="field-label">电话</div><Input value={currentData.value.phone} onUpdate:modelValue={(v: any) => update('phone', v)} /></div>
                <div class="field-block"><div class="field-label">邮箱</div><Input value={currentData.value.email} onUpdate:modelValue={(v: any) => update('email', v)} /></div>
                <div class="field-block"><div class="field-label">现居城市</div><Input value={currentData.value.location} onUpdate:modelValue={(v: any) => update('location', v)} /></div>
              </div>
            )}

            {/* 个人总结表单（独立） */}
            {store.activeModuleType === 'summary' && (
              <div class="field-group">
                {/* 渲染设置章节 */}
                <div class="field-section">
                  <div class="field-section-title">渲染设置</div>
                  <div class="field-block">
                    <div class="field-label">渲染模式</div>
                    <RenderModeToggle
                      value={store.content.profile.summaryRenderMode || 'normal'}
                      onChange={(v) => store.updateModuleData('profile', { summaryRenderMode: v })}
                    />
                  </div>
                </div>

                <div class="field-section">
                  <div class="field-section-title-row">
                    <div class="field-section-title">个人简介</div>
                    <PolishButton fieldType="summary" value={store.content.profile.summary} onUpdateValue={(v: string) => store.updateModuleData('profile', { summary: v })} />
                  </div>
                  <div class="field-block">
                    <Textarea rows={6} value={store.content.profile.summary} onUpdate:value={(v: any) => store.updateModuleData('profile', { summary: v })} />
                    {(store.content.profile.summaryRenderMode || 'normal') === 'markdown' && (
                      <div class="markdown-hint">
                        支持 **粗体**、*斜体*、`代码`、[链接](url)、# 标题、- 列表、{'>'} 引用 等语法
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 页面样式配置 */}
            {store.activeModuleType === 'style' && (
              <div class="field-group">
                {/* 模板选择 (2026-11-12 扩展③): 3 套排版即时切换 */}
                <div class="field-section">
                  <div class="field-section-title">模板</div>
                  <div class="template-grid">
                    {TEMPLATE_LIST.map(t => (
                      <div
                        key={t.id}
                        class={['template-card', store.themeConfig.templateId === t.id && 'active']}
                        onClick={() => store.updateTheme({ templateId: t.id })}
                      >
                        <div class={`template-thumb template-thumb--${t.id}`}>
                          <span class="thumb-line thumb-title" />
                          <span class="thumb-line" />
                          <span class="thumb-line" />
                        </div>
                        <span class="template-name">{t.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 主题色 + 字体 (2026-11-17 样式补全): primaryColor 消费于章节标题,
                    fontFamily 消费于画布/测量树（constants/fonts.ts 单源预设） */}
                <div class="field-block">
                  <div class="field-label">主题色</div>
                  <ColorPicker
                    modelValue={store.themeConfig.primaryColor}
                    showAlpha={false}
                    alphaLabel="透明度"
                    onUpdate:modelValue={(v: any) => update('primaryColor', v)}
                  />
                </div>
                <div class="field-block">
                  <div class="field-label">字体</div>
                  <Select
                    value={store.themeConfig.fontFamily}
                    options={FONT_OPTIONS}
                    onUpdate:value={(v: any) => update('fontFamily', String(v))}
                  />
                </div>

                <div class="field-block">
                  <div class="field-label">页面内边距 (px)</div>
                  <InputNumber min={0} max={96} value={store.themeConfig.pagePadding ?? 24} onUpdate:value={(v: any) => update('pagePadding', Number(v) || 0)} />
                </div>
                <div class="field-block">
                  <div class="field-label">模块内边距 (px)</div>
                  <InputNumber min={0} max={96} value={store.themeConfig.blockPadding ?? 16} onUpdate:value={(v: any) => update('blockPadding', Number(v) || 0)} />
                </div>
                <div class="field-block">
                  <div class="field-label">卡片间距 (px)</div>
                  <InputNumber min={0} max={64} value={store.themeConfig.blockGap ?? 12} onUpdate:value={(v: any) => update('blockGap', Number(v) || 0)} />
                </div>
                <div class="field-block">
                  <div class="field-label">显示分隔线</div>
                  <div class="field-switch">
                    <Switch checked={store.themeConfig.blockDividerEnabled !== false} onClick={() => update('blockDividerEnabled', !(store.themeConfig.blockDividerEnabled !== false))} />
                  </div>
                </div>
                {store.themeConfig.blockDividerEnabled !== false && (
                  <>
                    <div class="field-block">
                      <div class="field-label">分隔线粗细 (px)</div>
                      <InputNumber min={0} max={6} value={store.themeConfig.blockDividerWidth ?? 1} onUpdate:value={(v: any) => update('blockDividerWidth', Number(v) || 0)} />
                    </div>
                    <div class="field-block">
                      <div class="field-label">分隔线颜色</div>
                      <ColorPicker modelValue={store.themeConfig.blockDividerColor ?? 'rgba(0,0,0,0.06)'} alphaLabel="透明度" showAlpha onUpdate:modelValue={(v: any) => update('blockDividerColor', v)} />
                    </div>
                  </>
                )}
              </div>
            )}

            {/* 教育经历表单 */}
            {store.activeModuleType === 'education' && (
               <div class="field-group">
                 {/* 渲染设置章节 */}
                 <div class="field-section">
                   <div class="field-section-title">渲染设置</div>
                   <div class="field-block">
                     <div class="field-label">渲染模式</div>
                     <RenderModeToggle
                       value={currentData.value.renderMode}
                       onChange={(v) => update('renderMode', v)}
                     />
                   </div>
                 </div>

                 {/* Markdown 样式配置 - 仅在 Markdown 模式下显示 */}
                 {currentData.value.renderMode === 'markdown' && <MarkdownStyleConfig />}

                 {/* 样式章节 - 控制元素排列方向 */}
                  <div class="field-section">
                    <div class="field-section-title">样式设置</div>
                    <div class="field-block">
                      <div class="field-label">排列方向</div>
                      <div class="layout-toggle">
                        <div
                          class={['layout-btn', store.themeConfig.educationLayout === 'vertical' && 'active']}
                          onClick={() => store.updateTheme({ educationLayout: 'vertical' })}
                          title="竖向排列"
                        >
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <rect x="3" y="4" width="18" height="4" rx="1"/>
                            <rect x="3" y="10" width="18" height="4" rx="1"/>
                            <rect x="3" y="16" width="18" height="4" rx="1"/>
                          </svg>
                        </div>
                        <div
                          class={['layout-btn', store.themeConfig.educationLayout === 'horizontal' && 'active']}
                          onClick={() => store.updateTheme({ educationLayout: 'horizontal' })}
                          title="横向排列"
                        >
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <rect x="3" y="6" width="8" height="4" rx="1"/>
                            <rect x="3" y="14" width="8" height="4" rx="1"/>
                            <rect x="13" y="6" width="8" height="4" rx="1"/>
                            <rect x="13" y="14" width="8" height="4" rx="1"/>
                          </svg>
                        </div>
                      </div>
                    </div>
                  </div>

                 <div class="field-section">
                   <div class="field-section-title">基本信息</div>
                   <div class="field-block"><div class="field-label">学校名称</div><Input value={currentData.value.school} onUpdate:modelValue={(v: any) => update('school', v)} /></div>
                   <div class="field-block"><div class="field-label">专业</div><Input value={currentData.value.major} onUpdate:modelValue={(v: any) => update('major', v)} /></div>
                   <div class="flex gap-2">
                      <div class="field-block field-block-grow"><div class="field-label">学历</div><Input value={currentData.value.degree} onUpdate:modelValue={(v: any) => update('degree', v)} /></div>
                   </div>
                   <div class="flex gap-2">
                      <div class="field-block field-block-grow"><div class="field-label">开始时间</div><DateField value={currentData.value.startDate} onChange={(v) => update('startDate', v)} /></div>
                      <div class="field-block field-block-grow"><div class="field-label">结束时间</div><DateField value={currentData.value.endDate} onChange={(v) => update('endDate', v)} allowPresent /></div>
                   </div>
                 </div>

                 <div class="field-section">
                   <div class="field-section-title-row">
                     <div class="field-section-title">描述</div>
                     <PolishButton fieldType="education" value={currentData.value.description} onUpdateValue={(v: string) => update('description', v)} />
                   </div>
                   <div class="field-block">
                     <Textarea rows={6} value={currentData.value.description} onUpdate:value={(v: any) => update('description', v)} />
                     {currentData.value.renderMode === 'markdown' && (
                       <div class="markdown-hint">
                         支持 **粗体**、*斜体*、`代码`、[链接](url)、# 标题、- 列表、{'>'} 引用 等语法
                       </div>
                     )}
                   </div>
                 </div>
               </div>
            )}

            {/* 工作经历表单 */}
            {store.activeModuleType === 'work' && (
               <div class="field-group">
                 {/* 渲染设置章节 */}
                 <div class="field-section">
                   <div class="field-section-title">渲染设置</div>
                   <div class="field-block">
                     <div class="field-label">渲染模式</div>
                     <RenderModeToggle
                       value={currentData.value.renderMode}
                       onChange={(v) => update('renderMode', v)}
                     />
                   </div>
                 </div>

                 {/* Markdown 样式配置 - 仅在 Markdown 模式下显示 */}
                 {currentData.value.renderMode === 'markdown' && <MarkdownStyleConfig />}

                 <div class="field-section">
                   <div class="field-section-title">基本信息</div>
                   <div class="field-block"><div class="field-label">公司名称</div><Input value={currentData.value.company} onUpdate:modelValue={(v: any) => update('company', v)} /></div>
                   <div class="field-block"><div class="field-label">职位</div><Input value={currentData.value.position} onUpdate:modelValue={(v: any) => update('position', v)} /></div>
                   <div class="flex gap-2">
                      <div class="field-block field-block-grow"><div class="field-label">开始时间</div><DateField value={currentData.value.startDate} onChange={(v) => update('startDate', v)} /></div>
                      <div class="field-block field-block-grow"><div class="field-label">结束时间</div><DateField value={currentData.value.endDate} onChange={(v) => update('endDate', v)} allowPresent /></div>
                   </div>
                 </div>

                 <div class="field-section">
                   <div class="field-section-title-row">
                     <div class="field-section-title">工作内容</div>
                     <PolishButton fieldType="work" value={currentData.value.description} onUpdateValue={(v: string) => update('description', v)} />
                   </div>
                   <div class="field-block">
                     <Textarea rows={8} value={currentData.value.description} onUpdate:value={(v: any) => update('description', v)} />
                     {currentData.value.renderMode === 'markdown' && (
                       <div class="markdown-hint">
                         支持 **粗体**、*斜体*、`代码`、[链接](url)、# 标题、- 列表、{'>'} 引用 等语法
                       </div>
                     )}
                   </div>
                 </div>
               </div>
            )}

            {/* 项目经历表单 */}
            {store.activeModuleType === 'project' && (
               <div class="field-group">
                 {/* 渲染设置章节 */}
                 <div class="field-section">
                   <div class="field-section-title">渲染设置</div>
                   <div class="field-block">
                     <div class="field-label">渲染模式</div>
                     <RenderModeToggle
                       value={currentData.value.renderMode}
                       onChange={(v) => update('renderMode', v)}
                     />
                   </div>
                 </div>

                 {/* Markdown 样式配置 - 仅在 Markdown 模式下显示 */}
                 {currentData.value.renderMode === 'markdown' && <MarkdownStyleConfig />}

                 <div class="field-section">
                   <div class="field-section-title">基本信息</div>
                   <div class="field-block"><div class="field-label">项目名称</div><Input value={currentData.value.name} onUpdate:modelValue={(v: any) => update('name', v)} /></div>
                   <div class="field-block"><div class="field-label">担任角色</div><Input value={currentData.value.role} onUpdate:modelValue={(v: any) => update('role', v)} /></div>
                   <div class="flex gap-2">
                      <div class="field-block field-block-grow"><div class="field-label">开始时间</div><DateField value={currentData.value.startDate} onChange={(v) => update('startDate', v)} /></div>
                      <div class="field-block field-block-grow"><div class="field-label">结束时间</div><DateField value={currentData.value.endDate} onChange={(v) => update('endDate', v)} allowPresent /></div>
                   </div>
                 </div>

                 <div class="field-section">
                   <div class="field-section-title-row">
                     <div class="field-section-title">项目描述</div>
                     <PolishButton fieldType="project" value={currentData.value.description} onUpdateValue={(v: string) => update('description', v)} />
                   </div>
                   <div class="field-block">
                     <Textarea rows={8} value={currentData.value.description} onUpdate:value={(v: any) => update('description', v)} />
                     {currentData.value.renderMode === 'markdown' && (
                       <div class="markdown-hint">
                         支持 **粗体**、*斜体*、`代码`、[链接](url)、# 标题、- 列表、{'>'} 引用 等语法
                       </div>
                     )}
                   </div>
                 </div>
               </div>
            )}

            {/* 获奖表单 */}
            {store.activeModuleType === 'award' && (
              <div class="field-group">
                {/* 渲染设置章节 */}
                <div class="field-section">
                  <div class="field-section-title">渲染设置</div>
                  <div class="field-block">
                    <div class="field-label">渲染模式</div>
                    <RenderModeToggle
                      value={currentData.value.renderMode}
                      onChange={(v) => update('renderMode', v)}
                    />
                  </div>
                </div>

                {/* Markdown 样式配置 - 仅在 Markdown 模式下显示 */}
                {currentData.value.renderMode === 'markdown' && <MarkdownStyleConfig />}

                <div class="field-section">
                  <div class="field-section-title">基本信息</div>
                  <div class="field-block"><div class="field-label">奖项名称</div><Input value={currentData.value.name} onUpdate:modelValue={(v: any) => update('name', v)} /></div>
                  <div class="flex gap-2">
                    <div class="field-block field-block-grow"><div class="field-label">级别</div><Input value={currentData.value.level} onUpdate:modelValue={(v: any) => update('level', v)} /></div>
                    <div class="field-block field-block-grow"><div class="field-label">颁发机构</div><Input value={currentData.value.org} onUpdate:modelValue={(v: any) => update('org', v)} /></div>
                  </div>
                  <div class="field-block"><div class="field-label">获奖时间</div><DateField value={currentData.value.date} onChange={(v) => update('date', v)} /></div>
                </div>

                <div class="field-section">
                  <div class="field-section-title-row">
                    <div class="field-section-title">详细说明</div>
                    <PolishButton fieldType="award" value={currentData.value.detail} onUpdateValue={(v: string) => update('detail', v)} />
                  </div>
                  <div class="field-block">
                    <Textarea rows={6} value={currentData.value.detail} onUpdate:value={(v: any) => update('detail', v)} />
                    {currentData.value.renderMode === 'markdown' && (
                      <div class="markdown-hint">
                        支持 **粗体**、*斜体*、`代码`、[链接](url)、# 标题、- 列表、{'>'} 引用 等语法
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* 技能单项表单 (点画布或左栏具体技能项) */}
            {store.activeModuleType === 'skills' && store.activeModuleId !== 'skills' && currentData.value && (
               <div class="field-group">
                 {/* 渲染设置章节 */}
                 <div class="field-section">
                   <div class="field-section-title">渲染设置</div>
                   <div class="field-block">
                     <div class="field-label">渲染模式</div>
                     <RenderModeToggle
                       value={currentData.value.renderMode}
                       onChange={(v) => update('renderMode', v)}
                     />
                   </div>
                 </div>

                 {/* Markdown 样式配置 - 仅在 Markdown 模式下显示 */}
                 {currentData.value.renderMode === 'markdown' && <MarkdownStyleConfig />}

                 <div class="field-section">
                   <div class="field-section-title">技能内容</div>
                   <div class="field-block">
                     <div class="field-label">技能名称</div>
                     <Input value={currentData.value.name} onUpdate:modelValue={(v: any) => update('name', v)} />
                     {currentData.value.renderMode === 'markdown' && (
                       <div class="markdown-hint">
                         支持 **粗体**、*斜体*、`代码`、[链接](url)、# 标题、- 列表、{'>'} 引用 等语法
                       </div>
                     )}
                   </div>
                 </div>
               </div>
            )}

            {/* 技能模块级行文本视图 (点左栏"专业技能"标题, 批量增删) */}
            {store.activeModuleId === 'skills' && (
              <div class="field-group">
                <div class="field-section">
                  <div class="field-section-title">技能列表</div>
                  <div class="field-block">
                    <div class="field-label">每行一个技能</div>
                    <Textarea rows={8} value={skillsText.value} onUpdate:value={onSkillsInput} />
                    <div class="markdown-hint">回车换行分隔, 左栏与画布实时同步</div>
                  </div>
                </div>
              </div>
            )}

            {/* Markdown 样式配置 */}
            {store.activeModuleType === 'markdown-style' && (
              <div class="field-group">
                <div class="field-section">
                  <div class="field-section-title">Markdown 边距</div>
                  <div class="field-block">
                    <div class="field-label">上边距 (px)</div>
                    <InputNumber min={0} max={48} value={store.themeConfig.markdownConfig?.padding.top ?? 12} onUpdate:value={(v: any) => store.updateMarkdownConfig('padding.top', Number(v) || 0)} />
                  </div>
                  <div class="field-block">
                    <div class="field-label">下边距 (px)</div>
                    <InputNumber min={0} max={48} value={store.themeConfig.markdownConfig?.padding.bottom ?? 12} onUpdate:value={(v: any) => store.updateMarkdownConfig('padding.bottom', Number(v) || 0)} />
                  </div>
                  <div class="field-block">
                    <div class="field-label">左边距 (px)</div>
                    <InputNumber min={0} max={48} value={store.themeConfig.markdownConfig?.padding.left ?? 0} onUpdate:value={(v: any) => store.updateMarkdownConfig('padding.left', Number(v) || 0)} />
                  </div>
                  <div class="field-block">
                    <div class="field-label">右边距 (px)</div>
                    <InputNumber min={0} max={48} value={store.themeConfig.markdownConfig?.padding.right ?? 0} onUpdate:value={(v: any) => store.updateMarkdownConfig('padding.right', Number(v) || 0)} />
                  </div>
                </div>

                <div class="field-section">
                  <div class="field-section-title">段落与列表</div>
                  <div class="field-block">
                    <div class="field-label">段落间距 (px)</div>
                    <InputNumber min={0} max={24} value={store.themeConfig.markdownConfig?.paragraphGap ?? 8} onUpdate:value={(v: any) => store.updateMarkdownConfig('paragraphGap', Number(v) || 0)} />
                  </div>
                  <div class="field-block">
                    <div class="field-label">列表缩进 (px)</div>
                    <InputNumber min={0} max={40} value={store.themeConfig.markdownConfig?.list.indent ?? 20} onUpdate:value={(v: any) => store.updateMarkdownConfig('list.indent', Number(v) || 0)} />
                  </div>
                  <div class="field-block">
                    <div class="field-label">列表项间距 (px)</div>
                    <InputNumber min={0} max={16} value={store.themeConfig.markdownConfig?.list.itemGap ?? 4} onUpdate:value={(v: any) => store.updateMarkdownConfig('list.itemGap', Number(v) || 0)} />
                  </div>
                </div>

                <div class="field-section">
                  <div class="field-section-title">代码块样式</div>
                  <div class="field-block">
                    <div class="field-label">背景色</div>
                    <ColorPicker modelValue={store.themeConfig.markdownConfig?.code.background ?? '#f5f5f5'} onUpdate:modelValue={(v: any) => store.updateMarkdownConfig('code.background', v)} />
                  </div>
                  <div class="field-block">
                    <div class="field-label">圆角 (px)</div>
                    <InputNumber min={0} max={16} value={store.themeConfig.markdownConfig?.code.borderRadius ?? 4} onUpdate:value={(v: any) => store.updateMarkdownConfig('code.borderRadius', Number(v) || 0)} />
                  </div>
                  <div class="field-block">
                    <div class="field-label">内边距 (px)</div>
                    <InputNumber min={0} max={24} value={store.themeConfig.markdownConfig?.code.padding ?? 12} onUpdate:value={(v: any) => store.updateMarkdownConfig('code.padding', Number(v) || 0)} />
                  </div>
                </div>

                <div class="field-section">
                  <div class="field-section-title">引用块样式</div>
                  <div class="field-block">
                    <div class="field-label">左边框颜色</div>
                    <ColorPicker modelValue={store.themeConfig.markdownConfig?.blockquote.borderColor ?? '#ddd'} onUpdate:modelValue={(v: any) => store.updateMarkdownConfig('blockquote.borderColor', v)} />
                  </div>
                  <div class="field-block">
                    <div class="field-label">左边框宽度 (px)</div>
                    <InputNumber min={0} max={8} value={store.themeConfig.markdownConfig?.blockquote.borderWidth ?? 4} onUpdate:value={(v: any) => store.updateMarkdownConfig('blockquote.borderWidth', Number(v) || 0)} />
                  </div>
                  <div class="field-block">
                    <div class="field-label">背景色</div>
                    <ColorPicker modelValue={store.themeConfig.markdownConfig?.blockquote.background ?? '#f9f9f9'} alphaLabel="透明度" showAlpha onUpdate:modelValue={(v: any) => store.updateMarkdownConfig('blockquote.background', v)} />
                  </div>
                </div>

                <div class="field-section">
                  <div class="field-section-title">链接样式</div>
                  <div class="field-block">
                    <div class="field-label">链接颜色</div>
                    <ColorPicker modelValue={store.themeConfig.markdownConfig?.link.color ?? '#6366f1'} onUpdate:modelValue={(v: any) => store.updateMarkdownConfig('link.color', v)} />
                  </div>
                  <div class="field-block">
                    <div class="field-label">显示下划线</div>
                    <div class="field-switch">
                      <Switch checked={store.themeConfig.markdownConfig?.link.underline !== false} onClick={() => store.updateMarkdownConfig('link.underline', !(store.themeConfig.markdownConfig?.link.underline !== false))} />
                    </div>
                  </div>
                </div>
              </div>
            )}

          </div>
        )}
      </div>
    )
  }
})
