/**
 * 硬删三平台资源：蓝奏云(LANZOU) / 123盘(PAN_123) / 115盘(PAN_115)
 *
 * 2026-10-01 用户需求「移除所有蓝奏云,123盘,115盘的资源,硬删除即可」。
 * 走 /api/admin/share/hard-delete/:id（shareService.adminHardDelete），
 * 级联清理：条目边 + 剩余边数=0 的孤儿条目 + 标签边 + 影片(legacy)边；
 * share_report 按既有语义保留（审计痕迹）。
 *
 * 用法：node purge.mjs [BASE_URL]（默认 http://localhost:3279）
 * 幂等：删完再跑一遍即三平台 total=0、删除 0 条。
 */
const BASE = process.argv[2] || 'http://localhost:3279'
const PLATFORMS = ['LANZOU', 'PAN_123', 'PAN_115']

const login = async () => {
  const res = await fetch(`${BASE}/api/user/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userName: 'icestone', password: 'icestone233' })
  })
  const json = await res.json()
  if (!json.success) throw new Error(`登录失败: ${json.msg}`)
  return json.data.token
}

const listIds = async (token, platform) => {
  const res = await fetch(`${BASE}/api/admin/share/list?platform=${platform}&current=1&size=1000`, {
    headers: { 'Blade-Auth': token }
  })
  const json = await res.json()
  if (!json.success) throw new Error(`列表失败 ${platform}: ${json.msg}`)
  return { ids: json.data.records.map((r) => r.id), total: json.data.total }
}

const hardDelete = async (token, id) => {
  const res = await fetch(`${BASE}/api/admin/share/hard-delete/${id}`, {
    method: 'DELETE',
    headers: { 'Blade-Auth': token }
  })
  const json = await res.json()
  if (!json.success) throw new Error(`硬删失败 ${id}: ${json.msg}`)
  return json.data
}

const run = async () => {
  const token = await login()
  const summary = {}
  for (const platform of PLATFORMS) {
    let { ids, total } = await listIds(token, platform)
    let deleted = 0
    let orphanItems = 0
    while (total > 0) {
      for (const id of ids) {
        const r = await hardDelete(token, id)
        deleted++
        orphanItems += r.orphanItems || 0
      }
      ;({ ids, total } = await listIds(token, platform))
    }
    summary[platform] = { deleted, orphanItems }
    console.log(`[${platform}] 删除 ${deleted} 条，连带孤儿条目 ${orphanItems} 个`)
  }
  console.log('=== 汇总 ===')
  console.log(JSON.stringify(summary, null, 2))
}

run().catch((e) => {
  console.error(e)
  process.exit(1)
})
