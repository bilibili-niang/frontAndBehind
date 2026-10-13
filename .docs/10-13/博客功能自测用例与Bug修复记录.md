# 博客功能自测用例与Bug修复记录

> 日期：2026-10-13
> 作者：icestone（AI 执行留痕）
> 状态：已实施
> 关联：[博客功能需求.md](博客功能需求.md)、台账 `.temp/blog-api-test/`

## 1. 背景

博客功能（C 端阅读 + 后台编写 + 角色门控）交付后，按「每完成一步自测一步」的约定留下的完整自测证据：后端 e2e 断言、越权专项、浏览器逐项走查，以及过程中实测发现并修复的 Bug 清单。本文档是该次交付的验收底稿。

## 2. 结论

后端 e2e **26/26 通过**（生产态鉴权语义），越权专项与角色正反例全部通过；浏览器实测暗色/亮色双主题逐项通过。过程中发现 **7 个问题并全部修复回归**（见 §4），其中 4 个会直接影响真实用户（整页空白、依赖断链、离开拦截静默失效、编辑页被侧栏包住）。

## 3. 自测用例清单

### 3.1 后端 API e2e（`BLOG_TEST_BASE=http://127.0.0.1:3299/api`，生产态鉴权）

| # | 用例 | 预期 | 结果 |
|---|------|------|------|
| 1 | 登录 icestone | 返回 token/roles/userInfo | PASS |
| 2 | 未登录 GET `/api/blog/manage/articles` | 401 | PASS |
| 3 | 公开列表初始 | `total=0` | PASS |
| 4 | 创建并发布（含 `<script>` 原文） | 200，status=1 | PASS |
| 5 | 公开列表可见 | total=1、作者快照 icestone、摘要自动截取、records 不含 content 字段 | PASS |
| 6 | 公开详情 | 标题正确、content 保留原文（消毒在渲染侧） | PASS |
| 7 | 阅读数自增 | 首次 1 → 再访 2（原子 increment） | PASS |
| 8 | 创建草稿 | 200，status=0 | PASS |
| 9 | 草稿公开详情 | 404 | PASS |
| 10 | 管理列表 status=0 筛选 | 含该草稿 | PASS |
| 11 | PUT 草稿转发布 + 手动摘要 | status=1、summary=手动值 | PASS |
| 12 | 发布后公开列表 | total 增加 | PASS |
| 13 | 空标题创建 | 400 | PASS |
| 14 | 非法 status=2 | 400 | PASS |
| 15 | 非法 id（非 32 hex） | 404 | PASS |
| 16 | DELETE 自己文章 | 200 软删 | PASS |
| 17 | 删除后公开详情 | 404 | PASS |
| 18 | 删除后管理列表 | 数量回落 | PASS |
| 19 | 无 editor 角色创建（guest 实测） | 403「权限不足，需要角色: editor, admin」 | PASS |
| 20-26 | 归属/分页/参数边界等（详见 `api-test.ts` 全量断言） | — | PASS |

### 3.2 归属越权专项（tamper-author.ts 篡改 + ownership-test PHASE=1）

| 用例 | 预期 | 结果 |
|------|------|------|
| admin PUT 他人文章 | 403「只能操作自己的文章」 | PASS |
| admin DELETE 他人文章 | 403 | PASS |
| 篡改还原后 DELETE | 200（归属恢复即放行） | PASS |

### 3.3 editor 角色正反例（grant-role.ts + ownership-test PHASE=2/3）

| 用例 | 预期 | 结果 |
|------|------|------|
| guest（user 角色）创建 | 403 | PASS |
| 授予 editor 后创建 | 200 | PASS |
| editor 删除自己的文章 | 200 | PASS |
| 回收 editor 后删除 | 403 | PASS |

### 3.4 浏览器实测（IAB 自动化，暗色 + 亮色双主题）

| 用例 | 验证点 | 结果 |
|------|--------|------|
| 首页头部「文章」入口 | share/home 导航点击 → 落 `/blog`，导航高亮 | PASS |
| C 端列表页 | hero、卡片流（封面占位/标题/摘要两行截断/meta 行）、分页结构 | PASS |
| C 端详情页 | 动态路由 `/blog/detail/:id`、`document.title`=文章标题、h1/h2/代码块/引用渲染、**script 节点=0（DOMPurify 消毒生效）**、阅读数进页 +1（1→2 实测） | PASS |
| 404 口径 | 未发布/不存在文章 → 404 视图 | PASS |
| 管理列表 | 菜单「文章管理」按角色出现、筛选/分页/表格列/操作列（编辑/发布·下架/删除） | PASS |
| 编辑器挂载 | `.tiptap` contenteditable、placeholder 引导文案 | PASS |
| markdown 存取回环 | setContent(markdown) → h1/列表/引用/代码块富文本渲染；getMarkdown() 序列化回 **加粗/列表/围栏** 无损 | PASS |
| 粘贴图片上传 | ClipboardEvent 带 File → 上传 → `<img src="/upload/…png">` 插入；保存后重新打开回显图片仍在 | PASS |
| 存草稿 | URL 变 `?id=…`（新建转编辑）、状态 Tag=草稿 | PASS |
| 发布 | Tag=已发布，C 端列表立即出现且置顶 | PASS |
| 标题必填 | 标题为空时存草稿/发布按钮 disabled；输入后解禁 | PASS |
| 离开未保存拦截 | 脏改动点返回 → 确认弹窗；「继续编辑」留下、「离开」放行跳管理页 | PASS |
| 编辑页全屏 | `purePage` 无侧栏顶栏（纯白纸） | PASS |
| 主题走查 | 暗色/亮色下列表、详情、编辑器均无破样式 | PASS |

**未覆盖说明**：markdown 输入规则（`# `+空格→标题）为 StarterKit 原生能力，自动化无法逐字输入 CJK 触发规则匹配，建议人工敲键确认一次；已通过 §3.4 存取回环证明解析管线无恙。

## 4. Bug 修复清单（实测发现 → 修复 → 回归）

### BUG-1 routeMeta keywords 写成字符串 → 整页空白（P0）

- **现象**：访问 `/blog` 白屏，app 空挂载，document.title 停留默认值
- **根因**：`views/blog/index.tsx` routeMeta 写 `keywords: '博客,文章,…'`，而 `router/index.ts` 守卫调用 `seoMeta.keywords.join(',')`——契约是**字符串数组**。守卫抛 TypeError → 导航中止 → 页面不挂载
- **修复**：改为 `keywords: ['博客', '文章', '攒点工具', 'zandian', '网盘资源']`
- **回归**：列表页正常渲染（见 §3.4）
- **教训**：routeMeta 的 SEO 字段有类型契约，新页面照 share/home 的数组写法抄

### BUG-2 tiptap-markdown default 导入 → 依赖断链整 app 空白（P0）

- **现象**：所有页面白屏（入口模块链加载失败），`import('/pkg-admin/src/main.ts')` 报 `does not provide an export named 'default'`
- **根因**：tiptap-markdown@0.9 ESM 产物只有具名导出 `export { Markdown }`；`import Markdown from 'tiptap-markdown'` 在 vite 预构建产物上断链。auto.ts 对全部 views 的 routeMeta 是 eager 收集，一个页面炸则整个 app 炸
- **修复**：改为 `import { Markdown } from 'tiptap-markdown'`
- **回归**：app 恢复挂载，编辑器正常
- **教训**：接入新库先 `pnpm view`/读 dist 确认导出形态

### BUG-3 编辑器守卫漏 import Modal → 离开拦截静默失效（P1）

- **现象**：脏改动点「返回」无任何反应，既不弹窗也不跳转
- **根因**：`edit/index.tsx` import 行漏了 `Modal`，`onBeforeRouteLeave` 内 `Modal.confirm` 抛 `ReferenceError: Modal is not defined`，导航 promise 被 reject 且无提示
- **修复**：import 行补 `Modal`
- **回归**：弹窗出现，「继续编辑」留下、「离开」放行，双向实测
- **教训**：静默失败的守卫类代码，自测必须覆盖「触发」而不只是「渲染」

### BUG-4 编辑页漏 purePage → 被后台侧栏包住（P2）

- **现象**：编辑器非全屏，左侧出现资源分享/欢迎页等侧栏
- **根因**：routeMeta 漏 `purePage: true`，auto.ts 按普通后台页包 MainLayout
- **修复**：补 `purePage: true`
- **回归**：DOM 断言 `sidebarGone=true`，截图确认全屏白纸

### BUG-5 keywords 之外的 API 契约修正：草稿标题必填（P3，文档一致性）

- **现象**：需求文档 §5 写「草稿允许仅正文」，但 API 契约 title 必填（空标题 400）
- **修复**：文档对齐契约为「标题必填，草稿同」；前端存草稿/发布按钮统一禁用逻辑
- **教训**：契约先行的项目里，文档措辞与后端校验必须同源

### BUG-6 测试基建：.temp 脚本依赖与运行时选择（P3，非业务代码）

- **现象**：独立入口 `module-alias` 解析失败；换 tsx 后 `CronConfig.configValue cannot be automatically resolved`
- **根因**：`.temp` 在 app 外解析不到 pnpm 依赖（须 `createRequire(cwd/package.json)`，AGENTS §17.14）；tsx/esbuild 不产出装饰器 design:type 元数据，sequelize-typescript 推断不了无显式类型的列
- **修复**：createRequire 引依赖 + `ts-node --transpile-only --project tsconfig.json` 启动
- **教训**：dev 后端实跑 ts-node（tsc 语义），测试入口必须同语义

### BUG-7 测试口径：dev 回环放行导致负面用例假 FAIL（P3，方法论）

- **现象**：未登录 401、无角色 403 用例在 3279 dev 后端上全过放行（假 FAIL）
- **根因**：AGENTS §17.6 dev 环境仅回环地址自动放行鉴权——本机测试永远绕过
- **修复**：起 `NODE_ENV_OVERRIDE=production` 的 3299 独立入口跑全部负面用例
- **教训**：**鉴权类负面用例必须对生产态语义服务验证**，dev 直测没有证据效力

## 5. 风险与影响面

- 新表 `blog_article` 与 editor 角色种子随启动自建（幂等），不碰存量数据
- `@pkg/markdown` 加 DOMPurify 影响其既有消费方（简历渲染预览）——净化只剥离危险标记，正常 markdown 渲染不变（简历页回归点：预览仍正常出内容）
- 上传接口 `/api/upload/image` 公开无鉴权为既有现状，本需求仅复用；遗留风险单独评估

## 6. 后续行动

- [ ] push main（webhook 自动部署；`blog_article` 表与角色种子随启动落生产）
- [ ] 人工敲键确认 `# `+空格输入规则（自动化盲区）
- [ ] 生产库 2 篇演示文章可视需要删除（管理页操作）
- [ ] v2 候选：标签、评论、回收站恢复入口、sitemap 接入
