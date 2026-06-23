#!/bin/bash
# 1. 优化 PHP 配置
docker exec roundcube bash -c '
cat > /usr/local/etc/php/conf.d/roundcube.ini << "PHPINI"
memory_limit = 128M
upload_max_filesize = 25M
post_max_size = 25M
max_execution_time = 60
max_input_time = 60
session.gc_maxlifetime = 1800
opcache.enable=1
opcache.memory_consumption=64
opcache.interned_strings_buffer=8
opcache.max_accelerated_files=2000
opcache.revalidate_freq=2
PHPINI
'

# 2. 优化 Apache 配置（减少子进程）
docker exec roundcube bash -c '
cat > /usr/local/etc/apache2/conf-available/mpm-prefork.conf << "APACHE"
<IfModule mpm_prefork_module>
    StartServers             2
    MinSpareServers          2
    MaxSpareServers          5
    MaxRequestWorkers        10
    MaxConnectionsPerChild   100
</IfModule>
APACHE
a2enconf mpm-prefork
'

# 3. 增加 Apache keepalive 超时
docker exec roundcube bash -c '
sed -i "s/KeepAlive On/KeepAlive On/" /etc/apache2/apache2.conf
sed -i "s/KeepAliveTimeout 5/KeepAliveTimeout 3/" /etc/apache2/apache2.conf
'

# 4. 重启
docker restart roundcube
sleep 3
echo "=== 状态 ==="
docker ps --format 'table {{.Names}}\t{{.Status}}'
echo "=== 进程数 ==="
docker exec roundcube ps -ef | grep apache2 | wc -l
echo "=== 测试 ==="
curl -s -m 10 -o /dev/null -w 'http_code=%{http_code}\n' http://127.0.0.1:20080/
