#!/bin/bash
set -e
echo "=== 写 roundcube config（强制 sqlite + IMAP/SMTP 配置）==="
cat > /root/roundcube/www/config/config.inc.php <<'PHP'
<?php
/* Local configuration for Roundcube Webmail */

// 数据库
$config['db_dsnw'] = 'sqlite:///' . RCUBE_INSTALL_ROOT . 'temp/roundcube.sqlite';

// IMAP 收件
$config['imap_host'] = 'ssl://mail.fight4beauty.com:143';
$config['imap_conn_options'] = null;
$config['imap_default_folders'] = ['INBOX', 'Drafts', 'Sent', 'Junk', 'Trash'];
$config['imap_force_caps'] = false;

// SMTP 发件
$config['smtp_host'] = 'ssl://mail.fight4beauty.com:25';
$config['smtp_user'] = '%u';
$config['smtp_pass'] = '%p';
$config['smtp_auth_type'] = 'LOGIN';

// 界面
$config['skin'] = 'elastic';
$config['language'] = 'zh_CN';
$config['create_default_folders'] = true;
$config['date_format'] = 'Y-m-d';
$config['time_format'] = 'H:i';
$config['prefer_html'] = true;
$config['preview_pane'] = true;
$config['htmleditor'] = 1;

// 日志
$config['log_driver'] = 'file';
$config['temp_dir'] = RCUBE_INSTALL_ROOT . 'temp/';
$config['log_dir'] = RCUBE_INSTALL_ROOT . 'logs/';
$config['log_logins'] = true;
$config['log_session'] = false;

// 上传
$config['upload_max_filesize'] = 25;

// 安全
$config['session_lifetime'] = 30;
$config['session_storage'] = 'db';
$config['session_samesite'] = 'Lax';
$config['product_name'] = 'icestone Webmail';

// 安装标记（installer 不显示）
$config['enable_installer'] = false;
PHP

# 把 SQLite 数据库文件放 temp 下
touch /root/roundcube/www/temp/roundcube.sqlite
chown -R 33:33 /root/roundcube/www/temp /root/roundcube/www/logs /root/roundcube/www/config
chmod 775 /root/roundcube/www/temp /root/roundcube/www/logs

echo "=== 重启容器 ==="
cd /root/roundcube
docker compose restart 2>&1 | tail -3
sleep 5
echo "=== HTTP 头 ==="
curl -sI -m 8 http://127.0.0.1:20080/
echo "=== 页面 40 行 ==="
curl -s -m 8 http://127.0.0.1:20080/ | head -40
echo "=== 最新错误 ==="
docker exec roundcube bash -c "tail -5 /var/www/html/logs/errors.log 2>&1" 2>&1 | tail -10
