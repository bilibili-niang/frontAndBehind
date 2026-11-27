/** Literal 盲区批 AG：blog/edit + CommentSection + detail Literal 三语化（CRLF）。 */
import fs from 'node:fs'

const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/views/blog/'
const K = 'blog.'
const missed = []
const patch = (file, replacements) => {
  const p = `${root}${file}`
  let src = fs.readFileSync(p, 'utf8')
  for (const [from, to] of replacements) {
    if (!src.includes(from)) {
      missed.push(`${file}: ${JSON.stringify(from)}`)
      continue
    }
    src = src.split(from).join(to)
  }
  fs.writeFileSync(p, src)
  console.log('patched', file)
}

patch('edit/index.tsx', [
  ["import { defineComponent, onBeforeUnmount, onMounted, ref } from 'vue'", "import { defineComponent, onBeforeUnmount, onMounted, ref } from 'vue'\nimport { useI18n } from 'vue-i18n'"],
  ['  setup() {\r\n    const route = useRoute()', `  setup() {\r\n    const { t } = useI18n()\r\n    const route = useRoute()`],
  ["content: '图片上传中…'", `content: t('${K}edit.imgUploading')`],
  ["content: '图片已插入'", `content: t('${K}edit.imgInserted')`],
  ["content: '图片上传失败，请重试'", `content: t('${K}edit.imgUploadFail')`],
  ["content: '封面上传中…'", `content: t('${K}edit.coverUploading')`],
  ["content: '封面已设置'", `content: t('${K}edit.coverSet')`],
  ["content: '封面上传失败，请重试'", `content: t('${K}edit.coverUploadFail')`],
  [`placeholder: '写点什么吧…输入 "# " 空格快速出标题，"- " 出列表，"> " 出引用'`, `placeholder: t('${K}edit.editorPlaceholder')`],
  ["message.warning('请输入链接地址')", `message.warning(t('${K}edit.linkRequired'))`],
  ["title: '插入链接'", `title: t('${K}edit.insertLink')`],
  ['              确定\r\n', `              {t('${K}edit.ok')}\r\n`],
  ['<Button onClick={() => modal?.close?.()}>取消</Button>', `<Button onClick={() => modal?.close?.()}>{t('common.cancel')}</Button>`],
  ["message.success(nextStatus === 1 ? '已发布' : '草稿已保存')", `message.success(nextStatus === 1 ? t('${K}edit.publishedToast') : t('${K}edit.draftSaved'))`],
  ["message.warning('请选择分类')", `message.warning(t('${K}edit.categoryRequired'))`],
  ["message.warning('标签最多 3 个')", `message.warning(t('${K}edit.tagsMax'))`],
  // 循环变量 t 遮蔽翻译函数，改名 tag
  ['        for (const t of modalTags.value) {\r\n          const known = tagOptions.value.find((o) => o.id === t || o.name === t)', '        for (const tag of modalTags.value) {\r\n          const known = tagOptions.value.find((o) => o.id === tag || o.name === tag)'],
  ['            const res = await createBlogTag(t)', '            const res = await createBlogTag(tag)'],
  ["title: '发布文章'", `title: t('${K}edit.publishTitle')`],
  ['<span class="blog-editor__publish-label">分类</span>', `<span class="blog-editor__publish-label">{t('${K}edit.fieldCategory')}</span>`],
  ['placeholder="选择分类（必选）"', `placeholder={t('${K}edit.categoryPlaceholder')}`],
  ['<span class="blog-editor__publish-label">标签</span>', `<span class="blog-editor__publish-label">{t('${K}edit.fieldTags')}</span>`],
  ['placeholder="选择或输入新标签（最多 3 个）"', `placeholder={t('${K}edit.tagsPlaceholder')}`],
  ['<span class="blog-editor__publish-label">摘要</span>', `<span class="blog-editor__publish-label">{t('${K}edit.fieldSummary')}</span>`],
  ['placeholder="留空则自动截取正文前 120 字"', `placeholder={t('${K}edit.summaryPlaceholder')}`],
  ['<span class="blog-editor__publish-label">封面</span>', `<span class="blog-editor__publish-label">{t('${K}edit.fieldCover')}</span>`],
  ['<img class="blog-editor__publish-cover-img" src={coverUrl.value} alt="封面" />', `<img class="blog-editor__publish-cover-img" src={coverUrl.value} alt={t('${K}edit.fieldCover')} />`],
  ['                      移除\r\n', `                      {t('${K}edit.remove')}\r\n`],
  ['<PictureOutlined /> 上传封面', `<PictureOutlined /> {t('${K}edit.uploadCover')}`],
  ['              确认发布\r\n', `              {t('${K}edit.confirmPublish')}\r\n`],
  ['              取消\r\n', `              {t('common.cancel')}\r\n`],
  ["title: '离开编辑器'", `title: t('${K}edit.leaveTitle')`],
  ["content: '当前有未保存的改动，离开后将丢失。确定离开吗？'", `content: t('${K}edit.leaveContent')`],
  ["okText: '离开'", `okText: t('${K}edit.leaveOk')`],
  ["cancelText: '继续编辑'", `cancelText: t('${K}edit.leaveCancel')`],
  ["title: '加粗'", `title: t('${K}edit.bubbleBold')`],
  ["title: '斜体'", `title: t('${K}edit.bubbleItalic')`],
  ["title: '删除线'", `title: t('${K}edit.bubbleStrike')`],
  ["title: '行内代码'", `title: t('${K}edit.bubbleCode')`],
  ["title: '插入链接', class: ''", `title: t('${K}edit.insertLink'), class: ''`],
  ["label: '链接'", `label: t('${K}edit.bubbleLink')`],
  ['<Button onClick={backToManage}>返回</Button>', `<Button onClick={backToManage}>{t('${K}edit.back')}</Button>`],
  ["{status.value === 1 ? '已发布' : '草稿'}", `{status.value === 1 ? t('${K}manage.published') : t('${K}manage.draft')}`],
  ['<span class="blog-editor__dirty">未保存</span>', `<span class="blog-editor__dirty">{t('${K}edit.unsaved')}</span>`],
  ['placeholder="输入文章标题…"', `placeholder={t('${K}edit.titlePlaceholder')}`],
  ['title="设置封面"', `title={t('${K}edit.setCover')}`],
  ['                封面\n', `                {t('${K}edit.fieldCover')}\n`],
  ['                存草稿\n', `                {t('${K}edit.saveDraft')}\n`],
  ['                发布\n', `                {t('${K}edit.publish')}\n`]
])

patch('detail/components/CommentSection/index.tsx', [
  ["import { defineComponent, computed, onMounted, ref } from 'vue'", "import { defineComponent, computed, onMounted, ref } from 'vue'\nimport { useI18n } from 'vue-i18n'"],
  ['  setup(props, { emit }) {\r\n', `  setup(props, { emit }) {\r\n    const { t } = useI18n()\r\n`],
  ['<span class="blog-comments__title">评论（{props.commentCount}）</span>', `<span class="blog-comments__title">{t('${K}comment.title', { n: props.commentCount })}</span>`],
  ['              热门\r\n', `              {t('${K}comment.hot')}\r\n`],
  ['              最新\r\n', `              {t('${K}comment.new')}\r\n`],
  ['placeholder={isLogin() ? "写下你的评论…" : "登录后发表评论"}', `placeholder={isLogin() ? t('${K}comment.composerPlaceholder') : t('${K}comment.loginPlaceholder')}`],
  ['              发表\r\n', `              {t('${K}comment.submit')}\r\n`],
  ['<Empty description="还没有评论，来抢沙发" />', `<Empty description={t('${K}comment.empty')} />`],
  ['👍 {row.likeCount > 0 ? row.likeCount : "赞"}', `👍 {row.likeCount > 0 ? row.likeCount : t('${K}comment.like')}`],
  ['👍 {r.likeCount > 0 ? r.likeCount : "赞"}', `👍 {r.likeCount > 0 ? r.likeCount : t('${K}comment.like')}`],
  ['                    回复\r\n', `                    {t('${K}comment.reply')}\r\n`],
  ['placeholder={`回复 @${replyTarget.value.name}…`}', `placeholder={t('${K}comment.replyPlaceholder', { name: replyTarget.value.name })}`],
  ['                      回复\r\n', `                      {t('${K}comment.reply')}\r\n`],
  ['                        回复\r\n', `                        {t('${K}comment.reply')}\r\n`],
  ['              加载更多评论\r\n', `              {t('${K}comment.loadMore')}\r\n`]
])

patch('detail/index.tsx', [
  ['btn.textContent = "复制"', `btn.textContent = t('${K}detail.copy')`],
  ['btn.textContent = ok ? "已复制" : "复制失败"', `btn.textContent = ok ? t('${K}detail.copied') : t('${K}detail.copyFail')`],
  ['setTimeout(() => (btn.textContent = "复制"), 1500)', `setTimeout(() => (btn.textContent = t('${K}detail.copy')), 1500)`],
  ['await copyText(window.location.href, "链接已复制")', `await copyText(window.location.href, t('${K}detail.linkCopied'))`]
])

console.log('missed =', missed.length)
missed.forEach((m) => console.log('  MISS', m))
