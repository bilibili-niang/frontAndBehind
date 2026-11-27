/** Literal 盲区批 AF：views/blog/index + manage 三语化（CRLF 文件）。 */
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

patch('index.tsx', [
  ["import { computed, defineComponent, onBeforeUnmount, onMounted, ref } from 'vue'", "import { computed, defineComponent, onBeforeUnmount, onMounted, ref } from 'vue'\nimport { useI18n } from 'vue-i18n'"],
  ['  setup() {\r\n    const router = useRouter()', `  setup() {\r\n    const { t } = useI18n()\r\n    const router = useRouter()`],
  ["{ key: '', label: '推荐' }", `{ key: '', labelKey: '${K}list.tabRecommend' }`],
  ["{ key: 'new', label: '最新' }", `{ key: 'new', labelKey: '${K}list.tabNew' }`],
  ["{ key: 'hot', label: '热门' }", `{ key: 'hot', labelKey: '${K}list.tabHot' }`],
  [
    '              {SORT_TABS.map((t) => (\r\n                <button\r\n                  key={t.key}\r\n                  type="button"\r\n                  class={[\'blog-tabs__item\', activeTabKey.value === t.key && \'blog-tabs__item--active\']}\r\n                  onClick={() => switchTab(t.key)}\r\n                >\r\n                  {t.label}\r\n                </button>\r\n              ))}',
    `              {SORT_TABS.map((tab) => (\r\n                <button\r\n                  key={tab.key}\r\n                  type="button"\r\n                  class={['blog-tabs__item', activeTabKey.value === tab.key && 'blog-tabs__item--active']}\r\n                  onClick={() => switchTab(tab.key)}\r\n                >\r\n                  {t(tab.labelKey)}\r\n                </button>\r\n              ))}`
  ],
  ['<span>{item.readCount} 阅读</span>', `<span>{t('${K}list.reads', { n: item.readCount })}</span>`],
  ['<span>赞 {item.likeCount ?? 0}</span>', `<span>{t('${K}list.likes', { n: item.likeCount ?? 0 })}</span>`],
  ['<span>评 {item.commentCount ?? 0}</span>', `<span>{t('${K}list.comments', { n: item.commentCount ?? 0 })}</span>`],
  ['                  标签筛选 ✕\r\n', `                  {t('${K}list.filterTag')}\r\n`],
  ['                  搜索：{keywordActive.value} ✕\r\n', `                  {t('${K}list.searchTag', { n: keywordActive.value })}\r\n`],
  ['<Empty description="加载失败" />', `<Empty description={t('${K}list.loadFail')} />`],
  ['                    重试\r\n', `                    {t('${K}list.retry')}\r\n`],
  ['<Empty description="暂无文章" />', `<Empty description={t('${K}list.noArticles')} />`],
  ['<span>加载中…</span>', `<span>{t('${K}list.loading')}</span>`],
  ['<div class="blog-feed__state blog-feed__state--end">到底了</div>', `<div class="blog-feed__state blog-feed__state--end">{t('${K}list.end')}</div>`],
  ['placeholder="搜索文章"', `placeholder={t('${K}list.searchPlaceholder')}`],
  ['<div class="blog-aside__card-title">热门文章</div>', `<div class="blog-aside__card-title">{t('${K}list.hotArticles')}</div>`],
  ['<div class="blog-aside__empty">暂无热门</div>', `<div class="blog-aside__empty">{t('${K}list.noHot')}</div>`],
  ['<span class="blog-hot__count">{h.readCount} 阅读</span>', `<span class="blog-hot__count">{t('${K}list.reads', { n: h.readCount })}</span>`],
  ['<div class="blog-aside__card-title">标签云</div>', `<div class="blog-aside__card-title">{t('${K}list.tagCloud')}</div>`],
  ['<div class="blog-aside__empty">暂无标签</div>', `<div class="blog-aside__empty">{t('${K}list.noTags')}</div>`]
])

patch('manage/index.tsx', [
  ["import { defineComponent } from 'vue'", "import { defineComponent } from 'vue'\nimport { useI18n } from 'vue-i18n'"],
  ['  setup() {\r\n    const router = useRouter()', `  setup() {\r\n    const { t } = useI18n()\r\n    const router = useRouter()`],
  ["title: '下架文章'", `title: t('${K}manage.offlineTitle')`],
  ['确定下架文章「{record.title}」吗？下架后 C 端立即不可见。', `{t('${K}manage.offlineBody', { name: record.title })}`],
  ["confirmText: '下架'", `confirmText: t('${K}manage.offlineOk')`],
  ["tip: '删除文章'", `tip: t('${K}manage.deleteTip')`],
  ['确定删除文章「{r.name}」吗？C 端立即不可见。', `{t('${K}manage.deleteBody', { name: r.name })}`],
  ["label: '标题'", `label: t('${K}manage.filterTitle')`],
  ["label: '状态'", `label: t('${K}manage.filterStatus')`],
  ["{ label: '草稿', value: 0 }", `{ label: t('${K}manage.draft'), value: 0 }`],
  ["{ label: '已发布', value: 1 }", `{ label: t('${K}manage.published'), value: 1 }`],
  ["placeholder: '全部'", `placeholder: t('${K}manage.all')`],
  ["title: '标题'", `title: t('${K}manage.filterTitle')`],
  ["title: '状态'", `title: t('${K}manage.filterStatus')`],
  ["{record.status === 1 ? '已发布' : '草稿'}", `{record.status === 1 ? t('${K}manage.published') : t('${K}manage.draft')}`],
  ["title: '阅读'", `title: t('${K}manage.colReads')`],
  ["title: '发布时间'", `title: t('${K}manage.colPublishedAt')`],
  ["title: '更新时间'", `title: t('${K}manage.colUpdatedAt')`],
  ["title: '操作'", `title: t('${K}manage.colActions')`],
  ["title: '编辑'", `title: t('${K}manage.actionEdit')`],
  ["title: '下架'", `title: t('${K}manage.offlineOk')`],
  ["title: '发布'", `title: t('${K}manage.actionPublish')`],
  ["title: '删除'", `title: t('${K}manage.actionDelete')`],
  ['              新建文章\r\n', `              {t('${K}manage.newArticle')}\r\n`]
])

console.log('missed =', missed.length)
missed.forEach((m) => console.log('  MISS', m))
