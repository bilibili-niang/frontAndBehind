# admin 权限体系现状梳理（重构前置调研）

> 日期：2026-11-18
> 作者：WorkBuddy（AI）
> 性质：只读探索，未修改任何代码。作为「用户分配角色 / 角色配置权限」重构的需求前置调研。
> 参照项目：`D:/webManagement/manage`（All in One 管理平台，Vue 2 + Element UI + pnpm monorepo）

---

## 一、最重要的发现（改变重构定位）

**本项目在 2026-09-09（commit `8f2d5e77`）已把细粒度权限体系整体删除，退化为「纯角色制」。**

- 删除内容：`permissions` / `role_permissions` / `menus` 三张表及模型、Menu 控制器、`seed-permission-data.ts`（329 行硬编码播种）、前端权限列表页 / 菜单管理页 / 分配权限弹窗 / `AuthButton` 组件 / `v-permission` 指令。
- 删除原因（commit message）：访问策略收敛为 `public / login / admin` 三级；杜绝「权限码缺失 → 全员 403」的部署事故。
- 三表旧数据备份在 `.temp/perm-audit/backup/`（permissions.json 674 条 / role_permissions.json 578 条 / menus.json 194 条）。

**因此用户抱怨的「角色配置权限」功能当前已不存在**——现状是：角色只剩「挂标签」，后端只认 `admin` 一个角色名做后台准入。重构不是「改交互」，而是**重建整条权限链路**，交互参照 All in One。

---

## 二、本项目权限现状（如何自动收集 / 控制）

### 2.1 数据模型（当前）

| 模型 | 表 | 关键点 | 位置 |
|---|---|---|---|
| User | `user` | `roleId`(INTEGER 默认 1，遗留失效) + `isAdmin`(BOOL) + `user_roles` 多对多并存 | `backend/.../schema/user/index.ts:4-97` |
| Role | `roles` | name(唯一)/displayName/status/isDefault/dataScope(1 全部/2 部门/3 本人，**无消费方**) | `backend/.../schema/role/index.ts:8-57` |
| UserRole | `user_roles` | userId+roleId 联合多对多，物理删除 | `backend/.../schema/userRole/index.ts:10-31` |

- 无 Permission / Menu 模型（schema 目录已确认）。
- Role.dataScope 是个**从未接线的字段**——定义了数据权限语义但无人消费。

### 2.2 权限「自动收集」：现状是三级门禁，无权限点收集

**结论：未发现任何权限点自动收集机制。** 现状控制方式：

| 层级 | 实现 | 位置 |
|---|---|---|
| public | 路由不挂中间件即公开 | `router/api-index.ts:34-74` 显式手动注册 |
| login | `jwtMust` 路由级强校验 token | `middleware/jwtMiddleware.ts:74-125` |
| admin | `roleMust('admin')` 解 JWT→查 `getUserRoleNames`→命中放行否则 403 | `middleware/permission/index.ts:21-67` |

- `@routeConfig`（koa-swagger-decorator）只生成 Swagger 文档，**不参与权限注册**。
- 历史 key 格式 `resource:action`（如 `user:create`），由脚本硬编码播种而非自动收集（且有 `seeting:list` 拼写错误）。

### 2.3 前端消费链路

- **路由 meta**：`routeMeta.role`（`admin/user/guest`）→ `router/auto.ts:100-102` 写入 meta → 守卫 `router/index.ts:167-203` 校验（未登录弹窗 → `initPermission()` → `hasRole` 否则 403）。
- **permission store**：`@pkg/core/src/stores/permission.ts:18-95`——登录后调 `/api/permission/current` 拿 `{ roles: string[] }`；`isAdmin = roles.includes('admin')` 时 `hasRole` 恒 true。
- **菜单过滤**：`components/sidebarMenu/index.tsx:24-40` 按 `routeMeta.role` + `hasRole`。
- **按钮级**：无指令无组件，散落硬判断 `permissionStore.isAdmin`（如 `views/share/detail/index.tsx:334,403`、`ShareResourceActions/index.tsx:351`）。
- **core 守卫空壳**：`@pkg/core/src/router/index.ts:86-146` 的 `checkRoutePermission` 恒返回 true，角色校验只在 admin 层做。

### 2.4 现状痛点（代码实证）

1. **用户分配角色 = Transfer 穿梭框**（`@pkg/core/src/views/permission/user-role/index.tsx:1-200`）：radio 单选左侧用户 → 右侧穿梭框全量勾选 → 保存全量 roleIds `POST /role/assign`；后端 `assignRolesToUser` **先删后插**（`PermissionService/index.ts:84-91`），无差异更新、无并发保护。
2. **角色配置权限 = 页面已被删除**，角色弹窗只剩 name/displayName/description/status/isDefault 五个字段（`role/modal.tsx:4-72`），无任何权限项。
3. **双轨残留**：`User.roleId`(INTEGER) / `isAdmin`(BOOL) / `user_roles`(UUID) 三者并存；`changeUserRole` 注释直言「不兼容，只写 user_roles」。
4. **两套分配角色接口并存**：`POST /role/assign`（多角色全量）与 `PUT /user/role/:id`（单角色），职责重叠。
5. **契约错位（真实 bug）**：前端用户表格期望 `user.roles: Role[]` 并做了降级兜底（`user-role/index.tsx:86-92`），但后端 `/api/user/list` 实际**不返回 roles**——「角色」列恒显示「-」。
6. 无搜索、无分组、无生效预览、无防误清空护栏。

---

## 三、参照项目（D:/webManagement/manage）权限逻辑与交互

技术栈：Vue 2 + Element UI + Webpack + pnpm monorepo。核心文件别名：
`[RoleView]` 角色列表页 / `[UFD]` 用户表单弹窗 / `[PA]` PermissionAssign 权限分配核心 / `[PD]` PermissionDialog 壳 / `[FPT]` funcPermissionTree 工具 / `[TNode]` 自研 TreeNode。

### 3.1 权限模型

- 权限点来自**后端权限树接口** `GET /base/permissions/tree`（非前端路由生成）。
- 用户-角色：数字 ID 数组 `role_ids`，随用户编辑表单**覆盖式**提交。
- 角色-功能权限：`{resource_type:1, resource_ids:[{id, scope}]}` 全量替换。
- 角色-数据权限：`scope=1 本级 / 2 含子树`，产出 `{resource_type:2/3/4/5, organizations:[{gb_id,scope}]}`。
- 双 tab：功能权限 / 数据权限（无独立接口权限 tab）。

### 3.2 用户分配角色交互

**形态 = 用户表单弹窗内的多选下拉（el-select multiple），不是穿梭框。**
- 入口是用户列表「编辑」，无独立分配按钮——分配角色是用户编辑的一部分，随表单一次保存。
- 角色字段 `type:"multipleSelect"` + 必填校验；候选项 `{label:name, value:id}`。
- 回显细节：已绑定但被过滤掉的角色，走 `resolveMissingRoles()` 并发补名；404 时回退裸 id 且**原样保留提交**（不让看不见的权限被悄悄删掉）；补名后强制重建表单刷新 tag。

### 3.3 角色配置权限交互（核心亮点）

- **入口**：角色列表操作列「权限分配」；`Promise.all` 并行拉「角色已授权 + 完整权限树」，**任一失败则不打开弹窗**（防带空回显）。
- **壳**：800px 弹窗，双 tab（功能权限树 / 数据权限树），标题带角色名。
- **受控树 + Set 派生**：只存「亲手点过」的 key；全勾/半选视觉由纯函数后序遍历派生（`[FPT]:41-76`），勾选级联子孙；**保存时上报「全勾 ∪ 半选父级」**——避免只勾子按钮导致父菜单失权（这是穿梭框/普通树最易翻车的点）。
- **数据权限树**：机构节点注入「本级」虚拟叶子节点承载 scope=1，机构节点本身 scope=2——把「本级/子树」语义变成可见可点的 UI。
- **安全护栏**：加载失败多级阻断提交（防「空勾选 → 全量替换 = 静默清空权限」）；dirty 分流——只提交有变动的 tab，无变动按停留 tab 幂等兜底；`submitLoading` 防重复提交；两步保存失败时文案区分「数据权限已保存生效」。
- **重开弹窗必重置**：清勾选、清 dirty、归位 tab、重建树，消除跨角色残留。
- **性能**：`Object.freeze` 跳过 Vue 观测、折叠分支不渲染、大树跳过动画、「最小覆盖」收集防网关 413。
- **已删角色补显**：404 回退裸 id 并保留绑定。

### 3.4 可借鉴 vs 不可照搬

**借鉴（配置端交互）**：入口分离（用户-角色在用户表单 / 角色-权限在角色列表弹窗）、双 tab 隔离语义、半选派生树、「全勾∪半选父级」保存、失败阻断、dirty 分流、重置策略、回显还原视觉态。

**不可照搬（运行态消费很弱）**：登录接口不返回权限；菜单权限码 `getMenuInfo()` 是**硬编码数组**；动态路由源是空数组；无按钮权限指令。它的强项在「配置端」，运行态恰好是本项目相对完整的部分，重构时应把两者优势合并。

---

## 四、重构方向建议（探索结论，待确认后立方案）

### 4.1 权限点如何「自动收集」（回答你的问题 2）

建议利用本项目已有基础做**单一真源 + 双端标注**：

1. **前端路由自动收集**：`router/auto.ts` 已用 `import.meta.glob` 自动收集 23 个视图域的 `routeMeta`——权限树可直接复用这套机制，从 `routeMeta`（path/title/order/role）自动生成「菜单权限」节点，无需手工维护。
2. **后端接口标注**：三级门禁（public/login/admin）已在 router 注册时显式声明——可在 `@routeConfig` 或路由注册处补一个权限域标签（module 名），启动时扫描路由表自动生成「接口权限」清单（这次是真自动收集，替代旧的硬编码播种）。
3. **权限树组装**：后端聚合「菜单树（来自 routeMeta 同步）+ 按钮权限点（常量/组件标注）+ 接口权限（路由扫描）」，按 `module → page → action` 三层分组下发。
4. **消费统一**：菜单显隐、路由守卫、按钮指令（恢复 v-permission）三处走同一 permission store，替换散落的 `isAdmin` 硬判断。

### 4.2 交互如何参照重构（回答你的问题 1）

- **用户分配角色**：去掉独立穿梭框页 → 改为用户列表行内「编辑」弹窗里的多选下拉（参照 [UFD]），或保留页面但把 Transfer 换成带搜索的勾选列表；保存从「先删后插」改为 diff 增量。
- **角色配置权限**：重建角色列表「权限分配」弹窗——双 tab（功能权限树 / 接口权限树）、半选级联、失败阻断、dirty 分流、「全勾∪半选父级」上报。
- **顺手修的既有 bug**：`/api/user/list` 返回 roles 修契约错位；双轨字段（roleId/isAdmin/user_roles）制定收敛计划；两套分配接口合一。

### 4.3 关键决策点（需要你拍板）

1. **权限模型粒度**：重建到哪一层？(a) 只做「菜单/页面级」权限（角色可勾选可见页面，按钮和接口仍随角色名判断）；(b) 菜单+按钮+接口三层完整 RBAC（回到删除前的复杂度，但配自动收集和好交互）。参照项目是「功能+数据」双轨，本项目暂无数据权限诉求（Role.dataScope 无人用）。
2. **用户分配角色形态**：跟参照项目走（表单内多选下拉）还是保留独立页（改为更好的交互）？
3. **旧数据利用**：`.temp/perm-audit/backup/` 里的 674 条旧 permissions 是否要导入种子？还是按新分组体系重新定义权限点？
4. **admin 超管语义**：保留「admin 角色名 = 超管放行一切」的短路逻辑（简单可靠），还是也纳入权限体系统一管理？

---

## 六、需求确认（2026-11-18 用户拍板）

用户原话要点：
1. **角色的权限要前后端自动收集**——杜绝手工维护权限清单。
2. **不止 admin 角色需要权限控制**，后续会有任意多角色；当前「只判 admin」远远不够。
3. **粒度四级：页面 → 展示区域 → 按钮 → 接口**，且接口必须独立鉴权（防绕过 UI 直调）。

即：**完整多角色 RBAC + 四级粒度 + 前后端权限点自动收集**，粒度比参照项目（功能+数据双轨）更细（新增「展示区域」层）。

## 七、设计方案（基于代码实证的挂载点）

### 7.1 权限码统一格式

`域:动作`（与历史格式一致，如 `user:create`），节点带 `type` 字段区分层级：

| type | 示例 code | 收集来源 | 消费点 |
|---|---|---|---|
| page | `user:list` | **前端 routeMeta 自动派生**（path `/user/list` → `user:list`，routeMeta.permission 可覆盖） | 路由守卫 + 菜单显隐 |
| section | `user:stats-panel` | 模板标注 `<Auth type="section">` / `v-auth`（**构建时 Vite 插件扫描收集**） | 区域显隐 |
| action | `user:create` | 模板标注 `<Auth>` / `v-auth="'user:create'"`（同一 Vite 插件收集） | 按钮显隐 |
| api | `user:create`（method+path 派生，routeConfig 可覆盖） | **后端启动时扫描路由表/装饰器元数据自动生成** | 后端中间件独立鉴权 |

**action 与 api 共码**：前端按钮 `v-auth="'user:create'"` 与后端 `permMust('user:create')` 用同一权限码——一个码同时管 UI 显隐与接口放行，配置端树节点可展示双向绑定关系。

### 7.2 自动收集链路（代码实证挂载点）

**前端**：
- 页面级：`apps/admin/src/router/auto.ts` 已用 `import.meta.glob` eager 收集全部 routeMeta（`routeMeta.ts` 定义）——在 RouteMeta 增加可选 `permission` 字段 + 默认 path 派生，零手工维护。
- 区域/按钮级：新建 Vite 构建插件扫描 `.tsx/.vue` 中 `v-auth` 指令与 `<Auth>` 组件的权限码字面量 → 产出 `permission-manifest.json`（页面+区域+按钮全集）。
- 消费端：`@pkg/core/src/router/index.ts:86` 的 `checkRoutePermission` 空壳接上真实校验；permission store 增加权限码 Set 与 `hasPermission()`；恢复 `v-auth` 指令与 `<Auth>` 组件；替换散落的 `isAdmin` 硬判断。

**后端**：
- 接口级：`@routeConfig({method, path, tags, summary})`（koa-swagger-decorator）已在注册时收集全部路由元数据——扩展 `permission` 字段 + 默认从 method+path 派生，启动时扫描生成接口权限清单。
- 鉴权：`middleware/permission/index.ts` 的 `roleMust(...roles)` 旁新增 `permMust(code)`：JWT → 角色集合 → **聚合所有角色的权限码并集** → 校验；超管短路放行。权限码集合加短 TTL 缓存，角色授权变更时失效。

**同步对账**：构建时前端产出 manifest → 管理端提供「同步权限点」入口（幂等 upsert 入库）；后端启动时自扫描接口权限 upsert。权限树 = 页面/区域/按钮（前端源）+ 接口（后端源）按 `域` 分组合并。CI 可加对账测试：前端引用了但树里不存在的码 → 报警。

### 7.3 数据模型重建

- `Permission`：id / code(唯一) / name / type(page|section|action|api) / module(域) / sortOrder / source(auto|manual) / status
- `RolePermission`：roleId × permissionId
- 角色权限码集合 = 其 RolePermission 并集；用户权限 = 所有角色（user_roles 多对多）权限并集
- 数据权限（Role.dataScope）本次不接线，保留字段不动

### 7.4 配置端交互（参照项目精华全保留）

- 角色列表「权限分配」弹窗：双 tab（功能权限树：页面/区域/按钮；接口权限树），半选派生、勾选级联、「全勾∪半选父级」上报、加载失败阻断、dirty 分流、重开重置。
- 用户分配角色：改为用户编辑表单内多选下拉（参照 [UFD]），保存从「先删后插」改 diff 增量。
- 顺手修既有 bug：`/api/user/list` 补 roles 返回；双轨字段收敛计划；两套分配接口合一。

### 7.5 仍待拍板（3 项）

1. **admin 超管语义**：建议保留「admin 短路放行一切」（简单可靠，权限体系崩溃时的兜底通道），不在树里管理。
2. **旧 674 条权限数据**：粒度体系已变（新增 section 层 + api 自动收集），建议不导入旧数据、按新体系重新生成；旧备份继续留在 `.temp/`。
3. **接口权限默认策略**：新收集到的接口权限默认「仅超管可用」还是「跟随现状放行」？建议现状接口默认映射保持 `roleMust` 不动、仅对需要细控的接口逐步换 `permMust`，避免一次性全量切换的回归风险。

---

## 五、探索范围说明

- 本报告基于代码静态探索 + git 历史，未连数据库、未启动服务验证运行态。
- 参照项目为 Vue 2 + Element UI，其交互模式已提炼为与 UI 库无关的设计要点（§3.4），落地时按本项目 @pkg/ui（Ant Design Vue 封装）转换。
- 后续动代码前按项目规范走 requirement-writing → requirement-review → implementation-guide 流程。
