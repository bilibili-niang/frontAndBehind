# blog-api-test 博客域 API 自测

2026-10-13 博客功能（`.docs/10-13/博客功能需求.md`）后端自测台账。

## 文件

| 文件 | 用途 |
|------|------|
| `dev-server.ts` | 博客域专用 dev 入口：绕过 main.ts 的「启动爬取块」与 cron 调度，只做 `@` 别名注册 + `initDatabase()`（sync 建 `blog_article` 表 + editor 角色种子）+ `app.listen(3299)` |
| `api-test.ts` | e2e 断言脚本：公开列表/详情、阅读数自增、草稿与发布口径、参数校验、软删、未登录 401、改他人 403、无角色 403 |
| `tamper-author.ts` | 把文章 authorId 篡改为他人（`--restore` 还原），供 403 归属校验用例 |

## 跑法

cwd 必须是 `backend/apps/crossPlatformBackend`（`@` 别名按 cwd 解析；连的是生产库，blog_article 为空表无破坏）：

```bash
# 终端 1：起测试服务（不触发爬取）
cd backend/apps/crossPlatformBackend
pnpm exec tsx ../../../.temp/blog-api-test/dev-server.ts

# 终端 2：跑 e2e
cd backend/apps/crossPlatformBackend
pnpm exec tsx ../../../.temp/blog-api-test/tamper-author.ts <articleId>   # 先造越权目标（可选）
BLOG_TAMPER_ID=<articleId> pnpm exec tsx --env-file=.env.development ../../../.temp/blog-api-test/api-test.ts
```

## 测试记录（2026-10-13 实测）

**e2e 断言（api-test.ts，对 3299 生产态鉴权服务）**：26/26 通过——公开列表/详情、阅读数原子自增、草稿与发布口径、摘要自动截取、作者快照、列表不拖正文、软删、参数校验 400、非法 id 404、未登录 401、无 editor 角色 403（guest 实证）。

**归属越权专项（tamper-author + ownership-test PHASE=1）**：篡改 authorId 后 admin PUT/DELETE 均被 403 拦截，还原后可正常删除。

**editor 角色正例（grant-role + ownership-test PHASE=2/3）**：guest 无角色 403 → 授予 editor 后创建/删除自己文章 200 → 回收角色后恢复 403。

**关键结论**：dev 后端（3279）回环地址自动放行鉴权（AGENTS §17.6），负面用例必须对生产态语义服务（3299，`NODE_ENV_OVERRIDE=production`）验证。

**dev-server.ts 独立入口的价值**：绕过 main.ts 的启动爬取块（无 env 门）与 cron 调度；tsx（esbuild）不产装饰器元数据会炸 CronConfig，须用 `ts-node --transpile-only --project tsconfig.json` 启。

**清理**：所有测试文章已删（含 guest 名下 f51d 残留）；guest 的 editor 角色已回收；测试服务已停。
