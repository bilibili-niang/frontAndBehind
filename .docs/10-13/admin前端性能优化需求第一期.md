# admin 前端性能优化需求（第一期）

> 日期：2026-10-13
> 状态：已评审待执行
> 来源：全项目优化审计（2026-10-13），范围 `frontApps/apps/admin`

## 1. 背景与目标

审计结论：后端与数据库层健康（索引覆盖完善、路由懒加载正确），优化空间集中在**管理前端首屏体积**与**两处工程卫生问题**。本期目标：

1. 首屏 JS 体积显著下降（decoraton 装修库移出主链路）
2. 消除万行级表格渲染卡顿
3. 测试/演示页面不进生产产物
4. 分享列表接口的预取优化（作品页详情预取，独立小项顺手做）

不在本期范围：car3d 去留（等用户拍板）、@pkg 库模式预编译（中长期）、CF 边缘缓存（等权限）。

## 2. 需求明细

### 需求 ①：管理端分享列表 pageSize 1000 → 50

- **现状**：`src/views/admin/share/list/index.tsx:761` `pageSizeOptions: [1000]`，每页渲染上千行 AntTable（每行带操作列组件），DOM 数万级，翻页卡顿
- **改法**：`pageSizeOptions: [20, 50, 100]`，默认 pageSize 50（与全站其他列表一致）
- **验收**：列表翻页流畅；后端分页参数正常透传（size=50）

### 需求 ②：test/demo 视图排除出路由与产物

- **现状**：`src/router/auto.ts` 的 `import.meta.glob` 收 `../views/**`，未排除 `test/`、`demo/`；`/test` 及子路由生产可访问；test 页（`pureInterface: true`）还是 MainLayout 里 RenderHeader 的唯一实际渲染场景
- **改法**：viewModules/metaModules 两个 glob 追加 `'!../views/test/**'`、`'!../views/demo/**'`
- **验收**：`/test` 路由 404；构建产物无 test 相关 chunk；常规页面不受影响

### 需求 ③：@pkg/decoration 移出首屏主链路

- **现状**（审计+复核确认）：
  - `main.ts:6` 同步 `import { registerDecorationActions } from '@pkg/decoration'`——`@pkg/decoration` 的 `lib.ts` 是聚合出口，拖出整个装修库（222 文件、vant 全量、renderHeader→device-toolbar→decorationPage 全链），只为一个 3 行的 action 注册函数
  - `MainLayout/index.tsx:10` 同步 `import { renderHeader as RenderHeader } from '@pkg/decoration'`——MainLayout 包裹全部页面（含 C 端），装修头部组件进首屏；而它实际只在 `pureInterface` 为 true 时渲染，当前生产路由里只有 test 页满足（需求②排除后为零场景）
  - decoration 视图页（views/decoration/*）各自 import `@pkg/decoration`，但这些视图本身是路由懒加载的，不影响首屏
- **改法**（2026-10-13 代码审查后修订：原「深路径导入」方案失效——`register → open-page → pagesSelector → ../../../lib` 仍会传递拉起整个装修库，深路径无收益）：
  1. `main.ts` **删除** `registerDecorationActions` 的 import 与调用（行动作注册表 `@pkg/core` 的 `commonActions` 只有装修编辑器消费）
  2. 注册调用下沉到装修视图页：`views/decoration/{list,new,navigation}/index.tsx` setup 顶部调用 `registerDecorationActions()`（这三页本就懒加载整库，注册先于编辑器子组件渲染，时序安全；`@pkg/core` 注册表有 key 去重，多页重复调用无副作用）
  3. `MainLayout` 的 RenderHeader 改 `defineAsyncComponent(() => import('@pkg/decoration').then(m => m.renderHeader))`——装修库整包变按需 chunk；MainLayout 现有 pureInterface 渲染门槛（生产路由中仅 test 页满足，需求②排除后为零场景）保证常规用户永不加载
- **验收**：构建产物中 decoration 相关代码不在首屏入口 chunk；C 端/管理端常规页面渲染、行为无回归

### 需求 ④（试验性）：重库 manualChunks 分包重试

- **现状**：`vite.config.ts` manualChunks 仅拆 vue 全家桶；注释记载拆 antd/vendor 曾导致生产 TDZ 崩溃（`Cannot access 'Ch' before initialization`）而搁置。需求③把 decoration 移出主链路后，**当初造成循环依赖 TDZ 的最大嫌疑（decoration↔主包互拉）已消除**，具备重试条件
- **改法**：manualChunks 增加按 node_modules 包名拆分（antd fork、@pkg/ui 单独 chunk），**必须全页面冒烟验证**，出现 TDZ 立即回退本条（保留①②③）
- **验收**：`pnpm adminFront:build` 成功；主包（index chunk）体积较优化前下降 ≥30%；首屏页面（首页/列表/详情/作品页/登录）浏览器实测无 TDZ/白屏

## 3. 顺手项（与需求②联动的既有方案落地）

作品页资源版本详情**预取**（`.docs/10-13/作品页网盘资源详情接口慢的归因与优化方案.md` 方案 1）：版本列表加载时并行预取默认选中版详情 + `pointerdown` 预取其他版本。独立提交，风险低。

## 4. 总体验收

- `pnpm adminFront:build` 通过，对比优化前后入口 chunk 体积（记录进本文档附录）
- 浏览器自测：C 端首页/搜索/作品页/详情页、管理端登录/分享列表/装修入口（仅验证不崩溃，装修完整功能走 test 页已排除，装修功能回归依赖 decoration 视图页懒加载路径）
- 全程不引入行为回归：列表分页、路由跳转、登录态、消息盒子

## 5. 执行顺序

① → ② → ③ → ④（试验性，可独立回退）→ 顺手项（预取）。每步一提交，自测通过再进下一步。
