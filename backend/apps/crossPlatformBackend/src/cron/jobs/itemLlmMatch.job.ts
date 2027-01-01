/**
 * 条目 LLM 识别匹配定时任务（2026-12-29）
 *
 * 背景：未匹配条目里有一大批「防爬字母 + 年份」的脏标题（`B便衣警察2025`、`W误杀3 2024`），
 * 靠 cleanTitle 规则洗不动，只有 LLM 还原标准片名后才搜得准。此前只能由管理端手动多选触发
 * （/admin/share/items/llm-match，单次上限 50），存量一千多条得人工点几十轮。
 *
 * 本任务把这条链路搬到服务端常驻：每轮挑一批 eligible 的 pending 条目交给
 * itemLlmMatchJob.startMatch()，跑完自动把条目推向 matched/notFound，pending 自然收敛。
 *
 * 已在跑的批次会被 SequentialItemJob 的 isRunning 拦住（reused），不会叠跑烧配额。
 * 过滤口径与批跑脚本一致：跳过资源包/合集类标题、无绑定边、非 movie/tv；
 * 占位名（纯日期/纯数字）保留在候选里，由 matchOne 按文件树反推作品名，推不出才跳过。
 */
import { Op } from 'sequelize'
import { BaseJob } from './base.job'
import type { JobContext, JobResult, ConfigSchema } from '../types'
import ShareItem, { type ItemKind } from '@/schema/share/ShareItem'
import ShareItemMap from '@/schema/share/ShareItemMap'
import { itemLlmMatchJob } from '@/service/Share/ItemService/ItemLlmMatchJob'
import { info as logInfo } from '@/config/log4j'
import { isBookLikeTitle } from '@/service/Share/MetaEnrichService/bookTitle'

export interface ItemLlmMatchConfig {
  /** 单轮处理条数（服务端单任务上限 50） */
  batchSize: number
}

/** 资源包/合集标题关键词：这类条目永远对不上具体影视，送 LLM 纯烧配额 */
const PACKAGE_TITLE = /更新目录|目录|合集|合辑|资源包|待整理|批量/
const MATCH_KINDS: readonly ItemKind[] = ['movie', 'tv']

export class ItemLlmMatchJob extends BaseJob {
  name = '条目 LLM 自动匹配'
  type = 'itemLlmMatch'
  description =
    '按轮次挑选脏标题未匹配条目，交给 LLM 还原标准片名后多源搜索匹配（服务端常驻，替代手动多选)'

  async execute(config: ItemLlmMatchConfig, context: JobContext): Promise<JobResult> {
    void context
    const batchSize = Math.min(50, Math.max(5, Number(config?.batchSize) || 50))

    // 先取一屏候选（按更新时间倒序，优先处理最近入库的脏标题），再在内存里按口径过滤
    const rows = (await ShareItem.findAll({
      where: {
        matchStatus: 'pending',
        kind: { [Op.in]: MATCH_KINDS as unknown as string[] },
        status: 0
      },
      attributes: ['id', 'title'],
      order: [['updatedAt', 'DESC']],
      limit: 400,
      raw: true
    })) as Array<{ id: string; title: string }>

    // 2027-01-02：占位名（`2027年1月1日`）不再一律剔除——日期包里常藏单部真剧，
    // ItemLlmMatchJob.matchOne 会先按文件树反推唯一作品名，推不出来才跳过（不下发 LLM）。
    // 电子书标题（《书名》(azw3+epub+…)）不在影视匹配范围：交给书籍链，别占配额（2027-01-02）
    const usable = rows.filter(
      (r) => !!String(r.title ?? '').trim()
        && !PACKAGE_TITLE.test(String(r.title))
        && !isBookLikeTitle(String(r.title))
    )
    if (!usable.length) {
      return { success: true, message: '没有可跑的候选（pending 里都是资源包/占位名）', data: { started: 0 } }
    }

    // 无绑定边的条目没有资源证据，LLM 只能凭标题猜，跳过
    const withEdge = await ShareItemMap.findAll({
      where: { itemId: { [Op.in]: usable.map((r) => r.id).slice(0, 200) } },
      attributes: ['itemId'],
      raw: true
    })
    const edged = new Set((withEdge as Array<{ itemId: string }>).map((e) => String(e.itemId)))
    const ids = usable.filter((r) => edged.has(String(r.id))).slice(0, batchSize).map((r) => String(r.id))
    if (!ids.length) {
      return { success: true, message: '候选都没有绑定资源，跳过', data: { started: 0 } }
    }

    const started = await itemLlmMatchJob.startMatch(ids, {
      userId: 'system',
      type: 'item-llm-match',
      label: 'LLM 识别并匹配（定时）'
    })
    logInfo(`[cron] itemLlmMatch 提交 jobId=${started.jobId} total=${started.total} reused=${started.reused}`)
    return {
      success: true,
      message: started.reused
        ? `复用进行中的识别任务（${started.total} 条）`
        : `已提交 ${started.total} 条给 LLM 识别`,
      data: { started: started.total, jobId: started.jobId, reused: started.reused }
    }
  }

  getConfigSchema(): ConfigSchema {
    return {
      fields: [
        { key: 'batchSize', label: '单轮条数(5-50)', type: 'number', default: 50, min: 5, max: 50, required: true }
      ]
    }
  }
}
