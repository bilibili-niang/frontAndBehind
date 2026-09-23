# -*- coding: utf-8 -*-
"""
item 回填 · 服务器文件上传辅助：paramiko SFTP。
用法: python sftpput.py 本地文件 远程路径
凭证来源:.docs/服务器信息.md
"""
import sys
import paramiko

HOST = '122.51.117.18'
USER = 'ubuntu'
PASSWORD = 'Iamkaisa.3'


def main():
    local, remote = sys.argv[1], sys.argv[2]
    cli = paramiko.SSHClient()
    cli.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    cli.connect(HOST, port=22, username=USER, password=PASSWORD, timeout=15)
    sftp = cli.open_sftp()
    sftp.put(local, remote)
    sftp.close()
    cli.close()
    print(f"uploaded {local} -> {remote}")


if __name__ == '__main__':
    main()
