/**
 * Ownership + role-gate e2e against dev-server.ts (port 3299). ASCII-only.
 *
 * Part 1 (needs BLOG_TAMPER_ID, article already tampered by tamper-author.ts):
 *   admin PUT/DELETE on foreign article expect 403; runner restores authorId afterwards.
 * Part 2 (needs guest/123456 in DB):
 *   guest create 403 -> grant editor (grant-role.ts by runner) -> create 200 ->
 *   guest deletes own article 200 -> runner revokes role.
 *
 * This script does the API calls only; DB steps are driven by the runner between phases.
 * Env: PHASE=1|2, BLOG_TAMPER_ID (phase 1)
 */
const BASE = process.env.BLOG_TEST_BASE || 'http://127.0.0.1:3299/api'
const PHASE = process.env.PHASE || '1'

const results: string[] = []
function ok(name: string, cond: boolean, extra?: unknown) {
  const suffix = cond || extra === undefined ? '' : '  ' + JSON.stringify(extra)
  results.push((cond ? 'PASS  ' : 'FAIL  ') + name + suffix)
}

type Res = { status: number; body: any }
async function j(res: Response): Promise<Res> {
  const body = await res.json().catch(() => null)
  return { status: res.status, body: body }
}

async function login(userName: string, password: string): Promise<Res> {
  return j(await fetch(BASE + '/user/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userName: userName, password: password })
  }))
}

async function phase1() {
  const admin = await login('icestone', 'icestone233')
  const adminToken = admin.body?.data?.token || ''
  const adminAuth = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + adminToken }

  const tamperId = process.env.BLOG_TAMPER_ID || ''
  if (!tamperId) {
    results.push('SKIP  phase1 ownership (BLOG_TAMPER_ID not set)')
    return { adminAuth: adminAuth, adminId: admin.body?.data?.userInfo?.id || '' }
  }
  const put = await j(await fetch(BASE + '/blog/manage/articles/' + tamperId, {
    method: 'PUT', headers: adminAuth,
    body: JSON.stringify({ title: 'hijack put', content: 'hijack put', status: 0 })
  }))
  ok('phase1 admin PUT foreign 403', put.status === 403 || put.body?.code === 403, put)
  const del = await j(await fetch(BASE + '/blog/manage/articles/' + tamperId, { method: 'DELETE', headers: adminAuth }))
  ok('phase1 admin DELETE foreign 403', del.status === 403 || del.body?.code === 403, del)
  return { adminAuth: adminAuth, adminId: admin.body?.data?.userInfo?.id || '' }
}

async function phase2() {
  const guest = await login('guest', '123456')
  const guestToken = guest.body?.data?.token
  if (!guestToken) {
    results.push('SKIP  phase2 guest gate (guest login unavailable)')
    return
  }
  const guestAuth = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + guestToken }

  const denied = await j(await fetch(BASE + '/blog/manage/articles', {
    method: 'POST', headers: guestAuth,
    body: JSON.stringify({ title: 'guest denied', content: 'x', status: 0 })
  }))
  ok('phase2 guest without editor 403', denied.status === 403 || denied.body?.code === 403, denied)
}

async function phase3() {
  const guest = await login('guest', '123456')
  const guestToken = guest.body?.data?.token
  if (!guestToken) {
    results.push('SKIP  phase3 guest editor positive (guest login unavailable)')
    return
  }
  const guestAuth = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + guestToken }

  const created = await j(await fetch(BASE + '/blog/manage/articles', {
    method: 'POST', headers: guestAuth,
    body: JSON.stringify({ title: 'guest editor article', content: 'guest body', status: 0 })
  }))
  ok('phase3 guest with editor create 200', created.body?.success === true && !!created.body?.data?.id, created)
  const createdId = created.body?.data?.id || ''
  if (createdId) {
    const del = await j(await fetch(BASE + '/blog/manage/articles/' + createdId, { method: 'DELETE', headers: guestAuth }))
    ok('phase3 guest deletes own 200', del.body?.success === true, del)
  }
}

async function main() {
  if (PHASE === '1') await phase1()
  if (PHASE === '2') await phase2()
  if (PHASE === '3') await phase3()
  console.log(results.join('\n'))
  const fails = results.filter(function (r) { return r.indexOf('FAIL') === 0 })
  console.log('')
  console.log((results.length - fails.length) + '/' + results.length + ' passed')
  process.exit(fails.length ? 1 : 0)
}

void main()
