import { spawnSync } from 'node:child_process'
const HOST = '122.51.117.18', USER = 'ubuntu', KEY = 'Iamkaisa.3'
function runRemote(script: string): { code: number; stdout: string } {
  const py = `
import sys, paramiko
try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect(${JSON.stringify(HOST)}, port=22, username=${JSON.stringify(USER)}, password=${JSON.stringify(KEY)}, timeout=20)
stdin, stdout, stderr = c.exec_command(${JSON.stringify(script)}, timeout=90)
out = stdout.read().decode('utf-8', 'replace')
rc = stdout.channel.recv_exit_status()
c.close()
sys.stdout.write("===RC===\\n" + str(rc) + "\\n===OUT===\\n" + out)
`
  const res = spawnSync('python', ['-c', py], { encoding: 'utf8', timeout: 120000 })
  const all = (res.stdout || '') + (res.stderr || '')
  const rcM = all.match(/===RC===\r?\n(\d+)/)
  const outM = all.match(/===OUT===\r?\n([\s\S]*)$/)
  return { code: rcM ? Number(rcM[1]) : -1, stdout: outM ? outM[1] : all }
}
const script = [
  "echo '--- 测试1: 3段影片键 e:tmdb:940721 ---'",
  "curl -s -o /tmp/r1.json -w 'HTTP=%{http_code} TIME=%{time_total}s SIZE=%{size_download}B\\n' 'http://127.0.0.1:30033/api/share/items/versions/e%3Atmdb%3A940721'",
  "head -c 600 /tmp/r1.json; echo",
  "echo '--- 测试2: 4段组键 e:tmdb:940721:0 ---'",
  "curl -s -o /tmp/r2.json -w 'HTTP=%{http_code} TIME=%{time_total}s SIZE=%{size_download}B\\n' 'http://127.0.0.1:30033/api/share/items/versions/e%3Atmdb%3A940721%3A0'",
  "head -c 400 /tmp/r2.json; echo",
  "echo '--- 测试3: 对照组 e:tmdb:1434 (正常影片) ---'",
  "curl -s -o /tmp/r3.json -w 'HTTP=%{http_code} TIME=%{time_total}s SIZE=%{size_download}B\\n' 'http://127.0.0.1:30033/api/share/items/versions/e%3Atmdb%3A1434'",
  "head -c 400 /tmp/r3.json; echo",
].join('; ')
const r = runRemote(script)
console.log('RC=' + r.code)
console.log(r.stdout)
