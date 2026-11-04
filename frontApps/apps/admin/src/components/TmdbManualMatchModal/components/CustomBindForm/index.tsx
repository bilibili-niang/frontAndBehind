/**
 * CustomBindForm - 自定义信息绑定表单（TmdbManualMatchModal 子组件）
 *
 * 2026-10-27 自 TmdbManualMatchModal 原地拆出（纯移动不改逻辑）：
 * 手工填写元数据直接绑定（meta-custom-bind，source=custom），校验与提交随迁。
 * purge 开关状态由父级经 props 下传（单向数据流，子组件只读）。
 * 实例常驻、以 visible 控制表单 DOM 挂载——与原版表单状态存于父级、
 * 切换模式再切回不丢草稿的行为等价（隐藏时不渲染 DOM，与原条件渲染一致）。
 * 底部「保存并绑定」按钮留在父级 footer，经 defineExpose 读取
 * customForm/customBinding 并调用 handleCustomBind。
 * 样式沿用父级已加载 index.scss 的 __custom-form BEM 完整类名，本组件不建 scss。
 */
import { defineComponent, ref } from 'vue'
import { Input, InputNumber, Segmented, message } from '@pkg/ui'
import { adminTmdbCustomBind } from '@/api/share'

/** 表单可选的 9 类内容形态（与 Segmented options 一致，后端 custom 绑定契约全集） */
const CUSTOM_MEDIA_TYPES = ['movie', 'tv', 'game', 'book', 'comic', 'software', 'course', 'music', 'other'] as const

const isCustomMediaType = (val: string | number): val is (typeof CUSTOM_MEDIA_TYPES)[number] =>
  (CUSTOM_MEDIA_TYPES as readonly string[]).includes(String(val))

export default defineComponent({
  name: 'CustomBindForm',
  props: {
    /** 资源 ID：绑定接口入参（原 handleCustomBind 里的 props.share.id） */
    shareId: { type: String, required: true },
    /** 绑定后清理误配关联（0926）：父级 purge 开关状态，单向数据流下传 */
    purgeForeignWorks: { type: Boolean, default: true },
    /** 是否挂载表单 DOM；实例常驻以保留草稿 */
    visible: { type: Boolean, default: false }
  },
  emits: ['changed'],
  setup(props, { emit, expose }) {
    const customForm = ref({
      title: '',
      mediaType: 'movie' as 'movie' | 'tv' | 'game' | 'book' | 'comic' | 'software' | 'course' | 'music' | 'other',
      originalTitle: '',
      year: null as number | null,
      posterUrl: '',
      voteAverage: null as number | null,
      genres: '',
      overview: ''
    })
    const customBinding = ref(false)

    const validateCustom = (): string | null => {
      if (!customForm.value.title.trim()) return '请填写影片标题'
      if (
        customForm.value.posterUrl.trim() &&
        !/^https?:\/\//i.test(customForm.value.posterUrl.trim())
      ) {
        return '海报地址必须为 http(s) 开头的完整 URL'
      }
      if (customForm.value.year != null && !Number.isInteger(Number(customForm.value.year))) {
        return '年份必须为整数'
      }
      if (customForm.value.voteAverage != null) {
        const v = Number(customForm.value.voteAverage)
        if (Number.isNaN(v) || v < 0 || v > 10) return '评分范围为 0-10'
      }
      return null
    }

    const handleCustomBind = async () => {
      const error = validateCustom()
      if (error) {
        message.warning(error)
        return
      }
      customBinding.value = true
      try {
        const res = await adminTmdbCustomBind({
          shareId: props.shareId,
          title: customForm.value.title.trim(),
          mediaType: customForm.value.mediaType,
          originalTitle: customForm.value.originalTitle.trim() || null,
          year: customForm.value.year != null ? Number(customForm.value.year) : null,
          posterPath: customForm.value.posterUrl.trim() || null,
          overview: customForm.value.overview.trim() || null,
          voteAverage:
            customForm.value.voteAverage != null ? Number(customForm.value.voteAverage) : null,
          genres: customForm.value.genres
            .split(/[,，、]/)
            .map(s => s.trim())
            .filter(Boolean),
          purgeForeignWorks: props.purgeForeignWorks
        })
        if (res?.isSuccess()) {
          // 成功提示已由 api 层 reqToast（「自定义匹配成功」）统一弹出，这里只通知宿主刷新
          emit('changed')
        }
      } finally {
        // 失败提示由 api 层 reqToast 统一处理（失败 resolve null），这里只负责复位 loading
        customBinding.value = false
      }
    }

    // 底部「保存并绑定」按钮留在父级 footer：暴露状态（ref 经 exposed 代理自动解包）与提交动作
    expose({ customForm, customBinding, handleCustomBind })

    return () => (props.visible ? (
      <div class="tmdb-manual-match-modal__custom-form">
        <div class="form-row">
          <label class="form-row__label">影片标题 *</label>
          <Input
            value={customForm.value.title}
            onUpdate:value={(val: string) => (customForm.value.title = val)}
            placeholder="必填，展示给用户的中文名称"
          />
        </div>
        <div class="form-row">
          <label class="form-row__label">类型</label>
          <Segmented
            value={customForm.value.mediaType}
            onUpdate:value={(val) => {
              // SegmentedValue（string|number）经守卫收窄回 9 类枚举；options 只产枚举值，运行时恒命中
              if (isCustomMediaType(val)) customForm.value.mediaType = val
            }}
            options={[
              { label: '电影', value: 'movie' },
              { label: '剧集', value: 'tv' },
              { label: '游戏', value: 'game' },
              { label: '书籍', value: 'book' },
              { label: '漫画', value: 'comic' },
              { label: '软件', value: 'software' },
              { label: '课程', value: 'course' },
              { label: '音乐', value: 'music' },
              { label: '其他', value: 'other' }
            ]}
          />
        </div>
        <div class="form-row">
          <label class="form-row__label">原名</label>
          <Input
            value={customForm.value.originalTitle}
            onUpdate:value={(val: string) => (customForm.value.originalTitle = val)}
            placeholder="选填，外文原名/日文名"
          />
        </div>
        <div class="form-row form-row--inline">
          <div class="form-field">
            <label class="form-row__label">年份</label>
            <InputNumber
              value={customForm.value.year}
              onUpdate:value={(val: number | null) => (customForm.value.year = val)}
              min={1900}
              max={2999}
              precision={0}
              placeholder="如 2024"
              class="tmdb-manual-match-modal__full-width"
            />
          </div>
          <div class="form-field">
            <label class="form-row__label">评分（0-10）</label>
            <InputNumber
              value={customForm.value.voteAverage}
              onUpdate:value={(val: number | null) => (customForm.value.voteAverage = val)}
              min={0}
              max={10}
              step={0.1}
              placeholder="如 8.5"
              class="tmdb-manual-match-modal__full-width"
            />
          </div>
        </div>
        <div class="form-row">
          <label class="form-row__label">海报地址</label>
          <Input
            value={customForm.value.posterUrl}
            onUpdate:value={(val: string) => (customForm.value.posterUrl = val)}
            placeholder="选填，http(s) 完整图片 URL"
          />
        </div>
        <div class="form-row">
          <label class="form-row__label">类型标签</label>
          <Input
            value={customForm.value.genres}
            onUpdate:value={(val: string) => (customForm.value.genres = val)}
            placeholder="选填，逗号分隔，如：科幻, 冒险"
          />
        </div>
        <div class="form-row">
          <label class="form-row__label">简介</label>
          <Input
            type="textarea"
            value={customForm.value.overview}
            onUpdate:value={(val: string) => (customForm.value.overview = val)}
            placeholder="选填，剧情简介"
            rows={3}
          />
        </div>
      </div>
    ) : null)
  }
})
