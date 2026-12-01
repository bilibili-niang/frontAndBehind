/**
 * 验收标准 5（缓存一致性）活体验证 —— 权限体系重建需求 §11
 *
 * 要求：改角色授权后，受影响用户 ≤60s 内新权限生效（或下次请求即生效——全清策略下即时）。
 *
 * 环境（2026-12-01 定稿）：
 *   - 后端以 NODE_ENV=production 启动（isDevelopmentEnv=false → dev 回环放行彻底关闭），
 *     dotenv -e .env.development 连远程库——所有请求走 127.0.0.1 也进入真实鉴权链。
 *     起因：本机防火墙丢弃非回环入站，11-30 走查用的局域网 IP 方案失效；
 *     NODE_ENV=production 与生产同口径，比改防火墙/改代码更贴近真实链路。
 *   - 管理写用 icestone（超管）token；受影响用户读用 operator_test token。
 *
 * 三段验证：
 *   0 放行关闭证明：无 token 请求受保护接口 → 401（否则回环放行仍在，结果不可信）
 *   A 基线：operator_test 权限码 = permission:account + user:list，非超管
 *   B 即时性：授权加 user:update → 下一次请求立即可见；移除 → 下一次请求立即消失
 *   C TTL 兜底：绕过服务层直写 role_permissions（不清缓存）→ 短窗内读到旧值（证明缓存生效）
 *     → 62s 后读到新值（TTL ≤60s 兜底成立）→ 恢复并清缓存回基线
 *
 * 用法：cd backend/apps/crossPlatformBackend && pnpm exec tsx ../../../.temp/perm-menu-verify/cache-consistency-verify.mts
 */
const BASE = 'http://127.0.0.1:30033' // NODE_ENV=production 启动时 PORT 取 .env 的 30033（非 3279）
const ROLE_ID = '5097868fa8c34c2bb51f0f7c9487e743' // 角色 operator（11-30 走查数据）
const P_UPDATE = '74d12461c903427487e11d051e191074' // 权限点 user:update（B 段切换用）
const P_DETAIL = '0e2e4caffa994db5b0f94007b085f02d' // 权限点 user:detail（C 段 TTL 用）
const BASELINE_CODES = ['permission:account', 'user:list']

const results = []
function record(name, pass, detail) {
  results.push({ name, pass, detail })
  console.log(`${pass ? 'PASS' : 'FAIL'} | ${name} | ${detail}`)
}

async function req(path, opts = {}) {
  const doFetch = () => fetch(BASE + path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) }
  })
  let lastErr
  for (let i = 0; i < 6; i++) {
    try {
      const res = await doFetch()
      const text = await res.text()
      try { return { status: res.status, body: JSON.parse(text) } } catch { return { status: res.status, body: { raw: text.slice(0, 200) } } }
    } catch (e) { lastErr = e; await new Promise(r => setTimeout(r, 3000)) }
  }
  throw new Error(`请求失败（重试6次）: ${path}: ${lastErr?.message}`)
}

const sleep = (ms) => new Promise(r => setTimeout(r, ms))

function pickToken(data) {
  if (!data || typeof data !== 'object') return null
  for (const k of ['token', 'accessToken', 'bladeAuth', 'jwt', 'authorization']) {
    if (typeof data[k] === 'string' && data[k].length > 20) return data[k]
  }
  const m = JSON.stringify(data).match(/"[A-Za-z0-9._-]{40,}"/)
  return m ? m[0].slice(1, -1) : null
}

async function login(userName, password) {
  const res = await req('/api/user/login', { method: 'POST', body: JSON.stringify({ userName, password }) })
  if (!res.body?.success) throw new Error(`登录失败 ${userName}: ${res.body?.msg}`)
  const token = pickToken(res.body.data)
  if (!token) throw new Error(`登录未取到 token ${userName}: ${JSON.stringify(res.body.data).slice(0, 300)}`)
  return token
}

async function main() {
  // ---------- 0. 放行关闭证明 ----------
  console.log('=== 0. dev 回环放行已关闭（真实鉴权链前提） ===')
  const noTok = await req(`/api/permission/role/${ROLE_ID}`)
  record('0 无 token 请求受保护接口 → 401', noTok.status === 401 || noTok.body?.code === 401, `status=${noTok.status} code=${noTok.body?.code}`)

  // ---------- A. 基线 ----------
  console.log('=== A. 基线 ===')
  const adminToken = await login('icestone', 'icestone233')
  const adminH = { Authorization: `Bearer ${adminToken}`, 'Blade-Auth': adminToken }
  record('A1 icestone 超管登录', true, `token ${adminToken.slice(0, 16)}...`)

  const opToken = await login('operator_test', 'operator123')
  const opH = { Authorization: `Bearer ${opToken}`, 'Blade-Auth': opToken }
  record('A2 operator_test 登录', true, `token ${opToken.slice(0, 16)}...`)

  const roleRes = await req(`/api/permission/role/${ROLE_ID}`, { headers: adminH })
  const baselineIds = roleRes.body?.data?.permissionIds
  if (!Array.isArray(baselineIds) || baselineIds.length === 0) throw new Error(`基线 permissionIds 获取失败: ${JSON.stringify(roleRes.body)}`)
  record('A3 管理端读角色授权', true, `${baselineIds.length} 个叶子 id`)

  const cur0 = await req('/api/permission/current', { headers: opH })
  const codes0 = [...(cur0.body?.data?.permissions || [])].sort()
  const super0 = cur0.body?.data?.isSuperAdmin
  const baseOk = JSON.stringify(codes0) === JSON.stringify([...BASELINE_CODES].sort()) && super0 === false
  record('A4 基线权限码 + 非超管', baseOk, `codes=${JSON.stringify(codes0)} isSuperAdmin=${super0}`)

  // ---------- B. 写后即时生效（全清策略） ----------
  console.log('=== B. 授权变更即时生效 ===')
  const put1 = await req(`/api/permission/role/${ROLE_ID}`, { method: 'PUT', headers: adminH, body: JSON.stringify({ permissionIds: [...baselineIds, P_UPDATE] }) })
  record('B1 超管加授 user:update', put1.body?.success === true, put1.body?.msg || 'ok')

  const cur1 = await req('/api/permission/current', { headers: opH })
  const codes1 = [...(cur1.body?.data?.permissions || [])].sort()
  record('B2 下一次请求立即读到新码（即时生效）', codes1.includes('user:update'), `codes=${JSON.stringify(codes1)}`)

  const put2 = await req(`/api/permission/role/${ROLE_ID}`, { method: 'PUT', headers: adminH, body: JSON.stringify({ permissionIds: baselineIds }) })
  record('B3 超管移除 user:update（恢复基线）', put2.body?.success === true, put2.body?.msg || 'ok')

  const cur2 = await req('/api/permission/current', { headers: opH })
  const codes2 = [...(cur2.body?.data?.permissions || [])].sort()
  record('B4 下一次请求立即回到基线', JSON.stringify(codes2) === JSON.stringify([...BASELINE_CODES].sort()), `codes=${JSON.stringify(codes2)}`)

  // ---------- C. TTL 60s 兜底（绕过服务层直写 → 不清缓存） ----------
  console.log('=== C. TTL 兜底（直写库不经服务层） ===')
  const { createRequire } = await import('node:module')
  const path = await import('node:path')
  const fs = await import('node:fs')
  const req2 = createRequire(path.resolve(process.cwd(), 'package.json'))
  const mysql = req2('mysql2/promise')
  const env = fs.readFileSync(path.resolve(process.cwd(), '.env.development'), 'utf8')
  const g = (k) => (env.match(new RegExp(`^${k}=(.*)$`, 'm')) || [])[1]
  let db
  for (let i = 0; i < 8; i++) {
    try {
      db = await mysql.createConnection({ host: g('DATABASE_HOST'), port: Number(g('DATABASE_PORT')), user: g('USER_NAME'), password: g('DATABASE_PASSWORD'), database: g('DATABASE_NAME'), charset: 'utf8mb4', connectTimeout: 5000 })
      break
    } catch (e) { console.log(`  DB 连接重试 ${i + 1}: ${e.code}`); await sleep(4000) }
  }
  if (!db) throw new Error('DB 不可达')

  const warm = await req('/api/permission/current', { headers: opH }) // 预热缓存（2 码）
  record('C0 预热缓存', (warm.body?.data?.permissions || []).length === 2, `codes=${JSON.stringify(warm.body?.data?.permissions || [])}`)

  await db.query('INSERT INTO role_permissions (id, roleId, permissionId, createdAt, updatedAt) VALUES (REPLACE(UUID(),\"-\",\"\"), ?, ?, NOW(), NOW())', [ROLE_ID, P_DETAIL])
  const stale = await req('/api/permission/current', { headers: opH })
  const staleCodes = [...(stale.body?.data?.permissions || [])].sort()
  record('C1 直写后短窗内读到旧值（缓存确实在缓存）', !staleCodes.includes('user:detail'), `codes=${JSON.stringify(staleCodes)}`)

  console.log('  ... 等待 62s 验证 TTL 到期 ...')
  await sleep(62_000)
  const fresh = await req('/api/permission/current', { headers: opH })
  const freshCodes = [...(fresh.body?.data?.permissions || [])].sort()
  record('C2 ≤60s TTL 到期后读到新值', freshCodes.includes('user:detail'), `codes=${JSON.stringify(freshCodes)}`)

  // 恢复：直删 + 管理端写（清缓存）→ 回基线
  await db.query('DELETE FROM role_permissions WHERE roleId=? AND permissionId=?', [ROLE_ID, P_DETAIL])
  await req(`/api/permission/role/${ROLE_ID}`, { method: 'PUT', headers: adminH, body: JSON.stringify({ permissionIds: baselineIds }) })
  const final = await req('/api/permission/current', { headers: opH })
  const finalCodes = [...(final.body?.data?.permissions || [])].sort()
  record('C3 恢复基线（直删+清缓存）', JSON.stringify(finalCodes) === JSON.stringify([...BASELINE_CODES].sort()), `codes=${JSON.stringify(finalCodes)}`)
  await db.end()

  // ---------- 汇总 ----------
  const fails = results.filter(r => !r.pass)
  console.log(`\n===== 汇总: ${results.length - fails.length}/${results.length} 通过 =====`)
  if (fails.length) { console.log('FAIL 项:'); fails.forEach(f => console.log(` - ${f.name}: ${f.detail}`)); process.exit(1) }
}

main().catch((e) => { console.error('ERR', e.message); process.exit(1) })
