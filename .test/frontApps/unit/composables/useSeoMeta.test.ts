/**
 * useSeoMeta 单元测试
 *
 * 测试覆盖：
 * 1. title / description / keywords 基本标签写入
 * 2. og:* / twitter:* / canonical / robots 等社交与控制类标签
 * 3. 响应式参数（getter）
 * 4. 卸载恢复
 * 5. 重复调用幂等性
 * 6. SSR/SSG 安全
 *
 * @see AGENTS.md §10.1 测试文件统一放 .test/ 目录
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, ref } from 'vue'
import { useSeoMeta } from '../../../../frontApps/apps/admin/src/composables/useSeoMeta'

/**
 * 清空 document.head，避免用例之间互相污染
 */
const resetHead = () => {
  document.head.innerHTML = ''
  document.title = ''
}

/**
 * 取出第一个匹配 meta 标签
 */
const getMeta = (attr: string, attrValue: string): HTMLMetaElement | null =>
  document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${attrValue}"]`)

/**
 * 取出 canonical link
 */
const getCanonical = (href: string): HTMLLinkElement | null =>
  document.head.querySelector<HTMLLinkElement>(`link[rel="canonical"][href="${href}"]`)

describe('useSeoMeta', () => {
  let scope: ReturnType<typeof effectScope>

  beforeEach(() => {
    resetHead()
    // 每个用例一个独立 effectScope，便于 afterEach 统一 stop
    scope = effectScope()
  })

  afterEach(() => {
    // 卸载 composable → 触发 onScopeDispose → 恢复原值 / 移除新增标签
    scope.stop()
    resetHead()
  })

  it('应该设置 document.title', async () => {
    scope.run(() => {
      useSeoMeta({
        title: '我的页面',
        description: '页面描述'
      })
    })
    await nextTick()
    expect(document.title).toBe('我的页面')
  })

  it('应该设置 description meta 标签', async () => {
    scope.run(() => {
      useSeoMeta({
        title: '标题',
        description: '这是页面描述'
      })
    })
    await nextTick()
    const meta = getMeta('name', 'description')
    expect(meta).not.toBeNull()
    expect(meta?.getAttribute('content')).toBe('这是页面描述')
  })

  it('应该将 keywords 数组拼接为逗号分隔字符串', async () => {
    scope.run(() => {
      useSeoMeta({
        title: '标题',
        description: '描述',
        keywords: ['简历', '求职', 'Vue']
      })
    })
    await nextTick()
    const meta = getMeta('name', 'keywords')
    expect(meta).not.toBeNull()
    expect(meta?.getAttribute('content')).toBe('简历,求职,Vue')
  })

  it('应该设置 og:* 系列标签', async () => {
    scope.run(() => {
      useSeoMeta({
        title: 'OG 标题',
        description: 'OG 描述',
        url: 'https://example.com/page',
        type: 'article',
        image: 'https://example.com/og.png',
        siteName: '我的站点',
        locale: 'en_US'
      })
    })
    await nextTick()
    expect(getMeta('property', 'og:title')?.getAttribute('content')).toBe('OG 标题')
    expect(getMeta('property', 'og:description')?.getAttribute('content')).toBe('OG 描述')
    expect(getMeta('property', 'og:type')?.getAttribute('content')).toBe('article')
    expect(getMeta('property', 'og:url')?.getAttribute('content')).toBe('https://example.com/page')
    expect(getMeta('property', 'og:image')?.getAttribute('content')).toBe(
      'https://example.com/og.png'
    )
    expect(getMeta('property', 'og:site_name')?.getAttribute('content')).toBe('我的站点')
    expect(getMeta('property', 'og:locale')?.getAttribute('content')).toBe('en_US')
  })

  it('应该设置 twitter:* 系列标签（无图时 card=summary，有图时 summary_large_image）', async () => {
    // 无图
    scope.run(() => {
      useSeoMeta({
        title: 'Twitter 标题',
        description: 'Twitter 描述'
      })
    })
    await nextTick()
    expect(getMeta('name', 'twitter:card')?.getAttribute('content')).toBe('summary')
    expect(getMeta('name', 'twitter:title')?.getAttribute('content')).toBe('Twitter 标题')
    expect(getMeta('name', 'twitter:description')?.getAttribute('content')).toBe('Twitter 描述')
    expect(getMeta('name', 'twitter:image')).toBeNull()

    scope.stop()
    resetHead()

    // 有图
    scope = effectScope()
    scope.run(() => {
      useSeoMeta({
        title: 'Twitter 标题2',
        description: 'Twitter 描述2',
        image: 'https://example.com/tw.png'
      })
    })
    await nextTick()
    expect(getMeta('name', 'twitter:card')?.getAttribute('content')).toBe('summary_large_image')
    expect(getMeta('name', 'twitter:image')?.getAttribute('content')).toBe(
      'https://example.com/tw.png'
    )
  })

  it('应该设置 canonical link 标签', async () => {
    scope.run(() => {
      useSeoMeta({
        title: '标题',
        description: '描述',
        url: 'https://example.com/canonical-path'
      })
    })
    await nextTick()
    const link = getCanonical('https://example.com/canonical-path')
    expect(link).not.toBeNull()
    expect(link?.getAttribute('rel')).toBe('canonical')
  })

  it('应该设置 noindex=true 时输出 noindex,nofollow', async () => {
    scope.run(() => {
      useSeoMeta({
        title: '标题',
        description: '描述',
        noindex: true,
        nofollow: true
      })
    })
    await nextTick()
    // 注意源码拼接为 `${noindex}, ${nofollow}`（逗号后带空格）
    expect(getMeta('name', 'robots')?.getAttribute('content')).toBe('noindex, nofollow')
  })

  it('应该设置 nofollow=true（noindex=false）时输出 index,nofollow', async () => {
    scope.run(() => {
      useSeoMeta({
        title: '标题',
        description: '描述',
        noindex: false,
        nofollow: true
      })
    })
    await nextTick()
    expect(getMeta('name', 'robots')?.getAttribute('content')).toBe('index, nofollow')
  })

  it('应该响应 getter 参数变化并自动更新 meta', async () => {
    const titleRef = ref('初始标题')
    const descRef = ref('初始描述')

    scope.run(() => {
      useSeoMeta(() => ({
        title: titleRef.value,
        description: descRef.value
      }))
    })
    await nextTick()
    expect(document.title).toBe('初始标题')
    expect(getMeta('name', 'description')?.getAttribute('content')).toBe('初始描述')

    // 改 ref，watchEffect 自动重新执行
    titleRef.value = '更新后标题'
    descRef.value = '更新后描述'
    await nextTick()

    expect(document.title).toBe('更新后标题')
    expect(getMeta('name', 'description')?.getAttribute('content')).toBe('更新后描述')
    expect(getMeta('property', 'og:title')?.getAttribute('content')).toBe('更新后标题')
  })

  it('应该支持响应式 ref 参数（直接传 ref 也能 watch 到变化）', async () => {
    // MaybeRefOrGetter：ref 直接传入也能被 toValue 解包
    const optsRef = ref({
      title: 'Ref 标题',
      description: 'Ref 描述'
    })

    scope.run(() => {
      useSeoMeta(optsRef)
    })
    await nextTick()
    expect(document.title).toBe('Ref 标题')
    expect(getMeta('name', 'description')?.getAttribute('content')).toBe('Ref 描述')

    // 整体替换 ref 的 value，watchEffect 自动重新执行
    optsRef.value = {
      title: 'Ref 标题2',
      description: 'Ref 描述2'
    }
    await nextTick()

    expect(document.title).toBe('Ref 标题2')
    expect(getMeta('name', 'description')?.getAttribute('content')).toBe('Ref 描述2')
  })

  it('应该在 keywords 为空数组时不创建 keywords meta', async () => {
    scope.run(() => {
      useSeoMeta({
        title: '标题',
        description: '描述',
        keywords: []
      })
    })
    await nextTick()
    // 空数组不应该触发 keywords spec
    expect(getMeta('name', 'keywords')).toBeNull()
  })

  it('应该在 scope 卸载时恢复原 title 并移除新增的 meta 标签', async () => {
    const originalTitle = '原始标题'
    document.title = originalTitle

    // 先预置一个 description meta
    const originalDesc = document.createElement('meta')
    originalDesc.setAttribute('name', 'description')
    originalDesc.setAttribute('content', '原始描述')
    document.head.appendChild(originalDesc)

    scope.run(() => {
      useSeoMeta({
        title: '临时标题',
        description: '临时描述'
      })
    })
    await nextTick()
    expect(document.title).toBe('临时标题')
    expect(getMeta('name', 'description')?.getAttribute('content')).toBe('临时描述')

    // 卸载
    scope.stop()
    await nextTick()

    // title 应当恢复
    expect(document.title).toBe(originalTitle)
    // 新建的 keywords/og:* 等标签应当被移除
    expect(getMeta('name', 'keywords')).toBeNull()
    expect(getMeta('property', 'og:title')).toBeNull()
    // 已存在的 description meta 应当被还原为原 content（源码行为：卸载时 setAttribute(snapshot.content)）
    // 源码 onUnmounted restore：若 meta 已存在，则 setAttribute(content, snapshot.content)
    expect(getMeta('name', 'description')?.getAttribute('content')).toBe('原始描述')
  })

  it('应该在重复调用 composable 时复用已有 meta 标签（不重复创建）', async () => {
    // 第一次调用
    scope.run(() => {
      useSeoMeta({
        title: '第一次',
        description: '第一次描述'
      })
    })
    await nextTick()
    const descMeta1 = getMeta('name', 'description')
    expect(descMeta1).not.toBeNull()

    // 再次调用同一个 scope（getter 参数变化）
    scope.run(() => {
      useSeoMeta({
        title: '第二次',
        description: '第二次描述'
      })
    })
    await nextTick()

    // 描述 meta 仍然是同一个 DOM 节点（content 已更新）
    const descMeta2 = getMeta('name', 'description')
    expect(descMeta2).toBe(descMeta1)
    expect(descMeta2?.getAttribute('content')).toBe('第二次描述')

    // og:* 描述也只有一个节点
    const ogDescs = document.head.querySelectorAll('meta[property="og:description"]')
    expect(ogDescs.length).toBe(1)
  })

  it('应该在 document.head 不可用时 noop（SSR/SSG 安全）', async () => {
    // 源码判定：typeof document === 'undefined' || !document.head
    // jsdom 不允许 delete document，因此用 Object.defineProperty 模拟 head 为 null
    const originalDescriptor = Object.getOwnPropertyDescriptor(document, 'head')
    Object.defineProperty(document, 'head', {
      configurable: true,
      get: () => null as unknown as HTMLHeadElement
    })

    try {
      expect(() => {
        scope.run(() => {
          useSeoMeta({
            title: 'SSR 标题',
            description: 'SSR 描述'
          })
        })
      }).not.toThrow()

      await nextTick()
      // 没有 document.head 时 noop，不抛错
      expect(true).toBe(true)
    } finally {
      // 恢复原始 head 描述符
      if (originalDescriptor) {
        Object.defineProperty(document, 'head', originalDescriptor)
      }
    }
  })

  it('应该在 watchEffect 触发前已经执行过一次（setup 阶段同步生效）', async () => {
    // 不 await nextTick，直接断言 setup 阶段已写入
    scope.run(() => {
      useSeoMeta({
        title: '同步标题',
        description: '同步描述'
      })
    })

    // 即使没等 microtask，watchEffect 同步执行一次，meta 已存在
    expect(document.title).toBe('同步标题')
    expect(getMeta('name', 'description')?.getAttribute('content')).toBe('同步描述')
  })

  it('应该对响应式 ref 参数变化做正确清理（避免遗留旧 meta）', async () => {
    const urlRef = ref<string | undefined>('https://example.com/v1')

    scope.run(() => {
      useSeoMeta(() => ({
        title: '动态 URL 测试',
        description: 'desc',
        url: urlRef.value
      }))
    })
    await nextTick()
    expect(getCanonical('https://example.com/v1')).not.toBeNull()

    // 切换 URL
    urlRef.value = 'https://example.com/v2'
    await nextTick()
    expect(getCanonical('https://example.com/v2')).not.toBeNull()
    // 新版源码在 apply 时会先 cleanup 旧的 restoreFn（其中 link 是 remove）
    // 旧 link 应当被移除
    expect(getCanonical('https://example.com/v1')).toBeNull()
  })

  it('应该把 console 错误抛出的次数控制在 0（兜底 try/catch）', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    scope.run(() => {
      useSeoMeta({
        title: '错误处理测试',
        description: 'desc'
      })
    })
    await nextTick()
    // 卸载
    scope.stop()
    await nextTick()

    // applySpec 内 try/catch 包了 restoreFn，卸载抛错也不应冒泡
    expect(errorSpy).not.toHaveBeenCalled()
    errorSpy.mockRestore()
  })
})