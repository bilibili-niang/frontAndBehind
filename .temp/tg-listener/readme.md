# TG 网盘频道监听 worker

监听两个网盘影视 TG 频道(@Netdisk_Movies、阿里夸克百度网盘4K影视资源)的新消息,
结构化提取(名称 / 多平台链接 / 提取码)后写入 `messages.jsonl` 并打印。

> 生产主线是后端 cron job(telegramChannel,每 10 分钟,已自驱)——见
> `.docs/10-11/TG网盘频道监听任务交接文档.md`;本目录另含调试/回补工具与 GramJS 备选 worker。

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

## 历史回补工具(2026-10-12)

| 脚本 | 作用 | 状态 |
|------|------|------|
| `history-probe.py` | 只读探针:验证 t.me/s `?before=` 翻页(经 CF 反代,python 复刻 HMAC 签名)+ 按深度采样历史消息密度 | ✓ 翻页可用;两频道历史合计约 2.5~3 万条消息、6~7 万链接 |
| `pilot-history-backfill.ts` | 历史回补试点:游标之前向回翻页,消息喂 persistResource 管线(urlHash 去重+验活),绝不写游标 | ✓ 试点完成,结论见下 |

**试点结论(2026-10-12)**:Netdisk 游标前 100 条消息 248 链接几乎全是重发(238 重复/10 死/0 新);
Aliyun 120 条消息 289 链接 → 新增 91+、验活丢弃 42,**新链接存活率约 68%**;两频道试点累计入库
351 行(347 活链,96% 即建树)。全量回补规模与放量决策待用户拍板。

**运行须知(实测坑,详见 `pilot-history-backfill.ts` 头注释)**:
- 必须在 `backend/apps/crossPlatformBackend` 目录下,把脚本**复制到 app 根目录**执行
  (`cp ../../../.temp/tg-listener/pilot-history-backfill.ts ./.tmp-pilot.ts`),跑完删——
  从 .temp 原地运行会分裂模型注册宇宙(INSERT 全报 `Field 'id' doesn't have a default value`)
- 必须 `ts-node --transpile-only`,不能 tsx(esbuild 缺 emitDecoratorMetadata,ORM 装饰器必炸)
- 脚本内先 `module-alias.addAliases` + `db.addModels(Object.values(db.models))`,
  且 PanCrawlService 引入须在裸 `db.query` 之前(顺序错了 INSERT 会坏,原因未深究,金丝雀已内置自检)
- 后台跑多实例会互相污染(去重兜底不重复入库,但日志交错/统计失真)——跑前确认无残留
  ts-node 进程(`wmic process where "name='node.exe'" get commandline | findstr tmp-pilot`)
