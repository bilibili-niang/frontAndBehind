/**
 * ItemEditModal - 条目编辑弹窗
 *
 * 字段：标题(必填)/类型(9 kind)/季号(≥0)/外部来源(下拉含 none)/外部 ID/年份/海报路径/
 * 类型标签(逗号分隔转数组)/简介(textarea)。
 * 409（同键冲突）后端约定文案「同键条目已存在，请改用合并」：
 * 后端以 HTTP 200 + success=false + msg 返回时 reqResolve reject 携带 msg，
 * 真实 4xx 时从 AxiosError.response.data 兜底提取，均直接展示后端 msg 并保持弹窗打开。
 */

import { defineComponent, reactive, ref } from 'vue'
import { Button, Input, InputNumber, Select, message } from '@pkg/ui'
import {
  adminUpdateShareItem,
  type ShareItemAdminRow,
  type ShareItemAdminUpdateInput
} from '@/api/share'
import { KIND_TAG_OPTIONS, ITEM_EXTERNAL_SOURCE_TAG_OPTIONS } from '@/constants/share'

export default defineComponent({
  name: 'AdminShareItemEditModal',
  props: {
    item: { type: Object as () => ShareItemAdminRow, required: true }
  },
  emits: ['success', 'close'],
  setup(props, { emit }) {
    const saving = ref(false)

    // 表单初值取列表行；externalSource 为 null（标题键条目）时下拉显示「无」
    const form = reactive({
      title: props.item.title ?? '',
      kind: props.item.kind ?? 'other',
      seasonNumber: props.item.seasonNumber ?? 0,
      externalSource: props.item.externalSource ?? 'none',
      externalId: props.item.externalId ?? '',
      year: props.item.year,
      posterPath: props.item.posterPath ?? '',
      overview: props.item.overview ?? '',
      // genres 数组 ↔ 逗号分隔文本（编辑用）
      genresText: (props.item.genres ?? []).join(', ')
    })

    const handleSave = async () => {
      if (!form.title.trim()) {
        message.warning('标题必填')
        return
      }
      saving.value = true
      try {
        const payload: ShareItemAdminUpdateInput = {
          title: form.title.trim(),
          kind: form.kind,
          seasonNumber: form.seasonNumber ?? 0,
          // 「无」= 清除外部来源（标题键条目），传 null 与行结构 externalSource: string | null 对齐
          externalSource:
            form.externalSource && form.externalSource !== 'none' ? form.externalSource : null,
          externalId: form.externalId.trim() || null,
          year: form.year ?? null,
          posterPath: form.posterPath.trim() || null,
          overview: form.overview.trim() || null,
          // 逗号分隔输入转数组（兼容中文逗号；全空 = 清空类型标签）
          genres: form.genresText
            .split(/[,，]/)
            .map((s) => s.trim())
            .filter(Boolean)
        }
        // 成功/失败提示由 reqToast 统一处理；失败返回 null 不再回调节目（409 同键冲突等展示后端 msg）
        const res = await adminUpdateShareItem(props.item.id, payload).reqToast({
          successMsg: '保存成功',
          errorMsg: '保存失败'
        })
        if (!res) return
        emit('success')
        emit('close')
      } finally {
        saving.value = false
      }
    }

    return () => (
      <div class="admin-share-items-edit">
        <div class="admin-share-items-edit__grid">
          <label class="admin-share-items-field admin-share-items-field--full">
            <span class="admin-share-items-field__label">标题</span>
            <Input
              value={form.title}
              onUpdate:value={(v: string) => (form.title = v)}
              placeholder="必填，展示给用户的条目名"
              maxlength={200}
            />
          </label>
          <label class="admin-share-items-field">
            <span class="admin-share-items-field__label">类型</span>
            <Select
              modelValue={form.kind}
              onUpdate:modelValue={(v: string) => (form.kind = v)}
              options={KIND_TAG_OPTIONS}
            />
          </label>
          <label class="admin-share-items-field">
            <span class="admin-share-items-field__label">季号</span>
            <InputNumber
              value={form.seasonNumber}
              onUpdate:value={(v: number | null) => (form.seasonNumber = v ?? 0)}
              min={0}
              precision={0}
              placeholder="0 = 非剧集/整部"
            />
          </label>
          <label class="admin-share-items-field">
            <span class="admin-share-items-field__label">外部来源</span>
            <Select
              modelValue={form.externalSource}
              onUpdate:modelValue={(v: string) => (form.externalSource = v)}
              options={ITEM_EXTERNAL_SOURCE_TAG_OPTIONS}
            />
          </label>
          <label class="admin-share-items-field">
            <span class="admin-share-items-field__label">外部 ID</span>
            <Input
              value={form.externalId}
              onUpdate:value={(v: string) => (form.externalId = v)}
              placeholder="如 TMDB id"
            />
          </label>
          <label class="admin-share-items-field">
            <span class="admin-share-items-field__label">年份</span>
            <InputNumber
              value={form.year}
              onUpdate:value={(v: number | null) => (form.year = v)}
              min={1900}
              max={2999}
              precision={0}
              placeholder="如 2024"
            />
          </label>
          <label class="admin-share-items-field admin-share-items-field--full">
            <span class="admin-share-items-field__label">海报路径</span>
            <Input
              value={form.posterPath}
              onUpdate:value={(v: string) => (form.posterPath = v)}
              placeholder="TMDB 相对路径（/xxx.jpg）或完整图片 URL"
            />
          </label>
          <label class="admin-share-items-field admin-share-items-field--full">
            <span class="admin-share-items-field__label">类型标签</span>
            <Input
              value={form.genresText}
              onUpdate:value={(v: string) => (form.genresText = v)}
              placeholder="逗号分隔，如：科幻, 冒险"
            />
          </label>
          <label class="admin-share-items-field admin-share-items-field--full">
            <span class="admin-share-items-field__label">简介</span>
            <Input
              type="textarea"
              rows={3}
              value={form.overview}
              onUpdate:value={(v: string) => (form.overview = v)}
              placeholder="剧情/内容简介"
            />
          </label>
        </div>
        <div class="admin-share-items-edit__footer">
          <Button onClick={() => emit('close')}>取消</Button>
          <Button type="primary" loading={saving.value} disabled={!form.title.trim()} onClick={handleSave}>
            保存
          </Button>
        </div>
      </div>
    )
  }
})
