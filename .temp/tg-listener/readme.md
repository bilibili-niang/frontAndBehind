# TG 网盘频道监听 worker

监听两个网盘影视 TG 频道(@Netdisk_Movies、阿里夸克百度网盘4K影视资源)的新消息,
结构化提取(名称 / 多平台链接 / 提取码)后写入 `messages.jsonl` 并打印。

## 使用

1. 确保 clash 开着(混合端口 7897)
2. 双击 `start-tg-listener.cmd`(或命令行 `node worker.mjs`)
3. **首次运行**:终端会打印登录二维码和 `https://t.me/login?token=...` 链接——用手机 Telegram 点开链接(或扫码)确认登录,窗口 10 分钟内有效,二维码自动刷新
4. 授权一次后 session 持久化在 `session.json`,以后双击直接进入监听,免登录

## 监听频道(可改)

`worker.mjs` 顶部 `TARGET_NAMES` 数组,按名称模糊匹配。

## 输出

- 终端实时打印 + `messages.jsonl` 追加(JSONL,含 channel/messageId/date/text/parsed)
- Phase 2(待做):对接后端入库接口,消息直接进 panCrawl 资源管线

## 技术备注

- 凭据走 Telegram Desktop 官方开源 api_id(6)+ QR 扫码授权,session 为 GramJS StringSession
- K 版网页 localStorage 的 authKey 是临时密钥(AUTH_KEY_UNREGISTERED),提取路线不可行,QR 才是正解
- MTProto 走 socks5 127.0.0.1:7897 出墙;GramJS 代理字段为 `socksType: 5`
