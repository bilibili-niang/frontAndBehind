# TG 频道搜索 Provider（tgChannel）

> 2026-10-12 落地。把「TG 频道站内搜索」做成 PanCrawl 搜索源并设为默认——用户搜片名时直接检索订阅频道的历史消息，搜到即提取网盘链接走标准入库管线。

## 结论（探针验证）

- `t.me/s/<channel>?q=<片名>` 经 CF 反代可用，Telegram 服务端模糊检索对中文别名友好（「机智的监狱生活」能命中频道里的「机智牢房生活」）
- 有相关度噪音（部分查询混入不相关消息/目录帖），由「网盘 URL 白名单」过滤兜住
- 偶发 `IncompleteRead` 连接中断，重试即可

## 交付物

| 位置 | 内容 |
|------|------|
| `backend/.../search/tgChannelProvider.ts` | Provider 本体（反代+HMAC 签名+读 cron_config `telegramChannelMirror` 单一数据源） |
| `backend/.../search/tgChannelPage.ts` | 纯函数解析（data-post 分块/剥标签/**href 抽取**/网盘 URL 过滤），tsx 可测 |
| `backend/.../search/providerRegistry.ts` + `builtInProviders.ts` | type `tgChannel` 注册 + 内置条目（priority=5，缺省启用） |
| `frontApps/.../search-provider.ts` + `SearchProviderForm.tsx` | 前端类型 + 表单配置分支（channels/timeout/maxMessages） |
| `backend/.test/.../tg-channel-provider.test.ts` | 单测 4 项（解析/过滤/提链/标题回退），tsx --test |
| `integration-probe.ts`（本目录） | 真实链路探针：搜索→解析→提链，不写库 |

## 实测坑（都踩过）

1. **锚文本链接**：t.me/s 页面 `<a href="网盘URL">夸克</a>` 剥标签后 URL 丢失——解析器必须在剥标签前抽取正文范围内 href 拼回文本（单测第 1 条抓的现行）
2. **tsx 跑不了 provider 模块**：import 链含 CronConfigRepository（ORM）——纯函数全下沉 `tgChannelPage.ts`，单测只 import 纯模块
3. **ts-node 配方**：必须复制到 app 根目录 + module-alias addAliases + db.addModels（详见 integration-probe.ts 头注释）
4. **t.me/s ?q= 不支持翻页**：page>1 恒返回空（上层翻页循环自然终止）
