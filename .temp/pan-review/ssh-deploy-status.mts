import { spawnSync } from 'node:child_process'
const HOST = '122.51.117.18'
const USER = 'ubuntu'
const KEY = 'Iamkaisa.3'
function runRemote(script: string): { code: number; stdout: string; stderr: string } {
  const py = `
import sys, paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect(${JSON.stringify(HOST)}, port=22, username=${JSON.stringify(USER)}, password=${JSON.stringify(KEY)}, timeout=20)
stdin, stdout, stderr = c.exec_command(${JSON.stringify(script)}, timeout=60)
out = stdout.read().decode('utf-8', 'replace')
err = stderr.read().decode('utf-8', 'replace')
rc = stdout.channel.recv_exit_status()
c.close()
sys.stdout.write("===RC===\\n" + str(rc) + "\\n===OUT===\\n" + out + "\\n===ERR===\\n" + err)
`
  const res = spawnSync('python', ['-c', py], { encoding: 'utf8', timeout: 90000 })
  if (res.error) throw new Error('spawn 失败: ' + res.error.message)
  const all = (res.stdout || '') + (res.stderr || '')
  const rcM = all.match(/===RC===\r?\n(\d+)/)
  const outM = all.match(/===OUT===\r?\n([\s\S]*?)\r?\n===ERR===/)
  return { code: rcM ? Number(rcM[1]) : -1, stdout: outM ? outM[1] : all }
}
const script = [
  "date -u '+NOW=%Y-%m-%dT%H:%M:%SZ'",
  "sudo -n docker inspect admin-prod --format 'STARTED={{.State.StartedAt}} STATUS={{.State.Status}}' 2>&1 | head -3",
  "tail -n 15 /opt/webhook-hooks/deploy-backend.log 2>&1 | tail -15",
  "ls -la /opt/webhook-hooks/deploy-backend.log 2>&1",
].join('; ')
const r = runRemote(script)
console.log('RC=' + r.code)
console.log(r.stdout)
