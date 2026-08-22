/**
 * AI 摘要 Provider 抽象
 *
 * Story: ENG-104
 * 来源：.docs/08-21/12-Resume-Share-P1交付包.md §3.4
 *
 * 设计原则：
 *   - 抽象接口便于后续替换为 OpenAI / 通义千问 / 文心一言等
 *   - Mock 实现作为默认（不依赖外网、不消耗 token）
 *   - 真实实现接入时只需要替换 getProvider() 返回值
 */

export interface AiSummaryInput {
  /** 简历标题（可选） */
  title?: string | null
  /** 简历 data JSON（任意结构） */
  data?: unknown
  /** 最长摘要字数，默认 200 */
  maxLength?: number
}

export interface AiSummaryResult {
  summary: string
  tokensUsed: number
  providerName: string
}

export interface AiSummaryProvider {
  readonly name: string
  summarize(input: AiSummaryInput): Promise<AiSummaryResult>
}