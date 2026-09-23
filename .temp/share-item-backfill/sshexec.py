# -*- coding: utf-8 -*-
"""
item 回填 · 服务器执行辅助：paramiko 密码方式在部署服务器上跑命令。
用法:
  python sshexec.py "命令" [超时秒数]        # 前台执行，等完整输出
  python sshexec.py --bg "命令" 日志名        # 后台 nohup 执行，立即返回
凭证来源:.docs/服务器信息.md(ubuntu / 密码)
"""
import sys
import paramiko

HOST = '122.51.117.18'
USER = 'ubuntu'
PASSWORD = 'Iamkaisa.3'


def connect():
    cli = paramiko.SSHClient()
    cli.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    cli.connect(HOST, port=22, username=USER, password=PASSWORD, timeout=15)
    return cli


def main():
    args = sys.argv[1:]
    if args and args[0] == '--bg':
        cmd, logname = args[1], args[2]
        cli = connect()
        remote = f'sudo bash -c "nohup {cmd} > /tmp/{logname}.log 2>&1 & echo started"'
        stdin, stdout, stderr = cli.exec_command(remote, timeout=30)
        print(stdout.read().decode('utf-8', 'replace'))
        err = stderr.read().decode('utf-8', 'replace')
        if err:
            print('[stderr]', err, file=sys.stderr)
        cli.close()
        return
    cmd = args[0]
    timeout = int(args[1]) if len(args) > 1 else 120
    cli = connect()
    stdin, stdout, stderr = cli.exec_command(cmd, timeout=timeout)
    out = stdout.read().decode('utf-8', 'replace')
    err = stderr.read().decode('utf-8', 'replace')
    code = stdout.channel.recv_exit_status()
    if out:
        print(out)
    if err:
        print('[stderr]', err, file=sys.stderr)
    cli.close()
    sys.exit(code)


if __name__ == '__main__':
    main()
