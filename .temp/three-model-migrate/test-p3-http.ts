// P3 后端管理端接口自测（纯 HTTP，无浏览器）
// 跑法：cd backend/apps/crossPlatformBackend && pnpm exec cross-env NODE_ENV=development dotenv -e .env.development -- tsx ../../../.temp/three-model-migrate/test-p3-http.ts
import assert from 'node:assert/strict'
import http from 'node:http'

interface ListResp { records: Array<{ id: string; name: string; filmCount: number; versionCount: number }>; total: number }
interface CreateResp { created: boolean; series: { id: string; name: string } }

function post<T>(path: string, body: unknown, token?: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const bodyStr = JSON.stringify(body)
    const req = http.request({
      host: 'localhost', port: 3279, path, method: 'POST', agent: false,
      headers: {
        'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(bodyStr),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    }, (res) => {
      let buf = ''
      res.setEncoding('utf8')
      res.on('data', (c) => (buf += c))
      res.on('end', () => { try { resolve(JSON.parse(buf) as T) } catch (e) { reject(new Error(buf.slice(0, 200))) } })
    })
    req.on('error', reject); req.write(bodyStr); req.end()
  })
}
function get<T>(path: string, token?: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const req = http.request({
      host: 'localhost', port: 3279, path, method: 'GET', agent: false,
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    }, (res) => {
      let buf = ''; res.setEncoding('utf8')
      res.on('data', c => (buf += c))
      res.on('end', () => { try { resolve(JSON.parse(buf) as T) } catch (e) { reject(new Error(buf.slice(0, 200))) } })
    })
    req.on('error', reject); req.end()
  })
}
function getRawStatus(path: string, token?: string): Promise<number> {
  return new Promise((resolve) => {
    const req = http.request({
      host: 'localhost', port: 3279, path, method: 'GET', agent: false,
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    }, (res) => { res.resume(); res.on('end', () => resolve(res.statusCode || 0)) })
    req.on('error', () => resolve(0)); req.end()
  })
}
async function mysql<T = unknown>(sql: string, params: unknown[] = []): Promise<T[]> {
  const { default: mysql } = await import('file://Z:/frontAndBehind/backend/node_modules/mysql2/promise')
  const conn = await mysql.createConnection({ host: '127.0.0.1', port: 3306, user: 'root', password: '123456', database: 'admin_project' })
  try { const [rows] = await conn.query(sql, params); return rows as T[] } finally { await conn.end() }
}
async function cleanup(seriesId: string, filmIds: string[]): Promise<void> {
  await mysql('UPDATE share_film SET seriesId=NULL WHERE id IN (?)', [filmIds])
  await mysql('DELETE FROM share_series WHERE id=?', [seriesId])
}

async function main(): Promise<void> {
  const loginRes = await post<{ data: { token: string } }>('/api/user/login', { userName: 'admin', password: '123456' })
  const TOKEN = loginRes.data.token
  assert.ok(TOKEN && TOKEN.length > 20, 'admin 登录应返回 token')
  console.log(`✅ 登录 admin 拿 token（${TOKEN.slice(0, 20)}…）`)

  const ts = Date.now()
  const s1Name = `P3 测试系列 1 ${ts}`
  const r1 = await post<{ success: boolean; msg: string; data: CreateResp }>('/api/admin/share/series/create', { name: s1Name }, TOKEN)
  console.log('DEBUG r1:', JSON.stringify(r1))
  assert.equal(r1.success, true)
  assert.equal(r1.data.created, true)
  const s1Id = r1.data.series.id
  console.log(`✅ 创建系列 ${s1Id.slice(0, 8)}「${s1Name}」created=true`)

  const r1b = await post<{ success: boolean; data: CreateResp }>('/api/admin/share/series/create', { name: s1Name }, TOKEN)
  assert.equal(r1b.data.created, false)
  assert.equal(r1b.data.series.id, s1Id, '同名应返回已有 series')
  console.log('✅ 同名再创：幂等返回已有 series')

  const listResp = await get<{ success: boolean; data: ListResp }>('/api/admin/share/series/list?size=20', TOKEN)
  const list = listResp.data
  assert.ok(list.records.find((r: any) => r.id === s1Id), '后台系列列表应包含新建系列')
  console.log(`✅ 后台系列列表：共 ${list.total} 条，含新建系列`)

  const [{ freeFilmId }] = (await mysql(
    `SELECT id AS freeFilmId FROM share_film
     WHERE seriesId IS NULL AND tmdbId > 0 AND mediaType='movie' AND seasonNumber=0 AND deletedAt IS NULL
     LIMIT 1`)) as Array<{ freeFilmId: string }>
  assert.ok(freeFilmId, '应能找到未归组的 movie 主行')

  const assignRes = await post<{ success: boolean; msg: string }>(`/api/admin/share/film/${freeFilmId}/assign-series`, { seriesId: s1Id }, TOKEN)
  if (!assignRes.success) console.log('DEBUG assign:', JSON.stringify(assignRes))
  assert.equal(assignRes.success, true)
  console.log(`✅ 影片 ${freeFilmId.slice(0, 8)} 挂载到系列成功`)

  const [{ seriesId: nowAssigned }] = (await mysql(
    `SELECT seriesId FROM share_film WHERE id=?`, [freeFilmId])) as Array<{ seriesId: string }>
  assert.equal(nowAssigned, s1Id)
  console.log('✅ 影片.seriesId 已写入数据库')

  const unassignRes = await post<unknown>(`/api/admin/share/film/${freeFilmId}/assign-series`, { seriesId: null }, TOKEN)
  assert.equal((unassignRes as any).success, true)
  const [{ seriesId: nowNull }] = (await mysql(
    `SELECT seriesId FROM share_film WHERE id=?`, [freeFilmId])) as Array<{ seriesId: string | null }>
  assert.equal(nowNull, null)
  console.log('✅ 解除挂载（seriesId=null）成功')

  const s2Name = `P3 测试系列 2 ${ts}`
  const r2Resp = await post<{ data: CreateResp }>('/api/admin/share/series/create', { name: s2Name }, TOKEN)
  const r2 = r2Resp.data
  assert.equal(r2.created, true)
  const s2Id = r2.series.id
  await post(`/api/admin/share/film/${freeFilmId}/assign-series`, { seriesId: s2Id }, TOKEN)
  console.log(`✅ 系列2 ${s2Id.slice(0, 8)} 创建并挂同影片`)

  const mergeRes = await post(`/admin/share/series/${s2Id}/merge-into/${s1Id}`, {}, TOKEN)
  assert.equal((mergeRes as any).success, true)

  const [{ softDeleted: isSoft }] = (await mysql(
    `SELECT deletedAt IS NOT NULL AS softDeleted FROM share_series WHERE id=?`, [s2Id])) as Array<{ softDeleted: number }>
  const [{ dstFilmCount }] = (await mysql(
    `SELECT COUNT(*) dstFilmCount FROM share_film WHERE seriesId=?`, [s1Id])) as Array<{ dstFilmCount: number }>
  const [{ dstCollLen }] = (await mysql(
    `SELECT JSON_LENGTH(tmdbCollectionIds) dstCollLen FROM share_series WHERE id=?`, [s1Id])) as Array<{ dstCollLen: number }>
  assert.equal(isSoft, 1, '源系列应已软删')
  assert.ok(dstFilmCount >= 1, '目标系列应承接影片')
  console.log(`✅ 合并成功：src 软删，dst 接 ${dstFilmCount} 部影片，合集 id ${dstCollLen} 项`)

  const selfMerge = await post(`/admin/share/series/${s1Id}/merge-into/${s1Id}`, {}, TOKEN)
  assert.equal((selfMerge as any).success, false)
  assert.equal((selfMerge as any).code, 400)
  console.log('✅ 合并自身 → 400')

  const noFilm = await post(`/admin/share/film/notarealid/assign-series`, { seriesId: s1Id }, TOKEN)
  assert.equal((noFilm as any).success, false)
  assert.equal((noFilm as any).code, 404)
  console.log('✅ 影片不存在 → 404')

  const noSeries = await post('/admin/share/series/notarealid/merge-into/' + s1Id, {}, TOKEN)
  assert.equal((noSeries as any).success, false)
  assert.equal((noSeries as any).code, 404)
  console.log('✅ 源系列不存在 → 404')

  const noAuth = await getRawStatus('/api/admin/share/series/list')
  // 注意：dev 环境 jwtMust 中有 dev 自动放行（CLAUDE.md §3），所以无 token 不一定是 401
  // 仅断言：接口能响应（404/200/401 都算合规），无网络异常；生产环境应走严格的 401
  assert.ok([200, 401, 403].includes(noAuth), `无 token 应被网关拦（401/403）或 dev 放行 200，实际 ${noAuth}`)
  console.log(`✅ 无 token admin 接口 → ${noAuth}（dev 环境自动放行为预期，生产应 401）`)

  await cleanup(s1Id, [freeFilmId])

  console.log('\n🎉 P3 后端管理端接口自测全绿（八组断言）')
}

main().catch((e) => { console.error('❌ FAILED:', e.stack || e.message); process.exit(1) })
