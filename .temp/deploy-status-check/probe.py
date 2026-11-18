# -*- coding: utf-8 -*-
"""
部署状态探针：核对生产仓库 HEAD、webhook 部署日志尾部与 admin-prod 容器状态。
只读，不改任何东西。
运行：PYTHONIOENCODING=utf-8 python .temp/deploy-status-check/probe.py
"""
import paramiko

HOST = '122.51.117.18'
USER = 'ubuntu'
PWD = 'Iamkaisa.3'


def main():
    ssh = paramiko.SSHClient()
    ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    ssh.connect(HOST, username=USER, password=PWD, timeout=20)

    def run(cmd, timeout=60):
        stdin, stdout, stderr = ssh.exec_command(cmd, timeout=timeout)
        out = stdout.read().decode('utf-8', 'replace')
        err = stderr.read().decode('utf-8', 'replace')
        return out, err

    print('=== 1. 服务器仓库 HEAD ===')
    out, err = run("cd /opt/projects/frontAndBehind && git log -3 --format='%h %ci %s'")
    print(out or err)

    print('=== 2. webhook 部署日志尾部 ===')
    out, err = run('tail -n 40 /opt/webhook-hooks/deploy-backend.log')
    print(out or err)

    print('=== 3. admin-prod 容器状态 ===')
    out, err = run(
        "echo '%s' | sudo -S docker ps --filter name=admin-prod "
        "--format '{{.Names}} | {{.Status}}'" % PWD
    )
    print(out or err)

    print('=== 4. run.sh 全文（是否含 tsc 构建步） ===')
    out, err = run('cat /opt/1panel/runtime/node/admin-prod/run.sh')
    print(out or err)

    print('=== 5. 容器入口/命令/工作目录 ===')
    out, err = run(
        "echo '%s' | sudo -S docker inspect admin-prod "
        "-f 'Cmd={{json .Config.Cmd}} Entrypoint={{json .Config.Entrypoint}} "
        "WorkDir={{.Config.WorkingDir}}'" % PWD
    )
    print(out or err)

    print('=== 6. 仓库 dist 编译产物是否含本次 CORP 改动 ===')
    out, err = run(
        "F=/opt/projects/frontAndBehind/backend/apps/crossPlatformBackend/"
        "dist/src/app/index.js; ls -la $F 2>&1; "
        "grep -c crossOriginResourcePolicy $F 2>&1"
    )
    print(out or err)

    print('=== 7. 容器内运行进程（tsx 还是 node dist） ===')
    out, err = run(
        "echo '%s' | sudo -S docker exec admin-prod sh -c "
        "'ps aux 2>/dev/null | head -15 || cat /proc/1/cmdline | tr \"\\0\" \" \"'" % PWD
    )
    print(out or err)

    ssh.close()


if __name__ == '__main__':
    main()
