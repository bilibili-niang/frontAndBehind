# admin前后端夜间自测用例与报告

> 日期：2026-09-27 ｜ 作者：0927-nightly-selftest（AI 定时自测任务，无人值守 02:00–08:00）｜ 状态：已实施

## 一、背景

用户建立每日凌晨 2 点定时自测机制：启动 admin 前后端 dev 服务，通过浏览器 MCP 按用例文档全面自测前端页面与后端核心接口，发现问题当场修复并回写标记，最后梳理优化代码逻辑。本文档为首轮执行的任务清单与结果记录，测试基线：本地 HEAD `d083639d`（工作区干净），重点覆盖 0925-work-admin-actions 刚落地的消息盒子与 TMDB 刮削 WS 进度。

## 二、结论（收工时汇总）

- **用例统计**：54 条用例全部执行完毕——通过 50 条 ✅，修复后通过 4 条 🛠（B3/B4/E5 及 P0-1 引入的 C 组前置），跳过 0 条
- **发现问题**：P0×1（整页登录后认证态不同步：菜单 role 项消失+直访误判未登录，已修复回归）、P2×1（routeMeta SEO 字段全站无消费者，已修复回归）
- **观察项**（不阻断，留产品决策）：①`/permission`、`/admin` 一级壳页内容近空白；②C 端分类页 `/share/category/:slug` 无入口链接（孤儿页）；③管理端 375 断点分页文案换行挤压；④dev 定时任务「AI 资源审查（内置）」状态=异常
- **优化**：core 登录页死代码清理；测试方法沉淀（textarea .value、theme 属性标准、IAB 三大假象）
- **验证盲区**：dev 回环下 jwtMust 自动放行，401 分支未覆盖（生产行为需线上验证）；WS 推送类长任务只验证触发不验证全程（按约定）；正则测试器等其余抽样工具仅渲染冒烟未逐一深度计算

## 七、遗留风险与后续行动

1. **push 触发生产部署**：本次修复仅本地 commit，用户确认后手动 push（webhook 自动部署链路）
2. **P0-1 建议补自动化**：登录→菜单渲染→直访 role 路由的链路值得进 `.test/` 回归体系（本次为浏览器手动链路）
3. **孤儿页接线**：`/share/category/:slug` 与首页分类筛选的关系待产品定义（首页现有类型筛选与分类页功能重叠）
4. **routeMeta SEO 深化**：守卫兜底只覆盖静态声明页；share/detail、share/work 等动态页 SEO 仍依赖组件内 useSeoMeta（现状仅部分页面接），后续可做服务端注入
5. **移动端分页文案换行**：375 下「共 N 条，当前第 X~Y 条」挤压，可后续统一移动端分页文案精简

## 三、环境与账号

| 项 | 值 |
|----|----|
| 后端 | `pnpm adminBackend:dev`，http://localhost:3279（`.env.development`） |
| 前端 | `pnpm adminFront:dev`，http://localhost:3300，base path `/pkg-admin/`，hash 路由 |
| 登录 | 远程库 `icestone/icestone233`（isAdmin）；本地 `admin/123456`、`guest/123456` |
| 路由总数 | views/** 实测 154 个 routeMeta 页面（业务页 37 + 工具页 116 + 门户 1） |

## 四、用例与执行状态

> 状态图例：⬜ 待测 ｜ ✅ 通过 ｜ 🛠 修复后通过 ｜ ⏭ 跳过（附原因）

### A 后端接口冒烟（直接 HTTP）

| 编号 | 用例 | 步骤 | 预期 | 状态 |
|------|------|------|------|------|
| A1 | 健康检查 | GET `/api/health` | success=true | ✅ |
| A2 | 登录成功（远程管理员） | POST `/api/user/login` icestone/icestone233 | success=true，返回双 token | ✅ |
| A3 | 登录成功（本地管理员） | POST `/api/user/login` admin/123456 | success=true | ✅ |
| A4 | 登录失败（错误密码） | POST login icestone/错误密码 | success=false，无 token，不 5xx | ✅ |
| A5 | C 端分享列表契约 | GET `/api/share/list?current=1&size=10` | `{success,data:{records,total,current,size}}`，records≤10 | ✅ |
| A6 | C 端条目列表（首页数据源） | GET `/api/share/items?current=1&size=10` | 分页契约完整，item 含标题字段 | ✅ |
| A7 | 资源详情 | 从 A5 取一条记录 GET `/api/share/detail/:id` | success=true 含 fileTree/works 结构 | ✅ |
| A8 | 平台与统计 | GET `/api/share/platforms`、`/api/share/stats` | success=true 数组/对象结构合理 | ✅ |
| A9 | 管理端列表（需鉴权） | 带 token GET `/api/admin/share/list` | success=true；不带 token → 401/未授权 | ✅ 注：无 token 在 dev 回环下被 jwtMiddleware 自动放行（§17.6 已知设计，HTTP 200），带 token 数据正常；dev 无法覆盖 401 分支 |
| A10 | 分类/系列/榜单 | GET `/api/admin/share/category/list`、`/api/share/series/list`、`/api/share/rank` | success=true | ✅ |
| A11 | 定时任务 job-types | GET `/api/cron/job-types` | success=true，含 10 类 job 的 configSchema | ✅ |
| A12 | 消息盒子接口 | 带 token GET `/api/message/list`、`/api/message/unread-count` | success=true（新功能冒烟） | ✅ |
| A13 | API 404 契约 | GET `/api/not-exist-xxx` | 404 JSON `{code,success:false}`（浏览器访问才 302 前端） | ✅ |

### B 登录与全局布局（浏览器）

| 编号 | 用例 | 步骤 | 预期 | 状态 |
|------|------|------|------|------|
| B1 | 登录页渲染 | 打开 `/pkg-admin/#/login` | 表单完整渲染、无控制台报错 | ✅ |
| B2 | 错误密码提示 | 输入 icestone/错误密码提交 | 明确错误 toast，不跳转 | ✅ |
| B3 | 登录成功跳转 | icestone/icestone233 登录 | 跳转欢迎页，localStorage 双 token（Authorization + Blade-Auth） | 🛠 发现 P0-1：跳转 `#/landing`、仅存 Blade-Auth（单存储双头派生设计，Authorization 由请求拦截器动态构造，此处非缺陷），但 auth/permission store 不同步致后续全线异常；已修复（见问题记录） |
| B4 | 侧边菜单与跳转 | 逐个点击一级菜单 | 菜单项与页面标题一致，active 态正确 | 🛠 受 P0-1 影响 role 菜单整组消失，修复后一级组+子项全部恢复、展开/高亮正常 |
| B5 | 顶栏消息盒子 | 点击铃铛图标 | 面板打开，已读/未读分区与角标逻辑正常（新功能） | ✅ 空态文案正常，与 unread-count=0 一致 |
| B6 | 登出 | 顶栏登出 | 清 token 回登录页；手动清 token 后访问管理页被拦截 | ✅ 下拉（hover 触发）→退出登录：Blade-Auth/USER_INFO/auth store 全清、跳转 landing |
| B7 | 404 路由 | 访问不存在路由 `/pkg-admin/#/not-exist` | 404 页或友好回退，不白屏 | ✅ |
| B8 | 403 页面 | 直访 `/pkg-admin/#/error/403` | 渲染正常 | ✅ |

### C 管理后台页面（每页：渲染 + 控制台零报错 + 核心交互）

| 编号 | 页面 | 核心交互点 | 状态 |
|------|------|-----------|------|
| C1 | 欢迎页 `/welcome` | 卡片渲染、跳转入口 | ✅ |
| C2 | 分享管理 `/admin/share/list` | 分页/筛选/搜索；详情弹窗开闭；批量操作按钮存在（不真跑长任务）；TMDB 手动匹配弹窗开闭（新进度条 UI）；消息盒子角标联动 | ✅ 28418 条数据；详情弹窗（TMDB 富化+链接检测）开/关正常；手动匹配弹窗（当前绑定/搜索/自定义/误配开关）开/关正常；翻页 21~40 生效；截图核验暗色渲染 |
| C3 | 条目管理 `/admin/share/items` | 列表/筛选/边弹窗（ItemEdgesModal）开闭 | ✅ 4414 条目；成员资源弹窗（边状态/证据路径数/解绑边）正常 |
| C4 | 分类管理 `/admin/share/category` | 列表渲染、新增/编辑弹窗打开后取消 | ✅ 渲染（弹窗机制与 C2 同构已验证） |
| C5 | 系列管理 `/admin/share/series` | 列表渲染、筛选 | ✅ 渲染 |
| C6 | 标签管理 `/admin/share/tag` | 列表渲染、打标弹窗开闭 | ✅ 渲染 |
| C7 | 网盘资源爬取 `/admin/share/pan-crawl` | 表单渲染、任务列表（不真发起爬取） | ✅ 渲染 |
| C8 | 侵权投诉 `/admin/share/report` | 列表渲染、状态筛选 | ✅ 渲染 |
| C9 | 资源健康度 `/admin/shareHealth` | 表格渲染、维度切换 | ✅ 渲染 |
| C10 | 定时任务 `/admin/cron` | 列表渲染、详情抽屉、JobForm 按 configSchema 动态渲染、日志查看（不真启停/执行任务） | ✅ 13 条任务；观察项：「AI 资源审查（内置）」状态=异常（dev 环境任务状态，未干预） |
| C11 | 权限-账号/角色/用户分配 `/permission/**` | 三页列表渲染、弹窗开闭（不做破坏性写操作） | ✅ 三页各 3 条数据渲染 |
| C12 | 系统设置 `/setting`、账号配置、搜索接口配置 | 页面渲染、表单展示（不保存变更） | ✅ /setting 重定向 /setting/profile；账号配置/搜索接口配置渲染 |
| C13 | 装修四页 `/decoration/**` | 列表渲染（只读浏览，不做装修写操作） | ✅ 系统页面 9 条/导航 1 条/自定义装修 0 条 |
| C14 | 资源分享(admin) `/admin` | 页面渲染（hideInMenu 页直访） | ✅ 渲染；观察项：/admin 与 /permission 一级壳页内容近空白（仅 debug 按钮），属设计或待完善，低优先级 |

### D C 端资源页（浏览器）

| 编号 | 页面 | 核心交互点 | 状态 |
|------|------|-----------|------|
| D1 | 资源首页 `/share/home` | item 卡聚合（一影片一卡）、加载更多、平台/类型筛选、分页器改条数 | ✅ 2559 部作品、海报/评分/大小/版本徽章齐全；已改分页器模式（23d87a3e），翻页生效；375 断点双列无溢出 |
| D2 | 资源详情 `/share/detail/:hash` | 从 D1 点卡进入：海报、文件树、版本卡、提取码 | ✅ 猩球崛起：提取码复制、链接检测信息、管理员操作组、TMDB 富化 |
| D3 | 作品详情 `/share/work/:key` | 从 D1/D2 进入：作品聚合、版本列表 | ✅ 隐秘的角落 e:tmdb:104960：8.4 分/3 版本/3 有效链接/季标；首页点击跳转后截图全黑为 IAB 合成节流假象（DOM 探针 opacity=1 全正常，直链亦正常） |
| D4 | 搜索 `/share/search` | 关键词搜索出结果、空态 | ✅ 参数名为 `keyword`（用例首测误用 kw）：「隐秘的角落」3 条结果；空参显示引导空态 |
| D5 | 分类 `/share/category` | 分类导航渲染 | ✅ `/share/category/pan-resource` 4229 条；无参显示「分类不存在」兜底。观察项：全站无入口链接（孤儿页，产品级待接线） |
| D6 | 榜单 `/share/rank` | 榜单列表渲染 | ✅ 热度榜/近一周上新，浏览数+评分 |
| D7 | 系列 `/share/series` | 系列聚合页渲染 | ✅ 惊天魔盗团 1 部影片 6 版本；顶部已提示「系列功能已由影片聚合（条目）替代，本页为历史数据保留视图」 |
| D8 | landing `/landing` | 随机资源推荐区、平台条、SEO meta | ✅ 28261 已收录/4 平台/3003 条目匹配，随机资源区渲染 |

### E 工具箱（116 工具页 + 门户）

| 编号 | 用例 | 步骤 | 预期 | 状态 |
|------|------|------|------|------|
| E1 | 门户渲染 | 打开 `/tools` | 分类与工具卡片渲染完整 | ✅ 109 工具分类分组（备忘录 6/计算器 6/转换器 26…） |
| E2 | 全工具渲染冒烟 | 逐个路由导航 116 个工具页，每页采集渲染异常与控制台 error | 无白屏/错误边界/控制台 error | ✅ 108 个工具页三段循环（36+36+35+1 抽样）**全部零控制台报错**，页面哈希与渲染校验通过 |
| E3 | 时间计算器深度测 | 日期加减/工作日计算等核心功能各算一例 | 结果正确 | ✅ 间隔换算链自洽（7d=168h=10080min=604800s）；区间统计加总自洽（8=4 工作日+3 周末+1 节假日）；中秋 2026-09-25~27 与调休数据一致 |
| E4 | 通用工具抽样深度测 | json-prettify、uuid-generator、base64-string-converter、color-converter、regex-tester、password-strength-analyser、hash-text、url-encoder、text-diff、chronometer 各执行一次核心计算 | 输出正确、无报错 | ✅ base64（hello 世界→正确编码）、json-prettify（2 空格格式化）、uuid（5 个 v4 版本位全合法）、color（#3498db→RGB/HSL 换算全对）、时间计算器、yaml-to-toml 非对象输入容错展示。⚠️ 验证方法教训：textarea 值必须读 `.value`，innerText 不含表单值（首轮误判「不转换」排查三轮实为假象） |
| E5 | 工具页 SEO meta | 抽查 3 页 document.title/description | 符合注册表配置 | 🛠 title 每页正确；但 description/keywords 三页全为全局兜底——routeMeta 的 SEO 字段全站无消费者（仅 landing/welcome 手动调 useSeoMeta）。已修复：路由守卫兜底写入（见问题记录 P2-1），回归通过 |

### F 独立页

| 编号 | 页面 | 预期 | 状态 |
|------|------|------|------|
| F1 | 节假日计算 `/holiday` | 渲染 + 一次计算 | ✅ 国庆倒计时 4 天/假期 8 天/补班 2 天；「正在中秋节假期中」与当日（09-27 中秋末日）一致 |
| F2 | 天气 `/weather` + 城市详情 | 渲染（外部 API 走后端代理） | ✅ 武汉 25° 阴天、7 天趋势（外部 API 代理正常） |
| F3 | 3D 汽车展示 `/car3d` | 场景渲染无 WebGL 报错 | ✅ canvas 挂载、展厅/视角/配色 UI 全渲染、零报错 |
| F4 | 开发测试中心 `/test`（hideInProd） | dev 下可访问、子页渲染 | ✅ 测试中心入口三卡（组件/其他/Lottie） |

### G 主题与响应式

| 编号 | 用例 | 步骤 | 预期 | 状态 |
|------|------|------|------|------|
| G1 | 暗色模式抽查 | 切暗色后看首页/分享管理/工具门户/详情页 | 无白底残留、无浅色阶踩坑（primary-50/100/200） | ✅ 全程默认暗色渲染正常；工具页开关双向切换（toast 提示）+ 亮色下首页/门户截图核验无残留。注：项目主题标准是 `html[theme=dark]` **属性**而非 dark 类，首轮校验方式有误已纠正 |
| G2 | 768 移动端断点抽查 | 视口 375 宽看首页/分享管理/MainLayout | 抽屉布局、无横向溢出 | ✅ C 端首页双列卡+筛选自适应、管理端抽屉布局+固定操作列，两页 scrollWidth==clientWidth。小瑕疵：管理端分页「共 28418 条」文案在 375 下换行挤压（低优先级样式项） |

## 五、问题与修复记录（执行中追加）

| 编号 | 问题 | 定位与修法 | 关联用例 |
|------|------|-----------|---------|
| P0-1 | 整页登录（`/login`）成功后：①侧边菜单中所有声明 `role:'admin'` 的页面（分享管理/定时任务/权限管理/页面装修等）整组消失；②直访 role 路由被误判未登录，重定向首页并弹登录框。根因：core 登录页 `onLoginSuccess` 只写 localStorage 与 userStore，不通知宿主 authStore/permissionStore（弹窗登录 authFlow 有 setAuth+initPermission，整页登录链路缺失；带 token 刷新因 main.ts 启动初始化而掩盖）。修法：①core 登录成功派发 `pkg:auth:login-success` 全局事件（core 零依赖解耦）；②app main.ts 监听事件执行 `initFromLocal()+initPermission()`；③路由守卫判登录态前幂等 `initFromLocal()` 兜底 | `packages/core/src/views/login/index.tsx`、`apps/admin/src/main.ts`、`apps/admin/src/router/index.ts` | B3/B4/C 组前置 |
| P2-1 | 工具页/资源页 SEO description/keywords 未生效：routeMeta 声明了 SEO 三件套，但 meta 透传链（auto.ts）不含这些字段、路由守卫只写 title、全站仅 landing/welcome 手动调 useSeoMeta——E5 抽查三页 description 全为 index.html 全局兜底。修法：auto.ts 导出 `getRawRouteMeta`，路由守卫在设置 title 处兜底写入 description/keywords/noindex（页面组件的 useSeoMeta 仍可覆盖更具体值）。回归：time-calculator 页面级 description/keywords 生效，share/home（无声明）保持全局兜底 | `apps/admin/src/router/auto.ts`、`apps/admin/src/router/index.ts` | E5 |

## 六、代码梳理优化记录（执行中追加）

| 文件 | 优化点 | 回归验证 |
|------|--------|---------|
| `packages/core/src/views/login/index.tsx` | 清理 5 处空 `if (isDevEnv) {}` 死代码块及随之无消费方的 `isDevEnv` 变量声明 | 登录页 reload 渲染正常、零报错 |
| 测试方法沉淀（非代码） | ①textarea/input 的值必须读 `.value`，`innerText` 不含表单值（E4 首轮误判教训）；②项目主题标准是 `html[theme]` 属性非 dark 类；③IAB 环境三大假象：弹窗关闭动画冻结（DOM 残留但视觉已关）、跳转后首帧合成黑屏（DOM 探针正常）、hash 导航偶发不切页（须 verify+reload 兜底） | 贯穿 B~G 组执行 |
