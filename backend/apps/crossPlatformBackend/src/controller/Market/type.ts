/**
 * Market 域 DTO（市场情报自动化 Workflow，需求 §7 / 附录 C.6）
 */
import { z } from 'koa-swagger-decorator'
import { commonResponse } from '@/controller/common'

/** 订阅配置整体覆盖（PUT /api/market/subscription） */
export const SubscriptionPutReq = z.object({
  maxAmount: z.number().min(0).max(100000).optional().describe('单笔金额上限（service 层收敛到档位）'),
  mail: z.object({ to: z.array(z.string().max(200)).default([]) }).optional().describe('邮件接收人'),
  sources: z.array(z.string().max(32)).optional().describe('默认源开关清单'),
  primarySource: z.string().max(32).optional().describe('主源 key'),
  directions: z
    .array(
      z.object({
        key: z.string().min(1).max(32).describe('方向 key：tech | bond_dividend_lowvol'),
        label: z.string().max(50).optional(),
        benchmark: z.string().max(32).optional().describe('命中基准 secid（缺省用内置映射）'),
        enabled: z.boolean().optional().describe('方向级总开关（缺省 true）'),
        symbols: z
          .array(
            z.object({
              code: z.string().min(1).max(32).describe('标的代码（secid/基金代码/rate 键）'),
              name: z.string().max(100).optional(),
              type: z.string().max(16).optional().describe('etf | fund | stock | rate'),
              watched: z.boolean().default(true).describe('星标关注：进入 LLM 逐标的研判白名单')
            })
          )
          .default([])
          .describe('标的池（§7 定稿对象数组）'),
        quoteSources: z.array(z.record(z.any())).default([]).describe('行情源配置（透传 marketPull sources）'),
        newsSources: z.array(z.record(z.any())).default([]).describe('新闻源配置（透传 newsPull sources）')
      })
    )
    .min(1)
    .describe('方向配置')
})

/** 手动触发（POST /api/market/run） */
export const MarketRunReq = z.object({
  directionKey: z.string().max(32).optional().describe('缺省=订阅内全部已配置方向'),
  slot: z.enum(['am', 'pm']).optional().describe('缺省：北京 15 点前=am，之后=pm')
})

export const MarketCommonRes = commonResponse()
export const MarketListRes = commonResponse({
  data: z.object({
    records: z.array(z.record(z.any())).default([]),
    total: z.number(),
    current: z.number(),
    size: z.number()
  })
})
