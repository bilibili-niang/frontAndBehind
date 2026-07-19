# admin 网盘资源分享功能需求开发文档

> **日期**：2026-07-17
> **作者**：BMAD Master + John（PM）+ Sally（UX）+ Winston（Architect）联合输出
> **状态**：草稿（待评审）
> **触发**：用户 `/bmad-master` → PM 派对模式讨论后整合
> **项目**：frontAndBehind / admin 项目
> **适用范围**：`backend/apps/crossPlatformBackend` + `frontApps/apps/admin`

---

## 0. 文档信息

| 项 | 值 |
|---|---|
| 文档版本 | v0.1 草稿 |
| 关联项目 | admin（Koa + Vue 3 + Vite + @pkg/ui + Pinia） |
| 关联代码 | `backend/apps/crossPlatformBackend/src/controller/`（新增 Share 业务域）、`frontApps/apps/admin/src/views/share/`（新增） |
| 输出位置 | `.docs/07-17/admin网盘资源分享功能需求开发文档.md` |
| 评审状态 | 待 PM / UX / Architect 签字 |

---

## 1. 背景与目标

### 1.1 背景

admin 项目当前是一个 **C 端管理后台**（CLAUDE.md §2 C 端定位），已有 holiday / car3d / landing / home 等 C 端页面，**视觉吸引力 > 工程严谨**，**移动端优先**，**暗色模式一等公民**。

**用户痛点**：
- C 端用户之间缺少一个**资源分享聚合点**
- 现有 Upload 业务域仅支持**站内文件存储**（不是分享）
- 市面已有分散的网盘资源站（pan.fun、阿里小站、网盘小报童），但**风格割裂、广告泛滥、无统一权限/收藏体系**

### 1.2 目标

构建一个 **C 端网盘资源分享社区**，核心能力：

1. **发布**：用户粘贴第三方网盘链接（阿里云盘 / 夸克 / 百度网盘 / 迅雷 / 115 / 蓝奏云 / 123盘 / OneDrive 等），后端**自动识别网盘平台 + 自动搜刮影视详情**（TMDB）
2. **浏览 / 搜索 / 筛选**：分类页 + 关键词搜索 + 标签筛选 + 平台筛选
3. **详情页**：图文详情（海报 + 简介 + 评分 + 演员 + 网盘链接 + 提取码）
4. **互动**：收藏、点赞、评论、举报、复制链接
5. **后台管理**：admin 后端**独立菜单**，admin 全权限（查看 / 审核 / 下架 / 删除 / 恢复 / 设置分类）

### 1.3 非目标（v1 不做）

- ❌ 站内文件存储（仅做第三方网盘链接聚合）
- ❌ 资源审核流（v1 不做人工审核，靠举报下架）
- ❌ 付费下载 / 积分体系
- ❌ 移动 App（仅 Web，移动端 H5 自适应）
- ❌ 多语言（仅中文）
- ❌ 消息推送 / 邮件订阅

---

## 2. 用户故事与角色

### 2.1 角色定义（4 种 + 1 种内置）

| 角色 | 关键权限 | 备注 |
|---|---|---|
| **游客**（未登录） | view（浏览、搜索、查看详情） | 不能发布、不能互动 |
| **普通用户**（C 端注册用户） | view + **create**（发布分享）+ favorite（收藏）+ like（点赞）+ comment（评论）+ report（举报） | 走现有 user 体系 |
| **审核员**（share:auditor 角色，v1 不启用但保留） | view + audit（v1 不用） | 数据权限预留 |
| **超管 / admin** | ALL（create + audit + manage + delete + category + restore + userManage） | admin 角色全权限 |
| **白名单发布者**（v1 暂不启用，等级体系预留） | create + view，无 1 日 N 篇限制 | admin 自动获得 |

> **v1 简化**：审核流不做，但**权限位预留**——后续可热插拔审核模块。

### 2.2 核心用户故事

#### 作为 C 端用户（已登录）

- US-01 我想**发布一个网盘资源**，粘贴链接后自动识别网盘类型、可选填写影视标题搜刮海报
- US-02 我想**搜索资源**，按标题/标签/网盘平台/分类筛选
- US-03 我想**查看详情**，看到海报、简介、评分、演员、网盘链接、复制按钮
- US-04 我想**收藏**喜欢的资源，方便下次找
- US-05 我想**点赞**优质资源
- US-06 我想**评论**资源，问问题或分享感受
- US-07 我想**举报**违规资源（色情、广告、侵权）
- US-08 我想**查看自己发布的资源列表**，并可下架自己发布的

#### 作为游客

- US-09 我想**不登录就能浏览 / 搜索 / 查看详情**
- US-10 我点击复制链接，提示"登录后复制"，引导注册（v1 不强制）

#### 作为 admin

- US-11 我想**在独立菜单**「资源分享管理」看到所有分享（含下架的），搜索/筛选/批量操作
- US-12 我想**管理分类**（增删改、排序、图标）
- US-13 我想**管理标签**（增删改、合并）
- US-14 我想**下架/恢复/删除**任意分享
- US-15 我想**查看举报队列**（v1 不强制，但 UI 预留）

---

## 3. 功能详述

### 3.1 C 端功能模块

#### 3.1.1 首页 `/share`（公开）

**布局**（**移动端优先 + 暗色模式**，参考 holiday 页面风格）：

- **顶部 Hero 区**：渐变背景 + 大标题「资源分享社区」+ 搜索栏 + 分类快捷入口
- **热门分享瀑布流**：6-12 个分享卡片（封面 + 标题 + 平台徽章 + 复制按钮）
- **分类导航**：横向滚动分类 Tab（电影 / 剧集 / 动漫 / 纪录片 / 软件 / 教程 / 文档 / 其他）
- **最新发布**：瀑布流（按时间倒序）
- **悬浮 FAB**：右下角「+ 发布」按钮（仅已登录用户可见，游客看到的是「登录后发布」）

#### 3.1.2 分类页 `/share/category/:slug`

- 顶部分类 banner（分类图标 + 名称 + 简介 + 资源数）
- 筛选栏：网盘平台多选 + 标签 + 排序（最新 / 最热 / 评分）
- 瀑布流列表

#### 3.1.3 搜索页 `/share/search`

- 顶部搜索栏（保留关键词）
- 搜索结果 + 智能推荐

#### 3.1.4 详情页 `/share/detail/:id`（公开，互动需登录）

**布局**（**双栏：左大图，右信息**，移动端单栏堆叠）：

- **海报区**：左侧大图（2:3 比例），支持 hover 放大
- **元数据区**：右侧标题、评分、演员、简介、网盘链接（带平台徽章 + 提取码 + 复制按钮）、发布时间、发布者
- **评论区**：底部折叠 / 展开
- **操作栏**：收藏 / 点赞 / 举报 / 分享（复制详情页 URL）
- **相关推荐**：底部 4 个相似资源

#### 3.1.5 发布页 `/share/publish`（需登录）

**步骤化表单**（玻璃拟态卡片，移动端友好）：

- **Step 1**：选择网盘平台（下拉或图标网格）+ 粘贴链接 + 提取码（如有）
  - 后端**自动识别**：URL 域名匹配（aliyundrive.com / quarkpan.com / pan.baidu.com / 等等）
  - 用户也可手动修正平台
- **Step 2**：填写标题 + 选择分类 + 标签 + 描述
  - 标题填写后，**自动搜刮影视详情**（可选）
  - 搜刮结果预览：海报 + 简介 + 评分 + 演员 + 导演
  - 用户可确认使用或手动覆盖
- **Step 3**：上传封面（可选）+ 预览 + 发布
- **底部固定按钮**：上一步 / 下一步 / 发布

#### 3.1.6 个人中心 `/share/my`（需登录）

- 我的发布（列表 + 状态：上架 / 已下架）+ 编辑 / 删除 / 重新上架
- 我的收藏（瀑布流 + 取消收藏）

---

### 3.2 后台管理功能（admin 后端菜单）

#### 3.2.1 独立菜单结构

**菜单挂载点**：admin 后端主菜单 **新增一级菜单**「资源分享」+ 二级子菜单：

```
资源分享
├── 分享管理（/admin/share/list）
├── 分类管理（/admin/share/category）
├── 标签管理（/admin/share/tag）
├── 举报队列（/admin/share/report，v1 UI 预留，数据可有可无）
└── 评论管理（/admin/share/comment）
```

#### 3.2.2 分享管理（useSearchTable 列表）

- 列：ID / 标题 / 分类 / 平台 / 发布者 / 状态（Tag：上架-绿/下架-灰/已删除-红） / 发布时间 / 操作
- 操作：查看 / 下架 / 恢复 / 删除（弹 Modal 二次确认） / 编辑（跳转发布页）
- 顶部批量操作：批量下架 / 批量删除 / 批量改分类
- 搜索：标题 / 发布者 / ID / 平台 / 状态

#### 3.2.3 分类管理 / 标签管理

- 增删改查 + 拖拽排序 + 图标选择（icon-park 项目已有图标库 `frontApps/packages/styles/src/icon-park.js`）

#### 3.2.4 举报队列（v1 预留）

- 列表 + 处理（已处理 / 忽略 / 下架资源）

#### 3.2.5 评论管理

- 列表 + 删除（v1 简化为只读 + 删除）

---

### 3.3 字段定义

#### 3.3.1 分享主表 `share`

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| id | UUID | 是 | 主键 |
| userId | UUID | 是 | 发布者 ID |
| title | string(200) | 是 | 分享标题 |
| url | string(500) | 是 | 网盘链接 |
| platform | enum | 是 | 平台类型：ALIYUN / QUARK / BAIDU / XUNLEI / 115 / LANZOU / 123PAN / ONEDRIVE / GOOGLE / OTHER |
| categoryId | UUID | 是 | 分类 ID |
| tagIds | UUID[] | 否 | 标签 ID 数组 |
| description | text | 否 | 用户填写描述 |
| coverImage | string(500) | 否 | 封面 URL（搜刮自动填或用户上传） |
| extractCode | string(50) | 否 | 提取码 |
| **scrapedData** | jsonb | 否 | TMDB 搜刮结果：{tmdbId, poster, backdrop, score, year, runtime, cast[], director, overview, genres[]} |
| status | enum | 是 | 0=上架 / 1=已下架（用户/管理员下架） / 2=已删除 |
| likeCount | int | 是 | 默认 0 |
| favoriteCount | int | 是 | 默认 0 |
| commentCount | int | 是 | 默认 0 |
| viewCount | int | 是 | 默认 0 |
| reportCount | int | 是 | 默认 0，达到阈值触发自动下架 |
| createdAt | timestamp | 是 | |
| updatedAt | timestamp | 是 | |
| deletedAt | timestamp | 否 | 软删 |

#### 3.3.2 分类表 `shareCategory`

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| id | UUID | 是 | |
| name | string(50) | 是 | 如 "电影" |
| slug | string(50) | 是 | URL 友好 如 "movie" |
| icon | string(100) | 是 | icon-park 图标名 |
| order | int | 是 | 排序 |
| description | string(500) | 否 | |
| createdAt | timestamp | 是 | |

#### 3.3.3 标签表 `shareTag`

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| id | UUID | 是 | |
| name | string(50) | 是 | |
| slug | string(50) | 是 | |
| useCount | int | 是 | 引用次数（冗余） |
| createdAt | timestamp | 是 | |

#### 3.3.4 收藏表 `shareFavorite`

| 字段 | 类型 | 说明 |
|---|---|---|
| id | UUID | |
| userId | UUID | |
| shareId | UUID | |
| createdAt | timestamp | |
| (联合唯一索引 userId + shareId) | | |

#### 3.3.5 点赞表 `shareLike`（同结构）

#### 3.3.6 评论表 `shareComment`

| 字段 | 类型 | 说明 |
|---|---|---|
| id | UUID | |
| shareId | UUID | |
| userId | UUID | |
| content | text(1000) | |
| parentId | UUID | 否，二级评论 |
| status | enum | 0=正常 / 1=已删除 |
| createdAt | timestamp | |

#### 3.3.7 举报表 `shareReport`（v1 简化为只写）

| 字段 | 类型 | 说明 |
|---|---|---|
| id | UUID | |
| shareId | UUID | |
| userId | UUID | |
| reason | enum | 0=色情 / 1=广告 / 2=侵权 / 3=其他 |
| description | string(500) | |
| status | enum | 0=待处理 / 1=已处理 / 2=已忽略 |
| createdAt | timestamp | |

---

### 3.4 自动搜刮详情（关键能力）

**触发时机**：用户在发布页 Step 2 输入标题后 1.5s 防抖触发。

**实现路径**：

1. **前端请求** `POST /api/share/scrape`，body `{ title, year? }`
2. **后端流程**：
   - 优先调 **TMDB API**（需要 API key，免费注册：https://www.themoviedb.org/settings/api）
     - 按 title + year 搜索 `/search/movie` 或 `/search/tv`
     - 取第一条结果的 `poster_path` + `overview` + `vote_average` + `release_date` + `cast[]` + `director`
   - 失败兜底：调 **豆瓣电影 API**（v2 公开接口，已收紧，建议留作 fallback）+ 缓存
   - 二次兜底：仅返回标题，不填海报（用户手动上传）
3. **前端预览**：返回 JSON，前端展示海报 + 简介 + 评分，用户点确认后写入 `share.scrapedData`

**限流**：
- 后端缓存：相同标题 24h 内复用
- 用户级限流：每用户 60 次/小时
- TMDB API key 走 `.env` 配置：`TMDB_API_KEY=xxx`

**为什么不调外部搜刮整个网盘链接**：
- 阿里云盘 / 夸克 / 百度网盘 均无官方公开 API 解析分享内容
- 即使有，也涉及账号登录 + 法律风险（破解分享）
- **只搜刮影视元数据**，链接跳转第三方即可

---

## 4. 权限模型（RBAC + 数据权限）

### 4.1 菜单权限位（新增 4 个）

| 权限位 | 说明 | 默认角色 |
|---|---|---|
| `share:view` | 查看分享（含后台） | 所有登录用户 |
| `share:create` | 发布分享 | 普通用户 + admin |
| `share:audit` | 审核（v1 不启用，预留） | — |
| `share:manage` | 后台管理（下架/删除/分类/标签） | admin |
| `share:comment` | 评论 | 普通用户 + admin |

### 4.2 角色配置（v1）

- **admin**（系统内置）：share:view + share:create + share:audit + share:manage + share:comment（全 5 项）
- **普通用户**（role=user 默认）：share:view + share:create + share:comment
- **游客**：仅 share:view（路由级控制）

### 4.3 数据权限（DataScope 复用）

| 场景 | DataScope | 说明 |
|---|---|---|
| C 端分享列表 | **PUBLIC** | 所有人可见上架的 |
| 我的发布 | **SELF** | 仅自己 |
| 后台管理列表 | **ALL** | admin 看全量 |
| 我的收藏 | **SELF** | 仅自己 |

> 新增 `DataScope.PUBLIC` 枚举，复用现有 `DataPermissionService`（CLAUDE.md §8.1 已实现）。

---

## 5. API 契约

### 5.1 C 端公开 API

| Method | Path | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/api/share/list` | 无 | 列表，支持分页/分类/平台/标签/关键词筛选 |
| GET | `/api/share/detail/:id` | 无 | 详情，viewCount +1 |
| POST | `/api/share/scrape` | 登录 | 自动搜刮影视详情（TMDB） |
| POST | `/api/share/create` | 登录 + `share:create` | 发布 |
| PUT | `/api/share/update/:id` | 本人 + `share:create` | 编辑 |
| DELETE | `/api/share/remove/:id` | 本人 + `share:manage` | 下架/删除（status 切换） |
| POST | `/api/share/favorite/:id` | 登录 | 收藏/取消收藏（toggle） |
| POST | `/api/share/like/:id` | 登录 | 点赞/取消点赞 |
| GET | `/api/share/my-publish` | 登录 | 我的发布 |
| GET | `/api/share/my-favorite` | 登录 | 我的收藏 |
| POST | `/api/share/comment/:shareId` | 登录 + `share:comment` | 评论 |
| GET | `/api/share/comment/:shareId` | 无 | 评论列表 |
| POST | `/api/share/report/:id` | 登录 | 举报 |

### 5.2 后台管理 API

| Method | Path | 鉴权 | 说明 |
|---|---|---|---|
| GET | `/api/admin/share/list` | `share:manage` | 后台全量列表（含下架/删除） |
| POST | `/api/admin/share/audit/:id` | `share:audit` | 审核（v1 不用，预留） |
| DELETE | `/api/admin/share/remove/:id` | `share:manage` | 强制下架/删除 |
| POST | `/api/admin/share/restore/:id` | `share:manage` | 恢复 |
| GET | `/api/admin/share/category/list` | `share:manage` | 分类 CRUD |
| POST | `/api/admin/share/category` | `share:manage` | 新增 |
| PUT | `/api/admin/share/category/:id` | `share:manage` | 更新 |
| DELETE | `/api/admin/share/category/:id` | `share:manage` | 删除 |
| GET | `/api/admin/share/tag/list` | `share:manage` | 标签 CRUD |
| ...（同上） |
| GET | `/api/admin/share/report/list` | `share:manage` | 举报队列 |
| POST | `/api/admin/share/report/handle/:id` | `share:manage` | 处理举报 |

### 5.3 统一响应格式（沿用 admin 后端约定）

```typescript
{
  code: 0,        // 0=成功
  data: T | T[],  // 业务数据
  message: '',    // 错误信息（成功时为空）
  pagination?: { total, page, pageSize }  // 列表接口
}
```

---

## 6. UI/UX 规范（关键章节）

### 6.1 设计原则（强制）

用户特别要求：**"写出来的不要像是 AI 写的页面"** —— 必须遵循项目现有 skills：

1. **`skills/implementation-guide`** —— 编码前 7 步流程（必读）
2. **`skills/vue-component-dev`** —— 组件分级、抽离决策
3. **`skills/style-writing`** + **`skills/css-variable-reference`** —— 颜色/阴影/圆角/间距统一用 CSS 变量（`--ice-color-*`），**禁止 `--tw-*` / 自造变量 / 行内样式**
4. **`skills/glassmorphism-dev`** —— 毛玻璃 / backdrop-filter（CLAUDE.md §2 暗色模式一等公民）
5. **`skills/ui-style-guide`** —— 板报 / 画报风格 UI 约束
6. **`skills/component-extract`** —— 决定是否抽公共组件
7. **`skills/package-development`** —— 复用 `@pkg/ui`（**禁止 `import 'ant-design-vue'`**）

### 6.2 视觉风格基线

- **暗色模式一等公民**：默认 dark mode，提供 light mode 切换（参考 `packages/ui/src/lib.ts` 的 `ThemeSwitch`）
- **主色调**：项目 CSS 变量 `--ice-color-primary`（冰蓝系，避免滥用饱和色）
- **辅助色**：`--ice-color-success` / `--ice-color-warning` / `--ice-color-danger` / `--ice-color-info`
- **背景**：`--ice-bg-base`（暗色基底）+ 毛玻璃叠层
- **圆角**：统一 `--ice-radius-md` (8px) / `--ice-radius-lg` (12px)
- **阴影**：统一 `--ice-shadow-sm/md/lg`（避免硬编码 box-shadow）
- **字体**：项目已用系统字体栈（参考 `packages/styles/src/variables/index.scss`）
- **平台徽章**：每个网盘平台独立配色（阿里云盘蓝、夸克紫、百度红、迅雷绿、115 橙、蓝奏云蓝、123盘绿、OneDrive 蓝、Google 灰）
- **海报卡片**：2:3 比例（TMDB poster 标准）+ 圆角 + hover 浮起 + 平台徽章右上角

### 6.3 组件使用规范

- ✅ **必须** `import { Button, Modal, Card, Empty, Spin, Tag, Input, Select, Form, message } from '@pkg/ui'`
- ❌ **禁止** `import { Button } from 'ant-design-vue'`（CLAUDE.md §7 强制）
- ✅ **业务组件**：放 `frontApps/apps/admin/src/views/share/components/`，跨页复用抽到 `@pkg/core/src/components/`
- ✅ **路由**：在 `src/router/auto.ts` 自动发现，无需手动注册

### 6.4 关键页面交互细节

#### 详情页 hover 微动效

```scss
.share-card {
  background: var(--ice-bg-card);
  border-radius: var(--ice-radius-lg);
  box-shadow: var(--ice-shadow-sm);
  transition: transform 0.3s var(--ice-ease-out), box-shadow 0.3s var(--ice-ease-out);
  
  &:hover {
    transform: translateY(-4px);
    box-shadow: var(--ice-shadow-lg);
  }
}
```

#### 复制按钮反馈

- 点击 → 按钮文案「复制」→「已复制 ✓」（用 `@pkg/ui` 的 `message.success()`）
- 1.5s 后恢复

#### 发布页 FAB（移动端）

```scss
.publish-fab {
  position: fixed;
  right: var(--ice-spacing-lg);
  bottom: var(--ice-spacing-lg);
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: var(--ice-color-primary);
  backdrop-filter: blur(12px);  // glassmorphism
  box-shadow: var(--ice-shadow-lg);
}
```

### 6.5 移动端适配

- **断点**：移动端 ≤ 768px，平板 768-1024px，PC ≥ 1024px
- **瀑布流**：移动端单列，平板 2 列，PC 3-4 列
- **详情页**：移动端单栏堆叠（海报在上），PC 双栏（左海报右信息）
- **后台管理**：移动端简化为列表 + 关键操作（PC 端完整）

### 6.6 可参考的现有 C 端页面

- `frontApps/apps/admin/src/views/holiday/` —— 节假日展示页（C 端风格基线）
- `frontApps/apps/admin/src/views/landing/` —— 落地页（Hero + 视觉冲击）
- `frontApps/apps/admin/src/views/car3d/` —— 3D 交互（动效范本）
- `frontApps/apps/admin/src/views/home/` —— 首页布局参考
- `frontApps/packages/core/src/components/search-table/` —— 后台表格组件（admin 列表范本）

---

## 7. 技术选型

### 7.1 后端

- **新增业务域**：`Share`（含 share/shareCategory/shareTag/shareFavorite/shareLike/shareComment/shareReport 共 7 张表）
- **HTTP 客户端**：调 TMDB 用 `axios`（项目已依赖）或 `undici`（Node 18+ 内置）
- **缓存**：TMDB 搜刮结果用 `ioredis`（项目可能已依赖）或内存 LRU（轻量）
- **限流**：复用现有 `rateLimit` middleware（CLAUDE.md §8.1）
- **新增依赖**：`axios`（如未安装）/ `cheerio`（如需解析 HTML 兜底，可选）

### 7.2 前端

- **新增视图**：`frontApps/apps/admin/src/views/share/`（一级目录，含 index.tsx + index.scss）
  - 子目录：`home/`（首页）、`category/`、`detail/`、`publish/`、`my/`、`search/`
- **状态管理**：新增 `src/store/share.ts`（分享状态）+ 复用 `useSearchTable`（**CLAUDE.md §8.3 已记录 admin 0 引用，本次首次落地**）
- **HTTP 请求**：`src/api/share/index.ts`（复用 `request.ts`，**首次在 share 模块落地 reqResolve/reqToast**）
- **组件复用**：海报卡片抽 `@pkg/core/src/components/share-card/`（跨页复用）

### 7.3 数据库迁移

- 新增 7 张表（share / shareCategory / shareTag / shareFavorite / shareLike / shareComment / shareReport）
- 初始化数据：内置 8 个分类（电影 / 剧集 / 动漫 / 纪录片 / 软件 / 教程 / 文档 / 其他）+ 10 个常用标签

---

## 8. 非功能性需求

### 8.1 性能

- **首屏加载** ≤ 2s（4G 网络）
- **瀑布流懒加载**：IntersectionObserver，滚动到底前 200px 触发
- **图片懒加载**：`loading="lazy"`
- **列表接口分页**：默认 20 条/页
- **TMDB 缓存**：相同 title 24h 缓存（Redis key：`tmdb:scrape:{title}`）

### 8.2 安全

- **链接防 XSS**：title / description 转义
- **URL 校验**：只允许白名单网盘域名
- **权限校验**：所有后台接口走 `permission` middleware
- **举报阈值**：reportCount ≥ 10 自动 status=1（下架），进入审核队列
- **评论长度限制**：≤ 1000 字
- **限流**：发布 10 次/小时（防刷），搜刮 60 次/小时（防 TMDB 配额）

### 8.3 可观测性

- **关键操作日志**：发布 / 编辑 / 下架 / 删除 / 评论 记录 `operateLog`（admin 项目已有）
- **TMDB 失败告警**：连续 5 次失败 → 日志 error

### 8.4 兼容性

- **浏览器**：Chrome / Safari / Edge / Firefox 最近 2 个大版本
- **移动端**：iOS Safari 14+ / Android Chrome 90+
- **依赖**：Node ≥ 18 / pnpm 10.13.1 / MySQL ≥ 8.0

---

## 9. 验收标准（DoD）

### 9.1 功能验收

- [ ] C 端用户可发布分享，自动识别网盘平台 + 自动搜刮影视详情
- [ ] 游客可浏览 / 搜索 / 查看详情，无需登录
- [ ] 普通用户可发布 / 收藏 / 点赞 / 评论 / 举报
- [ ] 我的发布 / 我的收藏可正确显示
- [ ] admin 后台独立菜单可访问，admin 角色全权限
- [ ] 分享管理列表支持搜索 / 筛选 / 批量操作 / 单条下架 / 恢复 / 删除
- [ ] 分类 / 标签管理可 CRUD + 排序
- [ ] 举报阈值触发自动下架（v1 阈值可配）

### 9.2 UI/UX 验收

- [ ] 暗色模式默认 + 切换正常，**不存在硬编码颜色**
- [ ] 移动端 H5 自适应（≤ 768px 单列，768-1024 双列，≥ 1024 三列）
- [ ] 所有交互有反馈（hover / click / toast）
- [ ] 毛玻璃 / 动画使用 `glassmorphism-dev` 规范
- [ ] **所有颜色 / 阴影 / 圆角 / 间距走 CSS 变量**（`--ice-*`，**无 `--tw-*`、无内联 style、无 ant- 前缀**）

### 9.3 技术验收

- [ ] 后端单测覆盖率 ≥ 60%（service / repository）
- [ ] 前端 typecheck `pnpm adminFront:typecheck` 通过
- [ ] 后端 lint `pnpm adminBackend:lint` 通过
- [ ] 数据库迁移脚本可重复执行（幂等）
- [ ] API 文档更新到 Swagger
- [ ] CLAUDE.md §8 同步更新（新增 Share 业务域 / 视图 / 菜单）

---

## 10. 风险与依赖

### 10.1 风险

| 风险 | 等级 | 缓解 |
|---|---|---|
| TMDB API 配额（1000 次/天） | 中 | 24h 缓存 + 用户级限流 + 失败兜底 |
| 豆瓣 API 已收紧，可能 403 | 中 | 仅作 fallback，主用 TMDB |
| 第三方网盘链接失效快（24h-30 天） | 高 | UI 显示「链接失效？举报」入口 |
| 自动搜刮的海报 / 简介有版权风险 | 中 | 仅展示元数据，不存储资源本身；海报走 TMDB CDN |
| admin 0 引用 useSearchTable，本次首次落地有学习成本 | 低 | 参考 `packages/core/src/components/search-table` 文档 |
| CSS 变量体系不熟，写出 AI 风格 | 中 | 强制要求读 `style-writing` + `css-variable-reference` skill |

### 10.2 依赖

- `axios`（如未安装，需 `pnpm add axios`）
- TMDB API key（免费注册，需用户申请）
- 项目已有 skills 必读：`implementation-guide` / `vue-component-dev` / `style-writing` / `glassmorphism-dev` / `use-search-table-modal`

---

## 11. 后续行动

| # | 动作 | 优先级 | 负责 | 状态 |
|---|---|---|---|---|
| 1 | **PM 评审**本文档，确认需求范围 | P0 | John | 待办 |
| 2 | UX 产出 wireframe（首页 / 详情 / 发布） | P0 | Sally | 待办 |
| 3 | Architect 产出数据库迁移脚本初稿 | P0 | Winston | 待办 |
| 4 | 申请 TMDB API key | P0 | Icestone | 待办 |
| 5 | 启动 BMAD Dev（`/bmad-dev`）实现 | P1 | Amelia | 待启动 |
| 6 | SM 拆 Story（`/bmad-sm`） | P1 | Bob | 待启动 |
| 7 | QA 生成测试（`/bmad-quinn`） | P2 | Quinn | 待启动 |
| 8 | Tech Writer 更新 CLAUDE.md §8 + Swagger | P2 | Paige | 待启动 |
| 9 | 同步更新 `.docs/07-17/` 状态字段「草稿」→「已批准」 | P1 | Master | 待办 |

---

## 12. 附录

### 12.1 参考资源

- TMDB API：https://developer.themoviedb.org/reference/intro/getting-started
- 阿里云盘分享链接格式：`https://www.alipan.com/s/{分享码}` / `https://aliyundrive.com/s/{分享码}`
- 夸克网盘：`https://pan.quark.cn/s/{分享码}`
- 百度网盘：`https://pan.baidu.com/s/{分享码}?pwd={提取码}`
- 迅雷：`https://pan.xunlei.com/s/{分享码}`
- 115 网盘：`https://115.com/s/{分享码}?password={提取码}`
- 蓝奏云：`https://wwwe.lanzou.com/{分享码}`
- 123 网盘：`https://www.123pan.com/s/{分享码}.html`
- OneDrive：`https://1drv.ms/u/s/{分享码}`
- Google Drive：`https://drive.google.com/file/d/{分享码}`

### 12.2 平台识别正则（后端实现）

```typescript
const PLATFORM_PATTERNS: Record<Platform, RegExp> = {
  ALIYUN: /aliyundrive\.com|alipan\.com/i,
  QUARK: /quark\.cn|quarkpan\.cn/i,
  BAIDU: /pan\.baidu\.com/i,
  XUNLEI: /pan\.xunlei\.com/i,
  LANZOU: /lanzou[a-z]*\.com/i,
  PAN_115: /\b115\.com|115cdn\.com/i,
  PAN_123: /123pan\.com/i,
  ONEDRIVE: /1drv\.ms|onedrive\.live\.com|sharepoint\.com/i,
  GOOGLE: /drive\.google\.com/i,
  OTHER: /.*/  // 兜底
}
```

### 12.3 关键文件清单（待创建 / 修改）

**新增**：
- `backend/apps/crossPlatformBackend/src/controller/Share/`（7 个 controller）
- `backend/apps/crossPlatformBackend/src/service/Share/`（7 个 service）
- `backend/apps/crossPlatformBackend/src/repository/Share/`（7 个 repository）
- `backend/apps/crossPlatformBackend/src/schema/{share,shareCategory,shareTag,shareFavorite,shareLike,shareComment,shareReport}.ts`（7 个 model）
- `backend/apps/crossPlatformBackend/src/router/Share/`（2 套：index.ts + api-index.ts）
- `frontApps/apps/admin/src/views/share/{home,category,detail,publish,my,search}/`（6 个视图）
- `frontApps/apps/admin/src/store/share.ts`
- `frontApps/apps/admin/src/api/share/`（share / shareCategory / shareTag / shareFavorite / shareComment / shareReport 共 6 个文件）
- `frontApps/packages/core/src/components/share-card/`（跨页复用海报卡片）

**修改**：
- `backend/apps/crossPlatformBackend/src/config/db.ts`（新增 7 个 schema 导入）
- `backend/apps/crossPlatformBackend/src/router/index.ts` + `api-index.ts`（挂载 Share 路由）
- `frontApps/apps/admin/src/router/routeMeta.ts`（如需新增 meta 字段）
- `CLAUDE.md` §8（新增 Share 业务域 / 视图 / 菜单）
- `.env` / `.env.example`（新增 `TMDB_API_KEY`）
- `frontApps/apps/admin/package.json`（新增 `axios` 依赖如未装）
- `backend/apps/crossPlatformBackend/package.json`（同上）

---

**文档结束。版本 v0.1 草稿。**