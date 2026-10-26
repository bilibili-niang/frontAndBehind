# 全栈优化整改 B 组改动记录

> 日期：2026-10-26
> 作者：lead
> 状态：已实施（静态断言全过；B2 脚本未执行，见需求文档 §10.1）
> 关联：[全栈优化整改需求文档.md](全栈优化整改需求文档.md) §5-B1/B2/B3/B4、C 组

## 1. 改动文件

| 文件 | 改动 | 项 |
|------|------|-----|
| `backend/.../src/config/db.ts` | 摘除 PanCrawlSearchProvider 死模型 import + 注册（2 行） | B1 |
| `backend/.../src/schema/panCrawl/PanCrawlSearchProvider.ts` | **删除**（运行时零读写；`search/types.ts` 同名接口**未动**） | B1 |
| `backend/.../scripts/migrate-search-providers.ts` | **删除**（2026-08-28 一次性脚本，无外部引用） | B1 |
| `backend/.../scripts/migrate-mark-builtin-providers.ts` | **删除**（同上） | B1 |
| `backend/.../src/service/Share/SeoSitemapService.ts` | **新增**：sitemap 构建逻辑自 controller 下沉（缓存/buildSitemap/invalidateSitemapCache/resolveSiteBase/STATIC_PATHS 随迁，XML 输出字节级一致） | B3 |
| `backend/.../src/controller/Share/SeoSitemapController.ts` | 瘦身为纯路由层（route + ctx.type/body） | B3 |
| `backend/.../src/service/Share/ShareService/index.ts` | invalidateSitemapCache 反向引用改指 service（原 service→controller 债务消除） | B3 |
| `backend/.../src/service/Share/ShareMaintainService.ts` | 同上 | B3 |
| `backend/.../src/service/SeoCronService/index.ts` | 新增 findPushLogList/upsertUrl 转发方法（SEO 查询与推送同域内聚） | B3 |
| `backend/.../src/controller/SeoController/index.ts` | 两处 repository 直调改走 seoCronService，删 import | B3 |
| `backend/.../src/service/ResumeService/index.ts` | 新增 findPublicList/findPublicById 转发方法 | B3 |
| `backend/.../src/controller/Resume/PublicController.ts` | 两处直调改走 resumeService（env 开关守卫保留在 controller） | B3 |
| `backend/.../src/controller/User/index.ts` | 删除空导入死行 `import { } from '@/repository/UserRepository'` | B3 |
| `CLAUDE.md` | §5 过期记载修正：「file-manager 3 个测试在源码内」→ 2026-10-26 实测全仓源码 0 散落测试 | B4 |
| `.docs/10-26/生产库治理建议单.md` | **新增**：C1 快照 KV 治理（含修正：payload 已 gzip+base64）/ C2 索引建议单 / C3 share 表体积附录 | C 组 |
| `.temp/cron-job-archive/`（archive.sql + restore.sql + readme.md） | **新增**：cron_job 遗留行归档脚本（幂等软删，**未执行**，等用户核对清单） | B2 |

## 2. 关键决策

- B1 表处置：`initDatabase` 用 `sequelize.sync()`（database-check.ts:34，只建不删，多份迁移文档佐证）——摘模型后遗留表自然留存无害，DROP 需用户另行确认（5 行 legacy 种子无保留价值）
- B3 Seo 查询转发挂靠 SeoCronService（SEO 域内聚），Resume 挂靠既有 ResumeService，未建单方法新服务文件
- B3 顺带消除一处既有分层债务：service 层 import controller 的反向依赖（ShareService:24、ShareMaintainService:9 → controller/Share/index.ts 桶注释早已承认此别扭）

## 3. 验证方式

- 静态断言已过：`src/controller` 目录 `from '@/repository` **0 命中**；`src/service` 目录 `@/controller/` **0 命中**；`@/schema/panCrawl/PanCrawlSearchProvider` 全仓 0 引用；`search/types.ts` 接口完好（PanCrawlService:83 等类型注解走接口）
- 启动/爬取/sitemap 冒烟：按 §14 偏好未主动执行，建议随下次部署自检覆盖（admin-prod 重启健康检查 + GET /api/sitemap.xml 对比）
- typecheck/启动冒烟按 §14 偏好随部署自检覆盖（剩余步骤见需求文档 §10.2）

## 4. 风险与回滚

- 全部改动可 git revert 单 commit 回滚；B1 遗留表未动，无数据风险
- B2 未执行，零线上影响；执行后可用 restore.sql 逐条恢复（剩余步骤见需求文档 §10.1）
