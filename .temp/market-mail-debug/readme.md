# market-mail-debug — 市场研判邮件未发送诊断与修复脚本

2026-11-10 排查「基金/股票的邮件没有发送」的完整诊断链，全部脚本对生产库只读（复现类均在事务内 ROLLBACK，零副作用）。
运行方式统一：`cd backend/apps/crossPlatformBackend && ../../node_modules/.bin/tsx Z:\frontAndBehind\.temp\market-mail-debug\<脚本>`（要求 dev 后端 3279 在跑，连生产库）。

## 脚本清单

| 脚本 | 用途 | 状态 |
|------|------|------|
| repro-news.ts | 事务内复现 upsertNews 落库（40 条新闻 create 全成功→排除 news 数据问题），回滚零副作用 | 已完成使命 |
| repro-dup.ts | 最小复现：同键 create 撞 uk_news_source_title_published → 实证错误形态为 SequelizeUniqueConstraintError("Validation error") | 已完成使命 |
| add-mail-node.ts | 给工作流 40/41 编排 mailSend 节点（走 /api/workflow/update，幂等：已有 mailSend 则跳过），回读验证 | 已执行成功 |
| trigger-and-watch.ts | 触发一轮真实 run 并盯到结束，打印 mailSend 实际发信输出（参数=definitionId） | 已执行成功（run 5590 发信成功） |

## 诊断结论（2026-11-10）

1. **根因 1（主因）**：工作流 40/41 定义中无 mailSend 节点（需求 .docs/11-09 验收清单 P1 挂账未实施）——邮件链路从未接入
2. **根因 2（并发竞态）**：两方向 09:00/21:00 同刻触发，全市场新闻源两方向 100% 同题，`upsertNews` findOne→create 在 REPEATABLE READ 下有竞态窗口，后到方撞 `uk_news_source_title_published` → SequelizeUniqueConstraintError（message 恰为 "Validation error"）→ run 5544 中断。修复：MarketRepository.upsertNews create 捕获 UniqueConstraintError 幂等跳过（uk 冲突=已存在的确定性信号）
3. 修复验证：run 5590 全链路 success，mailSend 真实发信 `{"to":["killicestone@126.com"],"subject":"科技板块市场情报研判"}`

## 注意

- 竞态修复是 src 代码改动（MarketRepository.ts），**需提交并部署到服务器容器**，否则生产 21:00 两方向并发时国债方向仍可能撞竞态（邮件节点定义已落生产库，部署前科技方向可正常发信）
- 排查中曾触发 run 5589 被后端重启打断成僵尸 running，已用 /api/workflow/run/cancel 取消
