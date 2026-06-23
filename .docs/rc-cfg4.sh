#!/bin/bash
cat > /root/roundcube/www/config/config.inc.php <<'PHP'
<?php
/* Local configuration for Roundcube Webmail */

// 数据库
$config['db_dsnw'] = 'sqlite:///var/www/html/temp/roundcube.sqlite';

// session 改用 php（避免 roundcube 走 db session → mysql 默认）
$config['session_storage'] = 'php';
$config['session_lifetime'] = 30;
$config['session_samesite'] = 'Lax';

// IMAP（改用 993 SSL）
$config['imap_host'] = 'ssl://103.236.97.252:993';
$config['imap_default_folders'] = ['INBOX', 'Drafts', 'Sent', 'Junk', 'Trash'];
$config['imap_force_caps'] = false;

// SMTP（改用 465 SSL）
$config['smtp_host'] = 'ssl://103.236.97.252:465';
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
$config['temp_dir'] = '/var/www/html/temp/';
$config['log_dir'] = '/var/www/html/logs/';

// 关闭 installer
$config['enable_installer'] = false;
$config['product_name'] = 'icestone Webmail';

// 关闭 dnsbl 反查（避免 roundcube 启动慢/出错）
$config['imap_conn_options'] = null;
$config['smtp_conn_options'] = null;
PHP

# 修正权限
chown -R www-data:www-data /root/roundcube/www/temp /root/roundcube/www/logs /root/roundcube/www/config
chmod 775 /root/roundcube/www/temp /root/roundcube/www/logs
touch /root/roundcube/www/temp/roundcube.sqlite
chown www-data:www-data /root/roundcube/www/temp/roundcube.sqlite
chmod 664 /root/roundcube/www/temp/roundcube.sqlite

# 重启容器
docker restart roundcube
