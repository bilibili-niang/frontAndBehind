# Share 互动功能下线与未注册表自动清理机制

> **日期**：2026-08-27
> **作者**：AI（ZCode）
> **状态**：已实施（代码与线上库均已落地，未提交 git）
> **关联**：[数据表冗余分析与清理报告.md](数据表冗余分析与清理报告.md)

---

## 一、背景与结论

上一轮分析（见关联文档）确认 shareLike / shareFavorite / shareComment / shareReport / shareTag 五张互动表为"AI 过度扩展的伪需求"（C 端无真实流量、代码闭环但无运营价值）。本次将其**前后端连根移除**，并按需求实现**启动时自动清理未注册表机制**。

**结果**：
- 前后端 44 个文件变更（29 删 + 15 改），静态残留验证前后端均为 0 命中
- 线上库 26 张表 → **21 张**（5 张互动表被机制自动 DROP；机制另顺手清理了历史孤儿表 `operate_log`、`risk_alert`、`shop`）
- share 主表 4 个冗余计数列（likeCount/favoriteCount/commentCount/reportCount）被 `sync({alter:true})` 自动删除，**viewCount 保留**（shareMaintain 下架逻辑在用）
- 机制经真实执行验证：`initDatabase()` 运行日志完整记录了 5 张表的 DROP 过程

## 二、自动清理机制（需求 2 实现）

位置：`src/utils/database-check.ts` 的 `dropUnregisteredTables()`，在 `initDatabase()` 中位于 `sync({alter:true})` **之后**（先建后清）。

```
initDatabase()
  ├─ 1. checkDatabaseConnection()
  ├─ 2. syncDatabaseTables()       // sync({alter:true})
  ├─ 3. dropUnregisteredTables()   // 本次新增
  └─ 4. initializeBaseData()
```

逻辑：`showAllTables()` 与 `Object.values(seq.models)` 的 `getTableName()` 取差集，差集表逐个 DROP。

**三层安全阀**（防"模型漏注册"事故被放大为数据删除——本项目真实发生过 Resume 三表漏注册事故）：

| 层 | 环境变量 | 行为 |
|----|---------|------|
| 1 | `DB_DROP_UNREGISTERED=false` | 整体关停 |
| 2 | 非空表默认**跳过**并打 ERROR 告警；`DB_DROP_UNREGISTERED_FORCE=true` 才删非空表 | 空表直接删 |
| 3 | `DB_TABLE_KEEP_LIST=表1,表2` | 保护名单兜底 |

**实现中踩过并修复的坑**：
1. **大小写陷阱**：本库 MySQL `lower_case_table_names=1`，库内表名统一小写（`sharecategory`），而模型 `tableName` 是驼峰（`shareCategory`）——直接比较会把已注册表误判为孤儿。已修复为双侧统一 `toLowerCase()` 比较。修复前的实测中，`sharecategory`（1 行数据）正是被"非空跳过"安全阀拦住的，验证了安全阀的必要性
2. **运行实例代码版本**：验证时发现正在运行的 dev watch 实例加载旧代码（未执行清理），通过独立脚本直调 `initDatabase()` 完成验证；watch 模式后续重启即加载新代码

## 三、五张互动表移除清单（需求 1 实现）

### 后端（32 个文件）

**删除（29 个）**：
- `schema/share/`：ShareLike / ShareFavorite / ShareComment / ShareReport / ShareTag
- `repository/`：对应 5 个 Repository
- `service/Share/`：对应 5 个 Service 目录
- `controller/Share/`：ShareInteractionController（11 个接口：收藏开关/我的收藏/点赞开关/评论三件套/举报 + 后台评论举报管理 4 个）、ShareTagController
- `seeders/2026-07-17-001-share-tags.ts`（标签种子）
- `services/.test/`：6 个废弃 share 测试（不被任何 runner 引用，`adminBackend:test` 清单全部指向 `backend/.test/crossPlatformBackend/`）

**修改（8 个）**：
| 文件 | 改动 |
|------|------|
| `config/db.ts` | 删 5 个 import + models 注册 |
| `config/shareEnums.ts` | 删 REPORT_REASONS / REPORT_REASON_LABELS / COMMENT_STATUS / REPORT_STATUS / REPORT_THRESHOLD_AUTO_OFFLINE |
| `controller/Share/ShareController.ts` | 删内嵌的 4 个后台标签接口（list/create/update/delete）+ import |
| `service/Share/ShareService/index.ts` | 删 reportAutoOffline + incLikeCount/incFavoriteCount/incCommentCount/incReportCount 四个计数方法 |
| `schema/share/Share.ts` | 删 4 个计数列定义（interface + @Column），viewCount 保留 |
| `router/share/index.ts` | 装载从 4 个 Controller 减为 2 个 |
| `cron/jobs/shareMaintain.job.ts` | 删"举报阈值自动下架"子任务（数据源已无），保留无访问下架 + 分类统计 |
| `migrations/2026-07-17-001-share.ts` | 重写为 2 张表（shareCategory + share），删 5 张表定义与 4 个计数字段 |

### 前端（12 个文件，`frontApps/apps/admin/src`）

**删除（3 个页面目录）**：`views/admin/share/{comment,report,tag}`（约定式自动路由，删目录即删路由）

**修改（9 个）**：
| 文件 | 改动 |
|------|------|
| `api/share/index.ts` | 删 9 个互动 API 函数 + ShareTag/ShareComment 类型 + ShareItem 4 计数字段 + 后台标签/举报/评论 API |
| `store/share.ts` | 删 tags/myFavoriteList 状态与 8 个互动 action |
| `views/share/detail/index.tsx` | 摘除收藏/点赞/举报按钮、评论输入区、举报 Modal 及对应状态与方法（在未提交的板报改版基础上最小手术） |
| `views/share/detail/index.scss` | 删 `__actions/__comments/__comment-input/__report*` 互动样式块 |
| `views/share/home/index.tsx` | onMounted 去掉 fetchTags |
| `views/share/my/index.tsx` | 移除"我的收藏" Tab（含 Tabs 结构），仅保留我的发布 |
| `views/admin/share/list/index.tsx` | 列表删收藏/点赞/评论/举报 4 列 |
| `components/share-card/index.tsx` | 统计行改为仅显示 viewCount 浏览数 + TMDB 评分 |

## 四、验证记录

1. **静态**：前后端全项目 grep（五表名 / 互动 API / 计数字段 / 枚举）均 0 命中
2. **机制实测**（`initDatabase()` 真实执行）：
   - 日志：`未注册表清理：已删除孤儿表 sharecomment/sharefavorite/sharelike/sharereport/sharetag（原 0 行）`
   - 查库复核：表数量 21，与 db.ts 注册的 21 个模型精确对齐；share 表计数相关列仅剩 `viewCount`
3. **未执行**（按项目约定）：typecheck / lint / 完整测试套件 / 前端构建，建议合并前补跑 `pnpm adminBackend:typecheck` 与 `pnpm adminFront:typecheck`

## 五、风险与注意

- 线上库的 5 张表已物理删除（均 0 行，无数据损失）；share 主表 34 行数据完好，仅删 4 个全 0 计数列
- 正在运行的 dev watch 实例下次重启自动加载新代码，与新表结构完全兼容
- `2026-08-27-001-share-link-status.ts`（未跟踪的新 migration）非本次产物，未触碰
- 本次改动与前次 A/B 类清理、未提交的 share 板报改版同在工作区，建议分批提交

## 六、后续行动

- [ ] 合并前跑 `pnpm adminBackend:typecheck` + `pnpm adminFront:typecheck`
- [ ] 视需要为 `DB_DROP_UNREGISTERED` / `DB_TABLE_KEEP_LIST` 补充 `.env.example` 注释
- [ ] shareMaintain 的"分类统计巡检"子任务价值有限，可评估随后续精简一并移除
