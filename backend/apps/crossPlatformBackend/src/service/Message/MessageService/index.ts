/**
 * MessageService —— 用户消息盒子（0925）
 *
 * 两个职责：
 * 1. 管理端查询/已读操作（列表 / 未读数 / 标记已读 / 全部已读 / 清空已读）——数据范围锁死本人；
 * 2. notifyTaskEvent：异步任务（SequentialItemJob 体系）的开始/结束事件落库 userMessage 并经
 *    WS user-message:{userId} 实时推给接收人，前端铃铛角标即时 +1、面板头部插入。
 *
 * 进度明细不落库（WS 一次性消费，总线无重放），落库的是任务生命周期回执：
 * 开始（info）/ 结束（success|warning|error，由子任务按汇总判定）。
 */
import { error as logError } from '@/config/log4j'
import messageRepository, { type MessageLevel } from '@/repository/MessageRepository'
import { realtimeEventBus } from '@/realtime/eventBus'
import { createUserMessageEventKey } from '@/realtime/eventKey'

// 分页规范化（AGENTS §17.4 惯例：query 全是字符串，设 max 上限防恶意大分页拖库）
const normalizePage = (value: unknown, fallback: number, max = Number.MAX_SAFE_INTEGER) => {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < 1) return fallback
  return Math.min(Math.floor(parsed), max)
}

export interface TaskEventInput {
  userId: string
  /** 任务类型：link-check / tmdb-enrich / passcode-recovery / file-tree-refresh */
  type: string
  jobId?: string | null
  level: MessageLevel
  title: string
  content?: string | null
}

export interface UserMessagePlain {
  id: string
  userId: string
  type: string
  level: string
  title: string
  content: string | null
  jobId: string | null
  status: number
  readAt: Date | null
  createdAt: Date
}

class MessageService {
  /**
   * 任务事件：落库 + WS 实时推。落库失败只记日志（消息是旁路，不能反过来打断任务）。
   * 返回消息行 id（落库失败返回 null）——SequentialItemJob 用它把开始行升级为「活进度行」
   */
  async notifyTaskEvent(input: TaskEventInput): Promise<string | null> {
    try {
      const row = await messageRepository.create(input)
      const plain = row.get({ plain: true }) as UserMessagePlain
      await realtimeEventBus.publish({
        key: createUserMessageEventKey(input.userId),
        data: plain
      }).catch(() => {})
      return plain.id
    } catch (err: any) {
      logError(`[MessageService] 任务消息落库失败 type=${input.type} userId=${input.userId}: ${err?.message || err}`)
      return null
    }
  }

  /**
   * 进行中消息的进度原位更新（0925 补「刮削进行到哪一步」）：任务开始行的 content
   * 随逐条进度改写（第 N/M 条：标题），行 id 不变并经同 key WS 推最新内容——
   * 前端按 id upsert 原位刷新，不产生新行不加未读。失败只记日志
   */
  async updateTaskProgress(input: {
    messageId: string
    userId: string
    type: string
    jobId?: string | null
    content: string
  }): Promise<void> {
    try {
      const plain = await messageRepository.updateContent(input.messageId, input.userId, input.content)
      if (!plain) return
      await realtimeEventBus.publish({
        key: createUserMessageEventKey(input.userId),
        data: plain
      }).catch(() => {})
    } catch (err: any) {
      logError(`[MessageService] 进度消息更新失败 type=${input.type} messageId=${input.messageId}: ${err?.message || err}`)
    }
  }

  async list(userId: string, opts: { current?: unknown; size?: unknown; status?: unknown }) {
    const current = normalizePage(opts.current, 1)
    const size = normalizePage(opts.size, 20, 100)
    const { records, total } = await messageRepository.listByUser(userId, {
      status: opts.status === 'unread' ? 'unread' : undefined,
      current,
      size
    })
    return { records, total, current, size, pages: Math.ceil(total / size) }
  }

  async unreadCount(userId: string) {
    return messageRepository.unreadCount(userId)
  }

  async markRead(userId: string, ids: string[]) {
    return messageRepository.markRead(userId, ids.filter(Boolean))
  }

  async markAllRead(userId: string) {
    return messageRepository.markAllRead(userId)
  }

  async clearRead(userId: string) {
    return messageRepository.clearRead(userId)
  }
}

export const messageService = new MessageService()
