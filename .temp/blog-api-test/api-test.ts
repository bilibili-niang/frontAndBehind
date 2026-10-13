/**
 * Blog API e2e assertions against dev-server.ts (port 3299).
 * ASCII-only on purpose. Prints PASS/FAIL list; exit 1 on any FAIL.
 * Env: BLOG_TEST_BASE (default http://127.0.0.1:3299/api), BLOG_TAMPER_ID (optional)
 */
const BASE = process.env.BLOG_TEST_BASE || 'http://127.0.0.1:3299/api'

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

async function main() {
  // 0. login as production admin
  const login = await j(await fetch(BASE + '/user/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userName: 'icestone', password: 'icestone233' })
  }))
  ok('login icestone', login.body?.success === true && !!login.body?.data?.token, login)
  const token: string = login.body?.data?.token || ''
  const roles: string[] = login.body?.data?.roles || []
  ok('login returns roles', Array.isArray(roles), roles)
  const authorName: string = login.body?.data?.userInfo?.userName || ''
  const authorId: string = login.body?.data?.userInfo?.id || ''
  const auth = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }

  // 1. public list starts empty
  const empty = await j(await fetch(BASE + '/blog/articles'))
  ok('public list total=0', empty.body?.success === true && empty.body?.data?.total === 0, empty)

  // 2. manage list without token -> 401
  const noAuth = await j(await fetch(BASE + '/blog/manage/articles'))
  ok('manage list anon 401', noAuth.status === 401 || noAuth.body?.code === 401, noAuth)

  // 3. create + publish (raw <script> kept in storage; sanitized at render side)
  const created = await j(await fetch(BASE + '/blog/manage/articles', {
    method: 'POST', headers: auth,
    body: JSON.stringify({
      title: 'E2E Test Article',
      content: '# heading\n\nparagraph with <script>alert(1)</script> raw.\n\n```js\nconsole.log("code")\n```',
      status: 1
    })
  }))
  ok('create+publish', created.body?.success === true && created.body?.data?.status === 1, created)
  const pubId: string = created.body?.data?.id || ''

  // 4. public list shows it (auto excerpt, author snapshot, no content field)
  const list1 = await j(await fetch(BASE + '/blog/articles'))
  const rec1 = list1.body?.data?.records?.[0]
  ok('public list total=1', list1.body?.data?.total === 1, list1)
  ok('author snapshot', rec1?.authorName === authorName, rec1)
  ok('auto excerpt', typeof rec1?.summary === 'string' && rec1.summary.indexOf('paragraph') > -1, rec1?.summary)
  ok('list omits content', rec1 && !('content' in rec1), Object.keys(rec1 || {}))

  // 5. public detail + readCount increments
  const d1 = await j(await fetch(BASE + '/blog/articles/' + pubId))
  const d2 = await j(await fetch(BASE + '/blog/articles/' + pubId))
  ok('public detail ok', d1.body?.success === true && d1.body?.data?.title === 'E2E Test Article', d1)
  ok('detail keeps raw content', typeof d1.body?.data?.content === 'string' && d1.body.data.content.indexOf('<script>') > -1, d1.body?.data?.content)
  ok('readCount 1 then 2', d1.body?.data?.readCount === 1 && d2.body?.data?.readCount === 2, [d1.body?.data?.readCount, d2.body?.data?.readCount])

  // 6. draft invisible publicly, visible in manage scope
  const draft = await j(await fetch(BASE + '/blog/manage/articles', {
    method: 'POST', headers: auth,
    body: JSON.stringify({ title: 'E2E Draft', content: 'draft body', status: 0 })
  }))
  ok('create draft', draft.body?.success === true && draft.body?.data?.status === 0, draft)
  const draftId: string = draft.body?.data?.id || ''
  const draftDetail = await j(await fetch(BASE + '/blog/articles/' + draftId))
  ok('draft public detail 404', draftDetail.status === 404 || draftDetail.body?.code === 404, draftDetail)
  const mineDraft = await j(await fetch(BASE + '/blog/manage/articles?status=0', { headers: auth }))
  ok('manage list filters draft', (mineDraft.body?.data?.records || []).some(function (r: any) { return r.id === draftId }), mineDraft)

  // 7. publish draft via PUT + manual summary; public list grows to 2
  const upd = await j(await fetch(BASE + '/blog/manage/articles/' + draftId, {
    method: 'PUT', headers: auth,
    body: JSON.stringify({ title: 'E2E Draft (published)', content: 'draft body (updated)', status: 1, summary: 'manual summary' })
  }))
  ok('draft to published', upd.body?.success === true && upd.body?.data?.status === 1, upd)
  ok('manual summary kept', upd.body?.data?.summary === 'manual summary', upd.body?.data?.summary)
  const list2 = await j(await fetch(BASE + '/blog/articles'))
  ok('public list total=2', list2.body?.data?.total === 2, list2)

  // 8. payload validation
  const badTitle = await j(await fetch(BASE + '/blog/manage/articles', {
    method: 'POST', headers: auth, body: JSON.stringify({ title: '', content: 'x', status: 0 })
  }))
  ok('empty title 400', badTitle.status === 400 || badTitle.body?.code === 400, badTitle)
  const badStatus = await j(await fetch(BASE + '/blog/manage/articles', {
    method: 'POST', headers: auth, body: JSON.stringify({ title: 'x', content: 'x', status: 2 })
  }))
  ok('bad status 400', badStatus.status === 400 || badStatus.body?.code === 400, badStatus)
  const badId = await j(await fetch(BASE + '/blog/articles/not-32-hex-id'))
  ok('bad id 404', badId.status === 404 || badId.body?.code === 404, badId)

  // 9. delete -> public 404, manage count back to 1
  const del = await j(await fetch(BASE + '/blog/manage/articles/' + draftId, { method: 'DELETE', headers: auth }))
  ok('delete ok', del.body?.success === true, del)
  const delDetail = await j(await fetch(BASE + '/blog/articles/' + draftId))
  ok('deleted public 404', delDetail.status === 404 || delDetail.body?.code === 404, delDetail)
  const mineAfterDel = await j(await fetch(BASE + '/blog/manage/articles', { headers: auth }))
  ok('manage total=1 after delete', mineAfterDel.body?.data?.total === 1, mineAfterDel)

  // 10. ownership 403 (tamper authorId first, restore in tamper script afterwards)
  const tamperId = process.env.BLOG_TAMPER_ID || ''
  if (tamperId) {
    const foreign = await j(await fetch(BASE + '/blog/manage/articles/' + tamperId, {
      method: 'PUT', headers: auth,
      body: JSON.stringify({ title: 'hijack', content: 'hijack', status: 0 })
    }))
    ok('update foreign 403', foreign.status === 403 || foreign.body?.code === 403, foreign)
    const foreignDel = await j(await fetch(BASE + '/blog/manage/articles/' + tamperId, { method: 'DELETE', headers: auth }))
    ok('delete foreign 403', foreignDel.status === 403 || foreignDel.body?.code === 403, foreignDel)
  } else {
    results.push('SKIP  ownership 403 (BLOG_TAMPER_ID not set)')
  }

  // 11. non-editor role 403 (guest = plain user role; skip if absent in DB)
  const guestLogin = await j(await fetch(BASE + '/user/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userName: 'guest', password: '123456' })
  }))
  const guestToken = guestLogin.body?.data?.token
  if (guestToken) {
    const guestCreate = await j(await fetch(BASE + '/blog/manage/articles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + guestToken },
      body: JSON.stringify({ title: 'guest hijack', content: 'x', status: 0 })
    }))
    ok('non-editor create 403', guestCreate.status === 403 || guestCreate.body?.code === 403, guestCreate)
  } else {
    results.push('SKIP  non-editor 403 (guest not available)')
  }

  console.log('--- kept for C-side manual check ---')
  console.log('kept article id=' + pubId + ' authorId=' + authorId)
  const fails = results.filter(function (r) { return r.indexOf('FAIL') === 0 })
  console.log(results.join('\n'))
  console.log('')
  console.log((results.length - fails.length) + '/' + results.length + ' passed')
  process.exit(fails.length ? 1 : 0)
}

void main()
