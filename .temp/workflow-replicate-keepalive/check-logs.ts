/** 查看原 quarkKeepAlive 任务最近 5 条执行日志（对齐验证辅助，2026-10-22） */
const BASE = 'http://127.0.0.1:3279/api'

async function main() {
  const login = await fetch(BASE + '/user/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ userName: 'icestone', password: 'icestone233' }) }).then(r => r.json())
  const token = login.data.token
  const jobs = await fetch(BASE + '/cron/jobs?type=quarkKeepAlive&size=50', { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json())
  const job = jobs.data.records[0]
  console.log('job:', job.id, job.name, 'enabled=', job.enabled)
  const logs = await fetch(BASE + `/cron/jobs/${job.id}/logs?current=1&size=5`, { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json())
  for (const l of logs.data.records) {
    console.log('-', l.id, l.status, '|', String(l.message).slice(0, 90), '| result=', JSON.stringify(l.result)?.slice(0, 140))
  }
}
main()
