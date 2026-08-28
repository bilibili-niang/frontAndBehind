# admin 分享首页元素审查卡顿优化 AI 开发需求

> 日期：2026-08-29  
> 状态：草案  
> 适用范围：`frontApps/apps/admin` 前端分享首页 `/share/home`

---

## 1. 需求概述

### 1.1 功能名称
admin 分享首页元素审查卡顿优化

### 1.2 功能描述
对 `admin` 前端 `/share/home` 页面进行性能优化，降低浏览器“元素审查”打开时的卡顿感，改善页面滚动、展开 DOM 树、切换样式状态时的响应速度，并尽量保持现有视觉与交互语义不变。

### 1.3 功能范围
- **包含**：
  - 优化分享首页卡片列表的 DOM 规模与渲染方式
  - 降低页面级重绘/重排成本
  - 收敛卡片 hover / 入场动画 / 阴影等高成本视觉效果
  - 视情况将分享页头部替换为更轻量的专用结构
  - 保持搜索、平台筛选、翻页、卡片跳转等现有业务逻辑不变
- **不包含**：
  - 后端接口协议变更
  - 分享资源数据结构变更
  - 分享详情页与后台管理页改造
  - 列表虚拟滚动以外的内容编辑功能
- **边界条件**：
  - 只针对分享首页 `/share/home`
  - 以“浏览器元素审查卡顿明显降低”为目标，不要求视觉完全重做

### 1.4 目标用户
- C 端用户：访问网盘资源分享首页的最终用户
- 开发/调试人员：需要在该页面使用浏览器元素审查和 DOM 排查的人

---

## 2. 目的与价值

### 2.1 解决的问题
本次浏览器检查访问 `http://localhost:3300/pkg-admin/#/share/home` 时，页面实际显示“暂无资源”，因此尚未完成大数据量场景下的运行时性能实测。以下内容分为“代码已确认的风险点”和“需要通过性能面板验证的候选点”，不能将候选点直接当作唯一根因。

当前分享首页存在以下性能负担：
- 卡片列表直接按数组全量渲染；点击下一页后，`appendList()` 会把新记录追加到同一个数组，历史页记录仍继续参与渲染。`frontApps/apps/admin/src/views/share/home/index.tsx:166-179`、`frontApps/apps/admin/src/store/share.ts:52-69`
- 页面使用固定背景纹理和 `background-attachment: fixed`，并给每个已渲染卡片挂载入场动画。它们是需要通过性能面板验证的重绘候选点，不应单独视为已证实的唯一根因。`frontApps/apps/admin/src/views/share/home/index.scss:13-18`、`frontApps/apps/admin/src/views/share/home/index.scss:121-145`
- 分享首页自身复用了 `LandingHeader`，该头部使用 `backdrop-filter`；但分享首页标记为 `purePage`，不会再叠加 `MainLayout` 的普通顶部栏。`frontApps/apps/admin/src/views/share/home/index.tsx:141`、`frontApps/apps/admin/src/views/share/home/index.tsx:23-29`、`frontApps/apps/admin/src/components/landing/LandingHeader.scss:4-15`
- 卡片 hover 使用 `transform + 多层阴影`，可能增加列表滚动和鼠标移动时的合成成本。`frontApps/apps/admin/src/components/share-card/index.scss:1-43`

### 2.2 业务价值
- 提升分享首页在资源较多场景下的浏览体验
- 降低调试阶段元素审查和样式定位的卡顿感
- 保持首页“可用、轻快、可扫读”的使用体验

### 2.3 技术价值
- 减少无效 DOM 堆积，控制页面节点规模
- 降低重绘与合成层压力
- 为后续分享列表扩容、分页增强和可视化优化留出空间

---

## 3. 必要性评估

### 3.1 业务优先级
| 维度 | 评估 | 说明 |
|------|------|------|
| 用户量影响 | 中 | 分享首页是公开入口，访问频率可观 |
| 体验影响 | 高 | 页面越用越重，调试和浏览都会变慢 |
| 竞品对标 | 中 | 常见资源列表页通常会做虚拟化或轻量化处理 |

### 3.2 用户需求紧迫性
- 用户反馈频率：中
- 替代方案：有，但只能靠刷新或减少数据量缓解
- 用户等待时长：页面浏览越久越明显，尤其是追加翻页后

### 3.3 技术可行性
- 技术成熟度：成熟
- 依赖项：Vue 3、现有 `@pkg/ui`、现有分享 store 与卡片组件
- 风险等级：中

### 3.4 结论
值得开发。该问题属于典型前端渲染与样式性能问题，改动集中在前端页面层，风险可控，收益明显。

---

## 4. 开发难度评估

### 4.1 技术复杂度
| 模块 | 复杂度 | 说明 |
|------|--------|------|
| 前端 | 中 | 需要同时处理 DOM 规模、样式重绘和头部复用问题 |
| 后端 | 低 | 暂不需要改动 |
| 数据库 | 低 | 暂不需要改动 |
| 第三方集成 | 低 | 不涉及 |

### 4.2 工作量估算
| 阶段 | 预估工时 | 说明 |
|------|----------|------|
| 需求分析 | 1 小时 | 梳理性能热点与改造边界 |
| 技术设计 | 1 小时 | 确认虚拟化/轻量样式/头部替换方案 |
| 前端开发 | 3-5 小时 | 视是否引入虚拟列表而定 |
| 测试 | 1-2 小时 | 页面滚动、搜索、元素审查、翻页验证 |
| 总计 | 6-9 小时 | 以“不改业务逻辑”为前提 |

### 4.3 潜在风险
| 风险点 | 影响 | 概率 | 应对方案 |
|--------|------|------|----------|
| 当前本地数据为空，无法直接复现大列表卡顿 | 高 | 高 | 使用可控测试数据或接口响应模拟后再做性能基线 |
| 未区分 DevTools 自身开销与页面运行时开销 | 中 | 中 | 分别记录正常页面、打开 Elements、展开节点三种场景 |
| 虚拟列表引入后影响现有翻页滚动体验 | 中 | 中 | 先保留分页语义，再按可视区渲染 |
| 视觉效果降级导致页面观感变弱 | 中 | 中 | 只削减高成本效果，保留核心品牌风格 |
| 头部替换后与其他页面风格不一致 | 低 | 中 | 仅在分享首页使用专用轻量头部 |

---

## 5. 功能需求扩展

### 5.1 核心功能
1. 通过运行时指标确认卡顿是否与追加页数、DOM 节点数或长任务数量相关。
2. 若确认列表规模是主要因素，将分享首页列表改为只保留当前页渲染，或评估后引入虚拟列表，避免历史页面数据持续堆积到 DOM 中。
3. 去除或显著降低页面级高成本样式：优先处理 `background-attachment: fixed`，再根据性能对比决定是否简化纹理和首屏入场动画。
4. 收敛卡片 hover、阴影、缩放等交互效果，避免大量节点同时触发合成开销。
5. 只有在前述优化后仍存在明显卡顿时，才将 `LandingHeader` 替换为分享首页专用轻量头部。

### 5.2 扩展功能
| 功能点 | 优先级 | 依赖 | 说明 |
|--------|--------|------|------|
| 虚拟列表 | P0 | 前端列表结构 | 优先考虑，收益最高 |
| 轻量头部 | P1 | 页面级布局拆分 | 仅分享首页使用 |
| 动画节流 | P1 | 样式调整 | 首屏只保留少量入场效果 |
| 阴影与 blur 降级 | P1 | 视觉回退策略 | 保留品牌色，降低计算成本 |

### 5.3 子需求分解
- 子需求 A：确认列表是否需要保留历史页 DOM；如不需要，则改为按页替换渲染。
- 子需求 B：重写首页样式，移除固定背景与重动画。
- 子需求 C：抽离分享页头部，避免复用落地页重型头部。
- 子需求 D：执行页面验收，确认元素审查打开速度明显改善。

---

## 6. 实现步骤

### 6.1 开发顺序
1. **阶段一：基础准备**
   - 步骤 1：记录初始加载、翻页后的卡片数、DOM 节点数和性能面板长任务
   - 步骤 2：确认卡顿是否随 `appendList()` 追加页数增长，并确定采用“当前页渲染”还是虚拟列表

2. **阶段二：核心功能**
   - 步骤 3：按验证结果调整列表渲染策略，减少 DOM 常驻数量
   - 步骤 4：移除 `background-attachment: fixed`，对纹理和入场动画做前后性能对比

3. **阶段三：扩展功能**
   - 步骤 5：简化卡片 hover、阴影和封面占位纹理
   - 步骤 6：若仍卡顿，再拆出分享页专用轻量头部

4. **阶段四：测试验收**
   - 步骤 7：在浏览器中打开 `/share/home`，反复进入元素审查验证响应速度
   - 步骤 8：确认搜索、平台筛选、分页、详情跳转行为未回退

### 6.2 关键节点
| 节点 | 完成标志 | 依赖 |
|------|----------|------|
| 节点 1 | 列表不再持续堆积 DOM | 前端渲染改造完成 |
| 节点 2 | 页面滚动与审查明显变快 | 样式降级完成 |
| 节点 3 | 分享页维持原有业务功能 | 前端回归通过 |

---

## 7. 文件修改清单

### 7.1 新增文件
| 文件路径 | 用途 | 说明 |
|----------|------|------|
| `frontApps/apps/admin/src/components/share-home-header/index.tsx` | 分享页轻量头部（可选） | 仅在 `LandingHeader` 过重时新增 |
| `frontApps/apps/admin/src/components/share-home-header/index.scss` | 轻量头部样式（可选） | 仅在 `LandingHeader` 过重时新增 |
| `frontApps/apps/admin/src/components/share-list-virtual/index.tsx` | 虚拟列表封装（可选） | 如决定抽出列表虚拟化能力 |

### 7.2 修改文件
| 文件路径 | 修改位置 | 修改内容 | 说明 |
|----------|----------|----------|------|
| `frontApps/apps/admin/src/views/share/home/index.tsx` | `61-132`、`166-205` | 根据性能数据调整列表渲染与翻页策略 | 核心改造入口；不预设必须虚拟化 |
| `frontApps/apps/admin/src/views/share/home/index.scss` | `13-18`、`121-145` | 优先去除固定背景，再按对比结果调整动画 | 样式性能优化 |
| `frontApps/apps/admin/src/store/share.ts` | `52-69` | 如采用当前页渲染，调整 `appendList` 或新增按页查询状态 | 只有列表规模被证实为瓶颈时修改 |
| `frontApps/apps/admin/src/components/share-card/index.scss` | `1-43` | 降低 hover 阴影和 transform 成本 | 卡片轻量化 |
| `frontApps/apps/admin/src/components/landing/LandingHeader.scss` | `4-15` | 仅在性能验证仍指向固定 blur 层时调整 | 不直接修改公共头部作为第一步 |
| `frontApps/apps/admin/src/components/landing/LandingHeader.tsx` | `46-108` | 仅在确认需要专用头部时替换分享页引用 | 可选，不作为首批改动 |

### 7.3 删除文件
| 文件路径 | 原因 |
|----------|------|
| 无 | 当前方案不要求删除文件 |

---

## 8. 代码变更说明

### 8.1 前端变更

#### 8.1.1 页面组件
**文件**：`frontApps/apps/admin/src/views/share/home/index.tsx`

**变更目的**：降低页面主渲染树规模，减少卡片堆积带来的审查卡顿。

**实现逻辑**：
```tsx
// 变更前：直接渲染全部 store.list
<div class="share-home__grid">
  {store.list.map((item) => (
    <ShareCard key={item.id} item={item} onClick={handleCardClick} />
  ))}
</div>

// 变更后：
// 方案 A：按页只渲染当前页可见卡片
// 方案 B：引入虚拟列表，只渲染可视区附近卡片
```

**技术考量**：虚拟列表收益最高，但实现成本高于纯样式优化；如果当前资源规模不大，可以先做“按页替换渲染”，后续再升级虚拟化。

---

#### 8.1.2 页面样式
**文件**：`frontApps/apps/admin/src/views/share/home/index.scss`

**变更目的**：降低滚动与元素审查时的绘制压力。

**实现逻辑**：
```scss
// 变更前
background-attachment: fixed;
.share-home__grid > * {
  animation: share-home-rise 0.45s ease both;
}

// 变更后
// 去除 fixed 背景，保留静态背景层
// 入场动画缩减为少量节点或直接取消
```

**技术考量**：`background-attachment: fixed` 和全量动画会放大重绘成本，尤其在大量卡片同时存在时更明显。

---

#### 8.1.3 卡片样式
**文件**：`frontApps/apps/admin/src/components/share-card/index.scss`

**变更目的**：降低单卡片 hover 对合成层与阴影计算的开销。

**实现逻辑**：
```scss
// 变更前
transform: translateY(-6px) scale(1.02);
box-shadow: ...

// 变更后
// 保留轻量 hover，减少阴影层级和缩放幅度
```

**技术考量**：单卡片效果不是问题，问题在于卡片数量上来后会成倍放大成本。

---

#### 8.1.4 头部样式
**文件**：`frontApps/apps/admin/src/components/landing/LandingHeader.scss`

**变更目的**：避免 `backdrop-filter` 在分享列表页继续作为固定层叠加成本。

**实现逻辑**：
```scss
// 变更前
backdrop-filter: blur(12px);
-webkit-backdrop-filter: blur(12px);

// 变更后
// 分享页使用更轻量头部，或在该场景降级 blur 与 fixed 层效果
```

**技术考量**：该头部更适合落地页，不适合资源列表类页面长期固定存在。

---

### 8.2 后端变更

本需求不涉及后端接口、Controller、Service 或数据库变更。

### 8.3 数据库变更

本需求不涉及数据库变更。

---

## 9. 架构设计图

### 9.1 模块关系图
```mermaid
graph TD
    A[Share Home 页面] --> B[列表渲染策略]
    A --> C[页面样式层]
    A --> D[头部组件]
    B --> E[DOM 节点规模]
    C --> F[重绘/重排成本]
    D --> G[固定层合成成本]
```

### 9.2 数据流向图
```mermaid
sequenceDiagram
    participant U as 用户
    participant F as 前端 Share Home
    participant S as Share Store
    participant API as 分享列表接口

    U->>F: 打开 /share/home
    F->>S: fetchList()
    S->>API: GET /api/share/list
    API-->>S: records / total / current / size
    S-->>F: 轻量渲染所需数据
    F-->>U: 展示页面
```

### 9.3 状态流转图
```mermaid
stateDiagram-v2
    [*] --> 初始加载
    初始加载 --> 搜索中: 输入关键词 / 平台筛选
    搜索中 --> 列表展示: 请求成功
    列表展示 --> 翻页中: 下一页 / 上一页
    翻页中 --> 列表展示: 渲染完成
    列表展示 --> 轻量审查态: DOM 减量后
    轻量审查态 --> [*]
```

### 9.4 ER 图
```mermaid
erDiagram
    SHARE ||--o{ SHARE_CATEGORY : belongs_to
    SHARE ||--o{ SHARE_COMMENT : has
    SHARE ||--o{ SHARE_FAVORITE : has
```

---

## 10. Checklist

### 10.1 需求完整性
- [x] 功能范围明确
- [x] 边界条件定义
- [x] 目标用户清晰
- [x] 价值分析完整

### 10.2 可行性评估
- [x] 业务优先级评估
- [x] 技术可行性评估
- [x] 风险识别和应对

### 10.3 实现方案
- [x] 开发步骤清晰
- [x] 文件清单完整
- [x] 代码变更说明详细
- [x] 架构设计图完整

### 10.4 AI 可执行性
- [x] 文件路径精确
- [x] 代码行号明确
- [x] 变更逻辑清晰
- [x] 技术考量说明

---

## 附：当前结论

### 实施决策（2026-08-29）
- 已采用标准按页替换渲染，不引入虚拟列表依赖；首页每次翻页请求目标页并替换 `store.list`。
- 已移除首页 fixed turbulence 纹理、混合模式和全量卡片入场动画。
- 已将卡片 hover 降为轻量位移与边框反馈。
- 已仅在 `/share/home` 路由关闭 `LandingHeader` 的 backdrop blur，落地页保持原样。
- 未修改后端接口、数据库和无关页面。

本需求的优先修复方向是“先用运行时数据确认瓶颈，再减少 DOM 常驻和页面重绘成本”，其中建议按以下顺序实施：
1. 先记录翻页前后 `store.list.length`、页面 DOM 节点数和性能面板长任务，确认卡顿是否随追加页数增长；
2. 若卡顿随页数增长，优先将首页改为只渲染当前页，或引入经过评估的虚拟列表；
3. 移除 `background-attachment: fixed`，再按性能对比结果决定是否取消纹理和卡片入场动画；
4. 降级卡片 hover / 阴影；
5. 只有在上述措施后仍有明显问题时，才考虑为分享页单独做轻量头部。

补充结论：`MainLayout` 在 `purePage` 路径下只提供页面容器，分享首页的固定头部来自 `LandingHeader`，因此不能把“MainLayout 顶部栏与 LandingHeader 叠加”作为当前问题根因。
