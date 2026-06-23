#!/bin/bash
set -e
cat > /root/roundcube/www/config/config.inc.php <<'PHP'
<?php
/* Local configuration for Roundcube Webmail */

// 数据库（即使 ROUNDCUBE 启动会 init 表，但 session 改用 php 写文件）
$config['db_dsnw'] = 'sqlite:///' . RCUBE_INSTALL_ROOT . 'temp/roundcube.sqlite';

// 关键：session 改用 php（写文件），避免 roundcube 走 mysql 默认
$config['session_storage'] = 'php';
$config['session_lifetime'] = 30;

// IMAP
$config['imap_host'] = 'ssl://mail.fight4beauty.com:143';
$config['imap_default_folders'] = ['INBOX', 'Drafts', 'Sent', 'Junk', 'Trash'];
$config['imap_force_caps'] = false;

// SMTP
$config['smtp_host'] = 'ssl://mail.fight4beauty.com:25';
$config['smtp_user'] = '%u';
$config['smtp_pass'] = '%p';
$config['smtp_auth_type'] = 'LOGIN';

// 界面
$config['skin'] = 'elastic';
$config['language'] = 'zh_CN';
$config['create_default_folders'] = true;
$config['preview_pane'] = true;
$config['htmleditor'] = 1;

// 日志
$config['log_driver'] = 'file';
$config['log_logins'] = true;
$config['log_session'] = false;

// 关闭 installer
$config['enable_installer'] = false;
$config['product_name'] = 'icestone Webmail';
PHP

# 确保 temp/logs 可写
chown -R 33:33 /root/roundcube/www/temp /root/roundcube/www/logs /root/roundcube/www/config
chmod 775 /root/roundcube/www/temp /root/roundcube/www/logs

echo "=== 重启 ==="
cd /root/roundcube
docker compose restart 2>&1 | tail -3
sleep 5
echo "=== HEADER ==="
curl -sI -m 10 http://127.0.0.1:20080/
echo "=== HTML (前 20 行) ==="
curl -s -m 10 http://127.0.0.1:20080/ | head -20
echo "=== ERRORS (最后 8 行) ==="
tail -8 /root/roundcube/www/logs/errors.log 2>&1
