/** P5 SEO：blog/detail 既有 JSXText 债务清理（改该文件必须 ESLint 0）。 */
import fs from 'node:fs'

const p = 'Z:/frontAndBehind/frontApps/apps/admin/src/views/blog/detail/index.tsx'
let src = fs.readFileSync(p, 'utf8')

const replacements = [
  ['<div class="blog-detail__card-title">相关文章</div>', "<div class=\"blog-detail__card-title\">{t('sharePublic.blog.related')}</div>"],
  ['<span class="blog-related__read">{r.readCount} 阅读</span>', "<span class=\"blog-related__read\">{t('sharePublic.blog.reads', { n: r.readCount })}</span>"],
  ['<Empty description="加载失败，请稍后重试" />', "<Empty description={t('sharePublic.blog.loadFail')} />"],
  ['<Empty description="文章不存在或未发布" />', "<Empty description={t('sharePublic.blog.notFound')} />"],
  ['                  重试\r\n', "                  {t('sharePublic.blog.retry')}\r\n"],
  ['                  返回文章列表\r\n', "                  {t('sharePublic.blog.backToList')}\r\n"],
  ['                    返回文章列表\r\n', "                    {t('sharePublic.blog.backToList')}\r\n"],
  ['<span>{d.readCount} 次阅读</span>', "<span>{t('sharePublic.blog.reads', { n: d.readCount })}</span>"],
  ['<span>约 {readMinutes.value} 分钟</span>', "<span>{t('sharePublic.blog.readMinutes', { n: readMinutes.value })}</span>"],
  ['                        编辑\r\n', "                        {t('sharePublic.blog.edit')}\r\n"],
  ['👍 点赞 {likeCount.value > 0 ? likeCount.value : ""}', "👍 {t('sharePublic.blog.like')} {likeCount.value > 0 ? likeCount.value : ''}"],
  ['★ 收藏 {favoritedCount.value > 0 ? favoritedCount.value : ""}', "★ {t('sharePublic.blog.favorite')} {favoritedCount.value > 0 ? favoritedCount.value : ''}"],
  ['🔗 复制链接', "🔗 {t('sharePublic.blog.copyLink')}"],
  ['<div class="blog-detail__author-desc">攒点工具 · 官方编辑</div>', "<div class=\"blog-detail__author-desc\">{t('sharePublic.blog.officialEditor')}</div>"],
  ['                      他的文章 →\r\n', "                      {t('sharePublic.blog.authorArticles')}\r\n"],
  ['<div class="blog-detail__card-title">目录</div>', "<div class=\"blog-detail__card-title\">{t('sharePublic.blog.toc')}</div>"]
]

const missed = []
for (const [from, to] of replacements) {
  if (!src.includes(from)) {
    missed.push(from)
    continue
  }
  src = src.split(from).join(to)
}
fs.writeFileSync(p, src)
console.log('patched; missed =', missed.length)
missed.forEach((m) => console.log('  MISS', JSON.stringify(m)))
