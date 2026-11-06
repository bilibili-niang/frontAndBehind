/**
 * BlogArticleService 单元测试（方案 §5 svc 矩阵：状态流转纯逻辑 + markdown 纯函数 + 参数组装）
 *
 * 覆盖：
 *   ① countWords：代码块/图片/链接/markdown 符号/空白剥离
 *   ② excerptFromMarkdown：去格式截 120 字（服务端摘要兜底口径）
 *   ③ normalizePageSize：非法兜底 / 上限钳制 / 小数取整
 *   ④ getPublicDetail：未发布不存在 404；命中后阅读数原子自增回填
 *   ⑤ getOwnArticle：404 / 他人 403 / 本人通过
 *   ⑥ create：summary 自动截取、非法 category 置空、发布态固化 publishedAt、标签重建触发
 *   ⑦ update：草稿→发布补首次发布时间；已发布不再覆盖；标签重建仅在有 tagIds 时触发
 *   ⑧ remove：归属校验后软删
 * 手法：BlogArticle 模型静态方法 / blogExtendService 对象方法就地补丁；零真实写库。
 *
 * 运行：cd backend/apps/crossPlatformBackend && pnpm test:unit
 * （单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/service/BlogArticleService.test.ts）
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'

import BlogArticle, { BLOG_STATUS } from '../../../../apps/crossPlatformBackend/src/schema/blog/BlogArticle'
import {
  blogArticleService,
  countWords,
  normalizePageSize,
  excerptFromMarkdown
} from '../../../../apps/crossPlatformBackend/src/service/Blog/BlogArticleService'
import { blogExtendService } from '../../../../apps/crossPlatformBackend/src/service/Blog/BlogExtendService'
import { BusinessError } from '../../../../apps/crossPlatformBackend/src/utils'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

function patch(obj: any, key: string, fake: unknown): () => void {
  const original = obj[key]
  obj[key] = fake
  return () => {
    obj[key] = original
  }
}

function patcher() {
  const fns: Array<() => void> = []
  return {
    add(obj: any, key: string, fake: unknown) {
      fns.push(patch(obj, key, fake))
    },
    restore() {
      for (const fn of fns.reverse()) fn()
    }
  }
}

function fakeRow(plain: Record<string, unknown>) {
  // get({plain:true}) 供详情读取面；authorId 等直接属性供归属校验读取面（getOwnArticle 直读字段）
  return { get: () => plain, authorId: plain.authorId }
}

test('① countWords 剥离代码块/图片/链接/markdown 符号与空白', () => {
  assert.equal(countWords(''), 0)
  assert.equal(countWords('纯文本六字'), 5)
  assert.equal(countWords('# 标题\n\n正文**加粗**_斜体_'), '标题正文加粗斜体'.length)
  assert.equal(countWords('```js\nconst x = 1;\n```之后'), '之后'.length, '围栏代码块整体剔除')
  assert.equal(countWords('看[链接文字](https://x.com)与![图](https://y.png)'), '看链接文字与'.length)
  // 契约事实：countWords 仅剥代码块/图片/链接/强调符号/空白；列表标记「-」与标题「#」不剥（标题剥离在 excerptFromMarkdown）
  assert.equal(countWords('- 列表项\n> 引用行'), '-列表项引用行'.length)
  assert.equal(countWords('多   段\t空白\n折叠'), '多段空白折叠'.length)
})

test('② excerptFromMarkdown 去格式并截断 120 字', () => {
  const long = '字'.repeat(200)
  assert.equal(excerptFromMarkdown(long).length, 120)
  assert.equal(excerptFromMarkdown('# 标题\n正文'), '标题 正文', '标题剥离后换行折叠为单空格')
  assert.equal(excerptFromMarkdown('> 引用\n- 列表 [文字](http://x)'), '引用 列表 文字')
  assert.equal(excerptFromMarkdown('带   \n 空白 的 文'), '带 空白 的 文', '空白折叠为单空格而非全删')
})

test('③ normalizePageSize 三分支', () => {
  assert.equal(normalizePageSize('abc', 20), 20)
  assert.equal(normalizePageSize(undefined, 20), 20)
  assert.equal(normalizePageSize(0, 20), 20)
  assert.equal(normalizePageSize(-3, 20), 20)
  assert.equal(normalizePageSize('7.9', 20), 7)
  assert.equal(normalizePageSize('500', 20), 100, '默认上限 100')
  assert.equal(normalizePageSize('500', 20, 50), 50, '自定义上限')
  assert.equal(normalizePageSize('30', 20), 30)
})

test('④ getPublicDetail：未发布不存在抛 404；命中后阅读数自增回填', async () => {
  const p = patcher()
  p.add(BlogArticle as any, 'findOne', async () => null)
  try {
    await assert.rejects(
      () => blogArticleService.getPublicDetail('a-miss'),
      (err: any) => {
        assert.ok(err instanceof BusinessError)
        assert.equal(err.code, 404)
        return true
      }
    )
  } finally {
    p.restore()
  }

  const p2 = patcher()
  const increments: any[] = []
  p2.add(BlogArticle as any, 'findOne', async () => fakeRow({ id: 'a1', title: 't', readCount: 9 }))
  p2.add(BlogArticle as any, 'increment', async (...args: any[]) => {
    increments.push(args)
  })
  try {
    const detail = await blogArticleService.getPublicDetail('a1')
    assert.equal(detail.readCount, 10, '返回值回填 +1（Model.increment 原子自增）')
    assert.equal(increments[0][0], 'readCount')
    assert.deepEqual(increments[0][1], { by: 1, where: { id: 'a1' } })
  } finally {
    p2.restore()
  }
})

test('⑤ getOwnArticle：404 / 他人 403 / 本人通过', async () => {
  const p = patcher()
  p.add(BlogArticle as any, 'findOne', async ({ where }: any) =>
    where.id === 'a1' ? fakeRow({ id: 'a1', authorId: 'owner-1' }) : null)
  try {
    await assert.rejects(
      () => blogArticleService.getOwnArticle('ghost', 'owner-1'),
      (err: any) => err.code === 404
    )
    await assert.rejects(
      () => blogArticleService.getOwnArticle('a1', 'intruder'),
      (err: any) => {
        assert.equal(err.code, 403)
        assert.match(err.message, /只能操作自己的文章/)
        return true
      }
    )
    const article = await blogArticleService.getOwnArticle('a1', 'owner-1')
    assert.equal((article as any).authorId, 'owner-1')
  } finally {
    p.restore()
  }
})

test('⑥ create：summary 自动截取、非法 category 置空、发布态固化 publishedAt', async () => {
  const p = patcher()
  const createdAttrs: any[] = []
  p.add(BlogArticle as any, 'create', async (attrs: any) => {
    createdAttrs.push(attrs)
    return { id: 'new-1', ...attrs }
  })
  const tagCalls: any[] = []
  p.add(blogExtendService as any, 'replaceArticleTags', async (articleId: string, tagIds: string[]) => {
    tagCalls.push([articleId, tagIds])
  })
  try {
    await blogArticleService.create({
      authorId: 'u1',
      authorName: '作者',
      payload: { title: 'T', content: '正文内容', status: BLOG_STATUS.PUBLISHED, category: 'not-a-cat', tagIds: ['t1'] }
    })
    const attrs = createdAttrs[0]
    assert.equal(attrs.summary, '正文内容', '未传 summary 时服务端从正文截取')
    assert.equal(attrs.category, '', '白名单外的分类置空')
    assert.ok(attrs.publishedAt instanceof Date, '发布态固化首次发布时间')
    assert.equal(attrs.readCount, 0)
    assert.equal(attrs.wordCount, 0, '未传字数按 0 计')
    assert.deepEqual(tagCalls, [['new-1', ['t1']]])

    await blogArticleService.create({
      authorId: 'u1', authorName: 'a',
      payload: { title: 'D', content: '草稿', status: BLOG_STATUS.DRAFT, wordCount: -5.9 }
    })
    assert.equal(createdAttrs[1].publishedAt, null, '草稿无发布时间')
    assert.equal(createdAttrs[1].wordCount, 0, '负数/小数字数钳 0')
    assert.deepEqual(tagCalls, [['new-1', ['t1']]], '无 tagIds 不触发标签重建')
  } finally {
    p.restore()
  }
})

test('⑦ update：草稿→发布补 publishedAt；已发布不覆盖；summary/category 组装', async () => {
  const p = patcher()
  const updatePayloads: any[] = []
  const article = {
    id: 'a2',
    authorId: 'owner-1',
    status: BLOG_STATUS.DRAFT,
    publishedAt: null,
    category: 'dev',
    wordCount: 100,
    update: async (payload: any) => {
      updatePayloads.push(payload)
    },
    reload: async () => article
  }
  p.add(BlogArticle as any, 'findOne', async () => article)
  p.add(blogExtendService as any, 'replaceArticleTags', async () => {})
  try {
    await blogArticleService.update('a2', 'owner-1', {
      title: 'T2', content: '内容二', status: BLOG_STATUS.PUBLISHED, category: 'not-a-cat', tagIds: []
    })
    const first = updatePayloads[0]
    assert.ok(first.publishedAt instanceof Date, '草稿→发布补首次发布时间')
    assert.equal(first.category, 'dev', '非法分类保留原分类')
    assert.equal(first.summary, '内容二')

    // 已发布文章再更新：不再覆盖 publishedAt
    article.status = BLOG_STATUS.PUBLISHED
    article.publishedAt = new Date('2026-01-01T00:00:00Z')
    await blogArticleService.update('a2', 'owner-1', {
      title: 'T3', content: '内容三', status: BLOG_STATUS.PUBLISHED
    })
    assert.equal(updatePayloads[1].publishedAt, undefined, '已发布不再覆盖发布时间')
    assert.equal(updatePayloads[1].category, 'dev', '未传分类保留原值')
    assert.equal(updatePayloads[1].wordCount, 100, '未传字数保留原值')
  } finally {
    p.restore()
  }
})

test('⑧ remove：归属校验通过后软删', async () => {
  const p = patcher()
  let destroyed = 0
  const article = {
    id: 'a3',
    authorId: 'owner-2',
    destroy: async () => {
      destroyed++
    }
  }
  p.add(BlogArticle as any, 'findOne', async () => article)
  try {
    await blogArticleService.remove('a3', 'owner-2')
    assert.equal(destroyed, 1)
    await assert.rejects(() => blogArticleService.remove('a3', 'intruder'), /只能操作自己的文章/)
    assert.equal(destroyed, 1, '归属校验失败不得删除')
  } finally {
    p.restore()
  }
})

test('⑨ listPublic：tagId 无命中短路返回空页（不触发文章查询）', async () => {
  const p = patcher()
  p.add(BlogArticle as any, 'findAndCountAll', async () => {
    throw new Error('tagId 无命中不应查询文章表')
  })
  const BlogArticleTag = (await import('../../../../apps/crossPlatformBackend/src/schema/blog/BlogArticleTag')).default
  p.add(BlogArticleTag as any, 'findAll', async () => [])
  try {
    const result = await blogArticleService.listPublic({ current: 1, size: 10, tagId: 't-none' })
    assert.deepEqual(result, { records: [], total: 0, current: 1, size: 10 })
  } finally {
    p.restore()
  }
})

test('⑩ listPublic：命中时拼装 tags（attachTags 关联注入）', async () => {
  const p = patcher()
  p.add(BlogArticle as any, 'findAndCountAll', async () => ({
    rows: [fakeRow({ id: 'a1', title: '带标签的文章' }), fakeRow({ id: 'a2', title: '无标签文章' })],
    count: 2
  }))
  const tagMap = new Map([['a1', [{ id: 't1', name: '前端' }]]])
  p.add(blogExtendService as any, 'attachTags', async (ids: string[]) => {
    assert.deepEqual(ids, ['a1', 'a2'])
    return tagMap
  })
  try {
    const result = await blogArticleService.listPublic({ current: 1, size: 10 })
    assert.equal(result.records[0].tags.length, 1)
    assert.equal(result.records[1].tags.length, 0, '无标签文章回填空数组')
    assert.equal(result.total, 2)
  } finally {
    p.restore()
  }
})
