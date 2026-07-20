# admin Share 业务域 — 视图布局与交互审查报告

> **日期**：2026-07-20
> **作者**：通过 Playwright MCP 实地审查
> **状态**：草稿（待评审 → 修复）
> **范围**：share 业务域 C 端 6 视图 + 后台 5 视图
> **测试账号**：未登录（Playwright 默认），后台路由会跳 `/login`

---

## 0. 文档信息

| 项 | 值 |
|---|---|
| 文档版本 | v0.1 草稿 |
| 审查工具 | Playwright MCP（browser_navigate / browser_take_screenshot） |
| 测试 URL | `http://localhost:3300/pkg-admin/#/<path>` |
| 截图存档 | `audit-1-home.png` ~ `audit-6-my.png` |

---

## 1. 背景

share 业务域刚完成波1-5 代码落地（50+ 文件），用户需要实地审查每个页面的 **视觉布局** 和 **交互合理性**，**不动代码**，输出问题清单供后续修复。

---

## 2. 整体结论

| 评级 | 说明 |
|---|---|
| 🟢 **可用** | share/home（首页） |
| 🟡 **布局错乱** | share/publish、share/search（误走 MainLayout） |
| 🔴 **不可用** | share/detail、share/category（永远 loading）、share/my（401 弹登录） |
| ⚪ **未审** | 后台 5 视图（需登录态，本轮未审） |

---

## 3. C 端视图（已审）

### 3.1 `share/home`（首页） 🟢

**截图**：`audit-1-home.png`

**布局**：
- ✅ 顶部 LandingHeader（功能介绍 / 模板展示 / 关于我们 / 天气预报 / 节假日计算 / 网盘分享）
- ✅ Hero 蓝绿渐变 + "资源分享社区" 标题 + 副标题 + 搜索框 + "搜索"按钮
- ✅ 搜索框居中（max-width 560px），白色 + 毛玻璃 + 蓝色 focus 阴影
- ✅ 底部"暂无资源"占位（后端无数据，正常）
- ✅ 整体 max-width 1280px 居中

**交互**：
- ✅ 输入关键词 → 回车 / 点"搜索" → 触发 `store.fetchList({ keyword })`
- ✅ 加载状态由 `<Spin>` 包裹（虽然截图没显示——可能太快或没数据）

**问题**：
- ⚠️ **缺少分类筛选条**（之前版本有"全部 / 电影 / 剧集 ..."chip 列表，已移除）—— 用户视觉上缺少快速切换类目的入口
- ⚠️ 没有"热门 / 最新"切换（按时间 / 评分排序）
- ⚠️ 没有 FAB 浮动发布按钮（PRD §3.1.1 要求）

---

### 3.2 `share/publish`（发布） 🟡 布局错乱

**截图**：`audit-3-publish.png`

**布局**：
- ❌ **左侧 sidebar 菜单**（"3D 汽车展示 / 欢迎页 / 简历 / 资源分享 / 系统设置-Fight... / 权限管理-Fight... / 页面装修-Fight..."）—— 完全是 **MainLayout 后台风格**
- ❌ **没有 LandingHeader**（发布页应该像首页一样是 C 端纯页面）
- ⚠️ Steps 进度条 + Step 1 表单（链接 + 提取码 + 下一步按钮）正常
- ⚠️ 灰色块占满下半部分（MainLayout 的 `<div class="bottom-content">` 容器空着）

**原因**：未设 `purePage: true`，未 import `<LandingHeader />`

**问题**：
- ❌ C 端发布页不该有 sidebar（这是 admin 后台菜单）
- ❌ 缺顶部导航（用户点"网盘分享"应该能直接回到首页）

---

### 3.3 `share/search`（搜索） 🟡 布局错乱

**截图**：`audit-2-search.png`

**布局**：
- ❌ **左侧 sidebar 菜单**（同 publish）
- ⚠️ 顶部右侧"输入关键词搜索..."input
- ⚠️ 中间"未找到 '' 相关资源"占位（注意空字符串 — 默认 `keyword=''` 触发）
- ❌ 没有 LandingHeader

**原因**：同 publish

**问题**：
- ❌ 同样 sidebar 错乱
- ⚠️ **搜索时关键词为空也触发查询**（应该要求非空才搜）
- ⚠️ 搜索结果只有"找不到"占位，无相关推荐 / 热门资源

---

### 3.4 `share/detail`（详情） 🔴 永远 loading

**截图**：`audit-5-detail-empty.png`

**布局**：
- ⚠️ 顶部极简（疑似 `pureInterface` 模式，只有右上角"用户"头像）
- ❌ 中间一个圆圈 Loading + "页面正在加载中，请稍候..."

**原因分析**：
- 测试用 `share/detail/test-id`（无效 ID）
- `store.fetchDetail('test-id')` → 后端 404 → `res.success = false` → **`store.detail` 保持 `null`**
- 视图 setup 中 `const detail = computed(() => store.detail)` → null
- JSX 渲染 `if (!detail.value) return <Spin />` → 永远显示 loading
- **未处理 404 / 不存在的情况**，应该显示"分享不存在"提示

**问题**：
- ❌ **缺少"分享不存在"或"已下架"的兜底 UI**
- ❌ 缺顶部 LandingHeader
- ⚠️ 缺左侧 sidebar / 内容容器（页面是 pureInterface 状态？）

---

### 3.5 `share/category`（分类） 🔴 永远 loading

**截图**：`audit-4-category.png`

**布局**：
- ⚠️ 同 detail：右上"用户"头像 + 中间 Loading
- ❌ "页面正在加载中，请稍候..."

**原因分析**：
- 测试 `/share/category/movie`（无效 slug，movies 没创建分类 seed）
- `setup` 里 `await store.fetchCategories()` → 后端 200 + 空数组（OK）
- `currentCategory = computed(() => store.categories.find(c => c.slug === slug.value))` → **undefined**
- `watch(() => slug.value, loadData)` 触发 `loadData()` 但 if (!currentCategory.value) return → 不请求
- 但 setup 中 `await store.fetchCategories()` 已 await → detail 仍可能是 undefined
- 视图 `if (!currentCategory.value) return <Spin />` → 永远 loading

**问题**：
- ❌ 缺"分类不存在"兜底
- ❌ 缺顶部 LandingHeader
- ⚠️ 之前我加了"分类页 hero（图标+名+描述）"—— 现在因为 currentCategory undefined，整个 hero 不显示

---

### 3.6 `share/my`（我的发布/收藏） 🔴 401 弹登录

**截图**：`audit-6-my.png`

**布局**：
- ⚠️ 左侧 sidebar 菜单
- ⚠️ 中间 **登录 Modal 弹窗**（用户名 + 密码 + 登录按钮 + 立即注册）

**原因分析**：
- `requiresAuth: false`（路由层放行）
- 但 `store.fetchMyPublish()` → `request.get('/share/my-publish')` → 后端 `jwtMust` 拦截 → 401
- `request.ts:94-116` 的 response 错误处理：401 → `openLoginModal()` + `waitForLogin()` + `__retried401` 重试
- 弹登录 modal 是预期行为，但 **应该仅在用户点击交互时弹**，不应一进页就弹

**问题**：
- ❌ **页面级"未登录提示"缺失**——应显示"请登录查看我的发布"+ 登录按钮，而非直接弹 modal
- ❌ 缺顶部 LandingHeader

---

## 4. 后台视图（未审）

`admin/share/list` / `admin/share/category` / `admin/share/tag` / `admin/share/report` / `admin/share/comment` — Playwright 未登录访问会跳 `/login`，需要登录 token 才能审查。

**下次审查需准备**：
- 登录 admin 用户（`admin / 123456`，CLAUDE.md §0.1）
- 通过 Playwright 设置 localStorage `Blade-Auth` 后 navigate

---

## 5. 横切问题（影响所有页面）

### 5.1 路由布局配置

| 视图 | purePage | hideInMenu | LandingHeader | 正确性 |
|---|---|---|---|---|
| share/index | ✅ | ❌ | ❌ | 仅做 redirect，OK |
| share/home | ✅ | ✅ | ✅ | 🟢 |
| share/detail | ❌ | ✅ | ❌ | 🔴 应 purePage |
| share/category | ❌ | ✅ | ❌ | 🔴 应 purePage |
| share/search | ❌ | ✅ | ❌ | 🔴 应 purePage |
| share/publish | ❌ | ✅ | ❌ | 🔴 应 purePage + LandingHeader |
| share/my | ❌ | ✅ | ❌ | 🔴 应 purePage + LandingHeader |

**统一修复**：所有 share 视图加 `purePage: true` + `<LandingHeader />` 顶部。

### 5.2 错误兜底

- 所有 share 视图**未处理**：
  - 后端 404（资源不存在）
  - 后端 401（未登录）
  - 后端 500（服务器错）
  - 网络断开

→ 显示空 loading / 弹窗，体验差。

**修复**：每个 view 监听 store.error / API 错误码，显示 Empty / Error 占位 + 重试按钮。

### 5.3 侧边栏菜单残留

`/admin/share/list` 路由下，前端 sidebarMenu 显示的是 admin 后台菜单（含 Fight4Beauty 字样）。

**修复**：
- `views/decoration/index.tsx` 等 routeMeta 去掉 "Fight4Beauty"
- 后台 admin 一级菜单需新增"资源分享"独立菜单（不在 sidebarMenu，因为 sidebarMenu 显示 share 父级就行）

### 5.4 文档 vs 实际

PRD §3.2.1 / 5.2 列了"独立菜单 + 5 个二级子菜单"，但当前侧边栏**没有"资源分享"独立菜单项**（sidebarMenu 通过 router/auto.ts 自动从 views 目录生成）。

**修复**：share 子路由（如 admin/share/list）应该出现在 sidebarMenu 的"资源分享"分组下。当前缺少分组定义或 order 配置。

---

## 6. 交互合理性

| 交互 | 是否合理 | 说明 |
|---|---|---|
| Home 搜索 → 列表过滤 | 🟡 | 缺分类筛选 + 排序切换 |
| Publish 3 步骤 | 🟢 | Steps 清晰，但布局错 |
| Detail 404 处理 | 🔴 | 永远 loading |
| Category 切换 | 🔴 | 数据缺失时永远 loading |
| Search 空关键词 | 🟡 | 应禁用空关键词搜索 |
| My 401 处理 | 🔴 | 直接弹 modal 不友好 |

---

## 7. 视觉风格

| 检查项 | 状态 |
|---|---|
| 暗色模式一等公民 | ⚠️ 默认 light，未提供切换（hero 可读） |
| CSS 变量 (`--ice-color-*`) | ✅ 已用 |
| 毛玻璃 backdrop-filter | ✅ hero + search 输入框 |
| 移动端适配 | ⚠️ 未测试（截图是 desktop 1280px+） |
| 统一 `--ice-radius-*` 圆角 | ✅ |
| Hover / 动效 | ✅ 卡片浮起、按钮变色 |
| 图标一致性 | 🟡 平台徽章用 emoji + 颜色（合理） |

---

## 8. 后台管理视图（未审，待登录态）

预期问题（基于代码评审）：
- ⚠️ 列表筛选 / 分页 / 操作按钮是否齐全
- ⚠️ "评论管理"调 `/admin/share/comment/recent` 接口是否实现
- ⚠️ 批量操作（批量下架 / 删除）是否实现
- ⚠️ 状态切换（启用 / 禁用分类 / 标签）是否完整

---

## 9. 风险评估

| 风险 | 等级 | 影响 |
|---|---|---|
| share/detail / category 永远 loading | 🔴 高 | 用户看到空白页，怀疑功能未实现 |
| publish / search / my 走 MainLayout sidebar | 🔴 高 | C 端页错配为后台风格，用户困惑 |
| my 直接弹登录 modal | 🟡 中 | 用户首次访问被拦截，体验差 |
| 后台菜单无"资源分享"独立分组 | 🟡 中 | admin 后台管理员找不到管理入口 |
| 分类 / 标签 seed 未跑 | 🟢 低 | 后端无数据，前端显示"暂无" |

---

## 10. 修复优先级（建议）

| 优先级 | 任务 | 工作量 |
|---|---|---|
| **P0** | 5 个 share 子视图加 `purePage: true` + `<LandingHeader />` | 5 个 Edit |
| **P0** | share/detail + share/category 加"资源不存在"兜底 | 2 个 view |
| **P1** | share/my 加"未登录请登录"占位（不直接弹 modal） | 1 个 view |
| **P1** | 后台菜单新增"资源分享"独立分组 + 5 子项 | sidebarMenu |
| **P2** | share/home 加回分类筛选 chip + 排序切换 + 发布 FAB | 1 个 view |
| **P2** | 后台 5 视图实地审查（需登录） | 5 次 Playwright |
| **P3** | 移动端适配测试 | 视口切换 |
| **P3** | decoration 等视图 routeMeta 清 "Fight4Beauty" | sed |

---

## 11. 后续行动

| # | 动作 | 负责 | 状态 |
|---|---|---|---|
| 1 | 用户评审本文档，确认修复优先级 | Icestone | 待办 |
| 2 | 按 P0 → P2 顺序修复 | Bob（SM）+ Amelia（Dev） | 待启动 |
| 3 | 修复后再次 Playwright 截图回归 | Master | 待启动 |
| 4 | 更新 PRD 文档（如有变更） | Paige | 待启动 |

---

## 12. 附录：截图清单

| 文件 | 路径 | 内容 |
|---|---|---|
| audit-1-home.png | `Z:\frontAndBehind\audit-1-home.png` | share/home 完整页 |
| audit-2-search.png | 同上 | share/search |
| audit-3-publish.png | 同上 | share/publish |
| audit-4-category.png | 同上 | share/category |
| audit-5-detail-empty.png | 同上 | share/detail（无效 ID） |
| audit-6-my.png | 同上 | share/my（未登录） |

---

**文档结束。** 等评审。