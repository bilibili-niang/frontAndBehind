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
stdin, stdout, stderr = c.exec_command(${JSON.stringify(script)}, timeout=120)
out = stdout.read().decode('utf-8', 'replace')
rc = stdout.channel.recv_exit_status()
c.close()
sys.stdout.write("===RC===\\n" + str(rc) + "\\n===OUT===\\n" + out)
`
  const res = spawnSync('python', ['-c', py], { encoding: 'utf8', timeout: 150000 })
  const all = (res.stdout || '') + (res.stderr || '')
  const rcM = all.match(/===RC===\r?\n(\d+)/)
  const outM = all.match(/===OUT===\r?\n([\s\S]*)$/)
  return { code: rcM ? Number(rcM[1]) : -1, stdout: outM ? outM[1] : all }
}
const script = `curl -s 'http://127.0.0.1:30033/api/share/items/versions/e%3Atmdb%3A940721' -o /tmp/w.json; python3 -c "
import json
d=json.load(open('/tmp/w.json'))
v=d['data']['versions']
print('versions 数量:', len(v))
print('响应总字节:', len(open('/tmp/w.json','rb').read()))
if v:
    k=v[0]
    print('单 version 字段:', list(k.keys()))
    import sys
    for key,val in k.items():
        s=len(json.dumps(val,ensure_ascii=False).encode('utf-8'))
        if s>500: print('  大字段:', key, s, 'B')
    big=sum(len(json.dumps(x,ensure_ascii=False).encode('utf-8')) for x in v)
    print('全部 version 序列化字节:', big)
"
`
const r = runRemote(script)
console.log('RC=' + r.code)
console.log(r.stdout)
