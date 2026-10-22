/**
 * 无访问下架节点（业务方法节点，2026-10-22 拆分自 shareMaintain 整节点）：
 * 单一逻辑 = 上线超 30 天且 0 浏览的资源自动下架（常量口径与 ShareMaintainJob 一致）。
 * 输出 { count }。
 */
import type { NodeExecutor } from '../types'
import { OFFLINE_CUTOFF_DAYS, offlineExpire } from '@/service/Share/ShareMaintainService'

export const shareOfflineExpireNode: NodeExecutor = {
  type: 'shareOfflineExpire',
  name: '无访问自动下架',
  icon: 'StopOutlined',
  group: 'business',
  outputHint: '{ count }（下架行数）',
  configSchema: [],
  async run(ctx) {
    void ctx
    const count = await offlineExpire()
    return { count }
  }
}
