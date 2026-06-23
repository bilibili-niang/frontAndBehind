#!/bin/bash
cat > /root/roundcube/www/config/config.inc.php <<'PHP'
<?php
/* Local configuration for Roundcube Webmail */

// 数据库（用相对路径，避免叠加）
$config['db_dsnw'] = 'sqlite:///temp/roundcube.sqlite';

$config['session_storage'] = 'php';
$config['session_lifetime'] = 30;
$config['session_samesite'] = 'Lax';

// IMAP - 关闭 SSL 验证（自签名证书）
$config['imap_host'] = 'ssl://mailserver:993';
$config['imap_default_folders'] = ['INBOX', 'Drafts', 'Sent', 'Junk', 'Trash'];
$config['imap_force_caps'] = false;
$config['imap_conn_options'] = [
    'ssl' => [
        'verify_peer' => false,
        'verify_peer_name' => false,
        'allow_self_signed' => true,
    ],
];

// SMTP - 关闭 SSL 验证（自签名证书）
$config['smtp_host'] = 'ssl://mailserver:465';
$config['smtp_user'] = '%u';
$config['smtp_pass'] = '%p';
$config['smtp_auth_type'] = 'LOGIN';
$config['smtp_conn_options'] = [
    'ssl' => [
        'verify_peer' => false,
        'verify_peer_name' => false,
        'allow_self_signed' => true,
    ],
];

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
PHP

# 确保 temp 目录和 sqlite 文件存在
docker exec roundcube bash -c 'mkdir -p /var/www/html/temp /var/www/html/logs && chown www-data:www-data /var/www/html/temp /var/www/html/logs && touch /var/www/html/temp/roundcube.sqlite && chown www-data:www-data /var/www/html/temp/roundcube.sqlite'

# 重启
docker restart roundcube
sleep 3

echo "=== 验证 ==="
docker ps --format 'table {{.Names}}\t{{.Status}}'
echo "=== 清空错误日志后测试 ==="
docker exec roundcube bash -c '> /var/www/html/logs/errors.log'
curl -s -m 10 -o /dev/null -w 'http_code=%{http_code}\n' http://127.0.0.1:20080/
echo "=== 最新错误 ==="
docker exec roundcube cat /var/www/html/logs/errors.log 2>&1 | tail -10
