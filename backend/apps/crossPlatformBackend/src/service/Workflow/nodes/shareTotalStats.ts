/**
 * 资源总数巡检节点（业务方法节点，2026-10-22 拆分自 shareMaintain 整节点）：
 * 单一逻辑 = share 表 count。输出 { total }。
 */
import type { NodeExecutor } from '../types'
import seq from '@/config/db'

export const shareTotalStatsNode: NodeExecutor = {
  type: 'shareTotalStats',
  name: '资源总数巡检',
  icon: 'BarChartOutlined',
  group: 'business',
  outputHint: '{ total }',
  configSchema: [],
  async run(ctx) {
    void ctx
    const ShareModel = seq.models.Share as any
    const total = await ShareModel.count()
    return { total }
  }
}
