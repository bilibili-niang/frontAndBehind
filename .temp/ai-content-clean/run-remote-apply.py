# -*- coding: utf-8 -*-
"""
AI 资源类型清洗 T2：线上库（admin_project@23303）存量清洗执行脚本。

前置：154450d5 已 push（apply.mts --tag remote 支持 + remote 判定 jsonl 已入库），
webhook 部署已把代码拉到服务器；线上库三列未建 → C 端 detail 接口报
Unknown column 'extraMeta'（2026-09-20 实测）。

步骤（.docs/09-20/AI资源类型清洗遗留任务与后续计划.md §T2）：
  1. 服务器 git pull（deploy key，幂等）
  2. 容器内 apply.mts --dry --tag remote（只读核对统计）
  3. 人工确认后手动跑正式：apply.mts --tag remote（ensureColumns 幂等补三列 + UPDATE）
  4. 线上接口复验

用法：python run-remote-apply.py          # 步骤 1+2（--dry 只读）
      python run-remote-apply.py apply   # 步骤 3（正式写库）
"""
import sys

import paramiko

HOST = "122.51.117.18"
USER = "ubuntu"
PASSWORD = "Iamkaisa.3"
APPLY = "apply" in sys.argv

GIT_PULL = "cd /opt/projects/frontAndBehind && echo 'Iamkaisa.3' | sudo -S -p '' git pull 2>&1 | tail -3"
# 容器只挂载 backend/ -> /app，仓库根 .temp 在容器内不可达；宿主 node20 + backend/node_modules 直接跑
HOST_APP = "/opt/projects/frontAndBehind/backend/apps/crossPlatformBackend"
DRY_CMD = (
    f"cd {HOST_APP} && "
    "NODE_ENV=production ../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/apply.mts --dry --tag remote"
)
APPLY_CMD = (
    f"cd {HOST_APP} && "
    "NODE_ENV=production ../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/apply.mts --tag remote"
)


def run(cli, cmd, timeout=900):
    print(f"\n$ {cmd}")
    stdin, stdout, stderr = cli.exec_command(cmd, timeout=timeout)
    out = stdout.read().decode("utf-8", "replace")
    err = stderr.read().decode("utf-8", "replace")
    code = stdout.channel.recv_exit_status()
    if out:
        print(out)
    if err:
        print("[stderr]", err)
    if code != 0:
        print(f"[exit {code}] {cmd}", file=sys.stderr)
    return code, out, err


def main():
    cli = paramiko.SSHClient()
    cli.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    cli.connect(HOST, username=USER, password=PASSWORD, timeout=20)

    run(cli, GIT_PULL)  # 已知 webhook 已拉到 154450d；sudo git 的 deploy key 环境不完整，失败仅警告

    code, out, _ = run(cli, DRY_CMD)
    if code != 0:
        sys.exit("--dry 核对失败，终止（不写库）")

    if APPLY:
        print("\n===== 正式写库 =====")
        code, _, _ = run(cli, APPLY_CMD, timeout=1800)
        if code != 0:
            sys.exit("正式写库失败，请检查上方输出")
    else:
        print("\n--dry 完成（未写库）。核对统计无误后执行: python run-remote-apply.py apply")

    cli.close()


if __name__ == "__main__":
    main()
