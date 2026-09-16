# share-db-copy：远程 share 表镜像到本地（2026-09-16）

## 用途

把远程库（122.51.117.18:23303 / admin_project）的 share 域数据完整复制到本机 MySQL，
用于「资源·影片·作品三级模型」本地实验隔离（需求见 `.docs/09-16/资源影片作品三级模型需求.md`），
避免实验性 DDL/迁移脚本误伤远程数据。

## 已执行结果（2026-09-16）

| 表 | 远程 | 本地 | 对账 |
|----|------|------|------|
| share（含软删全量） | 3299 行 | 3299 行 | ✅ 行数/上架数/tmdbMeta 数/fileTree 数/urlHash 去重数/id 范围全一致 |
| shareCategory | 1 行 | 1 行 | ✅ |

本地库：`127.0.0.1:3306` / root / `admin_project`（与 fileManagerServer 的 FM_DB 同实例）。

## 脚本说明（copy-share-table.js）

- 远程连接**只读**（仅 SELECT/SHOW，无任何写远程语句）
- 安全闸：本地已有 share 表时拒绝执行（防覆盖）；物理外键检测
- 分批 200 行游标流式复制；JSON 列（fileTree/tmdbMeta/recoveryPages/aiReviewResult）显式 stringify
- 列名反引号包裹（shareCategory 的 `order` 为保留字）
- 重灌方法：先手动 `DROP TABLE admin_project.share`（或 sharecategory）再跑

## 本地开发切库指引

`backend/apps/crossPlatformBackend/.env.development` 当前指向远程库；本地实验时改为：

```
DATABASE_HOST=127.0.0.1
DATABASE_PORT=3306
DATABASE_PASSWORD=123456
```

注意：本地库仅含 share + shareCategory 两张表；后端启动的库自检会补建其余空表，
但 user 体系为空（admin/123456 无法登录本地库），登录依赖的接口需另行从远程补 user 表或造数。
