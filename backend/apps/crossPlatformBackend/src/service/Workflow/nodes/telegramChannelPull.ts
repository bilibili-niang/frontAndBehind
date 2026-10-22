/**
 * TG 频道拉取节点（业务方法节点，2026-10-22 拆分自 telegramChannel 整节点）：
 * 单一逻辑 = 逐频道拉取 mirror 页 → 解析消息 → 游标增量 → parseResource → 入库 panCrawl。
 * 解析/签名/游标逻辑直接复用 TelegramChannelJob 导出的同源实现（1:1）。
 * 输出 { stats: [{ channel, fetched, parsed, created, skipped, cursor }], hadError }。
 */
import type { NodeExecutor } from '../types'
import { requestWithTimeout } from '@/utils/httpFetch'
import { panCrawlService } from '@/service/PanCrawl/PanCrawlService'
import CronConfigRepository from '@/repository/CronConfigRepository'
import { buildSignedHeaders } from '@/service/Share/MetaProvider/proxySigner'
import {
  MIRROR_BASE_KEY,
  MIRROR_BASE_DEFAULT,
  FETCH_TIMEOUT_MS,
  CURSOR_PREFIX,
  parseChannelPage,
  parseResource
} from '@/cron/jobs/telegramChannel.job'

const cronConfigRepo = new CronConfigRepository()

export const telegramChannelPullNode: NodeExecutor = {
  type: 'telegramChannelPull',
  name: 'TG 频道拉取入库',
  icon: 'SendOutlined',
  group: 'business',
  outputHint: '{ stats: [{ channel, fetched, parsed, created, skipped, cursor }], hadError }',
  configSchema: [
    { key: 'channels', label: '频道列表（逗号分隔）', type: 'text', defaultValue: 'Netdisk_Movies,Aliyun_4K_Movies' }
  ],
  async run(ctx) {
    const channels = String(ctx.config.channels || 'Netdisk_Movies,Aliyun_4K_Movies')
      .split(',')
      .map(c => c.trim().replace(/^@/, ''))
      .filter(Boolean)
    const stats: Array<{ channel: string; fetched: number; parsed: number; created: number; skipped: number; cursor: number }> = []
    let hadError = false
    const mirrorBase = String(
      (await cronConfigRepo.getJson<string>(MIRROR_BASE_KEY, MIRROR_BASE_DEFAULT)) ?? MIRROR_BASE_DEFAULT
    ).replace(/\/$/, '')
    for (const channel of channels) {
      try {
        // 反代需 HMAC 签名（proxySigner 密钥单一数据源 cron_config proxy_secret）
        const signedHeaders = await buildSignedHeaders('GET', mirrorBase, `/s/${channel}`, {})
        const res = await requestWithTimeout(
          `${mirrorBase}/s/${channel}`,
          { headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0', 'accept-language': 'zh-CN,zh;q=0.9', ...signedHeaders } },
          FETCH_TIMEOUT_MS
        )
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const html = await res.text()
        const messages = parseChannelPage(html, channel)
        const cursorKey = `${CURSOR_PREFIX}${channel}`
        const cursor = Number((await cronConfigRepo.getJson<number>(cursorKey, 0)) ?? 0)
        const fresh = messages.filter(m => m.id > cursor).sort((a, b) => a.id - b.id)
        let created = 0
        let skipped = 0
        for (const msg of fresh) {
          const parsed = parseResource(msg.text)
          if (!parsed) {
            skipped++
            continue
          }
          for (const link of parsed.links) {
            try {
              const { created: isCreated } = await panCrawlService.persistResource(
                ctx.runId ? `workflow:${ctx.runId}` : 'workflow',
                parsed.name ?? channel,
                parsed.name ?? channel,
                { url: link.url } as never
              )
              if (isCreated) created++
            } catch {
              // 单链接入库失败不阻断频道内后续链接（对齐 job 原语义）
            }
          }
          await cronConfigRepo.setJson(cursorKey, msg.id)
          stats.push({ channel, fetched: messages.length, parsed: fresh.length, created, skipped, cursor: msg.id })
        }
        if (!fresh.length) stats.push({ channel, fetched: messages.length, parsed: 0, created: 0, skipped: 0, cursor })
      } catch {
        hadError = true
        stats.push({ channel, fetched: 0, parsed: 0, created: 0, skipped: 0, cursor: 0 })
      }
    }
    return { stats, hadError }
  }
}
