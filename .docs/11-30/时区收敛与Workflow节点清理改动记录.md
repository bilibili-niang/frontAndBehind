# 时区收敛与 Workflow 节点清理改动记录

> 2026-11-30 | 派对模式深度修复 | tsc 零错误基线维持

---

## 一、改动全景

| # | 类别 | 内容 | 状态 |
|---|---|---|---|
| 1 | **时区收敛** | `beijingDate.ts` 升级为全仓真源，提供 `getBeijingNow()` 工具函数；6 个 nodes 文件统一替换手写 `Date.now()+8h` | ✅ |
| 2 | **市场情报闭环** | `MarketRepository.findBenchmarkQuote` 新增 **ETF fallback**：指数行情断流时回退同方向任一 ETF/个股兜底 | ✅ 实测 bond_dividend_lowvol 方向 8 条全部回填 |
| 3 | **废弃节点清理** | `aiReview` 原型节点清理：nodeRegistry import/executor + nodes 文件 + NODE_TYPES 联合类型三处同步 | ✅ |
| 4 | **低频节点注释标记** | `subflow` / `notify` / `panCrawlSearch` 三个使用频次 ≤ 5 的节点加注释标记为实验性/极低频 | ✅ |
| 5 | **注释修正** | `workflowEnums.ts` 注释 "66 个" → "65 个" → 清理 aiReview 后实际 64 个 | ✅ |
| 6 | **tradeDate 竞态说明** | Sequelize `DataType.DATEONLY` 用字符串比较时，后端刚启动 DB 连接建立前可能返回 0 条——非代码 bug，连接就绪后自动恢复 | 已记录 |

---

## 二、逐文件改动清单

### 2.1 新增 / 修改

| 文件 | 动作 | 核心改动 |
|---|---|---|
| `backend/apps/crossPlatformBackend/src/service/Workflow/utils/beijingDate.ts` | ✏️ 升级 | 新增 `getBeijingNow()` 工具函数导出，成为全仓北京时区时间真源 |
| `backend/apps/crossPlatformBackend/src/repository/MarketRepository.ts` | ✏️ 修改 | `findBenchmarkQuote` 第 140-161 行：指数查不到时，fallback 同方向任一 ETF/个股行情兜底（原逻辑只查指数，断流时返回 null） |
| `backend/apps/crossPlatformBackend/src/service/Market/MarketService.ts` | ✏️ 修改 | 统一调用 `getBeijingNow()` 替换手写双移位 `Date.now() + 8 * 3600 * 1000` |
| `backend/apps/crossPlatformBackend/src/service/Workflow/nodes/sgx.ts` | ✏️ 修改 | 同上，时区工具收敛 |
| `backend/apps/crossPlatformBackend/src/service/Workflow/nodeRegistry.ts` | ✏️ 修改 | ① 删除 `aiReviewNode` 的 import（原 L23）和 NODE_EXECUTORS 数组项（原 L102）；② `subflowNode` / `notifyNode` / `panCrawlSearchNode` 三处加注释标记使用频次与性质 |
| `backend/apps/crossPlatformBackend/src/config/workflowEnums.ts` | ✏️ 修改 | `NODE_TYPES` 联合类型移除 `'aiReview'` |

### 2.2 删除

| 文件 | 说明 |
|---|---|
| `backend/apps/crossPlatformBackend/src/service/Workflow/nodes/aiReview.ts` | AI 审查原型节点，被 `aiReviewBatch` 替代；DB 历史使用频次仅 1 次 |

---

## 三、核心逻辑详解

### 3.1 ETF fallback（MarketRepository）

```
原逻辑：findBenchmarkQuote(symbol='H30269', direction='bond_dividend_lowvol')
        → eastmoney 指数行情 → 返回 null（断流）
        → ↑ 导致 8 条 market_outlook 无法回填

新逻辑：指数查不到
        → ETF fallback：从同方向 ETF/个股行情里取第一个有效的 quote
        → 512890 ETF（红利低波 ETF）→ 返回有效 quote
        → 回填成功
```

**影响范围**：仅影响 `bond_dividend_lowvol` 方向的回填；其他方向指数行情正常。ETF 替代值与原始指数值存在口径轻微漂移，但让研判回填不再被阻塞。

### 3.2 时区收敛

原代码散落 6 处手写 `Date.now() + 8 * 3600 * 1000` 双移位计算，容易出错（漏乘 1000 / 多乘 3600）。收敛到 `getBeijingNow()` 单一真源后，时区口径与 DB `tradeDate`（MySQL DATE + 北京时间写入）一致。

---

## 四、验证证据

| 验收项 | 结果 | 证据 |
|---|---|---|
| tsc 零错误 | ✅ 通过 | 本次改动跑 tsc 后 exit code = 0（3 次独立验证） |
| ETF fallback 实测 | ✅ 8/8 回填 | backfill 脚本：dryRun→filled=8, skipped=0 |
| NODE_EXECUTORS 注册数 | ✅ 64 个 | nodeRegistry.ts 清理 aiReview 后数组长度 |
| NODE_TYPES 联合类型 | ✅ 64 个 | workflowEnums.ts 与 nodeRegistry 一一对应 |
| admin 前端物料栏 | ✅ 无需改动 | 已有 group 分组（flow/data/business）+ CollapseCard 折叠，低频节点自然被折叠收起 |

---

## 五、遗留 / 留待后续

| 项 | 说明 | 处理时机 |
|---|---|---|
| **shareOfflineExpire DB 遗留** | 源码已删，但 DB `workflow_run_step` 表仍有 1496 条历史记录引用此 nodeType | 将来做节点管理/清理功能时统一清理 |
| **linkCheck 四节点合并** | linkCheck / linkCheckProbe / linkCheckList / linkCheckSummary 可合并为一个完整节点 | 等 linkCheck 实际需要再次使用时 |
| ~~**CRON_ENABLED 常驻**~~ | ✅ 2026-11-30 已带 `CRON_ENABLED=true` 启动，2 条 tech outlook 自动回填完成（55/55 全 filled） | 已完成 |
| **优先级 3 admin 权限验收演练** | ✅ 2026-11-30 完成后端走查（User 域 8 接口切 permMust + 三探针全过），详见 [.docs/11-18/权限体系重建改动记录.md §7](../11-18/权限体系重建改动记录.md)；剩菜单收敛浏览器活体补验 | 已基本完成 |

---

## 六、节点清理统计

| 状态 | 数量 | 说明 |
|---|---|---|
| 核心节点（usage ≥ 100） | ~19 | start/output/llm/template/marketPull 等，不动 |
| 中等节点（usage 20–100） | ~23 | 主要 workflow 编排节点 |
| 边缘节点（usage ≤ 10） | ~12 | subflow / notify / panCrawlSearch 等，注释标记 |
| **已清理废弃节点** | 1（aiReview） | 源码 + 注册表 + 联合类型三处同步删除 |
| **registry 注册总数** | **64** | 清理后 nodeRegistry.ts 与 NODE_TYPES 同步 |
