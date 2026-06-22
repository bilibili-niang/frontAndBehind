# antv 移除可行性分析

> 日期：2026-06-22
> 作者：（调研者,待补充）
> 状态：调研 / 可行性评估
> 关联需求：移除 antv 相关引用、组件和包

## 1. 背景

业务方提出需求：**移除所有 antv 相关引用、组件和包**。antv 是一套蚂蚁数据可视化解决方案,本项目当前依赖了 `@antv/l7`、`@antv/l7-draw`、`@antv/l7-maps`、`@antv/g6` 四个子包。

**本调研的目标**：
1. 摸清 antv 在项目中的实际使用范围（包、源码、调用方）
2. 评估「完全移除」的可行性与风险
3. 给出分阶段实施方案
4. 提出替代方案对比

> 说明：本文档为**调研结论**,不是实施文档,所有结论基于当前代码静态分析,未实际运行验证。

## 2. 现状调研

### 2.1 直接依赖的 antv 包

| 包名 | 当前版本 | 声明位置 |
|------|---------|----------|
| `@antv/l7` | ^2.22.0 | `frontApps/package.json:19`、`frontApps/apps/admin/package.json:22` |
| `@antv/l7-draw` | ^3.1.4 | `frontApps/package.json:20`、`frontApps/apps/admin/package.json:23` |
| `@antv/l7-maps` | ^2.22.0 | `frontApps/package.json:21`、`frontApps/apps/admin/package.json:24` |
| `@antv/g6` | ^5.0.50 | `frontApps/packages/core/package.json:10` |

> 备注：`@antv/l7` 在 pnpm-lock.yaml 中实际安装版本为 `2.23.0`,`@antv/l7-draw` 实际为 `3.1.5`。

**后端 (`backend/`) 和小程序 (`mini-app/`) 均无 antv 引用**,影响范围仅限 `frontApps` Monorepo。

### 2.2 源码直接引用清单

| 文件 | 行 | 引用内容 | 作用 |
|------|------|---------|------|
| `frontApps/packages/core/src/components/g6/index.tsx` | 2 | `import { Graph } from '@antv/g6'` | 封装 G6 关系图 |
| `frontApps/packages/core/src/hooks/useMapCenter/index.tsx` | 7-9 | `from '@antv/l7' / '@antv/l7-draw' / '@antv/l7-maps'` | 地图中心点选择 |
| `frontApps/packages/core/src/hooks/useCustomMarkers/index.tsx` | 7-9 | 同上 | 自定义 POI 绘制 |
| `frontApps/packages/core/src/hooks/useMapView.tsx` | 16 | `https://mapapi.qq.com/...` | **非 antv,腾讯地图 webview** |
| `frontApps/packages/core/src/components/new-address-selector/index.tsx` | 51,74 | `TMap.Map / TMap.LatLng` | **非 antv,腾讯地图原生 API** |
| `frontApps/packages/core/src/components/new-address-selector/pin-view.tsx` | 38,105 | `TMap.Map / TMap.LatLng` | 同上,腾讯原生 |
| `frontApps/packages/styles/src/cursor/index.scss` | — | 注释含 "Finger" 等 antv 风 CSS | **非代码引用,仅 base64 图片** |

### 2.3 业务调用方清单

| Hook / 组件 | lib.ts 是否导出 | 实际业务调用方 | 调用方路径 |
|------------|----------------|---------------|-----------|
| `useG6Graph` (g6 组件) | ❌ 未导出 | ❌ **无任何调用** | — |
| `useCustomMarkers` | ❌ 未导出 | ❌ **无任何调用** | — |
| `useCustomMarkerAnchor` | ❌ 未导出 | ❌ **无任何调用** | — |
| `useMapCenter` | ✅ 导出 (lib.ts:57) | ✅ 1 处 | `frontApps/packages/decoration/src/canvas-components/page/custom-page/mapCenter/index.tsx:1` |

### 2.4 关键发现

**🟢 G6 关系图封装 (`useG6Graph`) 是死代码**
- `frontApps/packages/core/src/components/g6/index.tsx` 自身定义了 `useG6Graph`,但 `lib.ts` 中**未导出**
- 全项目 grep 无任何 import / 调用方
- `@antv/g6` 是 `packages/core/package.json` 的直接依赖(对所有引用 `@pkg/core` 的 app 都会传递生效)
- **结论：可零风险移除**

**🟢 `useCustomMarkers` 与 `useCustomMarkerAnchor` 是死代码**
- `useCustomMarkerAnchor` 是 `useCustomMarkers/index.tsx` 文件内部 **named export**(line 592),**两者在同一个文件**
- 两个 hook 在 `lib.ts` **均未导出**(已 grep 确认)
- `frontApps/packages/decoration` 包内**无任何调用方**
- 该 hook 实现了「自定义 POI 绘制」(图片 + 锚点 + 缩放级别 + 层级 + 点击动作)功能
- **结论：可零风险移除**(但需与业务方确认确实没有规划中的调用方)

**🟡 `useMapCenter` 有 1 个真实调用方**
- 唯一调用方: `frontApps/packages/decoration/src/canvas-components/page/custom-page/mapCenter/index.tsx` (装饰组件 `W_MapCenter`)
- 调用形态: 点击"未设置地图中心点"时弹出模态框,在腾讯地图上点选位置,返回 `{lat, lng}`
- **结论：需要业务方确认该功能是否还在使用,再决定是否移除**

### 2.5 配置与构建相关引用

| 位置 | 引用内容 | 处置建议 |
|------|---------|----------|
| `frontApps/apps/admin/vite.config.ts:92-97` | `manualChunks` 将 `@antv/l7`、`@antv/l7-maps`、`@antv/l7-draw` 合并到 `data-viz` chunk | 移除依赖后需同步删除这三行,**保留 echarts 行**(data-viz chunk 仍由 echarts 组成),避免生成空 chunk |
| `frontApps/pnpm-lock.yaml` | `@antv/*` 系列包的实际安装记录(40+ 条) | 移除依赖后 `pnpm install --no-frozen-lockfile` 重新生成 |

### 2.6 类似但**不属于** antv 的能力（不要误伤）

以下功能**不依赖 antv**,移除 antv 后仍然可用：

1. **腾讯地图原生 API** (`TMap.Map`、`TMap.LatLng`)：`frontApps/packages/core/src/components/new-address-selector/`、`pin-view.tsx` 使用
   - 由 `loadTMap()` 注入 `window.TMap` 全局对象
   - 业务功能: 地址选择器(经纬度+地址+周边 POI)
   - ⚠️ 该组件的"地理逆解析"和"搜索周边"功能已被注释掉（依赖的 tmap API 已移除）,但地图渲染本身可用
2. **腾讯地图 webview 弹窗** (`useMapView`)：用 iframe 打开 `https://mapapi.qq.com/web/mapComponents/...`,无 antv 依赖
3. **数据可视化图表** (`echarts`)：项目主图表库,与 antv 无关
4. **CSS 字符串** (`cursor/index.scss`)：base64 编码图片注释,不含 antv 运行时依赖

## 3. 可行性结论

### 3.1 总体判断

**「完全移除 antv」的需求在技术层面是可行的**,但需要分阶段处理:

| 阶段 | 范围 | 风险 | 工作量 |
|------|------|------|--------|
| **A. 死代码清理(零风险)** | `useG6Graph`、`useCustomMarkers`、`useCustomMarkerAnchor`、对应包依赖 | 🟢 无 | 0.2 人天 |
| **B. 真实业务迁移(需业务方确认)** | `useMapCenter` + `W_MapCenter` 装饰组件 | 🟡 中 | 1-2 人天(取决于替代方案) |
| **C. 配置与构建清理** | vite.config.ts manualChunks、pnpm-lock 重新生成 | 🟢 低 | 0.5 人天 |

### 3.2 风险评估

| 风险 | 等级 | 触发条件 | 缓解措施 |
|------|------|----------|----------|
| `useCustomMarkers` 被规划中的页面调用 | P2 | grep 未发现,但需业务方二次确认 | 保留 git 历史,如有需求可回滚 |
| `W_MapCenter` 装饰组件被线上页面引用 | P1 | 编辑器中已被注册 | 检查已有自定义页面的 schema,确认无引用 |
| 删除 `useMapCenter` 后自定义页面"设置地图中心点"功能失效 | P1 | 历史页面已配置 `W_MapCenter` 组件 | (1) 业务方确认功能已废弃,可直接删除;(2) 或保留组件但内部替换为非 antv 实现 |
| `manualChunks` 中 antv 删除后 `data-viz` chunk 体积骤减、命名失真 | P2 | 仅 chunk 重命名影响 | 同步调整 chunk 名,或保留空判定(无影响) |
| 替换实现工作量超出预期 | P2 | `useMapCenter` 替代需要重新设计交互 | 评估后业务方决定是否延期 |

### 3.3 替代方案对比

针对 `useMapCenter`(地图中心点选择),可选替代:

| 方案 | 实现思路 | 优点 | 缺点 | 推荐度 |
|------|---------|------|------|-------|
| ① 保留 antv 重新封装(本调研不推荐) | 不移除 antv,只做按需加载 | 无业务影响 | 体积问题未解决 | ⭐ |
| ② 移除 `W_MapCenter` 装饰组件 | 编辑器中下架该组件,历史页面 schema 字段保留但不再可编辑 | 工作量最小 | 历史页面的"中心点"无法更新 | ⭐⭐⭐ |
| ③ 用纯 `TMap` 替换 antv/l7 重写 `useMapCenter` | 不再 import antv,改用 `TMap.Map + TMap.DOMOverlay + 原生事件` 实现点选 | 完全移除 antv,保留功能 | 重写 `useMapCenter` 实现成本约 2-3 人天(TMap 无 antv Scene/DrawPoint 概念,需用 DOMOverlay 模拟) | ⭐⭐⭐⭐ |
| ④ 改用纯文本坐标输入 | 装饰组件只保留"输入经纬度"输入框 | 彻底无地图依赖 | 体验降级,业务方可能不接受 | ⭐⭐ |

> 推荐方案 **②+③** 组合：先下架装饰组件编辑器(方案②),如历史页面需要保留能力再走方案③用纯 TMap 替换。

### 3.4 性能影响分析（体积 vs 打包速度 vs install 速度）

> ⚠️ **重要修正**:本文档早期版本只关注"产物体积"收益,但**用户原始诉求是"打包速度提升"**。以下从三个维度分别评估 antv 移除的收益:

| 优化项 | 产物体积 (dist) | **打包速度 (build 耗时)** | install 速度 | 首屏加载 |
|--------|---------------|------------------------|-------------|---------|
| 阶段 A:移除 `@antv/g6`(死代码) | 🟢 不进 bundle,无变化 | ❌ 几乎无影响(< 2%,dead code 本就不参与打包) | ✅ 减少 15+ 传递依赖的下载 | ❌ 无影响 |
| 阶段 C:移除 `@antv/l7*`(真使用) | 🟢 `data-viz` chunk 减少 400-800 KB | 🟡 **微弱**(rollup 解析/压缩耗时减少,预估 build 耗时降 3-8%) | ✅ 减少 30-50 直接子包 + 100+ 传递依赖 | ✅ 若不涉及地图,首屏 -400KB+ |
| 阶段 C:移除 `useMapCenter` 调用 | — | ❌ 几乎无影响(运行时不调用) | ❌ 无影响(包仍安装) | ✅ 首屏 -400KB+ |

**关键结论**:

1. **"去掉多余包"主要带来 `pnpm install` 速度提升**(CI 流水线 install 阶段可减 10-30s),**对 build 打包速度影响有限**(< 8%)
2. **本项目 vite.config.ts 微观调优对 build 耗时本就 < 2%**(参考 `adminFront 打包速度优化方案` §9.1.2),antv 移除属于"产物体积优化"而非"打包速度优化"
3. **真正能显著提升"打包速度"的手段**:修复 monorepo 依赖图、评估 swc 替代 esbuild、按需加载 tinymce(参考 `adminFront 打包速度优化方案` §10)
4. **业务收益排序**:**install 速度 > 首屏加载 > 产物体积 > 打包速度**

> 本文档保留 antv 移除建议,**因为产物体积/install 速度/首屏加载均有收益**,但**不要预期"打包速度会有质变"**。

## 4. 建议实施步骤（分阶段）

### 阶段 A：死代码清理（推荐先做,零风险）

| 步骤 | 文件 | 操作 |
|------|------|------|
| A.1 | `frontApps/packages/core/src/components/g6/index.tsx` | 删除整个文件 |
| A.2 | `frontApps/packages/core/src/components/g6/` | 删除整个目录 |
| A.3 | `frontApps/packages/core/src/hooks/useCustomMarkers/index.tsx` | 删除整个文件 |
| A.4 | `frontApps/packages/core/src/hooks/useCustomMarkers/` | 删除整个目录(含 `style.scss`) |
| A.5 | `frontApps/packages/core/package.json:10` | 移除 `"@antv/g6": "^5.0.50"` |
| A.6 | — | ⚠️ 重跑 `pnpm install --no-frozen-lockfile` 同步 lockfile(**前置条件**:先解决私有 npm 代理 403 问题,参考 `adminFront 打包速度优化方案` §9.1.5) |

**阶段 A 预期收益**:
- `@antv/g6` 及其 15+ 传递依赖从 `node_modules` / `lockfile` 中消失
  - 常见传递依赖:`@antv/g6-core`、`@antv/g-lite`、`@antv/g-pai`、`@antv/algorithm`、`@antv/hierarchy`、`@antv/layout`、`@antv/util`、`@antv/event-emitter`、`@antv/dom-util`、`@antv/graphlib`、`@antv/component`、`@antv/scale`、`@antv/adjust`、`@antv/coord`、`@antv/color-util`、`@antv/path-util` 等
- `packages/core` 体积下降
- 行为零变化(已确认无调用方)
- **性能影响**:`@antv/g6` 死代码本就不进 bundle,因此对 **build 打包速度影响 < 2%**;但对 `pnpm install` 速度有提升(可减少 15+ 传递依赖的下载与解压)

### 阶段 B：评估 `useMapCenter` 业务影响

| 步骤 | 内容 | 产出 |
|------|------|------|
| B.1 | grep 所有 `W_MapCenter` / `mapCenter` 引用 | 确认线上页面调用方数量 |
| B.2 | 与业务方确认「设置地图中心点」功能是否仍在用 | 决策方案②或方案③ |
| B.3 | 如选方案②,移除 `useMapCenter` + `W_MapCenter` 装饰组件 | 编辑器中下架 |
| B.4 | 如选方案③,基于 `TMap` 重写 `useMapCenter` | 保留功能,移除 antv |

### 阶段 C：清理 antv/l7 系列（阶段 B 完成后）

| 步骤 | 文件 | 操作 |
|------|------|------|
| C.1 | `frontApps/packages/core/src/hooks/useMapCenter/index.tsx` | 移除或重写(取决于 B 决策) |
| C.2 | `frontApps/packages/core/src/hooks/useMapCenter/` | 删除整个目录(若阶段 B 选②) |
| C.3 | `frontApps/packages/core/lib.ts:57` | 移除 `export { useMapCenter }` 行 |
| C.4 | `frontApps/apps/admin/vite.config.ts:92-97` | 移除 `manualChunks` 中 antv 三行(**保留 echarts 行**:`data-viz` chunk 仍由 `echarts` 组成,只去掉 antv 部分) |
| C.5 | `frontApps/package.json:19-21` | 移除 `@antv/l7`、`@antv/l7-draw`、`@antv/l7-maps` |
| C.6 | `frontApps/apps/admin/package.json:22-24` | 同上 |
| C.7 | — | 重跑 `pnpm install --no-frozen-lockfile` |

**阶段 C 预期收益**:
- `@antv/l7`、`@antv/l7-draw`、`@antv/l7-maps` 及其 20+ 传递依赖移除
  - 直接子包:`@antv/l7-component`、`@antv/l7-core`、`@antv/l7-layers`、`@antv/l7-map`、`@antv/l7-renderer`、`@antv/l7-scene`、`@antv/l7-source`、`@antv/l7-utils`(共 10+ 个)
  - 传递依赖:`@turf/*` 系列、`@babel/runtime`、`d3-*`、`supercluster`、`eventemitter3` 等上百个
- `data-viz` chunk 不再包含 antv(仅剩 `echarts`)
- 总体积预计减少 400-800 KB(根据 .docs/06-18 评估)
- **性能影响**:
  - **打包速度**:rollup 解析/压缩 `data-viz` chunk 的耗时减少,预估 build 耗时降低 3-8%(参考 `adminFront 打包速度优化方案` §9.1.2,本项目 vite.config 微观调优对 build 耗时影响本就 < 2%,antv 移除属于"产物体积优化",对"打包速度"影响有限)
  - **pnpm install 速度**:可减少 30-50 个直接子包 + 100+ 传递依赖的下载与解压,CI 流水线 install 阶段预计提速 10-30s
  - **首屏加载**:首屏若不涉及地图功能,antv 仍可能通过 `useMapCenter` 触发懒加载;移除后首屏体积减小

**⚠️ 阶段 C 实施前置条件**:
- **必须先完成阶段 B 决策**(下架 or TMap 重写 `useMapCenter`),否则 `useMapCenter/index.tsx` 内部的 `Scene` / `Marker` / `anchorType` 引用编译报"未找到"
- 阶段 C 与阶段 B 的顺序不能颠倒

## 5. 验证清单

### 阶段 A 完成后
- [ ] `pnpm install` 成功,lockfile 同步
- [ ] `pnpm --filter @pkg/admin adminFront:typecheck` 通过
- [ ] `pnpm --filter @pkg/admin adminFront:dev` 启动正常
- [ ] 浏览器打开 admin 后台,核心功能(列表、表单、图表)无异常
- [ ] `node_modules/@antv/g6` 不再存在

### 阶段 C 完成后
- [ ] `node_modules/@antv/l7*` 不再存在
- [ ] `pnpm --filter @pkg/admin adminFront:build` 打包成功
- [ ] 装饰编辑器中"地图中心点"组件行为符合阶段 B 决策
- [ ] 历史已发布页面(如有 W_MapCenter 引用)行为正常
- [ ] `dist` 中不再包含 antv 代码

## 6. 不可行 / 不推荐的做法

| 做法 | 问题 |
|------|------|
| ❌ 一次性删除所有 antv 代码与配置 | 未做业务影响评估,可能影响线上页面 |
| ❌ 保留 `@antv/g6` 因为"以后可能用到" | 与本次需求冲突,且无调用方 |
| ❌ 用 `manualChunks` exclude 跳过 antv 但保留依赖 | 体积未减少,无实质意义 |
| ❌ 仅修改 `vite.config.ts` 不动 `package.json` | `node_modules` 仍会安装,体积未下降 |

## 7. 待业务方确认事项

> 这些问题**必须在执行前**与业务方对齐,否则方案可能落地后被回滚。
>
> 业务方可自行执行以下命令自查,再与研发同步结论:

```bash
# 1. W_MapCenter 装饰组件在编辑器/运行时是否被引用
grep -rn "W_MapCenter" frontApps/packages/decoration
grep -rn "mapCenter" frontApps/apps/admin/src

# 2. useMapCenter 是否在 lib.ts 之外的其它地方被引用
grep -rn "useMapCenter" frontApps --include="*.ts" --include="*.tsx" --include="*.vue"

# 3. useCustomMarkers / useCustomMarkerAnchor 是否被引用
grep -rn "useCustomMarkers\|useCustomMarkerAnchor" frontApps --include="*.ts" --include="*.tsx" --include="*.vue"

# 4. useG6Graph 是否被引用
grep -rn "useG6Graph" frontApps --include="*.ts" --include="*.tsx" --include="*.vue"

# 5. 后端 / 小程序是否真有 antv 引用(验证 §2.1 声明)
grep -rn "@antv/l7\|@antv/g6" backend mini-app --include="*.ts" --include="*.tsx" --include="*.vue" --include="*.json"
```

1. **「设置地图中心点」装饰组件 (`W_MapCenter`) 是否还有线上页面使用?**
   - 是 → 走方案③(用 TMap 重写)
   - 否 → 走方案②(直接下架)
2. **`useCustomMarkers`(自定义 POI 绘制)是否有规划中的页面要使用?**
   - 有 → 保留并重写
   - 无 → 走阶段 A 直接删除
3. **`useG6Graph`(关系图)是否有规划中的页面要使用?**
   - 有 → 保留并重写
   - 无 → 走阶段 A 直接删除
4. **是否需要保留腾讯地图原生 API 相关功能?**
   - 是 → 不影响本次移除(它们不依赖 antv)
   - 否 → 另立需求,本次仅处理 antv

## 8. 关键文件路径速查

| 类型 | 路径 |
|------|------|
| 死代码-g6 | `frontApps/packages/core/src/components/g6/index.tsx` |
| 死代码-customMarkers | `frontApps/packages/core/src/hooks/useCustomMarkers/index.tsx` |
| 真实使用-mapCenter | `frontApps/packages/core/src/hooks/useMapCenter/index.tsx` |
| mapCenter 调用方 | `frontApps/packages/decoration/src/canvas-components/page/custom-page/mapCenter/index.tsx` |
| 包管理-core | `frontApps/packages/core/package.json` |
| 包管理-admin | `frontApps/apps/admin/package.json` |
| 包管理-root | `frontApps/package.json` |
| 构建配置 | `frontApps/apps/admin/vite.config.ts` |
| 锁文件 | `frontApps/pnpm-lock.yaml` |
| 导出清单 | `frontApps/packages/core/lib.ts:57` (useMapCenter 唯一导出) |

## 9. 参考资料

- 项目内参考:
  - [装饰组件移除与打包优化需求 (2026-06-18)](file:///Z:/notebook/apiTemp/.docs/06-18/装饰组件移除与打包优化需求.md) - antv chunk 体积评估
  - [adminFront 打包速度优化方案 (2026-06-22)](file:///Z:/notebook/apiTemp/.docs/06-22/adminFront打包速度优化方案.md) - manualChunks 当前策略
  - [CLAUDE.md 项目规范](file:///Z:/notebook/apiTemp/CLAUDE.md) - 提交信息格式、文档规范
- 外部:
  - [@antv/l7 官方文档](https://l7.antv.antgroup.com/) - 地理空间数据可视化
  - [@antv/g6 官方文档](https://g6.antv.antgroup.com/) - 图可视化引擎
