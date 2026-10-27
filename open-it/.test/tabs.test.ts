import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useTabsStore } from '@/stores/tabs'

describe('tabs store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('createTab：新标签激活；同路径幂等激活', () => {
    const s = useTabsStore()
    const t1 = s.createTab('C:\\a.txt', 'a.txt', 'text')
    expect(s.activeId).toBe(t1.id)
    const t2 = s.createTab('C:\\b.md', 'b.md', 'markdown')
    expect(s.tabs).toHaveLength(2)
    expect(s.activeId).toBe(t2.id)
    // 同路径再开 → 返回已有标签，不重复
    const again = s.createTab('C:\\a.txt', 'a.txt', 'text')
    expect(again.id).toBe(t1.id)
    expect(s.tabs).toHaveLength(2)
    expect(s.activeId).toBe(t1.id)
  })

  it('fillSession / failTab（size 回填：hex 视图空白 bug 回归）', () => {
    const s = useTabsStore()
    const t = s.createTab('C:\\a.log', 'a.log', 'text')
    expect(t.size).toBeNull() // 未开会话时无字节数
    s.fillSession('C:\\a.log', 42, 'text', 12345)
    expect(s.tabs[0].sessionId).toBe(42)
    expect(s.tabs[0].size).toBe(12345)
    s.failTab('C:\\a.log', '权限不足')
    expect(s.tabs[0].error).toBe('权限不足')
    expect(t.sessionId).toBe(42)
  })

  it('markMissing：丢失标记 + 错误文案（会话恢复丢文件回归）', () => {
    const s = useTabsStore()
    s.createTab('C:\\gone.txt', 'gone.txt', 'text')
    s.markMissing('C:\\gone.txt', '文件不存在或已被移动')
    expect(s.tabs[0].missing).toBe(true)
    expect(s.tabs[0].error).toBe('文件不存在或已被移动')
    // 普通失败不置 missing（failTab 与 markMissing 语义分离）
    s.createTab('C:\\bad.log', 'bad.log', 'text')
    s.failTab('C:\\bad.log', '权限不足')
    expect(s.tabs[1].missing).toBe(false)
    expect(s.tabs[1].error).toBe('权限不足')
  })

  it('closeTab：压栈；关闭激活标签时激活相邻；popClosed 后进先出', () => {
    const s = useTabsStore()
    const t1 = s.createTab('C:\\1.txt', '1.txt', 'text')
    const t2 = s.createTab('C:\\2.txt', '2.txt', 'text')
    const t3 = s.createTab('C:\\3.txt', '3.txt', 'text')
    // 关闭非激活标签：激活保持不变
    s.closeTab(t2.id)
    expect(s.activeId).toBe(t3.id) // t3 是当前激活（最后创建）
    // 关闭激活标签 → 激活原位置的下一个
    s.activate(t1.id)
    s.closeTab(t1.id)
    expect(s.activeId).toBe(t3.id) // 原位置 0 的下一个是 t3
    s.closeTab(t3.id)
    expect(s.tabs).toHaveLength(0)
    expect(s.activeId).toBeNull()
    expect(s.canReopen).toBe(true)
    expect(s.popClosed()).toEqual({ path: 'C:\\3.txt', name: '3.txt' }) // 后关的先弹
    expect(s.popClosed()).toEqual({ path: 'C:\\1.txt', name: '1.txt' })
    expect(s.popClosed()).toEqual({ path: 'C:\\2.txt', name: '2.txt' })
    expect(s.canReopen).toBe(false)
  })

  it('reorder：拖拽重排', () => {
    const s = useTabsStore()
    s.createTab('C:\\1.txt', '1.txt', 'text')
    s.createTab('C:\\2.txt', '2.txt', 'text')
    s.createTab('C:\\3.txt', '3.txt', 'text')
    s.reorder(0, 2)
    expect(s.tabs.map((t) => t.name)).toEqual(['2.txt', '3.txt', '1.txt'])
  })

  it('reorder：非法参数不动', () => {
    const s = useTabsStore()
    s.createTab('C:\\1.txt', '1.txt', 'text')
    s.createTab('C:\\2.txt', '2.txt', 'text')
    s.reorder(-1, 1)
    s.reorder(0, 5)
    s.reorder(1, 1)
    expect(s.tabs.map((t) => t.name)).toEqual(['1.txt', '2.txt'])
  })
})
