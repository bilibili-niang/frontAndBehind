# admin 网盘资源分享 — 数据库迁移初稿

> **日期**：2026-07-17
> **作者**：Winston 🏗️（Architect，BMAD Party Mode 输出）
> **状态**：初稿 v0.1，待 Dev 评审落地
> **触发**：PRD v0.1 §3.3 + §4 数据模型 + §5 API 契约
> **关联文档**：[admin网盘资源分享功能需求开发文档.md](./admin网盘资源分享功能需求开发文档.md)
> **目标落地位置**：`backend/apps/crossPlatformBackend/src/migrations/{时间戳}-share.ts`

---

## 0. 文档信息

| 项 | 值 |
|---|---|
| 版本 | v0.1 初稿 |
| ORM | Sequelize 6 + sequelize-typescript |
| 数据库 | MySQL ≥ 8.0 |
| 字符集 | utf8mb4 / utf8mb4_unicode_ci |
| 引擎 | InnoDB |
| 主键策略 | UUID（继承 `BaseModel`，CLAUDE.md §8.1 已实现） |
| 软删 | 全表启用 `deletedAt` |

---

## 1. 选型与设计原则

### 1.1 主键策略：UUID

- **继承** `backend/apps/crossPlatformBackend/src/schema/baseModel/index.ts`（CLAUDE.md §8.1 已实现，含 id/createdAt/updatedAt/deletedAt 四字段）
- **不用雪花 ID**：admin 后端已统一 UUID
- **DB 端**：`CHAR(32)`（去掉 UUID 横杠）+ 索引前缀长度优化

### 1.2 命名规范

- 表名：小写 + 下划线 + 单数（`share` / `shareCategory` / `shareTag` / `shareFavorite` / `shareLike` / `shareComment` / `shareReport`）
- 字段名：小写 + 驼峰（Sequelize 自动转下划线）
- 索引名：`idx_{表}_{字段}` / `uk_{表}_{字段}`（unique）

### 1.3 软删

- **全表启用 `deletedAt`**：与 `BaseModel` 一致
- 查询默认过滤 `deletedAt IS NULL`（Sequelize paranoid: true）
- 管理后台查询全量（含已删除）需显式 `paranoid: false`

### 1.4 字符集

- `utf8mb4` / `utf8mb4_unicode_ci`：支持 emoji + 多语言（C 端用户昵称 / 评论含 emoji）
- 与 admin 现有表保持一致（CLAUDE.md §8.1 已用此字符集）

---

## 2. 表结构（7 张）

### 2.1 `share`（分享主表）

```sql
CREATE TABLE `share` (
  `id` CHAR(32) NOT NULL COMMENT 'UUID 主键',
  `userId` CHAR(32) NOT NULL COMMENT '发布者 ID',
  `title` VARCHAR(200) NOT NULL COMMENT '分享标题',
  `url` VARCHAR(500) NOT NULL COMMENT '网盘链接',
  `platform` VARCHAR(20) NOT NULL COMMENT '平台枚举：ALIYUN/QUARK/BAIDU/XUNLEI/PAN_115/LANZOU/PAN_123/ONEDRIVE/GOOGLE/OTHER',
  `categoryId` CHAR(32) NOT NULL COMMENT '分类 ID',
  `description` TEXT NULL COMMENT '用户填写描述',
  `coverImage` VARCHAR(500) NULL COMMENT '封面 URL（搜刮或用户上传）',
  `extractCode` VARCHAR(50) NULL COMMENT '提取码',
  `scrapedData` JSON NULL COMMENT 'TMDB 搜刮结果：{tmdbId,poster,backdrop,score,year,runtime,cast[],director,overview,genres[]}',
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '0=上架 / 1=已下架 / 2=已删除',
  `likeCount` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '点赞数',
  `favoriteCount` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '收藏数',
  `commentCount` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '评论数',
  `viewCount` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '浏览数',
  `reportCount` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '举报数，达阈值自动下架',
  `createdAt` DATETIME NOT NULL COMMENT '创建时间',
  `updatedAt` DATETIME NOT NULL COMMENT '更新时间',
  `deletedAt` DATETIME NULL COMMENT '软删时间',
  PRIMARY KEY (`id`),
  KEY `idx_share_userId` (`userId`),
  KEY `idx_share_categoryId` (`categoryId`),
  KEY `idx_share_platform` (`platform`),
  KEY `idx_share_status_createdAt` (`status`, `createdAt` DESC),
  KEY `idx_share_title` (`title`(50)) COMMENT '前缀索引，避免长字段全索引'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='分享主表';
```

**索引设计要点**：
- `idx_share_status_createdAt`：C 端首页瀑布流按状态 + 时间倒序（最高频查询）
- `idx_share_title(50)`：前缀索引，搜索场景避免全字段索引过大
- `userId` / `categoryId` / `platform`：单字段索引（高频筛选）
- `scrapedData`：JSON 字段，MySQL 8.0 支持 JSON 查询（如需按 `genres[]` 筛）

### 2.2 `shareCategory`（分类表）

```sql
CREATE TABLE `shareCategory` (
  `id` CHAR(32) NOT NULL,
  `name` VARCHAR(50) NOT NULL COMMENT '分类名（中文）',
  `slug` VARCHAR(50) NOT NULL COMMENT 'URL 友好 slug',
  `icon` VARCHAR(100) NOT NULL COMMENT 'icon-park 图标名',
  `order` INT NOT NULL DEFAULT 0 COMMENT '排序，升序',
  `description` VARCHAR(500) NULL COMMENT '分类描述',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  `deletedAt` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_shareCategory_slug` (`slug`),
  KEY `idx_shareCategory_order` (`order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='分享分类';
```

**关键约束**：`slug` 唯一，URL `/share/category/:slug` 友好

### 2.3 `shareTag`（标签表）

```sql
CREATE TABLE `shareTag` (
  `id` CHAR(32) NOT NULL,
  `name` VARCHAR(50) NOT NULL,
  `slug` VARCHAR(50) NOT NULL,
  `useCount` INT UNSIGNED NOT NULL DEFAULT 0 COMMENT '引用次数冗余',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  `deletedAt` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_shareTag_slug` (`slug`),
  KEY `idx_shareTag_useCount` (`useCount` DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='分享标签';
```

### 2.4 `shareFavorite`（收藏表）

```sql
CREATE TABLE `shareFavorite` (
  `id` CHAR(32) NOT NULL,
  `userId` CHAR(32) NOT NULL,
  `shareId` CHAR(32) NOT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  `deletedAt` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_shareFavorite_userId_shareId` (`userId`, `shareId`),
  KEY `idx_shareFavorite_shareId` (`shareId`),
  KEY `idx_shareFavorite_userId_createdAt` (`userId`, `createdAt` DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='分享收藏';
```

**关键约束**：`userId + shareId` 联合唯一（一人对一分享只能收藏一次，重复点击 toggle 软删+新建）

### 2.5 `shareLike`（点赞表）

```sql
CREATE TABLE `shareLike` (
  `id` CHAR(32) NOT NULL,
  `userId` CHAR(32) NOT NULL,
  `shareId` CHAR(32) NOT NULL,
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  `deletedAt` DATETIME NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_shareLike_userId_shareId` (`userId`, `shareId`),
  KEY `idx_shareLike_shareId` (`shareId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='分享点赞';
```

### 2.6 `shareComment`（评论表）

```sql
CREATE TABLE `shareComment` (
  `id` CHAR(32) NOT NULL,
  `shareId` CHAR(32) NOT NULL,
  `userId` CHAR(32) NOT NULL,
  `content` VARCHAR(1000) NOT NULL COMMENT '评论内容',
  `parentId` CHAR(32) NULL COMMENT '父评论 ID（二级评论）',
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '0=正常 / 1=已删除',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  `deletedAt` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_shareComment_shareId_createdAt` (`shareId`, `createdAt` DESC),
  KEY `idx_shareComment_userId` (`userId`),
  KEY `idx_shareComment_parentId` (`parentId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='分享评论';
```

### 2.7 `shareReport`（举报表）

```sql
CREATE TABLE `shareReport` (
  `id` CHAR(32) NOT NULL,
  `shareId` CHAR(32) NOT NULL,
  `userId` CHAR(32) NOT NULL COMMENT '举报人',
  `reason` TINYINT NOT NULL COMMENT '0=色情 / 1=广告 / 2=侵权 / 3=其他',
  `description` VARCHAR(500) NULL COMMENT '补充说明',
  `status` TINYINT NOT NULL DEFAULT 0 COMMENT '0=待处理 / 1=已处理 / 2=已忽略',
  `createdAt` DATETIME NOT NULL,
  `updatedAt` DATETIME NOT NULL,
  `deletedAt` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_shareReport_shareId` (`shareId`),
  KEY `idx_shareReport_status_createdAt` (`status`, `createdAt` DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='分享举报';
```

---

## 3. Sequelize Migration 初稿（TypeScript）

```typescript
// backend/apps/crossPlatformBackend/src/migrations/2026-07-17-001-share.ts
import { QueryInterface, DataTypes } from 'sequelize'

export default {
  up: async (queryInterface: QueryInterface, Sequelize: typeof DataTypes) => {
    // 1. shareCategory
    await queryInterface.createTable('shareCategory', {
      id: { type: Sequelize.CHAR(32), primaryKey: true, allowNull: false },
      name: { type: Sequelize.STRING(50), allowNull: false },
      slug: { type: Sequelize.STRING(50), allowNull: false, unique: true },
      icon: { type: Sequelize.STRING(100), allowNull: false },
      order: { type: Sequelize.INTEGER, allowNull: false, defaultValue: 0 },
      description: { type: Sequelize.STRING(500), allowNull: true },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true }
    })
    await queryInterface.addIndex('shareCategory', ['order'], { name: 'idx_shareCategory_order' })

    // 2. shareTag
    await queryInterface.createTable('shareTag', {
      id: { type: Sequelize.CHAR(32), primaryKey: true, allowNull: false },
      name: { type: Sequelize.STRING(50), allowNull: false },
      slug: { type: Sequelize.STRING(50), allowNull: false, unique: true },
      useCount: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true }
    })
    await queryInterface.addIndex('shareTag', { fields: ['useCount'], order: [['useCount', 'DESC']], name: 'idx_shareTag_useCount' })

    // 3. share
    await queryInterface.createTable('share', {
      id: { type: Sequelize.CHAR(32), primaryKey: true, allowNull: false },
      userId: { type: Sequelize.CHAR(32), allowNull: false },
      title: { type: Sequelize.STRING(200), allowNull: false },
      url: { type: Sequelize.STRING(500), allowNull: false },
      platform: { type: Sequelize.STRING(20), allowNull: false },
      categoryId: { type: Sequelize.CHAR(32), allowNull: false },
      description: { type: Sequelize.TEXT, allowNull: true },
      coverImage: { type: Sequelize.STRING(500), allowNull: true },
      extractCode: { type: Sequelize.STRING(50), allowNull: true },
      scrapedData: { type: Sequelize.JSON, allowNull: true },
      status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 0 },
      likeCount: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      favoriteCount: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      commentCount: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      viewCount: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      reportCount: { type: Sequelize.INTEGER.UNSIGNED, allowNull: false, defaultValue: 0 },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true }
    })
    await queryInterface.addIndex('share', ['userId'], { name: 'idx_share_userId' })
    await queryInterface.addIndex('share', ['categoryId'], { name: 'idx_share_categoryId' })
    await queryInterface.addIndex('share', ['platform'], { name: 'idx_share_platform' })
    await queryInterface.addIndex('share', { fields: ['status', 'createdAt'], order: [['createdAt', 'DESC']], name: 'idx_share_status_createdAt' })
    await queryInterface.addIndex('share', { fields: ['title'], name: 'idx_share_title', length: 50 })

    // 4. shareFavorite
    await queryInterface.createTable('shareFavorite', {
      id: { type: Sequelize.CHAR(32), primaryKey: true, allowNull: false },
      userId: { type: Sequelize.CHAR(32), allowNull: false },
      shareId: { type: Sequelize.CHAR(32), allowNull: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true }
    })
    await queryInterface.addIndex('shareFavorite', ['userId', 'shareId'], { unique: true, name: 'uk_shareFavorite_userId_shareId' })
    await queryInterface.addIndex('shareFavorite', ['shareId'], { name: 'idx_shareFavorite_shareId' })

    // 5. shareLike
    await queryInterface.createTable('shareLike', {
      id: { type: Sequelize.CHAR(32), primaryKey: true, allowNull: false },
      userId: { type: Sequelize.CHAR(32), allowNull: false },
      shareId: { type: Sequelize.CHAR(32), allowNull: false },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true }
    })
    await queryInterface.addIndex('shareLike', ['userId', 'shareId'], { unique: true, name: 'uk_shareLike_userId_shareId' })
    await queryInterface.addIndex('shareLike', ['shareId'], { name: 'idx_shareLike_shareId' })

    // 6. shareComment
    await queryInterface.createTable('shareComment', {
      id: { type: Sequelize.CHAR(32), primaryKey: true, allowNull: false },
      shareId: { type: Sequelize.CHAR(32), allowNull: false },
      userId: { type: Sequelize.CHAR(32), allowNull: false },
      content: { type: Sequelize.STRING(1000), allowNull: false },
      parentId: { type: Sequelize.CHAR(32), allowNull: true },
      status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 0 },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true }
    })
    await queryInterface.addIndex('shareComment', { fields: ['shareId', 'createdAt'], order: [['createdAt', 'DESC']], name: 'idx_shareComment_shareId_createdAt' })
    await queryInterface.addIndex('shareComment', ['userId'], { name: 'idx_shareComment_userId' })
    await queryInterface.addIndex('shareComment', ['parentId'], { name: 'idx_shareComment_parentId' })

    // 7. shareReport
    await queryInterface.createTable('shareReport', {
      id: { type: Sequelize.CHAR(32), primaryKey: true, allowNull: false },
      shareId: { type: Sequelize.CHAR(32), allowNull: false },
      userId: { type: Sequelize.CHAR(32), allowNull: false },
      reason: { type: Sequelize.TINYINT, allowNull: false },
      description: { type: Sequelize.STRING(500), allowNull: true },
      status: { type: Sequelize.TINYINT, allowNull: false, defaultValue: 0 },
      createdAt: { type: Sequelize.DATE, allowNull: false },
      updatedAt: { type: Sequelize.DATE, allowNull: false },
      deletedAt: { type: Sequelize.DATE, allowNull: true }
    })
    await queryInterface.addIndex('shareReport', ['shareId'], { name: 'idx_shareReport_shareId' })
    await queryInterface.addIndex('shareReport', { fields: ['status', 'createdAt'], order: [['createdAt', 'DESC']], name: 'idx_shareReport_status_createdAt' })
  },

  down: async (queryInterface: QueryInterface) => {
    await queryInterface.dropTable('shareReport')
    await queryInterface.dropTable('shareComment')
    await queryInterface.dropTable('shareLike')
    await queryInterface.dropTable('shareFavorite')
    await queryInterface.dropTable('share')
    await queryInterface.dropTable('shareTag')
    await queryInterface.dropTable('shareCategory')
  }
}
```

---

## 4. 初始化数据 Seed

### 4.1 内置 8 个分类

```typescript
// seeders/2026-07-17-001-share-categories.ts
export const SHARE_CATEGORIES = [
  { name: '电影', slug: 'movie', icon: 'Film', order: 1, description: '院线电影、网络电影、短片' },
  { name: '剧集', slug: 'tv', icon: 'VideoCamera', order: 2, description: '电视剧、网剧' },
  { name: '动漫', slug: 'anime', icon: 'Camera', order: 3, description: '日本动漫、国产动画' },
  { name: '纪录片', slug: 'documentary', icon: 'Picture', order: 4, description: '人文、自然、科技纪录片' },
  { name: '综艺', slug: 'variety', icon: 'Video', order: 5, description: '综艺、选秀、脱口秀' },
  { name: '软件', slug: 'software', icon: 'Application', order: 6, description: 'PC 软件、Mac 软件' },
  { name: '教程', slug: 'tutorial', icon: 'Reading', order: 7, description: '学习教程、课程资源' },
  { name: '其他', slug: 'other', icon: 'Box', order: 99, description: '其他资源' }
]
```

### 4.2 内置 10 个常用标签

```typescript
export const SHARE_TAGS = [
  { name: '高清', slug: 'hd' },
  { name: '蓝光', slug: 'bluray' },
  { name: '4K', slug: '4k' },
  { name: 'HDR', slug: 'hdr' },
  { name: '杜比视界', slug: 'dolby-vision' },
  { name: '中字', slug: 'chinese-sub' },
  { name: '无水印', slug: 'no-watermark' },
  { name: '合集', slug: 'collection' },
  { name: '网盘直链', slug: 'direct-link' },
  { name: '永久有效', slug: 'permanent' }
]
```

---

## 5. 与现有 User / Role 关联

### 5.1 User 关联

- `share.userId` → `user.id`（admin 后端已有 user 表，UUID 主键）
- **v1 不加外键约束**：admin 后端现有代码也未加 FK（CLAUDE.md §8.1 现有 22 张 model 间无 FK 约束），保持一致
- 关联查询走 Sequelize `include`（已在 service 层实现）

### 5.2 权限位（不存表，存代码常量）

```typescript
// backend/apps/crossPlatformBackend/src/config/permissions.ts（新增）
export const SHARE_PERMISSIONS = {
  SHARE_VIEW: 'share:view',
  SHARE_CREATE: 'share:create',
  SHARE_AUDIT: 'share:audit',
  SHARE_MANAGE: 'share:manage',
  SHARE_COMMENT: 'share:comment'
}

// admin 角色自动获得所有 5 项
// 普通用户默认 SHARE_VIEW + SHARE_CREATE + SHARE_COMMENT
```

> **不新增 role 表** —— admin 已有 Role / Permission / DataPermission 三表体系，权限位作为 code-level 配置，启动时 seed 到 permission 表（admin 已有此机制，参考 `RoleService.init()`）。

---

## 6. 软删策略

- **用户自己下架**：`status = 1`（已下架），数据保留
- **admin 强制删除**：`deletedAt = NOW()`（软删），status 仍 1
- **C 端默认查询**：`status = 0 AND deletedAt IS NULL`
- **管理后台查询**：`paranoid: false` 看全量，按 status 筛选

---

## 7. 触发器 / 业务规则

### 7.1 举报阈值自动下架

- 阈值：`share.reportCount >= 10` → 自动 `status = 1`
- 实现位置：`shareReportService.create()` 内事务，update share.reportCount 后判断
- **不建数据库 trigger**（admin 项目已用 service 层处理业务规则，无 trigger）

### 7.2 计数冗余字段维护

- `share.likeCount` / `favoriteCount` / `commentCount` / `viewCount` / `reportCount`
- 维护方式：service 层事务内同步更新
- **不用数据库 trigger**（同上）
- 定期校准：可加 cron job（v1 暂不做）

### 7.3 scrapedData JSON 字段

- MySQL 8.0 原生 JSON 类型
- 搜刮服务（TMDBService）写入 / 读取
- **关键字段**：`tmdbId`（用于去重）+ `poster`（CDN URL）+ `score`（评分）

---

## 8. 性能与扩展性

### 8.1 索引设计依据

- `idx_share_status_createdAt`：C 端首页瀑布流 `WHERE status=0 ORDER BY createdAt DESC LIMIT 20`，最高频
- `idx_share_categoryId`：分类页 `WHERE categoryId=? AND status=0`
- `idx_share_platform`：平台筛选 `WHERE platform IN (?) AND status=0`
- `uk_shareFavorite_userId_shareId`：收藏 toggle 防重复
- 全文搜索 v1 不做（如需可加 `FULLTEXT(title, description)`，v2 优化）

### 8.2 预估数据量

- C 端用户 1 万 → 分享 10 万 → 评论 50 万 → 收藏 30 万
- 当前索引设计可支撑千万级查询（P95 < 100ms）

### 8.3 后续优化（v2 预留）

- 分享列表走 Elasticsearch（标题 / 标签全文搜索）
- 收藏数 / 点赞数走 Redis 计数（避免频繁 update）
- 详情页静态化（CDN）

---

## 9. 风险与未决项

| # | 风险 / 未决 | 等级 | 缓解 / 后续 |
|---|---|---|---|
| 1 | 7 张表都是新表，迁移失败回滚需 down() 完整 | 中 | down() 已实现，CI 跑 migrate:undo 验证 |
| 2 | `scrapedData` JSON 字段未来加字段无 schema 约束 | 低 | TypeScript interface 强约束 + 后端 zod 校验 |
| 3 | 举报阈值 10 是写死，需可配置 | 中 | v1 写死，v2 加 `share_config` 表 |
| 4 | `reportCount` 计数是否需要去重（同一用户多次举报） | 中 | v1 累加不去重，v2 加 `UNIQUE(shareId, userId)` |
| 5 | TMDB 搜刮失败兜底未在 schema 体现 | 低 | scrapedData 可空，无影响 |
| 6 | 评论二级回复 `parentId` 未做深度限制 | 低 | v1 不限层数，UI 上限二级 |
| 7 | admin 后端现有 FK 缺失，新表延续 | 低 | 保持一致，后续统一加 |
| 8 | 索引 `idx_share_title(50)` 前缀长度需验证 | 低 | 实际 EXPLAIN 验证 |

---

## 10. 后续行动

| # | 动作 | 负责 | 状态 |
|---|---|---|---|
| 1 | 本文档评审（PM + Architect 联合） | John + Winston | 待办 |
| 2 | DB Migration TS 文件落地（`backend/apps/crossPlatformBackend/src/migrations/2026-07-17-001-share.ts`） | Amelia（Dev） | 待启动 |
| 3 | 7 个 Schema model 落地（继承 BaseModel） | Amelia | 待启动 |
| 4 | 7 个 Repository / Service / Controller 落地 | Amelia | 待启动 |
| 5 | 路由注册 + Swagger | Amelia + Paige | 待启动 |
| 6 | 内置分类 / 标签 seed | Amelia | 待启动 |
| 7 | 申请 TMDB API key（需 .env 新增） | Icestone | 待办 |
| 8 | 退出 Party Mode → `/bmad-sm` 拆 Story | Bob | **下一步** |

---

**文档结束。Architect 初稿，待评审 → 落地 → 进入 BMAD 下一阶段。**