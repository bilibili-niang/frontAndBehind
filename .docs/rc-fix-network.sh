#!/bin/bash
set -e

# 1. 把 roundcube 接入 mailserver 网络
echo "=== 1. 连接 roundcube 到 mailserver 网络 ==="
docker network connect mailserver_mailnet roundcube 2>&1 || echo "already connected"

# 2. 验证连接
echo "=== 2. 测试 roundcube -> mailserver:993 ==="
docker exec roundcube bash -c 'timeout 5 bash -c "echo quit | openssl s_client -connect mailserver:993 2>&1" | head -5'
echo "=== 3. 测试 roundcube -> mailserver:465 ==="
docker exec roundcube bash -c 'timeout 5 bash -c "echo quit | openssl s_client -connect mailserver:465 2>&1" | head -5'

# 3. 更新配置
echo "=== 4. 更新 Roundcube 配置 ==="
cat > /root/roundcube/www/config/config.inc.php <<'PHP'
<?php
/* Local configuration for Roundcube Webmail */

$config['db_dsnw'] = 'sqlite:///var/www/html/temp/roundcube.sqlite';

$config['session_storage'] = 'php';
$config['session_lifetime'] = 30;
$config['session_samesite'] = 'Lax';

// IMAP - 用 Docker 容器名直连
$config['imap_host'] = 'ssl://mailserver:993';
$config['imap_default_folders'] = ['INBOX', 'Drafts', 'Sent', 'Junk', 'Trash'];
$config['imap_force_caps'] = false;

// SMTP - 用 Docker 容器名直连
$config['smtp_host'] = 'ssl://mailserver:465';
$config['smtp_user'] = '%u';
$config['smtp_pass'] = '%p';
$config['smtp_auth_type'] = 'LOGIN';

$config['skin'] = 'elastic';
$config['language'] = 'zh_CN';
$config['create_default_folders'] = true;
$config['preview_pane'] = true;
$config['htmleditor'] = 1;

$config['log_driver'] = 'file';
$config['log_logins'] = true;
$config['log_session'] = false;
$config['temp_dir'] = '/var/www/html/temp/';
$config['log_dir'] = '/var/www/html/logs/';

$config['enable_installer'] = false;
$config['product_name'] = 'icestone Webmail';
$config['imap_conn_options'] = null;
$config['smtp_conn_options'] = null;
PHP

# 4. 重启容器
echo "=== 5. 重启 Roundcube ==="
docker restart roundcube
sleep 3
docker ps --format 'table {{.Names}}\t{{.Status}}'

# 5. 验证
echo "=== 6. 测试登录 ==="
curl -s -m 10 -o /tmp/rc.html -w 'http_code=%{http_code} time=%{time_total}\n' http://127.0.0.1:20080/
echo "=== done ==="
