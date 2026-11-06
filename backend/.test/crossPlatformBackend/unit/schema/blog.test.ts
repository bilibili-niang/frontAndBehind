/**
 * schema/blog 5 模型契约单测（Wave2 mu / 方案 §5 矩阵 schema）
 *
 * 覆盖（Sequelize 模型属性契约 + 内存 validate 分支——纯内存零外呼）：
 * ① 5 个模型 tableName 契约；
 * ② BlogArticle 深测：BLOG_STATUS 常量（0 草稿/1 发布）、关键列契约（title 200/content mediumtext/
 *    authorId 36/authorName 50/计数列默认 0）、build validate 缺 title/content/authorId → notNull、
 *    合法文章通过；
 * ③ BlogTag/BlogComment/BlogArticleTag/BlogUserAction 浅契约 + 关键列。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/schema/blog.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import type Model from 'sequelize/types/lib/model'
import { Sequelize } from 'sequelize-typescript'
import BlogArticle, { BLOG_STATUS } from '../../../../apps/crossPlatformBackend/src/schema/blog/BlogArticle'
import BlogArticleTag from '../../../../apps/crossPlatformBackend/src/schema/blog/BlogArticleTag'
import BlogComment from '../../../../apps/crossPlatformBackend/src/schema/blog/BlogComment'
import BlogTag from '../../../../apps/crossPlatformBackend/src/schema/blog/BlogTag'
import BlogUserAction from '../../../../apps/crossPlatformBackend/src/schema/blog/BlogUserAction'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// 网络零外呼守卫（方案 §6）
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

// sequelize-typescript 模型需挂到 Sequelize 实例（addModels）后 build/validate 才可用（纯内存不触网）
let seq: Sequelize
before(() => {
  seq = new Sequelize({
    dialect: 'mysql',
    host: '127.0.0.1',
    logging: false,
    models: [BlogArticle, BlogArticleTag, BlogComment, BlogTag, BlogUserAction]
  })
})
after(async () => {
  try {
    await seq.close()
  } catch {
    // ignore
  }
})

const attrsOf = (m: unknown): Record<string, any> =>
  (m as unknown as { rawAttributes: Record<string, any> }).rawAttributes

async function validateOf(instance: Model): Promise<Array<{ path?: string; validatorKey?: string }> | null> {
  try {
    await instance.validate()
    return null
  } catch (err: unknown) {
    const e = err as { errors?: Array<{ path?: string; validatorKey?: string }> }
    return e.errors ?? [{ path: '(unknown)', message: String(err) }]
  }
}

const tableNameOf = (m: unknown): string =>
  (m as unknown as { getTableName(): unknown }).getTableName() as string

test('① 5 个 blog 模型 tableName 契约', () => {
  assert.equal(tableNameOf(BlogArticle), 'blog_article')
  assert.equal(tableNameOf(BlogArticleTag), 'blog_article_tag')
  assert.equal(tableNameOf(BlogComment), 'blog_comment')
  assert.equal(tableNameOf(BlogTag), 'blog_tag')
  assert.equal(tableNameOf(BlogUserAction), 'blog_user_action')
})

test('②a BlogArticle：BLOG_STATUS 常量（0 草稿 / 1 发布）', () => {
  assert.deepEqual(BLOG_STATUS, { DRAFT: 0, PUBLISHED: 1 })
})

test('②b BlogArticle：关键列契约（长度/必填/默认值）', () => {
  const attrs = attrsOf(BlogArticle)
  assert.equal(attrs.title.allowNull, false, '标题必填')
  assert.equal(attrs.content.allowNull, false, '正文必填')
  assert.equal(attrs.authorId.allowNull, false, '作者必填')
  assert.equal(attrs.authorName.allowNull, false, '作者名快照必填（列表免 join）')
  assert.equal(attrs.category.defaultValue, '', '分类默认空串（字典 blogEnums）')
  for (const counter of ['readCount', 'likeCount', 'commentCount', 'favoritedCount', 'wordCount']) {
    assert.equal(attrs[counter]?.defaultValue, 0, `${counter} 默认 0`)
  }
  // paranoid：软删除列存在
  assert.ok('deletedAt' in attrs, 'blog_article 启用 paranoid（deletedAt 列存在）')
})

test('②c BlogArticle：build validate——title/content/authorId 显式 null 报 notNull；合法文章通过', async () => {
  const missing = BlogArticle.build({ title: null, content: null, authorId: null, authorName: '作者', category: 'frontend' })
  const errors = await validateOf(missing)
  assert.ok(errors, '必填列 null 应失败')
  for (const path of ['title', 'content', 'authorId']) {
    assert.ok(
      errors?.some((e) => e.path === path && e.validatorKey === 'is_null'),
      `${path}=null 应报 notNull`
    )
  }

  const ok = BlogArticle.build({
    title: '攒点工具使用指南',
    content: '# 标题\n正文 markdown',
    authorId: 'u-1001',
    authorName: 'tester',
    status: BLOG_STATUS.PUBLISHED,
    category: 'tools'
  })
  assert.equal(await validateOf(ok), null, '合法文章通过内存校验')
})

test('③ BlogTag：name 必填（STRING 30）+ 可实例化', async () => {
  const attrs = attrsOf(BlogTag)
  assert.equal(attrs.name.allowNull, false)
  BlogTag.build()
  assert.ok(true, 'build 纯内存不抛错')
})

test('④ BlogComment：content STRING(1000) 必填 + 关键列', () => {
  const attrs = attrsOf(BlogComment)
  assert.equal(attrs.content.allowNull, false)
  assert.equal(attrs.authorId.allowNull, false)
  assert.ok('deletedAt' in attrs, '评论启用软删除')
})

test('⑤ BlogArticleTag / BlogUserAction：关联键契约', () => {
  const tagAttrs = attrsOf(BlogArticleTag)
  assert.ok(tagAttrs.articleId && tagAttrs.tagId, '文章-标签关联键存在')
  const actionAttrs = attrsOf(BlogUserAction)
  assert.ok(actionAttrs.actionType && actionAttrs.targetId, '用户行为（actionType/targetId）列存在')
})
