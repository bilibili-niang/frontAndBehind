# TMDB 影视元数据富化完整需求

> 编写日期：2026-09-03  
> 适用项目：`Z:\frontAndBehind`  ���> 主要工作区：`backend/`、`frontApps/`  
> 需求状态：待评审，评审通过后进入实现

## 1. 需求背景

网盘资源爬取链路已经能够根据搜索关键词提取网盘链接，并将资源写入 `share` 表。当前资源标题通常包含影片名、年份、清晰度、字幕、来源等混合信息，C 端仅能展示网盘资源本身，缺少影片海报、简介、评分、类型、演员和制作信息。

本需求在网盘资源写入或读取链路中增加 TMDB（The Movie Database）影视元数据富化能力：

1. 根据 `share.title` 清洗出影视查询标题。
2. 并发查询 TMDB 电影和剧集搜索接口。
3. 选择最合适的电影或剧集结果，再请求详情接口。
4. 将稳定的业务字段拆分为数据库字段，支持后续列表筛选和关键词搜索。
5. 将 TMDB 详情接口的原始完整响应以 JSON 形式持久化，避免后续因字段遗漏而重新设计数据库。
6. 图片只保存 TMDB 图片路径或 URL，不下载、不保存本地图片文件。
7. TMDB Token 通过后台接口配置，并持久化到现有配置表中，配置只允许存在一份。

## 2. 已验证的 TMDB 返回结构

### 2.1 电影搜索

请求：

```text
GET /3/search/movie?query={title}&language=zh-CN&page=1
```

顶层返回：

```json
{
  "page": 1,
  "results": [],
  "total_pages": 1,
  "total_results": 5
}
```

电影搜索结果常见字段：

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | number | TMDB 影片 ID |
| `title` | string | 中文标题，语言可用时返回 |
| `original_title` | string | 原始标题 |
| `overview` | string | 简介 |
| `release_date` | string | 上映日期，格式通常为 `YYYY-MM-DD` |
| `popularity` | number | 热度，用于候选排序 |
| `vote_average` | number | 评分 |
| `vote_count` | number | 评分人数 |
| `poster_path` | string/null | 海报相对路径 |
| `backdrop_path` | string/null | 背景图相对路径 |
| `genre_ids` | number[] | 类型 ID 数组 |
| `original_language` | string | 原始语言代码 |
| `adult` | boolean | 是否成人内容 |
| `video` | boolean | 是否视频条目 |

### 2.2 剧集搜索

请求：

```text
GET /3/search/tv?query={title}&language=zh-CN&page=1
```

顶层结构与电影搜索相同。剧集结果主要使用以下差异字段：

| 电影字段 | 剧集字段 |
|---|---|
| `title` | `name` |
| `original_title` | `original_name` |
| `release_date` | `first_air_date` |

剧集搜索也会返回 `id`、`overview`、`popularity`、`vote_average`、`poster_path`、`backdrop_path`、`genre_ids` 等字段。

### 2.3 电影详情

请求：

```text
GET /3/movie/{id}?language=zh-CN
```

已验证详情包括：

- 标题、原始标题、简介、上映日期
- `poster_path`、`backdrop_path`
- `genres`
- `runtime`
- `production_companies`
- `production_countries`
- `spoken_languages`
- `budget`
- `revenue`
- `imdb_id`
- `homepage`
- `status`
- `tagline`
- `popularity`
- `vote_average`
- `vote_count`
- `belongs_to_collection`
- `origin_country`
- 其他 TMDB 当前版本返回字段

演员列表通常需要通过追加查询参数请求：

```text
GET /3/movie/{id}/credits?language=zh-CN
```

电影详情本身不一定包含完整演员列表，因此演员数据必须以 credits 接口为准。

### 2.4 剧集详情

请求：

```text
GET /3/tv/{id}?language=zh-CN
```

除通用字段外，剧集可能包含：

- `number_of_seasons`
- `number_of_episodes`
- `episode_run_time`
- `last_air_date`
- `next_episode_to_air`
- `created_by`
- `networks`
- `seasons`
- `production_companies`
- `production_countries`
- `spoken_languages`

剧集演员列表同样建议使用：

```text
GET /3/tv/{id}/credits?language=zh-CN
```

### 2.5 返回类型判断

TMDB 响应是 JSON，不是固定单一结构。电影和剧集存在字段差异，同一个字段还可能为 `null`、空数组或缺失。因此代码不能将完整上游响应直接断言成固定业务接口类型，应分为：

1. 最小搜索响应类型。
2. 电影详情响应类型。
3. 剧集详情响应类型。
4. Credits 响应类型。
5. 统一后的业务存储类型。
6. 原始响应的 JSON 类型。

相关 TypeScript 类型统一放在对应代码同级目录的 `type.ts` 中，不把大量接口类型堆在 `index.ts`。

## 3. 数据库设计

### 3.1 总体原则

采用“结构化字段 + 原始完整响应”的双层保存方式：

- 结构化字段直接保存到 `share` 表，供列表筛选、排序和搜索。
- 原始完整响应保存为 JSON，供后续补字段、调试和重新映射。
- 不保存 TMDB 图片文件，只保存图片相对路径。
- 不把电影演员、制作公司等内容拆成多个关联表，第一阶段使用 JSON 数组，避免为了展示和筛选引入过多表。
- 对明确需要高频查询的字段建立索引；对数组内容先保存 JSON，后续确认查询需求后再增加冗余搜索字段或关联表。

### 3.2 `share` 表结构化字段

在现有 `share` 表中增加以下字段。字段前缀统一使用 `tmdb`，避免与资源原始字段混淆。

| 字段 | MySQL 类型 | 可空 | 用途 |
|---|---|---:|---|
| `tmdbId` | BIGINT UNSIGNED | 是 | TMDB 影片或剧集 ID |
| `tmdbMediaType` | VARCHAR(10) | 是 | `movie` 或 `tv` |
| `tmdbTitle` | VARCHAR(255) | 是 | TMDB 中文标题 |
| `tmdbOriginalTitle` | VARCHAR(255) | 是 | 原始标题 |
| `tmdbReleaseDate` | DATE | 是 | 电影上映日或剧集首播日 |
| `tmdbYear` | SMALLINT UNSIGNED | 是 | 从日期提取的年份 |
| `tmdbPosterPath` | VARCHAR(500) | 是 | 海报相对路径，例如 `/xxx.jpg` |
| `tmdbBackdropPath` | VARCHAR(500) | 是 | 背景图相对路径 |
| `tmdbOverview` | TEXT | 是 | 中文简介 |
| `tmdbVoteAverage` | DECIMAL(4,2) | 是 | TMDB 评分，范围 0～10 |
| `tmdbVoteCount` | INT UNSIGNED | 是 | 评分人数 |
| `tmdbPopularity` | DECIMAL(12,4) | 是 | TMDB 热度 |
| `tmdbGenres` | JSON | 是 | 类型对象数组，至少含 `id`、`name` |
| `tmdbCast` | JSON | 是 | 演员对象数组 |
| `tmdbProductionCompanies` | JSON | 是 | 制作公司对象数组 |
| `tmdbProductionCountries` | JSON | 是 | 制作国家对象数组 |
| `tmdbSpokenLanguages` | JSON | 是 | 语言对象数组 |
| `tmdbBudget` | BIGINT UNSIGNED | 是 | 预算，原单位按 TMDB 返回值保存 |
| `tmdbRevenue` | BIGINT UNSIGNED | 是 | 票房，原单位按 TMDB 返回值保存 |
| `tmdbRuntime` | SMALLINT UNSIGNED | 是 | 电影片长，单位分钟 |
| `tmdbEpisodeRuntime` | JSON | 是 | 剧集单集时长数组，单位分钟 |
| `tmdbNumberOfSeasons` | SMALLINT UNSIGNED | 是 | 剧集季数 |
| `tmdbNumberOfEpisodes` | SMALLINT UNSIGNED | 是 | 剧集总集数 |
| `tmdbSeasons` | JSON | 是 | 剧集每季详情数组 |
| `tmdbOriginalLanguage` | VARCHAR(10) | 是 | 原始语言代码 |
| `tmdbOriginCountry` | JSON | 是 | TMDB 返回的原产国家代码数组 |
| `tmdbImdbId` | VARCHAR(30) | 是 | IMDb ID |
| `tmdbHomepage` | VARCHAR(1000) | 是 | 官方主页 |
| `tmdbTagline` | VARCHAR(1000) | 是 | 宣传语 |
| `tmdbStatus` | VARCHAR(50) | 是 | TMDB 条目状态 |
| `tmdbRawResponse` | JSON | 是 | 详情、credits 等原始完整响应包 |
| `tmdbMetaVersion` | SMALLINT UNSIGNED | 否 | 业务映射版本，默认 `1` |
| `tmdbRetrievedAt` | DATETIME | 是 | 最近一次成功或查无结果时间 |
| `tmdbEnrichStatus` | TINYINT | 否 | `0` 未处理、`1` 成功、`2` 未找到、`3` 失败 |
| `tmdbEnrichError` | VARCHAR(500) | 是 | 最近一次失败原因摘要，不保存完整上游响应 |

其中 `tmdbGenres`、`tmdbCast`、`tmdbProductionCompanies`、`tmdbProductionCountries`、`tmdbSpokenLanguages`、`tmdbEpisodeRuntime`、`tmdbSeasons` 使用 JSON，是因为这些字段天然是数组且对象结构可能随 TMDB 版本扩展。

### 3.3 JSON 数组建议结构

#### 演员

```json
[
  {
    "id": 123,
    "name": "演员姓名",
    "originalName": "Original Name",
    "character": "角色名",
    "order": 0,
    "profilePath": "/xxx.jpg",
    "knownForDepartment": "Acting"
  }
]
```

实际实现时 `id` 必须为 number。

#### 制作公司

```json
[
  {
    "id": 123,
    "name": "制作公司名称",
    "logoPath": "/xxx.png",
    "originCountry": "US"
  }
]
```

#### 制作国家

```json
[
  {
    "iso3166_1": "US",
    "name": "United States of America"
  }
]
```

#### 语言

```json
[
  {
    "iso639_1": "en",
    "englishName": "English",
    "name": "English"
  }
]
```

#### 剧集每季

```json
[
  {
    "id": 3624,
    "seasonNumber": 1,
    "name": "第 1 季",
    "overview": "本季简介",
    "airDate": "2020-01-01",
    "episodeCount": 10,
    "posterPath": "/xxx.jpg"
  }
]
```

### 3.4 原始完整响应保存格式

`tmdbRawResponse` 不建议只存详情对象，否则未来无法判断数据来源和响应类型。建议保存为版本化包：

```json
{
  "apiVersion": "3",
  "language": "zh-CN",
  "mediaType": "movie",
  "detail": {},
  "credits": {},
  "retrievedAt": "2026-09-03T10:00:00.000Z"
}
```

约束：

- `detail` 保存 `/3/movie/{id}` 或 `/3/tv/{id}` 的完整 JSON。
- `credits` 保存对应 credits 接口的完整 JSON。
- 不保存搜索接口的全部候选结果，避免 JSON 无界增长；如需调试命中，可保存 `selection` 摘要。
- `tmdbRawResponse` 允许为空。
- 原始响应不得直接透传给普通 C 端接口，后台详情可按权限返回，或只返回结构化字段。

### 3.5 是否保留现有 `tmdbMeta`

当前工作树已经增加了 `share.tmdbMeta` JSON 列。正式实现时建议采用以下过渡方式：

- 保留 `tmdbMeta` 作为兼容字段一段时间，内容调整为统一的业务快照。
- 新增上述 `tmdb*` 结构化字段和 `tmdbRawResponse`。
- Service 成功富化时一次性写入结构化字段、`tmdbMeta` 和 `tmdbRawResponse`。
- 后续前端逐步改为读取结构化字段；确认无旧消费者后，再单独规划删除 `tmdbMeta`。

这样可以避免当前未提交代码与后续数据库设计产生破坏性冲突。

### 3.6 索引建议

第一阶段建立：

```text
idx_share_tmdb_id          (tmdbId)
idx_share_tmdb_type_year   (tmdbMediaType, tmdbYear)
idx_share_tmdb_status      (tmdbEnrichStatus, tmdbRetrievedAt)
idx_share_tmdb_title       (tmdbTitle)
```

不要直接对大型 JSON 字段建立普通索引。演员、制作公司、语言等数组查询先通过应用层或 MySQL JSON 查询实现；如果实际使用频繁，再增加规范化搜索列或专门关联表。

## 4. TMDB 配置设计

### 4.1 存储位置

不新建配置表，复用现有 `cron_config` 表：

```text
configKey = tmdb_config
```

`configKey` 已有唯一索引，因此数据库中最多存在一份 TMDB 配置。`configValue` 保存 JSON。

建议配置结构：

```json
{
  "enabled": true,
  "accessToken": "TMDB v4 Bearer Token",
  "apiKey": "TMDB v3 API Key",
  "fixedIp": "18.161.156.100",
  "imageBaseUrl": "https://image.tmdb.org/t/p",
  "language": "zh-CN",
  "notFoundRetryDays": 7
}
```

字段规则：

- `accessToken` 优先用于 v4 Bearer 鉴权。
- `apiKey` 作为备用鉴权，可选。
- `fixedIp` 允许后台更新 CloudFront IP，默认使用已验证 IP。
- `language` 默认 `zh-CN`，为未来多语言扩展保留配置。
- `imageBaseUrl` 只保存配置，不下载图片。
- `enabled=false` 时不触发自动富化。
- 环境变量 `TMDB_TOKEN` 可作为部署级覆盖，优先级高于数据库配置。
- `.docs/tmdb信息.md` 仅作为迁移期间 fallback，不应成为长期唯一配置来源。

### 4.2 配置接口

新增后台接口，权限统一为 `jwtMust` + `permissionMust('share:manage')`：

```text
GET /api/admin/share/tmdb-config
PUT /api/admin/share/tmdb-config
```

GET 不返回明文密钥，只返回：

```json
{
  "enabled": true,
  "accessTokenConfigured": true,
  "accessTokenMasked": "eyJ...NcA",
  "apiKeyConfigured": true,
  "apiKeyMasked": "669a...4b80",
  "fixedIp": "18.161.156.100",
  "language": "zh-CN",
  "notFoundRetryDays": 7
}
```

PUT 支持部分更新。未传 `accessToken` 或 `apiKey` 时保留原值；显式传空字符串才清除对应密钥。返回值继续脱敏。

## 5. 后端实现拆分

### 5.1 类型文件

建议目录：

```text
backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/
├── index.ts
└── type.ts
```

`type.ts` 放置：

- `TmdbMediaType`
- `TmdbEnrichStatus`
- TMDB 搜索响应类型
- Movie 详情类型
- TV 详情类型
- Credits 类型
- 结构化落库类型
- 原始响应包类型
- 配置类型
- 单条富化结果类型
- 批量富化统计类型

Controller 的请求 DTO 类型放在：

```text
backend/apps/crossPlatformBackend/src/controller/Share/type.ts
```

包括 TMDB 配置更新请求、单条富化响应和批量富化请求。

### 5.2 Service 责任

`TmdbMetaService` 只负责：

1. 读取 TMDB 配置。
2. 清洗资源标题。
3. 调用 TMDB API。
4. 处理 movie/tv 选择。
5. 调用详情和 credits。
6. 将原始响应转换为结构化数据。
7. 写入 Share Repository 或专用 Repository 方法。
8. 处理缓存、单飞、重试、限流和错误分类。

Controller 不写 SQL，不直接操作 Sequelize Model。

### 5.3 标题清洗

按以下顺序处理：

1. 取 `｜` 前的标题主体。
2. 去除 `4K`、`8K`、`2K`、`1080P`、`720P`、`2160P`、`60帧`。
3. 去除“蓝光、高清、超清、中字、双语、特效字幕、无水印、完整版、全集、网盘”等噪声词。
4. 兼容 `[]`、`【】`、`()`、`（）` 包裹形式。
5. 压缩连续空格。
6. 保留年份，便于候选匹配。

必须覆盖中英文括号、空标题、只有噪声词、带年份和带来源后缀的测试样例。

### 5.4 选片策略

第一阶段遵循当前交接约定：

1. movie 和 tv 搜索并发执行。
2. 各取搜索结果首条作为候选。
3. 两者同时存在时比较 `popularity`，取热度更高者。
4. 请求对应详情和 credits。
5. 无结果时写入 `tmdbEnrichStatus=2`，并记录 `tmdbRetrievedAt`。

为降低同名误匹配风险，后续可以增加年份匹配和标题相似度，但不应在第一阶段擅自改变已确定的选片策略。

### 5.5 网络和错误处理

必须区分：

- 固定 IP 连接失败：允许回退一次正常域名请求。
- 401/403：鉴权失败，不回退 DNS，记录配置错误。
- 404：资源不存在，不回退 DNS。
- 429：记录限流，遵循 `Retry-After`，限制重试次数。
- 5xx：有限重试，超过次数后记录失败。
- JSON 解析失败：记录失败，不写入伪造元数据。
- 数据库写入失败：记录失败，不能报告为成功。

外部请求应有：

- 单请求整体超时。
- 响应体大小上限。
- 进程级并发上限。
- 标题级单飞 Map。
- 成功结果和 `notFound` 结果的短期缓存。

### 5.6 写入一致性

结构化字段、原始响应、状态和时间应在一次数据库更新中写入。更新建议带条件：

```text
WHERE id = ? AND tmdbEnrichStatus IN (0, 2, 3) 或 tmdbRetrievedAt 过期
```

避免并发的 lazy 请求覆盖较新的数据。批量任务需要考虑多实例部署下的重复处理；至少应使用条件更新并检查受影响行数。

## 6. 富化触发方式

TMDB 富化必须抽象为一个可复用的后端 Service 能力，网盘爬取自动触发和管理后台手动触发都只负责传入 `shareId`，最终汇合到同一个 `TmdbMetaService.enrichShare` 方法。禁止在 Pan Crawl 或 Controller 中复制 TMDB 请求、标题清洗和字段映射逻辑。

统一调用关系：

```text
网盘爬取成功 ─────────────┐
                          ├─> TmdbMetaService.enrichShare(shareId)
管理后台点击「匹配 TMDB」 ──┘             │
                                         ├─ 查询 Share
                                         ├─ 清洗标题
                                         ├─ 调用 movie/tv 搜索
                                         ├─ 调用 detail + credits
                                         ├─ 映射结构化字段
                                         ├─ 保存原始完整 JSON
                                         └─ 更新富化状态
```

### 6.1 统一 Service 入口

建议提供以下 Service 方法：

```ts
// 管理后台单条同步调用
async enrichShare(shareId: string, options?: { force?: boolean }): Promise<TmdbEnrichResult>

// 网盘爬取成功后的异步调用
async enqueueShareEnrich(shareId: string): Promise<void>

// 详情访问时的惰性补偿调用
async enrichShareLazy(shareId: string): Promise<boolean>

// 批量管理调用
async batchEnrich(limit?: number): Promise<TmdbBatchResult>
```

职责边界：

- `enrichShare`：唯一的单条富化主逻辑，接收资源 ID，查询资源并完成 TMDB 匹配和落库。
- `enqueueShareEnrich`：只负责异步调度，不阻塞资源入库，不复制业务逻辑。
- `enrichShareLazy`：判断是否需要富化后调用统一入口。
- `batchEnrich`：获取候选 Share ID，逐条调用统一入口并统计结果。
- Controller：接收参数、鉴权、调用 Service、返回响应。
- Pan Crawl：资源写入成功后触发异步入口，不直接请求 TMDB。

### 6.2 网盘爬取自动富化链路

网盘爬取链路改造为：

```text
创建爬取任务
  → 搜索 Provider
  → 提取网盘链接
  → 标准化 URL
  → urlHash 去重
  → 创建 share 记录
  → 获取 shareId
  → 异步调用 enqueueShareEnrich(shareId)
  → 继续处理下一条资源
```

必须满足：

1. `share` 写入成功后才触发 TMDB，不能使用尚未持久化的临时对象作为唯一依据。
2. TMDB 请求不得阻塞当前资源入库和爬取任务主循环。
3. TMDB 失败、无结果或配置关闭时，网盘资源仍然保留。
4. 异步触发必须使用进程级并发限制；大量资源不能无界创建 Promise。
5. 同一 Share 在短时间内重复触发时要幂等，避免重复请求和重复写入。
6. 爬取任务原有的 WebSocket、轮询、进度和完成事件不受影响。
7. TMDB 富化日志必须关联 `shareId` 和爬取 `taskId`，但不得记录 Token。

### 6.3 管理后台单条手动匹配链路

管理后台资源列表或详情弹窗增加「匹配 TMDB」按钮。前端只提交资源 ID，后端使用同一个 `enrichShare` 方法完成匹配：

```text
管理员点击「匹配 TMDB」
  → 前端 POST /api/admin/share/tmdb-enrich/{shareId}
  → Controller 校验 ID 和权限
  → TmdbMetaService.enrichShare(shareId, { force: true })
  → 查询 share.title
  → 请求 TMDB
  → 保存结构化字段 + 原始 JSON
  → 返回匹配结果和状态
```

请求：

```http
POST /api/admin/share/tmdb-enrich/{shareId}
Authorization: Bearer <admin-token>
```

成功响应：

```json
{
  "code": 200,
  "success": true,
  "msg": "TMDB 匹配成功",
  "data": {
    "shareId": "share-id",
    "status": "enriched",
    "tmdbId": 157336,
    "tmdbMediaType": "movie",
    "tmdbTitle": "星际穿越",
    "tmdbPosterPath": "/xxx.jpg",
    "tmdbYear": 2014
  }
}
```

无结果响应仍为业务成功，但状态明确为 `not_found`：

```json
{
  "code": 200,
  "success": true,
  "msg": "未匹配到 TMDB 影视信息",
  "data": {
    "shareId": "share-id",
    "status": "not_found",
    "tmdbId": null,
    "tmdbTitle": null
  }
}
```

失败响应：

```json
{
  "code": 502,
  "success": false,
  "msg": "TMDB 服务暂时不可用",
  "data": {
    "shareId": "share-id",
    "status": "failed"
  }
}
```

单条手动匹配默认使用 `force=true`，表示即使已有成功结果也重新匹配，适用于管理员主动纠正标题或刷新元数据。若产品后续需要“仅缺失时匹配”，可传 `force=false`，但两种模式必须复用同一 Service。

### 6.4 批量管理匹配链路

批量接口只负责选择候选资源并调用统一单条 Service：

```text
管理员提交 limit
  → POST /api/admin/share/tmdb-enrich
  → Controller 限制 1～100
  → Service 查询待处理/过期 Share ID
  → 逐条调用 enrichShare
  → 聚合 enriched / notFound / failed / skipped
  → 返回批量统计
```

批量接口不能直接复制 `tmdbGet`、字段映射或数据库写入逻辑。

### 6.5 惰性补偿链路

以下详情接口可以作为失败补偿入口：

```text
GET /api/share/detail/:id
GET /api/share/public/by-hash/:urlHash
GET /api/admin/share/detail/:id
```

处理顺序：

1. 查询并返回当前 Share 数据。
2. 判断 TMDB 状态是否为未处理、失败可重试或 `notFound` 已过期。
3. 满足条件时异步调用 `enrichShareLazy(shareId)`。
4. 当前请求不等待 TMDB，不因 TMDB 超时失败。
5. 后续请求读取已持久化结果。

公开接口只返回结构化 TMDB 字段，不返回 `tmdbRawResponse`；后台详情是否返回原始响应由权限和响应体大小限制决定。

### 6.6 四种入口的统一约束

| 入口 | 调用方式 | 是否等待 TMDB | 是否允许强制刷新 | 失败是否影响资源 |
|---|---|---:|---:|---:|
| 爬取后自动富化 | `enqueueShareEnrich(shareId)` | 否 | 否 | 否 |
| 后台单条匹配 | `enrichShare(shareId, { force: true })` | 是 | 是 | 否 |
| 后台批量匹配 | `batchEnrich(limit)` → `enrichShare` | 接口等待批次 | 按批量策略 | 否 |
| 详情 lazy 补偿 | `enrichShareLazy(shareId)` | 否 | 否 | 否 |

## 7. 前端实现范围

### 7.1 C 端资源卡片

第一阶段可展示：

- 海报
- TMDB 中文标题
- 年份
- 类型
- 评分
- 电影/剧集标识

没有 TMDB 数据时继续使用现有资源封面和标题，不影响网盘资源访问。

### 7.2 C 端详情

详情页增加：

- 海报和背景图
- 中文简介
- 演员列表
- 制作公司
- 制作国家
- 语言
- 预算和票房（电影）
- 剧集季数、集数和每季详情（剧集）

所有图片使用远程 URL 拼接，不增加本地文件请求和上传逻辑。

### 7.3 后台管理

后台分享详情弹窗增加：

- TMDB 匹配状态
- TMDB 标题、类型、年份、评分
- 演员、制作公司、制作国家、语言
- 预算、票房
- 剧集季详情
- 最近富化时间
- 失败原因
- 手动「立即富化」按钮

后台配置页或资源管理页增加 TMDB 配置入口，密钥输入框只负责设置，列表和详情禁止回显明文密钥。

## 8. Migration 与模型变更顺序

1. 在 Share model 中增加所有结构化字段和 JSON 字段声明。
2. 新增幂等 migration，按现有项目 migration 惯例逐字段添加。
3. 确认 `seq.sync({ alter: true })` 不会删除 migration 新增字段。
4. 对历史 `tmdbMeta` 数据编写一次性回填逻辑，将旧 JSON 映射到结构化字段。
5. 回填失败的记录保留原始值并记录日志，不阻塞全量迁移。
6. migration 和 model 必须同步维护，避免启动时 alter 删除列。

建议不要在第一版直接删除当前 `tmdbMeta`，待前端和后台消费者迁移完成后再单独处理。

## 9. 分阶段开发与自测方案

原则：每完成一个阶段就自测，确认通过后再进入下一阶段；不等全部代码写完后才第一次运行。

### 阶段 0：工作区保护和基线

检查：

```bash
git status --short
git diff -- backend/apps/crossPlatformBackend/src/schema/share/Share.ts
git diff -- backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService
```

要求：

- 识别并保留已有未提交改动。
- 不使用 `git reset --hard`、`git checkout --` 或清理命令。
- 不修改 `example/`。
- 记录本次实际涉及文件。

### 阶段 1：TMDB 原始请求验证

使用 `.temp/tmdb-demo/tmdb-demo.ts` 或等价脚本验证：

1. 电影搜索成功。
2. 剧集搜索成功。
3. 电影详情成功。
4. 剧集详情成功。
5. 电影 credits 成功。
6. 剧集 credits 成功。
7. 无结果返回空数组，而不是程序崩溃。
8. 响应可以被 `JSON.parse` 解析。

验证结果只记录字段名、类型和数量，不输出 Bearer Token。

### 阶段 2：纯函数和类型自测

先写纯函数测试，再接数据库：

- 标题清洗测试。
- movie/tv 字段归一化测试。
- 日期和年份转换测试。
- 空数组、null、缺失字段测试。
- 演员、制作公司、国家、语言、季详情映射测试。
- 原始响应包结构测试。
- `notFound` 结果测试。

测试文件统一放在：

```text
backend/.test/crossPlatformBackend/unit/service/
```

### 阶段 3：数据库字段和 migration 自测

在测试数据库执行：

1. migration `up`。
2. 查询 `DESCRIBE share`，确认所有字段存在、类型正确、允许为空。
3. 重复执行 `up`，确认幂等，不重复加列。
4. 写入一条完整电影元数据。
5. 写入一条完整剧集元数据，确认 `tmdbSeasons` 正常保存。
6. 写入完整 `tmdbRawResponse`，确认 JSON 结构没有被转成字符串。
7. migration `down` 只在临时测试库执行，确认可回滚。

禁止在生产库直接用 `down` 验证。

### 阶段 4：Service 集成自测

覆盖：

- 已有 `tmdbMeta` 或成功结构化字段时不重复请求。
- `notFound` 未超过 7 天时不重复请求。
- `notFound` 超过 7 天时允许重试。
- 缺失或非法 `retrievedAt` 时允许重试。
- movie/tv 选片符合策略。
- 详情和 credits 都写入原始 JSON。
- TMDB 失败时 `tmdbEnrichStatus=3`，资源本身仍保留。
- 无结果时 `tmdbEnrichStatus=2`，不能写入伪造的 TMDB ID。
- 批量 `limit` 被限制在 1～100。
- 批量统计中的 `enriched/notFound/failed/skipped` 准确。
- 并发同标题只发起一次搜索请求。

### 阶段 5：配置接口自测

接口：

```text
GET /api/admin/share/tmdb-config
PUT /api/admin/share/tmdb-config
```

断言：

- 未登录返回 401 或项目统一鉴权错误。
- 无 `share:manage` 权限返回 403。
- PUT 成功后数据库 `cron_config` 只有一个 `tmdb_config`。
- 重复 PUT 是更新，不产生第二条配置。
- GET 不返回明文 Token。
- 未传密钥字段时旧密钥保持不变。
- 显式清空密钥时配置状态变为未配置。
- `TMDB_TOKEN` 环境变量优先级高于数据库配置。
- 数据库配置不存在时能够给出可诊断错误。

### 阶段 6：业务接口自测

接口：

```text
GET /api/share/detail/:id
GET /api/share/public/by-hash/:urlHash
GET /api/admin/share/detail/:id
POST /api/admin/share/tmdb-enrich/:id
POST /api/admin/share/tmdb-enrich
```

断言：

- 所有响应符合 `{ code, success, msg, data }`。
- 公开接口不返回 `tmdbRawResponse` 或密钥。
- 后台详情不增加 `viewCount`。
- 公开详情仍按原规则增加 `viewCount`。
- lazy 富化不阻塞首次响应。
- 首次响应无 TMDB 数据时不报错，后续请求可读取富化结果。
- 单条立即富化能返回完整结构化字段。
- 批量接口返回完整统计字段。
- 找不到 Share 返回 404 风格业务错误。

### 阶段 7：爬取链路自测

使用一个真实关键词跑完整链路：

1. 创建网盘爬取任务。
2. 任务搜索并提取链接。
3. Share 记录成功写入。
4. 异步 TMDB 富化被触发。
5. `share` 的结构化字段、JSON 数组和原始响应均可查询。
6. TMDB 失败不影响网盘资源入库。
7. 重复执行不会重复创建资源，也不会无限重复请求 TMDB。
8. WebSocket 或轮询展示原有爬取进度不受影响。

### 阶段 8：前端自测

桌面端和移动端分别验证：

- 有海报时图片加载正常。
- 无海报时有稳定占位，不发生布局跳动。
- 电影和剧集字段显示正确。
- 演员、制作公司、国家、语言较长时可以换行。
- 剧集每季详情为空时不展示空面板。
- 预算和票房为 0 或 null 时显示合理占位。
- 详情弹窗不显示原始大 JSON，避免页面卡顿。
- 配置页面不会把 Token 明文渲染到 DOM。
- 暗色主题和现有 CSS 变量规范不受影响。

### 阶段 9：静态检查和完工验证

按项目规则执行：

```bash
pnpm --dir backend/apps/crossPlatformBackend adminBackend:typecheck
pnpm --dir backend/apps/crossPlatformBackend adminBackend:test
pnpm --dir frontApps/apps/admin adminFront:typecheck
pnpm --dir frontApps/apps/admin adminFront:lint
```

如果全量检查被仓库已有错误阻断，必须记录：

- 原始错误位置。
- 是否命中本次新增文件。
- 本次新增测试是否单独通过。
- 未验证的范围。

同时执行：

```bash
git diff --check
git status --short
git diff --stat
```

## 10. 验收标准

### 数据

- [ ] 电影、剧集都可以富化。
- [ ] 演员列表持久化。
- [ ] 制作公司持久化。
- [ ] 制作国家持久化。
- [ ] 语言持久化。
- [ ] 预算持久化。
- [ ] 票房持久化。
- [ ] 剧集每季详情持久化。
- [ ] 原始完整详情和 credits 响应持久化为 JSON。
- [ ] 图片不写入本地，只保存远程路径。
- [ ] 无结果、失败、过期重试状态可区分。

### 配置

- [ ] 不新建配置表。
- [ ] TMDB 配置使用 `cron_config` 的唯一 `tmdb_config` 键。
- [ ] 配置可通过接口写入和更新。
- [ ] GET 接口不返回明文 Token。
- [ ] 环境变量、数据库配置、文档 fallback 优先级明确。

### 接口和权限

- [ ] Controller 只做参数校验、调用 Service 和响应包装。
- [ ] 所有接口使用统一响应结构。
- [ ] 管理接口使用 `jwtMust` 和 `permissionMust('share:manage')`。
- [ ] 公开接口不泄露原始响应中的不必要敏感字段。
- [ ] 后台详情不污染浏览量。

### 工程质量

- [ ] Service 相关类型放在同级 `type.ts`。
- [ ] Controller DTO 放在 Controller 同级 `type.ts`。
- [ ] 不直接在 Controller 写 SQL。
- [ ] 结构化字段和原始 JSON 在一次写入中保持一致。
- [ ] 具备纯函数测试、Service 测试和 API 冒烟测试。
- [ ] 不修改 `example/`，不回滚其他需求改动。

## 11. 建议实现文件清单

### 后端

```text
backend/apps/crossPlatformBackend/src/schema/share/Share.ts
backend/apps/crossPlatformBackend/src/schema/share/type.ts
backend/apps/crossPlatformBackend/src/migrations/2026-09-03-003-share-tmdb-fields.ts
backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/index.ts
backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/type.ts
backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/config.ts
backend/apps/crossPlatformBackend/src/service/Share/ShareService/index.ts
backend/apps/crossPlatformBackend/src/repository/ShareRepository.ts
backend/apps/crossPlatformBackend/src/controller/Share/ShareController.ts
backend/apps/crossPlatformBackend/src/controller/Share/type.ts
backend/apps/crossPlatformBackend/src/service/CronConfigService/index.ts
backend/.test/crossPlatformBackend/unit/service/tmdb-meta.test.ts
backend/.test/crossPlatformBackend/unit/service/tmdb-title.test.ts
```

实际文件名应先以现有项目结构为准；如果已有同职责文件，应优先扩展而不是重复创建。

### 前端

```text
frontApps/apps/admin/src/api/share/index.ts
frontApps/apps/admin/src/views/share/home/index.tsx
frontApps/apps/admin/src/views/share/home/index.scss
frontApps/apps/admin/src/views/share/detail/index.tsx
frontApps/apps/admin/src/views/share/detail/index.scss
frontApps/apps/admin/src/views/admin/share/list/index.tsx
frontApps/apps/admin/src/views/admin/share/list/index.scss
frontApps/apps/admin/src/constants/share.ts
```

只有在后端接口和字段稳定后再开始前端展示，避免前端反复适配临时结构。

## 12. 风险与明确边界

1. TMDB 同名作品可能误匹配。第一阶段遵循已确定的 popularity 选片策略，后续可增加年份和相似度校验。
2. TMDB API 限流会影响批量富化。必须有并发限制和 429 处理。
3. 原始 JSON 可能较大。只保存详情和 credits，不保存全部搜索候选；同时限制响应体大小。
4. 演员列表可能很长。结构化数组应限制数量，例如默认保存 Top 20～50，原始 credits 保留完整响应。
5. `budget` 和 `revenue` 的货币单位依赖 TMDB 约定，数据库和前端文案必须明确当前不做汇率换算。
6. 多实例部署时进程内缓存不能作为唯一一致性机制，数据库条件更新必须保留。
7. TMDB Token 属于敏感配置，日志、异常消息、接口响应和前端 DOM 均不得输出明文。
8. `cron_config` 原本服务于定时任务，TMDB 配置复用该表时必须使用独立 `configKey`，不能污染 `system` 或 `pan_crawl_search_providers` 配置。
9. 本需求只规划和实现 TMDB 富化，不改变网盘链接有效性检测、资源去重和爬取任务状态机。

## 13. 结论

本需求采用以下最终方向：

- TMDB 返回按 JSON 处理，movie、tv、detail、credits 分别定义类型。
- `share` 表保存可查询的结构化 TMDB 字段。
- 演员、制作公司、制作国家、语言、剧集季详情使用 JSON 数组字段。
- TMDB 详情和 credits 的原始完整响应保存到 `tmdbRawResponse` JSON 字段。
- 图片只保存 TMDB 相对路径，不保存本地图片。
- TMDB 配置复用 `cron_config`，使用唯一 `tmdb_config` 键，不新建配置表。
- 通过 lazy、单条手动、批量手动和爬取后异步四种方式触发富化。
- 按阶段自测，先验证上游 JSON，再验证纯函数、数据库、Service、API、爬取链路和前端。
- 当前未提交的 `tmdbMeta` 实现应保留并作为兼容层评审，不直接丢弃。

## 14. 逐步实施测试用例附录

本附录将每个实施步骤拆成可执行的自测项。每完成一个步骤，必须先完成该步骤的输入、输出和断言，再进入下一步。接口测试中的 `<admin-token>`、`<share-id>`、`<url-hash>` 和 `<tmdb-id>` 均使用测试环境实际值，禁止把真实 Token 写入文档、日志或截图。

### 14.1 测试记录模板

每一项测试按以下格式记录：

```text
用例编号：TMDB-xxx
测试目标：
前置条件：
输入：请求、参数、测试数据或环境变量
执行：命令或操作步骤
预期 HTTP 输出：状态码、响应字段、响应时间
预期数据库输出：表、字段、值或行数变化
失败处理：错误时应保留什么、禁止写入什么
最终断言：PASS / FAIL + 证据
```

### 14.2 步骤一：确认工作区基线

**输入：** 当前工作树。

**执行：**

```bash
git status --short
git diff -- backend/apps/crossPlatformBackend/src/schema/share/Share.ts
git diff -- backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService
```

**预期输出：** 能列出已有 `tmdbMeta` 模型、migration、Service 以及其他未提交需求改动；没有执行任何回滚或清理操作。

**数据库断言：** 不连接生产库，不执行 migration，不改变数据。

**失败处理：** 如果发现目标文件存在用户新改动，先记录并合并处理，不覆盖、不重置。

### 14.3 步骤二：验证 TMDB 搜索 JSON

**输入：** `TMDB_TOKEN` 或已配置数据库凭据，查询词 `星际穿越` 和 `权力的游戏`。

**执行：** 使用 `.temp/tmdb-demo/tmdb-demo.ts` 或等价脚本分别请求：

```text
GET /3/search/movie?query=星际穿越&language=zh-CN&page=1
GET /3/search/tv?query=权力的游戏&language=zh-CN&page=1
```

**预期 HTTP 输出：** 200；顶层字段包含 `page`、`results`、`total_pages`、`total_results`；电影结果检查 `title`、`original_title`、`release_date`，剧集结果检查 `name`、`original_name`、`first_air_date`。

**预期数据库输出：** 无数据库写入。此步骤只验证上游响应。

**失败用例：**

- 空结果：`results` 必须是空数组，不能是 `null`。
- 错误 Token：返回 401/403，脚本报告鉴权错误，不把错误 JSON 当影片数据。
- 限流：返回 429，记录状态，不立即无限重试。

**最终断言：** 响应可以被 `JSON.parse` 解析，字段类型与 `TmdbMetaService/type.ts` 定义一致。

### 14.4 步骤三：验证详情、credits 和剧集季数据

**输入：** 步骤二返回的 `<tmdb-id>`。

**执行：**

```text
GET /3/movie/<tmdb-id>?language=zh-CN
GET /3/movie/<tmdb-id>/credits?language=zh-CN
GET /3/tv/<tmdb-id>?language=zh-CN
GET /3/tv/<tmdb-id>/credits?language=zh-CN
```

**预期 HTTP 输出：**

- Movie 详情包含 `genres`、`runtime`、`budget`、`revenue`、`production_companies`、`production_countries`、`spoken_languages`。
- Movie credits 包含 `cast` 数组。
- TV 详情包含 `number_of_seasons`、`number_of_episodes`、`episode_run_time`、`seasons`。
- TV credits 包含 `cast` 数组。

**预期数据库输出：** 无写入；只输出字段名、类型和数组数量，不输出完整凭据。

**失败处理：** 404 详情不写入成功状态；缺失字段转为 `null` 或空数组；不因某个可选字段缺失而整条资源失败。

### 14.5 步骤四：编写并自测类型和纯函数

**输入：** 真实详情 JSON 的脱敏 fixture，以及以下标题样例：

```text
星际穿越 4K｜中字网盘
权力的游戏（高清 双语）
流浪地球 (2019) 1080P
4K 1080P 网盘
```

**执行：** 在 `backend/.test/crossPlatformBackend/unit/service/` 执行纯函数测试。

**预期输出：**

| 输入 | 预期清洗标题 |
|---|---|
| `星际穿越 4K｜中字网盘` | `星际穿越` |
| `权力的游戏（高清 双语）` | `权力的游戏` |
| `流浪地球 (2019) 1080P` | `流浪地球 (2019)` |
| `4K 1080P 网盘` | 空字符串 |

**映射断言：**

- movie 使用 `title`、`original_title`、`release_date`。
- tv 使用 `name`、`original_name`、`first_air_date`。
- 演员、公司、国家、语言、季详情转为约定 JSON 数组。
- 图片只保留 `poster_path`、`backdrop_path` 相对路径。
- 空值为 `null` 或空数组，不产生 `NaN`。
- 无结果只产生 `notFound` 或状态 2，不产生 `tmdbId=0` 伪数据。

**失败处理：** 上游字段类型异常时返回可诊断错误或安全空值，不能把未经检查的 `any` 直接写库。

### 14.6 步骤五：执行 migration 并验证数据库

**输入：** 专用测试数据库和空/已有 `share` 表。

**执行：**

1. 执行 migration `up`。
2. 执行 `DESCRIBE share`。
3. 再次执行 migration `up`。
4. 使用电影和剧集 fixture 写入完整元数据。
5. 查询刚写入的行。

**预期数据库输出：**

- 所有 `tmdb*` 字段存在，类型与需求表一致。
- 结构化字段、JSON 数组和 `tmdbRawResponse` 可读取。
- 第二次 `up` 幂等，不重复加列。
- `tmdbRawResponse` 读取为对象，不是二次编码字符串。
- 电影和剧集记录可以同时存在，类型字段区分 `movie`/`tv`。

**失败处理：** 写入失败不把 `tmdbEnrichStatus` 置为成功；历史字段不被删除。`down` 只允许在临时测试数据库验证。

### 14.7 步骤六：配置 Service 和配置接口

**输入：** 管理员登录 Token。

**写入请求：**

```http
PUT /api/admin/share/tmdb-config
Authorization: Bearer <admin-token>
Content-Type: application/json

{
  "enabled": true,
  "accessToken": "test-access-token",
  "apiKey": "test-api-key",
  "fixedIp": "18.161.156.100",
  "language": "zh-CN",
  "notFoundRetryDays": 7
}
```

**预期 HTTP 输出：** 200，响应为 `{ code, success, msg, data }`；`data` 只返回配置状态和脱敏 Token。

**数据库断言：** 查询 `cron_config`：

```text
configKey = tmdb_config 的记录数 = 1
configValue = 合法 JSON
```

**读取请求：**

```http
GET /api/admin/share/tmdb-config
Authorization: Bearer <admin-token>
```

**预期输出：** `accessTokenConfigured=true`、`accessTokenMasked` 存在；响应和日志中不能出现完整 Token。

**边界输入：** `{ "enabled": false }`、`{ "notFoundRetryDays": 0 }`、超长 Token、非法 IP、未登录请求、无 `share:manage` 权限请求。

**预期边界结果：** 部分更新保留旧 Token；非法输入返回 400 且不写库；未登录为 401；无权限为 403；重复 PUT 更新同一行而不产生第二行。

### 14.8 步骤七：Service 单条富化

**输入：** 一条 `title=星际穿越 4K`、`tmdbEnrichStatus=0` 的 Share 记录。

**执行：** 调用 Service 单条富化方法或后台接口：

```http
POST /api/admin/share/tmdb-enrich/<share-id>
Authorization: Bearer <admin-token>
```

**预期 HTTP 输出：** 200；`data` 包含 TMDB ID、媒体类型、标题、日期、海报路径、背景路径、简介、评分、类型、演员、制作公司、制作国家、语言、预算、票房和状态。

**预期数据库输出：** 同一 Share 行同时写入：

- `tmdbId`、`tmdbMediaType`、`tmdbTitle` 等结构化字段。
- `tmdbCast`、`tmdbProductionCompanies`、`tmdbProductionCountries`、`tmdbSpokenLanguages`。
- `tmdbSeasons` 或电影对应的空值。
- `tmdbRawResponse.detail` 和 `tmdbRawResponse.credits`。
- `tmdbEnrichStatus=1`、`tmdbRetrievedAt`、`tmdbMetaVersion`。

**失败处理：** 资源不存在返回 404；Token 错误为失败状态；TMDB 失败不删除 Share，不回滚网盘资源数据。

### 14.9 步骤八：无结果、过期重试和失败状态

**用例 A：无结果**

输入：清洗后为空或 TMDB `results=[]`。预期 `tmdbEnrichStatus=2`、结构化 TMDB ID 为空、记录时间有值、没有伪造海报。

**用例 B：7 天内不重试**

输入：已有 `tmdbEnrichStatus=2`，`tmdbRetrievedAt` 为 1 天前。预期不发起外部请求，批量统计为 `skipped`。

**用例 C：7 天后重试**

输入：已有状态 2，时间为 8 天前。预期允许再次查询。

**用例 D：非法时间**

输入：`tmdbRetrievedAt=null` 或非法日期字符串。预期按需要重试处理，不得永久跳过。

**用例 E：网络错误**

输入：模拟连接失败、401、429、500、超时和非法 JSON。预期状态为 3，`tmdbEnrichError` 有摘要；固定 IP 只对连接类错误回退 DNS，401/404/429 不重复回退。

### 14.10 步骤九：批量富化和并发自测

**输入请求：**

```http
POST /api/admin/share/tmdb-enrich
Authorization: Bearer <admin-token>
Content-Type: application/json

{ "limit": 20 }
```

**边界请求：** `{}`、`{ "limit": 0 }`、`{ "limit": 101 }`、`{ "limit": "20" }`。

**预期 HTTP 输出：** 默认使用 20；超过 100 被限制或返回 400；字符串不能绕过校验；响应包含 `total`、`enriched`、`notFound`、`failed`、`skipped`。

**固定数据断言：** 准备 16 条成功、3 条无结果、1 条失败，预期：

```json
{
  "total": 20,
  "enriched": 16,
  "notFound": 3,
  "failed": 1,
  "skipped": 0
}
```

**并发断言：** 同时发起两个相同标题任务，TMDB 搜索请求只发起一次；数据库条件更新不覆盖较新的富化结果；批量不会因每行额外查询而产生不可控 N+1。

### 14.11 步骤十：公开接口和后台详情自测

**公开详情输入：**

```http
GET /api/share/detail/<share-id>
GET /api/share/public/by-hash/<url-hash>
```

**后台详情输入：**

```http
GET /api/admin/share/detail/<share-id>
Authorization: Bearer <admin-token>
```

**预期输出：**

- 全部响应包含 `code`、`success`、`msg`、`data`。
- 公开接口返回 C 端所需 TMDB 字段，不返回 `tmdbRawResponse`、Token 或内部堆栈。
- 后台详情可按权限返回原始响应或调试摘要。
- 公开详情按原规则增加 `viewCount`。
- 后台详情不增加 `viewCount`。
- 不存在资源返回统一 404 风格响应。

**lazy 时序：** 第一次请求无 TMDB 数据时快速返回并异步触发；查询数据库确认异步写入；第二次请求返回 TMDB 数据。首次请求不能因 TMDB 超时而失败。

### 14.12 步骤十一：网盘爬取链路自测

**输入：** `星际穿越 1080P` 等真实影视关键词。

**执行与预期：**

1. 创建爬取任务，任务进入运行状态。
2. 搜索、提取、标准化链接，原有进度事件正常。
3. Share 写入成功，`urlHash` 去重不变。
4. Share 创建后异步触发 TMDB 富化，不阻塞入库。
5. 查询 Share，结构化字段、数组和原始响应完整。
6. 模拟 TMDB 失败，Share 仍保留，状态为 3。
7. 重复爬取相同链接，不产生重复 Share，不无限重复富化。
8. WebSocket 或轮询中的状态、进度、资源和完成事件不受影响。

### 14.13 步骤十二：前端页面自测

**准备输入：** 完整电影、完整剧集、无海报、无结果、失败、长演员列表和长制作公司列表。

**预期界面输出：**

- 远程图片 URL 正确拼接，不请求本地图片。
- 无海报有固定占位，加载前后不发生布局跳动。
- 电影显示标题、年份、类型、评分、演员、预算和票房。
- 剧集显示季数、集数、单集时长和每季详情。
- 演员、公司、国家和语言可以换行或折叠。
- 预算和票房为 0 或 `null` 时显示明确占位。
- C 端不渲染原始大 JSON。
- 后台配置页面不把明文 Token 写入 DOM、日志或列表。
- 桌面端、移动端、暗色主题下无溢出和遮挡。

### 14.14 步骤十三：最终静态和回归验证

**执行命令：**

```bash
pnpm --dir backend/apps/crossPlatformBackend adminBackend:typecheck
pnpm --dir backend/apps/crossPlatformBackend adminBackend:test
pnpm --dir frontApps/apps/admin adminFront:typecheck
pnpm --dir frontApps/apps/admin adminFront:lint
git diff --check
git status --short
git diff --stat
```

**预期输出：** 本次新增纯函数测试、Service 测试和接口测试全部通过；`git diff --check` 无空白错误。

**既有错误处理：** 如果全量类型检查或 lint 被仓库已有错误阻断，记录错误文件、是否命中本次改动、单独测试结果和未验证范围，不能将全量失败隐瞒为通过。

**最终回归断言：** TMDB 功能关闭、没有 Token、TMDB 超时或无结果时，网盘资源入库、去重、链接健康检测、爬取任务状态、公开详情和后台权限仍保持原行为。

### 14.15 每步完成门槛

每个步骤只有同时满足以下条件才能标记完成：

- 输入数据或请求已记录。
- 实际输出已记录，敏感信息已脱敏。
- HTTP 状态和响应结构已断言。
- 涉及数据库时已验证字段和值。
- 正常、空值和至少一个失败场景已测试。
- 没有引入对 `example/` 或其他未授权需求代码的修改。
- 测试结果注明 PASS/FAIL 和证据路径。
