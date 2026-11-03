/**
 * 文章编辑页（后台，2026-10-13 博客功能）
 * Tiptap v3 所见即所得（Notion 风格）+ tiptap-markdown 存取 + 粘贴/拖拽图片直传
 * 创建：/blog/edit；编辑：/blog/edit?id=xxx；离开未保存有确认拦截
 */
import { defineComponent, onBeforeUnmount, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import { BubbleMenu } from '@tiptap/vue-3/menus'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { Placeholder } from '@tiptap/extensions/placeholder'
import { Markdown } from 'tiptap-markdown'
import { DeleteOutlined, PictureOutlined } from '@ant-design/icons-vue'
import { Button, Input, message, Modal, Select, Tag } from '@pkg/ui'
import { requestUploadFile, useModal } from '@pkg/core'
import {
    createBlogArticle,
    createBlogTag,
    getBlogManageDetail,
    getBlogManageTags,
    updateBlogArticle,
  } from '@/api/blog'
  import { BLOG_CATEGORIES } from '@/constants/blog'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: '写文章',
  requiresAuth: true,
  role: ['editor', 'admin'],
  hideInMenu: true,
  purePage: true
}

export default defineComponent({
  name: 'BlogEdit',
  setup() {
    const route = useRoute()
    const router = useRouter()

    const articleId = ref(route.query.id ? String(route.query.id) : '')
    const title = ref('')
    const status = ref<0 | 1>(0)
    const dirty = ref(false)
    const saving = ref(false)
    const fileInput = ref<HTMLInputElement>()
    // 对齐掘金发布流程（2026-10-15）：分类/标签/摘要/封面
    const category = ref('')
    const tagIds = ref<string[]>([])
    const summary = ref('')
    const coverUrl = ref('')
    const tagOptions = ref<Array<{ id: string; name: string }>>([])
    const coverInput = ref<HTMLInputElement>()

    // ========== 图片上传（粘贴/拖拽/按钮三路共用；成功后在当前光标处插入） ==========
    const uploadImageFiles = (files: File[]) => {
      files.forEach((file) => {
        const loadingKey = `blog-img-${Date.now()}-${Math.random()}`
        message.loading({ key: loadingKey, content: '图片上传中…', duration: 0 })
        requestUploadFile(file)
          .then((res: { data: { url: string } }) => {
            const url = res.data.url
            editor.value
              ?.chain()
              .focus()
              .setImage({ src: url })
              .run()
            dirty.value = true
            message.success({ key: loadingKey, content: '图片已插入' })
          })
          .catch(() => {
            message.error({ key: loadingKey, content: '图片上传失败，请重试' })
          })
      })
    }

    const uploadCover = (file: File) => {
      const loadingKey = `blog-cover-${Date.now()}`
      message.loading({ key: loadingKey, content: '封面上传中…', duration: 0 })
      requestUploadFile(file)
        .then((res: { data: { url: string } }) => {
          coverUrl.value = res.data.url
          message.success({ key: loadingKey, content: '封面已设置' })
        })
        .catch(() => {
          message.error({ key: loadingKey, content: '封面上传失败，请重试' })
        })
    }

    const onCoverChange = (event: Event) => {
      const file = (event.target as HTMLInputElement).files?.[0]
      if (file?.type.startsWith('image/')) uploadCover(file)
      ;(event.target as HTMLInputElement).value = ''
    }

    const pickCover = () => coverInput.value?.click()

    const loadTagOptions = async () => {
      const res = await getBlogManageTags()
      if (res?.isSuccess()) tagOptions.value = res.getData()
    }

    const pickImageFiles = (fileList: FileList | null | undefined) => {
      const images = Array.from(fileList ?? []).filter((f) => f.type.startsWith('image/'))
      if (images.length > 0) {
        uploadImageFiles(images)
      }
      return images.length > 0
    }

    // ========== Tiptap（markdown 输入规则 + placeholder + 粘贴/拖拽上传） ==========
    const editor = useEditor({
      content: '',
      extensions: [
        StarterKit.configure({
          link: { openOnClick: false }
        }),
        Image,
        Placeholder.configure({
          placeholder: '写点什么吧…输入 "# " 空格快速出标题，"- " 出列表，"> " 出引用'
        }),
        Markdown.configure({
          html: false,
          linkify: true,
          breaks: true
        })
      ],
      editorProps: {
        attributes: {
          class: 'blog-editor__prose'
        },
        handlePaste: (_view: unknown, event: ClipboardEvent) => pickImageFiles(event.clipboardData?.files),
        handleDrop: (_view: unknown, event: DragEvent) => pickImageFiles(event.dataTransfer?.files)
      },
      onUpdate: () => {
        dirty.value = true
      }
    })

    onBeforeUnmount(() => {
      editor.value?.destroy()
    })

    // ========== 链接弹窗（useModal 命令式，Input 受控 ref 才会重渲染） ==========
    const openLinkModal = () => {
      if (!editor.value) return
      const linkUrl = ref('')
      let modal: { close?: () => void } | null = null
      const apply = () => {
        const href = linkUrl.value.trim()
        if (!href) {
          message.warning('请输入链接地址')
          return
        }
        editor.value?.chain().focus().extendMarkRange('link').setLink({ href }).run()
        dirty.value = true
        modal?.close?.()
      }
      modal = useModal({
        title: '插入链接',
        width: 460,
        content: () => (
          <div class="blog-editor__link-modal">
            <Input
              value={linkUrl.value}
              onUpdate:value={(v: string) => (linkUrl.value = v)}
              placeholder="https://…"
              onPressEnter={() => apply()}
            />
          </div>
        ),
        actions: () => (
          <>
            <Button type="primary" onClick={() => apply()}>
              确定
            </Button>
            <Button onClick={() => modal?.close?.()}>取消</Button>
          </>
        )
      })
    }

    // ========== 存取 ==========
    const persist = async (nextStatus: 0 | 1) => {
      if (!editor.value || saving.value) return
      const content = editor.value.storage.markdown.getMarkdown()
      saving.value = true
      const payload = {
        title: title.value.trim(),
        content,
        status: nextStatus,
        category: category.value || undefined,
        tagIds: tagIds.value,
        summary: summary.value.trim() || undefined,
        coverUrl: coverUrl.value || undefined,
        // 字数：去代码块/markdown 符号后的字符数（与后端口径一致，保存时算好入库）
        wordCount: content
          .replace(/```[\s\S]*?```/g, ' ')
          .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
          .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
          .replace(/[*_~`#>]/g, '')
          .replace(/\s+/g, '').length,
      }
      const res = articleId.value
        ? await updateBlogArticle(articleId.value, payload).reqToast({ successMsg: nextStatus === 1 ? '已发布' : '草稿已保存', errorMsg: '保存失败' })
        : await createBlogArticle(payload).reqToast({ successMsg: nextStatus === 1 ? '已发布' : '草稿已保存', errorMsg: '保存失败' })
      saving.value = false
      // 失败时 reqToast 已弹后端 msg 并返回 null（原实现失败会抛未捕获异常且 saving 卡死）
      if (!res) return
      dirty.value = false
      status.value = nextStatus
      if (!articleId.value) {
        articleId.value = res.getData().id
        router.replace({ path: '/blog/edit', query: { id: res.getData().id } })
      }
    }

    const saveDraft = () => persist(0)

    /** 发布弹窗（对齐掘金创作页）：分类必选 + 标签多选(≤3 可新建) + 摘要 + 封面 */
    const publish = () => {
      if (!title.value.trim()) return
      void loadTagOptions()
      const modalCategory = ref(category.value)
      const modalTags = ref<string[]>([...tagIds.value])
      const modalSummary = ref(summary.value)
      let modal: { close?: () => void } | null = null

      const confirmPublish = async () => {
        if (!modalCategory.value) {
          message.warning('请选择分类')
          return
        }
        if (modalTags.value.length > 3) {
          message.warning('标签最多 3 个')
          return
        }
        // 输入的新标签先幂等创建，换取真实 tagId
        const finalIds: string[] = []
        for (const t of modalTags.value) {
          const known = tagOptions.value.find((o) => o.id === t || o.name === t)
          if (known) {
            finalIds.push(known.id)
          } else {
            const res = await createBlogTag(t)
            if (!res?.isSuccess()) {
              message.error('标签「' + t + '」创建失败')
              return
            }
            finalIds.push(res.getData().id)
          }
        }
        modalTags.value = finalIds
        tagIds.value = finalIds
        category.value = modalCategory.value
        summary.value = modalSummary.value
        modal?.close?.()
        await persist(1)
      }

      modal = useModal({
        title: '发布文章',
        width: 560,
        content: () => (
          <div class="blog-editor__publish">
            <div class="blog-editor__publish-row">
              <span class="blog-editor__publish-label">分类</span>
              <Select
                value={modalCategory.value}
                onUpdate:value={(v: string) => (modalCategory.value = v)}
                options={BLOG_CATEGORIES.map((c) => ({ value: c.key, label: c.name }))}
                placeholder="选择分类（必选）"
                class="blog-editor__publish-control"
              />
            </div>
            <div class="blog-editor__publish-row">
              <span class="blog-editor__publish-label">标签</span>
              <Select
                v-model={modalTags.value}
                mode="tags"
                maxCount={3}
                options={tagOptions.value.map((o) => ({ value: o.id, label: o.name }))}
                placeholder="选择或输入新标签（最多 3 个）"
                class="blog-editor__publish-control"
              />
            </div>
            <div class="blog-editor__publish-row">
              <span class="blog-editor__publish-label">摘要</span>
              <Input
                type="textarea"
                value={modalSummary.value}
                onUpdate:value={(v: string) => (modalSummary.value = v)}
                placeholder="留空则自动截取正文前 120 字"
                maxlength={500}
                autoSize={{ minRows: 2, maxRows: 5 }}
              />
            </div>
            <div class="blog-editor__publish-row">
              <span class="blog-editor__publish-label">封面</span>
              <div class="blog-editor__publish-cover">
                {coverUrl.value ? (
                  <>
                    <img class="blog-editor__publish-cover-img" src={coverUrl.value} alt="封面" />
                    <Button
                      size="small"
                      danger
                      onClick={() => {
                        coverUrl.value = ''
                        dirty.value = true
                      }}
                    >
                      移除
                    </Button>
                  </>
                ) : (
                  <Button size="small" onClick={pickCover}>
                    <PictureOutlined /> 上传封面
                  </Button>
                )}
              </div>
            </div>
          </div>
        ),
        actions: () => (
          <>
            <Button onClick={() => modal?.close?.()}>取消</Button>
            <Button type="primary" loading={saving.value} onClick={confirmPublish}>
              确认发布
            </Button>
          </>
        ),
      })
    }

    const backToManage = () => {
      router.push('/blog/manage')
    }

    const openFilePicker = () => {
      fileInput.value?.click()
    }

    const handleFileChange = (event: Event) => {
      const input = event.target as HTMLInputElement
      pickImageFiles(input.files)
      input.value = ''
    }

    // ========== 编辑回显 ==========
    onMounted(async () => {
      if (!articleId.value) return
      try {
        const res = await getBlogManageDetail(articleId.value)
        if (!res?.isSuccess()) {
          message.error('文章不存在或无权访问')
          backToManage()
          return
        }
        const detail = res.getData()
        title.value = detail.title
        status.value = detail.status === 1 ? 1 : 0
        category.value = detail.category ?? ''
        summary.value = detail.summary ?? ''
        coverUrl.value = detail.coverUrl ?? ''
        tagIds.value = (detail.tags ?? []).map((t: { id: string }) => t.id)
        void loadTagOptions()
        editor.value?.commands.setContent(detail.content)
        dirty.value = false
      } catch {
        // reqResolve 失败 reject（网络错误/5xx）：提示并跳回管理页，不再静默
        message.error('文章加载失败，请重试')
        backToManage()
      }
    })

    // ========== 离开未保存拦截 ==========
    onBeforeRouteLeave((_to, _from, next) => {
      if (!dirty.value) {
        next()
        return
      }
      Modal.confirm({
        title: '离开编辑器',
        content: '当前有未保存的改动，离开后将丢失。确定离开吗？',
        okText: '离开',
        okType: 'danger',
        cancelText: '继续编辑',
        onOk: () => next(),
        onCancel: () => next(false)
      })
    })

    // ========== 选区浮动工具条 ==========
    const bubbleButtons = [
      { key: 'bold', label: 'B', title: '加粗', class: 'blog-editor__bubble-btn--bold', run: () => editor.value?.chain().focus().toggleBold().run(), active: () => editor.value?.isActive('bold') },
      { key: 'italic', label: 'I', title: '斜体', class: 'blog-editor__bubble-btn--italic', run: () => editor.value?.chain().focus().toggleItalic().run(), active: () => editor.value?.isActive('italic') },
      { key: 'strike', label: 'S', title: '删除线', class: 'blog-editor__bubble-btn--strike', run: () => editor.value?.chain().focus().toggleStrike().run(), active: () => editor.value?.isActive('strike') },
      { key: 'code', label: '<>', title: '行内代码', class: 'blog-editor__bubble-btn--code', run: () => editor.value?.chain().focus().toggleCode().run(), active: () => editor.value?.isActive('code') },
      { key: 'link', label: '链接', title: '插入链接', class: '', run: () => openLinkModal(), active: () => editor.value?.isActive('link') }
    ]

    return () => {
      const currentEditor = editor.value
      return (
        <div class="blog-editor">
          <header class="blog-editor__bar">
            <div class="blog-editor__bar-side">
              <Button onClick={backToManage}>返回</Button>
              <Tag color={status.value === 1 ? 'primary' : 'default'}>{status.value === 1 ? '已发布' : '草稿'}</Tag>
              {dirty.value ? <span class="blog-editor__dirty">未保存</span> : null}
            </div>
            <Input
              class="blog-editor__title-input"
              value={title.value}
              onUpdate:value={(v: string) => {
                title.value = v
                dirty.value = true
              }}
              placeholder="输入文章标题…"
              maxLength={200}
            />
            <div class="blog-editor__bar-side blog-editor__bar-actions">
              <Button onClick={openFilePicker}>
                <PictureOutlined />
              </Button>
              <Button onClick={pickCover} title="设置封面">
                封面
              </Button>
              <Button disabled={saving.value || !title.value.trim()} onClick={saveDraft}>
                存草稿
              </Button>
              <Button type="primary" disabled={saving.value || !title.value.trim()} onClick={publish}>
                发布
              </Button>
            </div>
          </header>

          <input
            ref={fileInput}
            class="blog-editor__file-input"
            type="file"
            accept="image/*"
            multiple
            onChange={handleFileChange}
          />
          <input
            ref={coverInput}
            class="blog-editor__file-input"
            type="file"
            accept="image/*"
            onChange={onCoverChange}
          />

          <main class="blog-editor__canvas">
            {currentEditor ? (
              <>
                <BubbleMenu editor={currentEditor}>
                  <div class="blog-editor__bubble">
                    {bubbleButtons.map((btn) => (
                      <button
                        key={btn.key}
                        title={btn.title}
                        class={["blog-editor__bubble-btn", btn.class, btn.active() ? "blog-editor__bubble-btn--active" : ""]}
                        type="button"
                        onMouseDown={(event: MouseEvent) => {
                          event.preventDefault()
                          btn.run()
                        }}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </BubbleMenu>
                <EditorContent editor={currentEditor} class="blog-editor__surface" />
              </>
            ) : null}
          </main>
        </div>
      )
    }
  }
})
