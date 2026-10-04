# db-cleanup（2026-10-04 执行 .temp/db-audit 审计结论）

流程：mysqldump 全量备份 → 单条 ALTER 一次重建（6.8s）→ 接口冒烟 → 浏览器回归。

| 文件 | 说明 |
|------|------|
| `ddl.mts` | 执行脚本：DROP recoveryPages / url→varchar(2000) / DROP idx_share_status_viewCount / DROP idx_share_title |
| `backup/share-20261004-031110.sql.gz` | 备份（15MB gz，71 INSERT 批）。回滚：`zcat backup/share-*.sql.gz \| mysql -h... -u... -p... admin_project` |

结论与核验数据见 `../db-audit/readme.md` 执行记录节。

## 追加 DDL：fileTree JSON 判定生成列化（2026-10-04 第二轮，ddl-generated.mts）

`hasTree`/`fileCount`/`totalSize` 三处 JSON_EXTRACT 均为 fileTree 全列解析（~90MB），是 landing/平台条冷构建、C 端 hasTree 过滤、codeStatus 筛选的共同地板。

- `hasTree TINYINT(1) STORED GENERATED`：fileTree.tree 双判（SQL NULL 与 JSON null 都算无树，与原点键查询语义一致）
- `treeFileCount INT` / `treeTotalSize BIGINT STORED GENERATED`：`JSON_VALUE(... RETURNING SIGNED NULL ON ERROR)`（容错非数字值——首版 CAST 在 120 行报 ER_INVALID_JSON_VALUE_FOR_CAST；且生成列内禁用 DEFAULT NULL ON ERROR 拼写，须写 NULL ON ERROR）
- `idx_share_sourceType_status_hasTree_createdAt_id`：C 端公开列表索引覆盖
- 执行 10.1s；核验 hasTree=1 共 10429 行（与免码口径吻合）

**⚠️ 生成列不进 Sequelize 模型**（sync({alter:true}) 不删未登记列——recoveryPages 存活实证；若登记，alter 会抹掉 STORED GENERATED 表达式导致失步）。查询侧全部 literal 引用：buildPublicScopeWhere / codeStatus / admin hasTree 投影 / findWorkShareRows(Thin) 投影 / ShareService.list publicScope。

## 追加清理：无平台来源标题键条目（2026-10-05）

用户在手动匹配弹窗看到 notFound 无来源条目（excel:资源清单#r638 证据），拍板「未通过 API 匹配的作品信息从数据层面移除」。

- **备份**：`backup/items-none-cleanup-*.sql.gz`（share_item + share_item_map 全表，7.4MB gz）
- **删除**：`externalSource='none'` 条目 3494（pending 1573 + notFound 1921，含全部边 4615）——单事务 781ms
- **核验**：noneLeft=0、悬空边 0（并发任务竞争留下的 2 条已清）、每个资源至少保留 1 条已匹配条目（归零资源 0 个）
- **连带收获**：并发运行的 itemAutoMatch 任务把其中一条 pending「快乐再出发/快要出发啦 第三季 真人秀」正确匹配到 TMDB 205594《快乐再出发》(2022, 8.8 分)——自动匹配逻辑的实证
- 前向语义：后续 excel 导入等新增的 pending 条目由 itemAutoMatch cron（每 6h）自动消化；匹配不上的会标 notFound 留存
