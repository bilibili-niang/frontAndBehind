// P3 管理端系列管理 API 补充自测（验证 adminListSeries 的响应字段与权限）
// 跑法：cd backend/apps/crossPlatformBackend && pnpm exec cross-env NODE_ENV=development dotenv -e .env.development -- tsx ../../../.temp/three-model-migrate/test-p3-admin-http.ts
import assert from 'node:assert/strict'
import http from 'node:http'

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

async function main(): Promise<void> {
  // 1. 登录拿 token（用前一次自测同套拿法）
  const postRes = await new Promise<{ data: { token: string } }>((resolve, reject) => {
    const body = JSON.stringify({ userName: 'admin', password: '123456' })
    const req = http.request({
      host: 'localhost', port: 3279, path: '/api/user/login', method: 'POST', agent: false,
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
    }, (res) => { let buf=''; res.setEncoding('utf8'); res.on('data', c => buf+=c); res.on('end', () => { try { resolve(JSON.parse(buf)) } catch { reject(new Error(buf)) } }) })
    req.on('error', reject); req.write(body); req.end()
  })
  const TOKEN = postRes.data.token
  assert.ok(TOKEN && TOKEN.length > 20)
  console.log(`✅ 登录 admin（${TOKEN.slice(0, 20)}…）`)

  // 2. 系列列表：含之前种子（蜘蛛侠）
  const list = await get<{ success: boolean; data: { records: Array<{ id: string; name: string; filmCount: number; versionCount: number; source: string; tmdbCollectionIds: number[] }>; total: number } }>('/api/admin/share/series/list?size=50', TOKEN)
  assert.equal(list.success, true)
  const spider = list.data.records.find((r) => r.name === '蜘蛛侠')
  assert.ok(spider, 'admin 系列列表应含「蜘蛛侠」种子')
  assert.equal(spider.source, 'manual')
  assert.equal(spider.filmCount, 9, '蜘蛛侠应 9 部影片主行')
  assert.equal(spider.versionCount, 29, '蜘蛛侠应 29 版本')
  assert.deepEqual(spider.tmdbCollectionIds, [556, 619622], '多合集合并形态')
  console.log(`✅ admin 系列列表：${list.data.records.length} 条，含蜘蛛侠 9 部/29 版本/2 合集`)

  // 3. 按名过滤
  const filtered = await get<{ success: boolean; data: { records: Array<{ name: string }> } }>(`/api/admin/share/series/list?keyword=${encodeURIComponent('蜘蛛')}&size=10`, TOKEN)
  assert.equal(filtered.success, true)
  assert.ok(filtered.data.records.every((r) => r.name.includes('蜘蛛')))
  console.log(`✅ keyword 过滤：${filtered.data.records.length} 条全含「蜘蛛」`)

  // 4. 创建后能查到
  const ts = Date.now()
  const testName = `P3 admin 自测 ${ts}`
  const createRes = await new Promise<{ data: { created: boolean; series: { id: string; name: string } } }>((resolve, reject) => {
    const body = JSON.stringify({ name: testName })
    const req = http.request({
      host: 'localhost', port: 3279, path: '/api/admin/share/series/create', method: 'POST', agent: false,
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body), Authorization: `Bearer ${TOKEN}` }
    }, (res) => { let buf=''; res.setEncoding('utf8'); res.on('data', c => buf+=c); res.on('end', () => { try { resolve(JSON.parse(buf)) } catch { reject(new Error(buf)) } }) })
    req.on('error', reject); req.write(body); req.end()
  })
  assert.equal(createRes.data.created, true)
  const newId = createRes.data.series.id
  const list2 = await get<{ data: { records: Array<{ id: string }> } }>(`/api/admin/share/series/list?keyword=${encodeURIComponent(testName)}&size=5`, TOKEN)
  assert.ok(list2.data.records.some((r) => r.id === newId), '新建系列应被 keyword 查询到')
  console.log(`✅ 创后即查：series ${newId.slice(0, 8)} 在 keyword 过滤结果中`)

  // 5. 清理
  const mysql = await import('file://Z:/frontAndBehind/backend/node_modules/mysql2/promise')
  const conn = await mysql.createConnection({ host: '127.0.0.1', port: 3306, user: 'root', password: '123456', database: 'admin_project' })
  await conn.query('DELETE FROM share_series WHERE id=?', [newId])
  await conn.end()

  console.log('\n🎉 P3 管理端系列管理 API 自测全绿（4 组断言）')
}

main().catch((e) => { console.error('❌ FAILED:', e.stack || e.message); process.exit(1) })
