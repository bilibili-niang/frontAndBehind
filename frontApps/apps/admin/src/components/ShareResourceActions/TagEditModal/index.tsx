/**
 * TagEditModal - 分享资源「编辑标签」弹窗（自 ShareResourceActions/index.tsx 原样迁出）
 *
 * - 弹窗 JSX + 按类型分组勾选表单 + 爬虫锁定规则判断 + 覆盖式保存调用随迁
 * - 保存成功后 emit('saved')，由父级（ShareResourceActions）回调宿主刷新
 * - open() 时序与迁出前一致：回填当前勾选 → 拉取标签类型 → 加载完成后再显示弹窗
 * - 样式沿用页面级 index.scss 的 share-resource-actions__tag-* 类名（父组件已引入），不新建 scss
 */
import { computed, defineComponent, ref, type PropType } from 'vue'
import { Modal, message } from '@pkg/ui'
import {
  getShareTagTypes,
  setShareTags,
  type ShareItem,
  type ShareTagItem,
  type ShareTagTypeItem
} from '@/api/share'

export default defineComponent({
  name: 'TagEditModal',
  props: {
    record: { type: Object as PropType<ShareItem>, required: true }
  },
  emits: ['saved'],
  setup(props, { emit, expose }) {
    const visible = ref(false)
    const savingTags = ref(false)
    const tagTypes = ref<ShareTagTypeItem[]>([])
    const selectedTagIds = ref<string[]>([])
    // 爬取来源的「网盘资源」是默认类型，前端禁止取消（后端 setShareTags 亦有守卫）
    const isCrawlSource = computed(() => props.record.sourceType === 'crawl')
    const isTagLocked = (tag: ShareTagItem) => isCrawlSource.value && tag.name === '网盘资源'

    /** 打开弹窗（父级经 ref 调用）：先回填并拉取类型，加载完成后再显示（保持迁出前时序） */
    const open = async () => {
      selectedTagIds.value = (props.record.tags ?? []).map(t => t.id)
      // getShareTagTypes 是裸 reqResolve：失败 reject 且 api 层无 toast，必须 catch 后提示
      try {
        const res = await getShareTagTypes()
        if (res?.isSuccess()) tagTypes.value = res.getData() ?? []
      } catch {
        message.error('标签类型加载失败，请重试')
      }
      visible.value = true
    }

    const toggleTag = (tag: ShareTagItem) => {
      if (isTagLocked(tag)) return
      const index = selectedTagIds.value.indexOf(tag.id)
      if (index > -1) selectedTagIds.value.splice(index, 1)
      else selectedTagIds.value.push(tag.id)
    }

    const saveTags = async () => {
      savingTags.value = true
      try {
        const res = await setShareTags(props.record.id, selectedTagIds.value)
        if (res?.isSuccess()) {
          message.success('标签已保存')
          visible.value = false
          emit('saved')
        } else {
          // 保存失败（如资源已不存在）必须给出提示，不能静默留在弹窗里
          message.error('标签保存失败，请刷新页面后重试')
        }
      } finally {
        savingTags.value = false
      }
    }

    expose({ open })

    return () => (
      <Modal
        open={visible.value}
        title="编辑标签"
        width={560}
        okText="保存"
        cancelText="取消"
        confirmLoading={savingTags.value}
        onOk={saveTags}
        onCancel={() => (visible.value = false)}
      >
        <div class="share-resource-actions__tag-groups">
          {isCrawlSource.value && (
            <p class="share-resource-actions__tag-lock-hint">
              「网盘资源」为爬取资源默认类型，不可取消
            </p>
          )}
          {tagTypes.value.map(type => (
            <div key={type.id} class="share-resource-actions__tag-group">
              <div class="share-resource-actions__tag-group-name">{type.name}</div>
              <div class="share-resource-actions__tag-options">
                {type.tags.map(tag => {
                  const locked = isTagLocked(tag)
                  return (
                    <button
                      type="button"
                      key={tag.id}
                      class={[
                        'share-resource-actions__tag-option',
                        {
                          'share-resource-actions__tag-option--active': locked || selectedTagIds.value.includes(tag.id),
                          'share-resource-actions__tag-option--locked': locked
                        }
                      ]}
                      disabled={locked}
                      title={locked ? '爬取资源默认类型，不可取消' : undefined}
                      onClick={() => toggleTag(tag)}
                    >
                      {tag.name}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </Modal>
    )
  }
})
