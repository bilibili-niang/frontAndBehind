# 移除门店（Shop）功能

> 日期：2026-06-18
> 作者：AI 助手
> 状态：草稿

## 1. 需求概述

### 1.1 功能名称
移除门店（Shop）功能

### 1.2 功能描述
彻底移除项目中所有与门店（Shop）相关的功能模块，包括前端页面、API 接口、后端服务、数据库模型等。本项目实际业务不涉及门店管理，移除该功能可以简化代码结构、减少维护成本。

### 1.3 功能范围
- **包含**：
  1. 移除后端所有 Shop 相关代码（Controller、Service、Repository、Schema、Router、工具函数）
  2. 移除前端所有 Shop 相关页面、组件、API 调用
  3. 从数据库配置中移除 Shop 模型注册
  4. 清理路由注册中的 Shop 引用
  5. 清理菜单配置中的门店相关条目

- **不包含**：
  1. 数据库表的物理删除（保留数据，仅移除代码）
  2. 其他业务模块（如 cashier、payee 等）中的 openShop 功能

- **边界条件**：
  - 所有 `/api/shop/*` 接口将不再可用
  - 门店管理页面将从设置菜单中移除

### 1.4 目标用户
- 开发者：代码清理，减少维护负担
- 运维人员：简化部署和监控

---

## 2. 目的与价值

### 2.1 解决的问题
- 项目实际业务不涉及门店管理，门店功能为冗余代码
- 门店功能占用开发资源，增加维护成本
- 代码库中存在未使用的功能，影响代码可读性和可维护性

### 2.2 业务价值
- 简化代码结构，提高代码可读性
- 减少维护成本，专注于核心业务功能
- 降低新开发者理解项目的门槛

### 2.3 技术价值
- 减少代码体积，优化构建产物
- 清理无用依赖，减少潜在安全风险
- 简化数据库模型，减少 ORM 映射开销

---

## 3. 必要性评估

### 3.1 业务优先级
| 维度 | 评估 | 说明 |
|------|------|------|
| 用户量影响 | 无 | 门店功能未被使用，移除不影响任何用户 |
| 收入影响 | 无 | 门店功能与核心业务无关 |
| 竞品对标 | 低 | 竞品可能有门店功能，但本项目不需要 |

### 3.2 用户需求紧迫性
- 用户反馈频率：无
- 替代方案：无（功能本身不需要）
- 用户等待时长：无

### 3.3 技术可行性
- 技术成熟度：高（纯删除操作，无技术难点）
- 依赖项：无
- 风险等级：低（仅删除无用代码）

### 3.4 结论
**强烈建议移除**。门店功能为冗余代码，移除后可简化项目结构，减少维护成本，无任何负面影响。

---

## 4. 开发难度评估

### 4.1 技术复杂度
| 模块 | 复杂度 | 说明 |
|------|--------|------|
| 前端 | 低 | 删除文件 + 修改路由配置 |
| 后端 | 低 | 删除文件 + 修改路由和数据库配置 |
| 数据库 | 低 | 仅从模型注册中移除，不删除表 |

### 4.2 工作量估算
| 阶段 | 预估工时 | 说明 |
|------|----------|------|
| 代码分析 | 0.5 小时 | 确认所有 shop 相关代码 |
| 后端清理 | 0.5 小时 | 删除 7 个文件 + 修改 3 个文件 |
| 前端清理 | 0.5 小时 | 删除 4 个文件 + 修改 2 个文件 |
| 测试验证 | 0.5 小时 | 确保项目正常运行 |
| 总计 | 2 小时 | 简单的删除和配置修改 |

### 4.3 潜在风险
| 风险点 | 影响 | 概率 | 应对方案 |
|--------|------|------|----------|
| 其他模块引用了 shop | 低 | 低 | 全局搜索确认，当前分析未发现 |
| 数据库表残留 | 无 | - | 保留表结构，仅移除代码 |

---

## 5. 功能需求扩展

### 5.1 核心功能
- 删除后端 Shop 相关的 7 个文件
- 删除前端 Shop 相关的 4 个文件
- 修改后端路由注册，移除 Shop 路由
- 修改后端数据库配置，移除 Shop 模型
- 修改前端路由/菜单配置，移除门店管理入口

### 5.2 扩展功能
无（纯删除操作）

### 5.3 子需求分解
1. 后端 Shop 代码清理
2. 前端 Shop 代码清理
3. 配置文件更新
4. 测试验证

---

## 6. 实现步骤

### 6.1 开发顺序

1. **阶段一：后端清理**
   - 步骤 1：删除 Shop 相关文件（7 个）
   - 步骤 2：修改路由注册文件，移除 Shop 路由引用
   - 步骤 3：修改数据库配置，移除 Shop 模型注册

2. **阶段二：前端清理**
   - 步骤 4：删除 Shop 相关文件（4 个）
   - 步骤 5：修改菜单配置，移除门店相关条目

3. **阶段三：测试验证**
   - 步骤 6：运行项目，确认无报错
   - 步骤 7：检查 API 文档，确认 Shop 接口已移除

### 6.2 关键节点
| 节点 | 完成标志 | 依赖 |
|------|----------|------|
| 后端清理完成 | Shop 文件删除，路由/配置更新 | 无 |
| 前端清理完成 | Shop 文件删除，菜单配置更新 | 无 |
| 测试通过 | 项目正常运行，无报错 | 前后端清理完成 |

---

## 7. 文件修改清单

### 7.1 删除文件（后端）

| 文件路径 | 原因 |
|----------|------|
| `backend/apps/crossPlatformBackend/src/controller/Shop/index.ts` | 门店控制器 |
| `backend/apps/crossPlatformBackend/src/controller/Shop/type.ts` | 门店类型定义 |
| `backend/apps/crossPlatformBackend/src/service/ShopService/index.ts` | 门店服务 |
| `backend/apps/crossPlatformBackend/src/repository/ShopRepository.ts` | 门店数据访问 |
| `backend/apps/crossPlatformBackend/src/schema/shop/index.ts` | 门店数据模型 |
| `backend/apps/crossPlatformBackend/src/router/shop/index.ts` | 门店路由 |
| `backend/apps/crossPlatformBackend/src/utils/generateShopCode.ts` | 门店编码生成工具 |

### 7.2 删除文件（前端）

| 文件路径 | 原因 |
|----------|------|
| `frontApps/apps/admin/src/views/seeting/shop/index.tsx` | 门店管理页面入口 |
| `frontApps/packages/core/src/views/shop/index.tsx` | 门店表格组件 |
| `frontApps/packages/core/src/views/shop/modal/index.tsx` | 门店弹窗组件 |
| `frontApps/packages/core/src/api/shop/index.ts` | 门店 API 接口 |

### 7.3 修改文件

| 文件路径 | 修改位置 | 修改内容 | 说明 |
|----------|----------|----------|------|
| `backend/apps/crossPlatformBackend/src/router/index.ts` | L14, L38 | 移除 shopRouter 导入和注册 | 移除路由引用 |
| `backend/apps/crossPlatformBackend/src/router/api-index.ts` | L12, L35 | 移除 shopRouter 导入和注册 | 移除 API 路由引用 |
| `backend/apps/crossPlatformBackend/src/config/db.ts` | L12, L64 | 移除 Shop 导入和模型注册 | 移除数据库模型 |
| `backend/apps/crossPlatformBackend/scripts/init-db.ts` | L21, L62 | 移除 Shop 导入和模型注册 | 移除数据库初始化脚本中的 Shop |
| `frontApps/packages/core/src/components/layouts/basic-layout/menu/mock.ts` | L84-L100, L108-L117, L228-L254 | 移除 shop 相关菜单条目（注意保留 L101-L107 的 category 条目） | 移除菜单配置 |

---

## 8. 代码变更说明

### 8.1 后端变更

#### 8.1.1 路由注册
**文件**：`backend/apps/crossPlatformBackend/src/router/index.ts`

**变更目的**：移除 Shop 路由的导入和注册

**实现逻辑**：
```typescript
// 变更前
import shopRouter from './shop'

const routers = [
  // ... 其他路由
  shopRouter,
  // ... 其他路由
]

// 变更后
// 删除 import shopRouter from './shop'

const routers = [
  // ... 其他路由（移除 shopRouter）
  // ... 其他路由
]
```

**技术考量**：移除路由导入和注册后，`/api/shop/*` 接口将不再可用

---

**文件**：`backend/apps/crossPlatformBackend/src/router/api-index.ts`

**变更目的**：移除 Shop API 路由的导入和注册

**实现逻辑**：
```typescript
// 变更前
import shopRouter from './shop'

const routers = [
  // ... 其他路由
  shopRouter,
  // ... 其他路由
]

// 变更后
// 删除 import shopRouter from './shop'

const routers = [
  // ... 其他路由（移除 shopRouter）
  // ... 其他路由
]
```

**技术考量**：同上，确保所有路由入口都移除 Shop 引用

---

#### 8.1.2 数据库配置
**文件**：`backend/apps/crossPlatformBackend/src/config/db.ts`

**变更目的**：移除 Shop 模型的导入和注册

**实现逻辑**：
```typescript
// 变更前
import Shop from '@/schema/shop'

const seq = new Sequelize(DATABASE_NAME, process.env.USER_NAME, process.env.DATABASE_PASSWORD, {
  models: [
    // ... 其他模型
    Shop,
    // ... 其他模型
  ],
})

// 变更后
// 删除 import Shop from '@/schema/shop'

const seq = new Sequelize(DATABASE_NAME, process.env.USER_NAME, process.env.DATABASE_PASSWORD, {
  models: [
    // ... 其他模型（移除 Shop）
    // ... 其他模型
  ],
})
```

**技术考量**：移除模型注册后，Sequelize 将不再管理 Shop 表，但数据库中的表不会被删除

---

### 8.2 前端变更

#### 8.2.1 菜单配置
**文件**：`frontApps/packages/core/src/components/layouts/basic-layout/menu/mock.ts`

**变更目的**：移除门店相关的菜单条目

**实现逻辑**：
```typescript
// 变更前
{
  key: 'shop',
  path: '/goods/shop',
  name: 'shop',
  title: '小店商品列表',
  children: []
},
{
  key: 'shop-detail',
  path: '/goods/shop/detail/:id',
  meta: { show: false },
  name: 'shop-detail',
  title: '查看小店商品',
  children: []
},
{
  key: 'shop-audit',
  path: '/goods/shop/audit/:id',
  meta: { show: false },
  name: 'shop-audit',
  title: '小店商品审核',
  children: []
},
// ... 以及 supplier-shop 相关条目

// 变更后
// 删除上述所有 shop 相关的菜单条目
```

**技术考量**：菜单配置中的 shop 条目是 mock 数据，用于演示，移除后不影响实际功能

---

### 8.3 删除的文件详情

#### 后端文件
1. **controller/Shop/index.ts**：门店 CRUD 接口（create、update、list、delete）
2. **controller/Shop/type.ts**：门店相关的 Zod 类型定义
3. **service/ShopService/index.ts**：门店业务逻辑（创建、更新、列表、删除）
4. **repository/ShopRepository.ts**：门店数据访问（继承 BaseRepository）
5. **schema/shop/index.ts**：门店 Sequelize 模型（shop 表）
6. **router/shop/index.ts**：门店 Swagger 路由
7. **utils/generateShopCode.ts**：门店编码生成工具（UUID 截取）

#### 前端文件
1. **views/seeting/shop/index.tsx**：门店管理页面入口（引用 core 包的 ShopTable）
2. **packages/core/src/views/shop/index.tsx**：门店表格组件（使用 useSearchTable）
3. **packages/core/src/views/shop/modal/index.tsx**：门店创建/编辑弹窗（使用 useCrud）
4. **packages/core/src/api/shop/index.ts**：门店 API 接口（$shopList、$shopCreate、$shopUpdate、$shopDelete）

---

## 9. 架构设计图

### 9.1 移除前的模块关系图
```mermaid
graph TD
    A[Admin Frontend] --> B[Shop API]
    B --> C[Shop Controller]
    C --> D[Shop Service]
    D --> E[Shop Repository]
    E --> F[Shop Schema]
    F --> G[(MySQL: shop)]
    
    H[路由注册] --> C
    I[数据库配置] --> F
    J[菜单配置] --> A
```

### 9.2 移除后的模块关系图
```mermaid
graph TD
    A[Admin Frontend] --> B[其他 API]
    B --> C[其他 Controller]
    C --> D[其他 Service]
    D --> E[其他 Repository]
    E --> F[其他 Schema]
    F --> G[(MySQL: 其他表)]
    
    H[路由注册] --> C
    I[数据库配置] --> F
    J[菜单配置] --> A
```

### 9.3 移除的依赖关系
```mermaid
graph LR
    subgraph 已删除
        X1[Shop Controller]
        X2[Shop Service]
        X3[Shop Repository]
        X4[Shop Schema]
        X5[Shop Router]
        X6[generateShopCode]
        X7[ShopTable 组件]
        X8[Shop Modal 组件]
        X9[Shop API]
        X10[Shop 页面]
    end
    
    subgraph 已修改
        Y1[路由注册] -.->|移除引用| X1
        Y2[数据库配置] -.->|移除引用| X4
        Y3[菜单配置] -.->|移除引用| X10
    end
```

---

## 10. Checklist

### 10.1 需求完整性
- [x] 功能范围明确（移除所有 shop 相关代码）
- [x] 边界条件定义（保留数据库表，仅移除代码）
- [x] 目标用户清晰（开发者/运维）
- [x] 价值分析完整（简化代码、减少维护）

### 10.2 可行性评估
- [x] 业务优先级评估（无影响）
- [x] 技术可行性评估（高，纯删除操作）
- [x] 风险识别和应对（低风险）

### 10.3 实现方案
- [x] 开发步骤清晰（3 个阶段）
- [x] 文件清单完整（11 个删除 + 4 个修改）
- [x] 代码变更说明详细（每个文件的变更逻辑）
- [x] 架构设计图完整（移除前后对比）

### 10.4 AI 可执行性
- [x] 文件路径精确（所有路径为项目内真实路径）
- [x] 代码行号明确（关键修改位置已标注）
- [x] 变更逻辑清晰（每个文件的变更目的和实现）
- [x] 技术考量说明（每个变更的技术影响）

---

## 附录：执行命令参考

### 删除命令（PowerShell）
```powershell
# 后端文件删除
Remove-Item -Path "backend/apps/crossPlatformBackend/src/controller/Shop" -Recurse -Force
Remove-Item -Path "backend/apps/crossPlatformBackend/src/service/ShopService" -Recurse -Force
Remove-Item -Path "backend/apps/crossPlatformBackend/src/repository/ShopRepository.ts" -Force
Remove-Item -Path "backend/apps/crossPlatformBackend/src/schema/shop" -Recurse -Force
Remove-Item -Path "backend/apps/crossPlatformBackend/src/router/shop" -Recurse -Force
Remove-Item -Path "backend/apps/crossPlatformBackend/src/utils/generateShopCode.ts" -Force

# 前端文件删除
Remove-Item -Path "frontApps/apps/admin/src/views/seeting/shop" -Recurse -Force
Remove-Item -Path "frontApps/packages/core/src/views/shop" -Recurse -Force
Remove-Item -Path "frontApps/packages/core/src/api/shop" -Recurse -Force
```
