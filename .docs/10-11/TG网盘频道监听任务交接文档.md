# TG 网盘频道监听任务交接文档

> 日期:2026-10-12
> 作者:ZCode(Claude)
> 状态:进行中(Phase 1 已完成上线,Phase 2 待接手)
> 读者:**接手的 AI / 开发者**。本文档自足,不需要读历史会话;所有上下文、坑、验证方法、下一步都在这里。

## 0. 一句话现状

TG 网盘频道自动抓取的**后端定时任务已开发完成、已上生产代码、已真实入库 88 条资源**;**尚未启用**(任务行 enabled=false),启用前必须先完成「Phase 2:CF Worker 反代确认 + 生产验证」。本地另有一个 GramJS 常驻 worker 备选方案,处于可用但未激活状态。

## 1. 需求背景

用户在 Telegram 订阅了专门发布网盘影视资源的频道(至少两个),希望自动监听新发布消息,把其中的网盘链接自动入库到「攒点工具」资源站(fight4beauty.com),复用现有 panCrawl 资源管线(验活、建树、item 识别、前端展示全自动衔接)。

**目标频道(用户确认)**:

| 频道名 | username | 类型 |
|--------|----------|------|
| 海外影视资源频道(夸克、阿里、百度) | `Netdisk_Movies` | 公开频道 |
| 阿里、夸克、百度网盘4K影视资源 | `Aliyun_4K_Movies` | 公开频道 |

消息格式高度规整(解析验证 20/20 通过):

```
名称:通往你的地图 The Map That Leads to You (2025)
描述:……
阿里:https://www.alipan.com/s/ompoV17FTQF
夸克:https://pan.quark.cn/s/f8e7299e1a4a
大小:NG
标签:#剧情 #爱情
```

(部分频道消息带「提取码:xxxx」,有的没有——直链型。)

## 2. 最终架构(已实现)

**放弃 MTProto/Bot,采用公开频道网页版抓取** `https://t.me/s/<username>`(服务端渲染 HTML,无需登录、无需 MTProto、无需账号):

```
cron job (telegramChannel, 每10分钟)
  → GET {TG_MIRROR_BASE}/s/<channel>(带 HMAC 签名头)
    → CF Worker(gbooks-proxy,Host 分流 tg.fight4beauty.com → https://t.me)
      → t.me/s/ 页面 HTML(约 130KB,最近 20 条消息)
  → 正则解析:data-post="<channel>/<id>" 分块 + .tgme_widget_message_text 剥标签
  → 增量过滤(游标 = cron_config `telegramChannelCursor:<channel>`)
  → 逐链接 panCrawlService.persistResource(urlHash 去重 + verifyPanLink 验活 + 入库)
    → 后续建树(treeRefresh cron)/item 识别自动衔接
```

**为什么不用 MTProto(重要,别走回头路)**:

- Bot API:Bot 无法加入别人的频道,直接排除
- MTProto 用户客户端(GramJS):技术上可行但有硬阻塞——①服务器(腾讯云国内)连不上 TG,必须代理;②本地跑则电脑关机即断;③TG Web K 版 localStorage 的 authKey 是**临时密钥**,提取出来报 `AUTH_KEY_UNREGISTERED`,提取路线不可行;④QR 扫码授权可行(worker.mjs 已实现)但需要常驻环境
- t.me/s/ 网页抓取:零账号依赖、纯 HTTP、服务器经 CF Worker 反代可达,公开频道内容完全覆盖网盘发布消息的需求

## 3. 代码与配置位置

### 后端(已提交,commit 625b0d0a)

| 文件 | 说明 |
|------|------|
| `backend/apps/crossPlatformBackend/src/cron/jobs/telegramChannel.job.ts` | **核心 job**(抓取/解析/游标/入库/签名/实时进度字段已留) |
| `backend/apps/crossPlatformBackend/src/cron/jobs/index.ts` | jobRegistry 注册 `telegramChannel` |
| `backend/apps/crossPlatformBackend/src/cron/index.ts` | BUILTIN_JOB_SEEDS(默认 **disabled**,每 10 分钟) |
| `backend/apps/crossPlatformBackend/.env.development` | `TG_MIRROR_BASE=https://tg.fight4beauty.com`(注:job 已改读 cron_config,此 env 仅遗留) |

### 关键配置(cron_config 表,生产/开发同库)

| configKey | 当前值 | 说明 |
|-----------|--------|------|
| `telegramChannelMirror` | `"https://tg.fight4beauty.com"`(**JSON 合法格式,必须带引号**) | 抓取基址。⚠️ 值必须是 `JSON.stringify` 后的形态——裸字符串会让 getJson 的 JSON.parse 失败并静默回退到 https://t.me(国内被墙,任务必失败)。正确写法见 `.temp/tg-listener/fix-json.mts` |
| `telegramChannelCursor:Netdisk_Movies` | 5481 | 抓取游标(最后处理的消息 id) |
| `telegramChannelCursor:Aliyun_4K_Movies` | 同步推进中 | 同上 |
| `proxy_secret` | 64 字符 hex | 反代 HMAC 密钥(gbooks-proxy Worker 的 PROXY_SECRET env 同值,已存在勿动) |

### CF 侧(已配置)

- **gbooks-proxy Worker** 脚本已更新:`HOST_UPSTREAM` 增加 `'tg.fight4beauty.com': 'https://t.me'`(2026-10-11 浏览器代改并部署)
- **Route**:`tg.fight4beauty.com/*` 已加(gbooks-proxy → 域 tab → 自定义域和路由)
- **DNS**:`tg` A 记录 192.0.2.1(proxied)已加
- **PROXY_SECRET**:gbooks-proxy 现有 env,无需动

### 本地 worker(备选形态,已实现未激活)

`.temp/tg-listener/`:GramJS 常驻 worker(QR 扫码授权 + 双频道监听 + messages.jsonl)。`start-tg-listener.cmd` 一键启动(需 clash 7897)。**首次启动需手机 TG 点确认链接完成 QR 授权**。此形态与后端 cron 互为备份,当前以后端 cron 为主线。

## 4. 已验证的事实(全部实测,勿重复踩坑)

| # | 事实 | 证据 |
|---|------|------|
| 1 | t.me/s/ 页面解析:20/20 消息全部可解析(名称+多平台链接+码) | `.temp/tg-listener/tg-netdisk.html` + python 验证 |
| 2 | 反代链路:无签名 401 / 带签名 200(HMAC 两端一致) | `verify-tg-proxy.mts` 输出 |
| 3 | 后端 job 经反代真实入库 73 条(ALIYUN 31/BAIDU 15/QUARK 27,全部 linkStatus=1) | DB `share WHERE source='telegram'` |
| 4 | 增量游标正确:第二轮 Netdisk 增量 0(游标 5481) | cron_log / tg-console.log |
| 5 | 单频道失败不阻断(部分成功语义):Netdisk 入库 49 时 Aliyun fetch failed,任务 FAILED 但 49 条已入库 | cron_log result stats |

## 5. 踩坑记录(每一条都真实发生,接手必读)

1. **`isReverseProxyHost` 要传完整 URL**:它内部 `new URL(host).hostname`——传裸 hostname 会 throw 被 catch 吞掉返回 false → 不签名 → 反代 401。正确:`buildSignedHeaders('GET', mirrorBase, path, {})`(mirrorBase 含 https://)
2. **cron_config 值必须 JSON.stringify 后写入**:mysql2 直写裸字符串会让 getJson 的 JSON.parse 失败 → 静默回退默认值(症状:mirror 日志显示 https://t.me)。修正脚本 `fix-json.mts`(UPDATE configValue = '"https://..."')
3. **dotenv CLI 只在 nodemon 最初启动读一次**:nodemon 重启 main.ts 子进程继承旧环境——运行中改 .env 对已跑进程无效。可变配置按铁律走 cron_config(运行时读)
4. **tsx(esbuild)不支持 emitDecoratorMetadata**:tsx 跑任何 import ORM 模型的脚本必炸(`Specified type of property 'configValue' cannot be automatically resolved`)。**调试 job 只能用 dev 后端进程 + 管理接口触发**,或 ts-node(nodemon 同款)
5. **dev 后端进程树会双实例打架**:nodemon 重启出新 ts-node 但旧实例可能仍占 3279——症状:API 正常但跑旧代码。处理:taskkill 全部相关 PID(按 netstat 3279 的 PID 反查)后分离重启(本会话已清理并分离重启,PID 见 tg-console.log)
6. **该 job 的执行日志与 cron_log 分离**:逐频道 logInfo 进 app_log(category=TelegramChannelJob,控制台同步打);cron_log 只有 START/FAILED/SUCCESS + result JSON(stats)。**但当前 app_log 的 telegram job 日志只有「抓取失败」级,「本轮 mirror=」的 info 在 tg-console.log 有而 app_log 缺失(原因未深究)**——查问题优先看 tg-console.log
7. **BaseJob.getConfigSchema 是同步契约**:写成 async 返回 Promise → execute 接口 500「schema.fields is not iterable」
8. **单频道 fetch failed 是偶发**(CF/网络瞬断),重跑即好;任务设计为失败不推进游标,自动重试
9. **job 依赖后端进程能访问 tg.fight4beauty.com**:CF 域国内直连可达(实测 401/200 响应 <1.5s);生产容器同理 ✓

## 6. 当前状态与下一步

### 已完成 ✅

- Phase 1:监听可行性验证(网页读消息/解析 20/20)
- 后端 cron job 开发+注册+真实入库 73 条
- CF Worker tg 上游 + Route + DNS + 签名链路
- 本地 GramJS worker(备选,未激活)
- 代码已提交推送(commit 625b0d0a),生产已部署

### 待办 ⬜(按优先级)

1. **【决策+一键】启用生产任务**:管理后台 → 定时任务 → 「TG 网盘频道抓取(内置)」→ 启用。⚠️ 启用后生产每 10 分钟真实抓取+入库(资源直接进公开列表,验活有效才入库,风险可控);也可以先手动「立即执行」观察一轮
2. **【验证】生产首轮执行检查**:启用后查 cron_log(管理页任务详情)确认 success;查 DB `SELECT COUNT(*) FROM share WHERE source='telegram'` 增长;C 端首页/搜索能看到 TG 来源资源
3. **【观察】建树衔接**:TG 新资源无树,靠 treeRefresh cron(每 2 小时)自动 noTree 补树;夸克/阿里建树成功率高,百度需提取码(消息带码的会入库 code)
4. **【待拍板】Aliyun_4K_Movies 频道一轮失败重试**(fetch failed 偶发,重跑即好——已由后续轮次覆盖,当前游标已同步,无需动作)

### Phase 2 剩余(可选增强,非阻塞)

- 入库资源的「telegram 来源」前端标识(列表/卡片加来源徽章)——share.source 字段已存 'telegram',前端未消费
- 失败链接的死链处置流程(verifyPanLink INVALID 的直接丢弃,无死链残留,无需处理)
- 游标/配置的管理页可视化编辑

## 7. 调试工具箱(全部实测可用)

```bash
# 手动触发一轮(经 dev 后端,连生产库)
TOKEN=$(curl -s -X POST http://localhost:3279/api/user/login -H "Content-Type: application/json" \
  -d '{"userName":"icestone","password":"icestone233"}' | python -c "import json,sys; print(json.load(sys.stdin)['data']['token'])")
curl -s -X POST "http://localhost:3279/api/cron/jobs/a0b998687dc14f9aa9e374b4860035ac/execute" \
  -H "Blade-Auth: $TOKEN" -H "Content-Type: application/json" -d '{}'

# 查任务执行记录(cron_log)
curl -s "http://localhost:3279/api/cron/jobs/a0b998687dc14f9aa9e374b4860035ac/logs" -H "Blade-Auth: $TOKEN"

# 查入库实况(mysql2,连生产同库)
cd backend/apps/crossPlatformBackend && NODE_ENV=development pnpm exec dotenv -e .env.development -- \
  pnpm exec tsx R:/frontAndBehind/.temp/tg-listener/check-ingest.mts

# 验证反代签名链路(无签名 401 / 带签名 200)
NODE_ENV=development pnpm exec dotenv -e .env.development -- \
  pnpm exec tsx R:/frontAndBehind/.temp/tg-listener/verify-tg-proxy.mts

# 修 cron_config JSON 形态(如再次写坏)
NODE_ENV=development pnpm exec dotenv -e .env.development -- \
  pnpm exec tsx R:/frontAndBehind/.temp/tg-listener/fix-json.mts
```

**调试原则**(本任务实测教训):

- 不要用 tsx 直调 job/ORM(见坑 4),用 dev 后端 + 管理接口
- 排查先看 tg-console.log(dev 后端 stdout,信息最全),再看 DB(游标/入库数),最后才 app_log
- DB 是同库:dev 后端跑的任务=生产数据,验证结果直接查 `share WHERE source='telegram'`

## 8. 相关文档

- [服务器性能优化收尾与剩余配置指引](../../10-11/服务器性能优化收尾与剩余配置指引.md)(同日并行工作)
- `.docs/09-21/反代HMAC验签Worker脚本.md`(Worker 验签脚本源头)
- `.temp/tg-listener/readme.md`(GramJS worker 备选形态说明)
- `.temp/work-empty-12755/readme.md`(同日其他工作:首页死卡/慢查询/百度建树)
