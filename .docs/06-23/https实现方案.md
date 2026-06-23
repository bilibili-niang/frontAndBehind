🚀 Cloudflare Tunnel 配置文档

📋 前提条件
✅ 已在 Cloudflare 接管域名
✅ 已安装 cloudflared（下载地址）
✅ 本地服务已运行（如 localhost:8080）

🔧 配置步骤（可直接复制）

1. 登录 Cloudflare

cloudflared tunnel login

浏览器会自动打开，选择你的域名并授权。

2. 创建隧道

cloudflared tunnel create my-tunnel

输出示例：
Created tunnel my-tunnel with id 12345678-1234-1234-1234-123456789abc

记录下 Tunnel ID（如 12345678-1234-1234-1234-123456789abc）

3. 创建配置文件

Linux/Mac:
mkdir -p ~/.cloudflared

Windows:
mkdir %USERPROFILE%.cloudflared

创建 config.yml：

tunnel: YOUR_TUNNEL_ID_HERE
credentials-file: /root/.cloudflared/YOUR_TUNNEL_ID_HERE.json

ingress:
  hostname: your-domain.com
    service: http://localhost:8080
  service: http_status:404

替换说明：
YOUR_TUNNEL_ID_HERE → 你的 Tunnel ID
your-domain.com → 你的域名
localhost:8080 → 你的本地服务地址和端口

4. 路由域名到隧道

方法一：命令行（推荐）

cloudflared tunnel route dns my-tunnel your-domain.com

方法二：手动添加 DNS 记录

在 Cloudflare 控制台：
类型：CNAME
名称：your-domain.com
目标：YOUR_TUNNEL_ID_HERE.cfargotunnel.com
代理状态：橙色云图标（开启）

5. 启动隧道

临时运行：

cloudflared tunnel run my-tunnel

后台运行（Linux systemd）：

cloudflared service install
systemctl start cloudflared
systemctl enable cloudflared

后台运行（Windows 服务）：

cloudflared service install

📁 完整配置文件示例

~/.cloudflared/config.yml

tunnel: 12345678-1234-1234-1234-123456789abc
credentials-file: /root/.cloudflared/12345678-1234-1234-1234-123456789abc.json

ingress:
  # 主域名
  hostname: example.com
    service: http://localhost:8080
  
  # 子域名
  hostname: api.example.com
    service: http://localhost:3000
  
  # 通配符（可选）
  hostname: *.example.com
    service: http://localhost:8080
  
  # 默认路由（捕获其他请求）
  service: http_status:404

🎯 多服务配置示例

tunnel: YOUR_TUNNEL_ID
credentials-file: /root/.cloudflared/YOUR_TUNNEL_ID.json

ingress:
  # Web 服务
  hostname: web.example.com
    service: http://localhost:8080
  
  # API 服务
  hostname: api.example.com
    service: http://localhost:3000
  
  # 静态文件
  hostname: static.example.com
    service: http://localhost:8000
  
  # SSH（可选）
  hostname: ssh.example.com
    service: tcp://localhost:22
  
  # 默认 404
  service: http_status:404

🔍 验证配置

检查隧道状态
cloudflared tunnel list

测试连接
curl https://your-domain.com

查看日志
journalctl -u cloudflared -f  # Linux
cloudflared tunnel run my-tunnel  # 临时运行查看日志

🛠️ 常用命令

列出所有隧道
cloudflared tunnel list

删除隧道
cloudflared tunnel delete my-tunnel

更新隧道
cloudflared tunnel update my-tunnel

查看隧道详情
cloudflared tunnel info my-tunnel

✅ 完成！

访问 https://your-domain.com 即可，HTTPS 自动启用！🎉

💡 提示

证书自动续期：Cloudflare 自动管理 SSL 证书
无需端口映射：隧道直接连接，无需路由器配置
免费使用：个人使用完全免费
支持 WebSocket：自动支持 WebSocket 连接