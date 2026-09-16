# 资源·影片·作品三级模型 ER 图

> 配套文档：[资源影片作品三级模型需求.md](./资源影片作品三级模型需求.md)
> 实测时间：2026-09-16（远程库 admin_project / 本地镜像库）
> 关系约定：项目惯例**不建物理外键**（paranoid 模型 + 逻辑引用），便于影子迁移与 cascade 行为可控

## 一、ER 图（mermaid）

```mermaid
erDiagram
    sharecategory ||--o{ share : "1:N（分类）"
    sharetagtype ||--o{ sharetag : "1:N（标签分类）"
    sharetag ||--o{ sharetagmap : "1:N"
    share ||--o{ sharetagmap : "1:N"
    share ||--o{ share_report : "1:N（侵权投诉）"
    share ||--o{ share_health_snapshot : "1:N（按日统计）"
    share ||--o{ share_film_map : "1:N（资源↔影片 多对多）"
    share_film ||--o{ share_film_map : "1:N"
    share_film }o--o{ share_series : "N:0..1（作品归属）"
    share_series }o--o{ share : "0:0..N（系列下影片对应资源）"

    share {
        char32 id PK
        char32 userId FK
        varchar200 title
        varchar1000 url
        char64 urlHash UK
        varchar30 platform
        char32 categoryId FK
        varchar50 extractCode
        tinyint status "0=上架/1=下架"
        int_unsigned viewCount
        varchar20 sourceType "manual|crawl"
        char32 taskId
        varchar500 searchQuery
        varchar50 source
        tinyint linkStatus "0=未检/1=有效/2=失效/3=异常"
        datetime linkCheckedAt
        varchar255 linkCheckReason
        json fileTree "探测产物"
        json tmdbMeta "主绑定（兼容层）"
        tinyint1 manualMatch
        json recoveryPages
        varchar32 aiReviewStatus
        json aiReviewResult "含 works 事实快照"
        datetime aiReviewedAt
        datetime createdAt
        datetime updatedAt
        datetime deletedAt
    }

    sharecategory {
        char32 id PK
        varchar50 name
        varchar50 slug UK
        varchar100 icon
        int order
        varchar500 description
        datetime createdAt
        datetime updatedAt
        datetime deletedAt
    }

    sharetagtype {
        char32 id PK
        varchar50 name UK
        int sort
        tinyint1 isBuiltin
        datetime createdAt
        datetime updatedAt
        datetime deletedAt
    }

    sharetag {
        char32 id PK
        char32 typeId FK
        varchar50 name UK
        int sort
        tinyint1 isBuiltin
        datetime createdAt
        datetime updatedAt
        datetime deletedAt
    }

    sharetagmap {
        char32 id PK
        char32 tagId FK
        char32 shareId FK
        datetime createdAt
    }

    share_film_map {
        char32 id PK
        char32 shareId FK
        char32 filmId FK
        tinyint1 isPrimary "false 默认"
        json evidence "coveredSeasons, paths"
        datetime createdAt
    }

    share_film {
        char32 id PK
        char32 seriesId FK
        bigint tmdbId "0=伪影片(自定义内容)"
        varchar10 mediaType "movie|tv|game"
        int seasonNumber "0=无季/整剧"
        varchar200 title
        varchar200 originalTitle
        varchar10 releaseDate
        int year
        varchar500 posterPath
        varchar500 backdropPath
        varchar4000 overview
        double voteAverage
        json genres
        int_unsigned onlineVersionCount "冗余加速"
        varchar20 source "tmdb|custom"
        datetime createdAt
        datetime updatedAt
        datetime deletedAt
    }

    share_series {
        char32 id PK
        varchar120 name
        varchar2000 overview
        varchar500 poster
        varchar500 backdrop
        json tmdbCollectionIds "TMDB 合集（可多个）"
        varchar20 source "tmdb|auto|manual"
        tinyint status "0=上架/1=下架"
        datetime createdAt
        datetime updatedAt
        datetime deletedAt
    }

    share_report {
        char32 id PK
        char32 reportShareId FK
        varchar30 reportType
        varchar500 reason
        varchar100 contact
        tinyint status
        varchar255 handleNote
        datetime createdAt
        datetime updatedAt
    }

    share_health_snapshot {
        char32 id PK
        date statDate UK
        json metrics
        datetime createdAt
    }
```

## 二、关键设计要点（图后补充说明）

### 1. 三级模型层（粗体边）
- **`share_film_map`** 是核心：物理表达「一个资源含多部影片 + 一部影片被多资源分享」多对多
- 边上两个属性：**`isPrimary`**（每 share 至多一条 true，承接 tmdbMeta 主绑定语义）+ **`evidence`**（覆盖季/文件树路径摘要，承接 works 项特有信息）
- 唯一键 `(shareId, filmId)`：主绑定变更时 findOrCreate 幂等

### 2. tmdbMeta 的双重身份（关键陷阱）
- `share.tmdbMeta` 既是**展示兼容层**（C 端首页/详情/搜索建议的海报/年份/评分单一来源）
- 又是**爬取去重键**（tmdbIngest 库存过滤用 `tmdbMeta->>'$.tmdbId'` + 归一化 title）
- 三级模型上线后，它的功能被 `share_film` 接管，P4 退役评估期到了再决定是否降级

### 3. film.seriesId 的语义
- 物理列，但**不建物理外键**（项目惯例）
- `NULL` = 未归组（18% works 内容/非 TMDB 来源常态留空）
- 一部影片归属**至多一个**作品（外键而非映射表，是 D3 决策结果；多系列是边缘场景）

### 4. series.tmdbCollectionIds 是 N:1 桥
- 站内作品与 TMDB collection 是**多对多**（蜘蛛侠在 TMDB 是 4 个合集：托比/超凡/荷兰弟/动画宇宙）
- 该字段是 JSON 数组而非映射表——D6 决策「先 1:1 自动建 + 人工合并工具」足够，系列内合并合集数 ≤ 10

### 5. 伪影片（tid<0）的容纳
- 实测 1789 行（占 share_film 30%）
- works 里 tid=0 的内容（试卷/软件等），用负数自增 id 占位入表
- seriesId 留空（语义无作品归属）

### 6. 三表不建物理外键
- 与 share 域惯例一致（看 Share.ts 注释："逻辑引用 share.id → share_film.id，不建物理外键"）
- 优点：影子迁移可任意裁剪写入；级联删除由 service 层显式控制
- 代价：业务层需自己保证引用完整性（现状：FilmService.mergeSeries 手动管 src 软删 + 影片迁移）

## 三、现状数据快照（2026-09-16，本地镜像库）

| 表 | 行数 | 关键统计 |
|----|------|---------|
| share | 3299 | 上架 3009（status=0 + deletedAt IS NULL） |
| share_film | 5864 | 真 TMDB 影片 4075 + 伪影片 1789（tid<0，试卷/软件类） |
| share_film_map | 9852 | 主绑定边 3234（每 share 至多 1 条 true） |
| share_series | 7 | 5 个手测/合并形态 + 蜘蛛侠 seed 9 部主行 |
| sharecategory | 1 | 类别表仅 1 条 |
| sharetag | - | 标签（爬取与人工管理） |
| share_film（按 seriesId 分布） | NULL 5640 | 已归组 224（蜘蛛侠 9 + 其他 4 个手测） |

## 四、未来可演化的关系（暂未建）

- **series ↔ tmdb_collection 映射表**：如果 D6「TMDB 合集 1:1 自动建 + 人工合并」被反转，或需要双向追溯「这部影片被哪些站内作品归组」，可加 `share_series_collection (seriesId, tmdbCollectionId)` 映射表
- **film 多系列归属**：如果 D3 决策反转，加 `share_series_film_map (seriesId, filmId, isPrimary)` 替代当前 film.seriesId 外键
- **share.collection 标签**：C 端搜索想按"系列"过滤时，加 `share.seriesId FK` 反范化字段（牺牲一致性换查询性能）
