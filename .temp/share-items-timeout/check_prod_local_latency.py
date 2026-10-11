# 只读诊断：SSH 到生产宿主机 curl localhost:30033，绕开 CF 测服务端真实耗时
import paramiko

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('122.51.117.18', username='ubuntu', password='Iamkaisa.3', timeout=15)
try:
    cmd = (
        "for i in 1 2 3; do "
        "curl -s -o /dev/null -w '%{http_code} %{time_total}s\\n' "
        "-m 30 'http://localhost:30033/api/share/items?sort=rating&size=20'; done"
    )
    stdin, stdout, stderr = ssh.exec_command(cmd, timeout=120)
    print(stdout.read().decode())
    err = stderr.read().decode().strip()
    if err:
        print('stderr:', err)
finally:
    ssh.close()
