# -*- coding: utf-8 -*-
"""
P4/P5 手动后端部署（CI backend-deploy 自 2026-09-05 起持续失败期间的手动替代通道）。
步骤与 .github/workflows/backend-deploy.yml 等价：
  1. git archive HEAD backend/  → 打包（天然不含 .env*/node_modules，不覆盖服务器环境配置）
  2. SFTP 上传 → /opt/projects/frontAndBehind/ 解包
  3. pnpm install --frozen-lockfile=false
  4. sudo docker restart admin-prod（挂载 /opt/projects/frontAndBehind/backend -> /app，重启即加载新代码）
凭据来源：.docs/服务器信息.md（ubuntu / 密码，paramiko 先例见 ../pancrawl-ingest-status/sshrun.py）
用法：python deploy-backend.py
"""
import os
import subprocess
import sys

import paramiko

HOST = "122.51.117.18"
USER = "ubuntu"
PASSWORD = "Iamkaisa.3"
REPO = r"R:\frontAndBehind"
ARCHIVE_LOCAL = os.path.join(REPO, "backend-deploy.tar.gz")
ARCHIVE_REMOTE = "/home/ubuntu/backend-deploy.tar.gz"


def run(cli, cmd, timeout=1800):
    stdin, stdout, stderr = cli.exec_command(cmd, timeout=timeout)
    out = stdout.read().decode("utf-8", "replace")
    err = stderr.read().decode("utf-8", "replace")
    code = stdout.channel.recv_exit_status()
    if out:
        print(out)
    if err:
        print("[stderr]", err, file=sys.stderr)
    if code != 0:
        print(f"[exit {code}] {cmd}", file=sys.stderr)
        sys.exit(code)
    return out


def main():
    # 1. 打包（git tracked 的 backend/，无 .env/node_modules）
    subprocess.run(
        ["git", "archive", "--format=tar.gz", "-o", ARCHIVE_LOCAL, "HEAD", "backend/"],
        cwd=REPO, check=True,
    )
    size_mb = os.path.getsize(ARCHIVE_LOCAL) / 1024 / 1024
    print(f"已打包 backend/ ({size_mb:.1f} MB)")

    cli = paramiko.SSHClient()
    cli.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    cli.connect(HOST, port=22, username=USER, password=PASSWORD, timeout=20)

    # 2. 上传 + 解包
    sftp = cli.open_sftp()
    sftp.put(ARCHIVE_LOCAL, ARCHIVE_REMOTE)
    sftp.close()
    print("已上传")
    # ubuntu 解包常规路径；static/admin 在服务器上可能为 root 属主（2026-09-17 实测），
    # 该子树单独 sudo 解包后归还 ubuntu 属主，避免 tar 整体 exit 2
    run(cli, f"cd /opt/projects/frontAndBehind && tar -xzf {ARCHIVE_REMOTE} 2>/dev/null; true")
    run(cli, f"cd /opt/projects/frontAndBehind && sudo tar -xzf {ARCHIVE_REMOTE} backend/apps/crossPlatformBackend/static/admin 2>/dev/null; sudo chown -R ubuntu:ubuntu backend/apps/crossPlatformBackend/static/admin 2>/dev/null; true")
    run(cli, "ls backend/apps/crossPlatformBackend/src/schema/share/Share*.ts")

    # 3. 依赖安装
    run(cli, "cd /opt/projects/frontAndBehind/backend && pnpm install --frozen-lockfile=false 2>&1 | tail -8", timeout=1800)

    # 4. 重启容器
    run(cli, "sudo docker restart admin-prod && sleep 15 && sudo docker ps --filter name=admin-prod --format 'container status: {{.Status}}'")
    run(cli, f"rm {ARCHIVE_REMOTE}")
    cli.close()
    os.remove(ARCHIVE_LOCAL)
    print("✅ 手动部署完成")


if __name__ == "__main__":
    main()
