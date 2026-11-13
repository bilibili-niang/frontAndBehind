# -*- coding: utf-8 -*-
"""
生产 .env.production 中 SEO 相关键的「是否配置」探针（值脱敏：只输出 set/empty + 长度）。

用于决策 workflow #23 的 engines 清单（哪些引擎有凭证可用）。
只读 cat/grep，不改任何东西。
运行：PYTHONIOENCODING=utf-8 python .temp/seo-push-log-check/env-probe.py
"""
import paramiko

HOST = '122.51.117.18'
USER = 'ubuntu'
PWD = 'Iamkaisa.3'

KEYS = [
    'PUBLIC_BASE_URL',
    'INDEXNOW_KEY',
    'INDEXNOW_KEY_LOCATION',
    'BING_WEBMASTER_API_KEY',
    'YANDEX_OAUTH_TOKEN',
    'YANDEX_USER_ID',
    'YANDEX_HOST_ID',
    'BAIDU_PUSH_TOKEN',
    'SEO_PUSH_SECRET',
]

ENV_FILE = '/opt/projects/frontAndBehind/backend/apps/crossPlatformBackend/.env.production'


def main():
    ssh = paramiko.SSHClient()
    ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    ssh.connect(HOST, username=USER, password=PWD, timeout=20)

    # 只看键与值长度，不回显值本身
    or_expr = ' || '.join(["[ \"$k\" = \"%s\" ]" % k for k in KEYS])
    cmd = (
        "while IFS= read -r line; do "
        "k=\"${line%%=*}\"; "
        "case \"$k\" in %s) "
        "v=\"${line#*=}\"; "
        "if [ -z \"$v\" ]; then s=empty; n=0; else s=set; n=${#v}; fi; "
        "echo \"$k|$s|len=$n\";; esac; "
        "done < %s" % (
            '|'.join(KEYS),
            ENV_FILE,
        )
    )
    stdin, stdout, stderr = ssh.exec_command("cat %s" % ENV_FILE, timeout=20)
    content = stdout.read().decode('utf-8', 'replace')
    found = {}
    for line in content.splitlines():
        line = line.strip()
        if not line or line.startswith('#') or '=' not in line:
            continue
        k, _, v = line.partition('=')
        k = k.strip()
        if k in KEYS:
            v = v.strip().strip('"').strip("'")
            found[k] = (len(v), v != '')
    print('%-24s %-6s %s' % ('KEY', 'STATE', 'LEN'))
    for k in KEYS:
        if k in found:
            n, has = found[k]
            print('%-24s %-6s %s' % (k, 'set' if has else 'empty', n))
        else:
            print('%-24s %-6s' % (k, 'ABSENT'))

    # 容器启动脚本确认（dotenv 加载路径）
    print('\n--- 启动方式（adminBackend:prod 已知 dotenv -e .env.production）---')
    ssh.close()


if __name__ == '__main__':
    main()
