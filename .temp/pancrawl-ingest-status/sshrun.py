# -*- coding: utf-8 -*-
"""
探针辅助:用 paramiko 以密码方式在部署服务器上执行命令。
用法:python sshrun.py "remote command"
凭证来源:.docs/服务器信息.md(ubuntu / 密码)
"""
import sys
import paramiko

HOST = '122.51.117.18'
USER = 'ubuntu'
PASSWORD = 'Iamkaisa.3'

def main():
    cmd = sys.argv[1]
    cli = paramiko.SSHClient()
    cli.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    cli.connect(HOST, port=22, username=USER, password=PASSWORD, timeout=15)
    stdin, stdout, stderr = cli.exec_command(cmd, timeout=120)
    out = stdout.read().decode('utf-8', 'replace')
    err = stderr.read().decode('utf-8', 'replace')
    code = stdout.channel.recv_exit_status()
    if out:
        print(out)
    if err:
        print('[stderr]', err, file=sys.stderr)
    sys.exit(code)

if __name__ == '__main__':
    main()
