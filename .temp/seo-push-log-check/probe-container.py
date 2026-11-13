# -*- coding: utf-8 -*-
"""
容器探针：确认生产容器内 (1) dist 是否含 pushUrls→createPushLog 落库代码
(2) warn_error.log 是否出现过 '[seo] Failed to save push log'
(3) docker stdout 是否有 [seo] 告警 (4) 容器时钟/环境基本信息。

只读 grep/inspect，不改任何东西。
运行：PYTHONIOENCODING=utf-8 python .temp/seo-push-log-check/probe-container.py
"""
import paramiko

HOST = '122.51.117.18'
USER = 'ubuntu'
PWD = 'Iamkaisa.3'
CONTAINER = 'admin-prod'


def show(title):
    print('\n' + '=' * 78)
    print(title)
    print('=' * 78)


def sudo_docker(cmd):
    # docker 属 root，ubuntu 走 sudo -S
    return "echo '%s' | sudo -S docker %s" % (PWD, cmd)


def main():
    ssh = paramiko.SSHClient()
    ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    ssh.connect(HOST, username=USER, password=PWD, timeout=20)

    def run(cmd, timeout=60):
        stdin, stdout, stderr = ssh.exec_command(cmd, timeout=timeout)
        out = stdout.read().decode('utf-8', 'replace')
        err = stderr.read().decode('utf-8', 'replace')
        return out, err

    show('1. 容器状态与工作目录')
    out, _ = run(sudo_docker("ps --format '{{.Names}} | {{.Status}} | {{.Image}}' | head -20"))
    print(out)
    out, _ = run(sudo_docker("inspect -f '{{.Config.WorkingDir}} | {{.Created}} | {{.Path}} {{.Args}}' " + CONTAINER))
    print(out)

    show('2. 容器内定位日志文件与 dist')
    out, _ = run(sudo_docker(
        "exec %s sh -c 'pwd; ls; find . -name warn_error.log 2>/dev/null | head; "
        "find . -path \"*SeoCronService*\" -name \"*.js\" 2>/dev/null | head'" % CONTAINER))
    print(out)

    show('3. dist 中是否有 pushUrls→createPushLog 落库代码')
    out, _ = run(sudo_docker(
        "exec %s sh -c 'F=$(find . -path \"*SeoCronService*\" -name \"index.js\" | head -1); "
        "echo FILE=$F; grep -c \"createPushLog\" $F; grep -c \"Failed to save push log\" $F; "
        "grep -n \"createPushLog\" $F | head -5'" % CONTAINER))
    print(out)

    show("4. warn_error.log 中 '[seo]' 历史")
    out, _ = run(sudo_docker(
        "exec %s sh -c 'F=$(find . -name warn_error.log | head -1); echo FILE=$F; ls -la $F; "
        "grep -c \"Failed to save push log\" $F 2>/dev/null; "
        "grep \"\\[seo\\]\" $F 2>/dev/null | tail -10'" % CONTAINER))
    print(out)
    _, err = run("true")
    del err

    show('5. docker stdout 中 [seo]（近期）')
    out, _ = run(sudo_docker("logs %s 2>&1 | grep -F '[seo]' | tail -10" % CONTAINER), timeout=120)
    print(out or '(无)')
    out, _ = run(sudo_docker("logs %s 2>&1 | grep -F 'Failed to save push' | tail -5" % CONTAINER), timeout=120)
    print(out or '(无 Failed to save push)')

    show('6. 容器 env 是否含 PUBLIC_BASE_URL / SEO 相关键（脱敏：只看键名与长度）')
    out, _ = run(sudo_docker(
        "exec %s sh -c 'env | grep -E \"^(PUBLIC_BASE_URL|INDEXNOW_KEY|BAIDU_PUSH_TOKEN|SEO_PUSH_SECRET|BING_WEBMASTER|DATABASE_HOST|DATABASE_PORT|DATABASE_NAME|DATABASE_DATABASE)=\" "
        "| sed \"s/=.*$/=<set>/\"'" % CONTAINER))
    print(out)

    show('7. 容器内当前时间（对时）')
    out, _ = run(sudo_docker("exec %s date '+%%F %%T %%Z'" % CONTAINER))
    print(out)

    ssh.close()


if __name__ == '__main__':
    main()
