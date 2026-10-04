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
