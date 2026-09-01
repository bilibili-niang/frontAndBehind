## 目标
将 `/share/home` 从“累计加载后滚动”的列表模式改为标准按页替换渲染，控制 DOM 规模；同时移除该页面确认的高绘制成本样式。保留搜索、平台筛选、页码按钮和详情跳转，不改后端接口或数据表。

## 实施方案

1. **把首页改为标准分页，而非累计列表**
   - 修改 `frontApps/apps/admin/src/views/share/home/index.tsx`。
   - 移除当前依赖累计数组的 `scrollToPage()`、`store.list.slice(...)` 缓存判断，以及 `store.appendList()` 调用。
   - 新增统一的 `loadPage(page)`：以当前关键词与平台筛选调用 `store.fetchList({ current: page, size: 30, ... })`。请求成功后才同步页码。
   - 上一页和下一页都请求目标页；搜索和平台筛选固定重置为第 1 页。
   - 维持 `store.list.map(...)`，但它将只包含当前 30 条记录，从根源控制 DOM 数量。
   - 移除目前无效的 `sourceType` 参数传递：公开接口后端已固定查询 crawl 数据，而前端 `ListParams` 也未声明该字段。
   - 处理加载态：加载期间翻页按钮禁用，失败时保留当前已展示页面和页码；不新增临时调试输出。
   - 切页后将页面滚动容器回到顶部，不再依赖累计卡片索引定位。

2. **降低首页背景的持续绘制成本**
   - 修改 `frontApps/apps/admin/src/views/share/home/index.scss`。
   - 删除 `.share-home` 的内联 SVG `feTurbulence` 背景、`background-blend-mode: soft-light` 与 `background-attachment: fixed`。
   - 删除搜索框容器上重复的纹理和 blend，保留项目 CSS 变量驱动的纯色背景、边框和现有布局。
   - 移除全量卡片入场动画及对应 `nth-child` 延迟规则；页面不再在每次按页渲染时同时为 30 张卡片创建动画。
   - 保留 hero 的静态渐变和布局，避免无关视觉重做。

3. **简化单卡片 hover 合成与阴影**
   - 修改 `frontApps/apps/admin/src/components/share-card/index.scss`。
   - 将卡片 hover 改为轻量的向上位移，不再 `scale(1.02)`，并移除阴影属性的 transition 和 hover 多层大阴影。
   - 保留边框颜色反馈和伪元素装饰，确保交互感仍然存在。
   - 删除当前实际无封面图片时无效的图片缩放 hover 规则，减少不必要样式。

4. **仅对分享页关闭落地页头部的 blur**
   - 修改 `frontApps/apps/admin/src/components/landing/LandingHeader.tsx` 与 `frontApps/apps/admin/src/components/landing/LandingHeader.scss`。
   - 通过当前路由给 `LandingHeader` 在 `/share/home` 增加专用修饰类；只在此页面禁用 `backdrop-filter` 和 `-webkit-backdrop-filter`，不影响落地页。
   - 保留固定定位、导航与认证区，避免创建新头部组件和重复业务逻辑。

5. **同步更新需求文档并检查差异**
   - 更新 `.docs/08-29/admin分享首页元素审查卡顿优化AI开发需求.md`，将最终采用的“按页替换 + 样式降级”方案记录为实施决策。
   - 审查 Git diff，确保不覆盖现有未提交的分享页、store、`package.json`、lockfile 改动；本次不处理已发现但无关的分类页 `ref` 导入问题和后台筛选契约问题。

## 验收标准
- 首页连续翻页后，`store.list` 始终只保留当前页记录，页面卡片节点数量不随浏览页数累积。
- 搜索、平台筛选、上一页、下一页、卡片详情跳转仍可用。
- 分享首页不再使用 fixed turbulence 纹理、混合模式和全量卡片入场动画。
- 仅分享首页的 `LandingHeader` 不再启用 backdrop blur，其他使用该头部的页面维持原视觉。
- 不改后端、不新增依赖、不执行构建或 TypeScript 检查（遵循仓库默认约定）；完成后做静态差异检查。