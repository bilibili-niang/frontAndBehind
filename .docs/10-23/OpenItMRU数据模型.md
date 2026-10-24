# Open It · MRU 数据模型

> 2026-10-23 定稿（BMAD 派对模式细化）· 首页「最近工作台」的存储与存活检测设计
> 关联：[产品需求](OpenIt产品需求文档.md) §3.1 · [决策记录](OpenIt决策记录.md) ADR-005 · [错误态体验](OpenIt错误态体验设计.md) E-03

## 1. 结论速览

- 单表 `mru_entry` + FTS5 虚表 `mru_fts`，SQLite（rusqlite，技术选型已定）
- 状态只有三态：`alive / missing / relocated`——**不搞 pending 状态机**
- 存活检测**惰性 + 后台批量**：首屏用缓存状态直画，零等待
- 写策略：**WAL + 每次打开立即直写**，不做写合并缓冲

## 2. 表结构

```sql
CREATE TABLE mru_entry (
  id              INTEGER PRIMARY KEY,
  path            TEXT NOT NULL UNIQUE,      -- 规范化绝对路径（小写盘符）
  name            TEXT NOT NULL,             -- 文件名（冗余存，FTS 与列表用）
  size            INTEGER,                   -- 字节；missing 时保留最后已知值
  last_opened_at  INTEGER NOT NULL,          -- 北京墙钟毫秒（如无全局口径则本地时区，骨架期定死）
  open_count      INTEGER NOT NULL DEFAULT 1,
  pinned          INTEGER NOT NULL DEFAULT 0,
  status          TEXT NOT NULL DEFAULT 'alive',  -- alive | missing | relocated
  relocated_from  TEXT                       -- relocated 时原路径
);

CREATE VIRTUAL TABLE mru_fts USING fts5(
  name, path, content='mru_entry', content_rowid='id'
);
-- 同步触发器：INSERT/UPDATE/DELETE 三只
```

设计说明：

- `candidates` **不落库**：重定位候选交互时实时扫描（见错误态文档第三幕），扫完即弃
- `relocated_from` 只在 `relocated` 态有值，供「在文件夹中显示」与撤销重定位
- **不做 `session_tabs` 表**：会话恢复是 v1.5，届时按需加表，现在不加字段占位（YAGNI）

## 3. 存活检测（后台验存）

| 项 | 规则 |
|----|------|
| 时机 | 进程就绪后启动，**不占冷启动 500ms 预算**（预算分配见[性能基准](OpenIt性能基准与测量.md)） |
| 方式 | 后台 50 条/批 `stat()`，批间让出 |
| 刷新 | 状态变化的条目**原位更新**（置灰/恢复），不重排整页 |
| 队列 | 与 FTS 优化、行索引等后台任务**共用一个低优先级队列**，避免并行抢 IO |
| MRU 惰性 | 单条目打开时必然验存（打开失败即转 E-03 流程） |

体验约束（Sally 条款）：首页第一屏**绝不**出现「扫描中」的空态或骨架批量等待——用户看到的永远是上次的真实状态，变了的随后原位变灰。

## 4. 写策略

- `PRAGMA journal_mode = WAL`（读写不互斥，后台验存写状态不阻塞首页读）
- **每次打开立即直写**：`open_count += 1`、`last_opened_at = now` 单行 UPDATE，毫秒级
- **拒绝写合并/内存缓冲**：一天百次量级的写不需要优化，缓冲反而引入断电丢计数的数据脏（2026-10-23 派对裁决，Mary 记录在案：`WAL + 直写，拒绝缓冲` 原话进文档）

## 5. 排序与筛选

- 默认排序：`pinned DESC, last_opened_at DESC`
- 类型族筛选（代码/文档/表格/图片/媒体/其他）：存**扩展名→类型族映射表**（与文件类型注册表同源，骨架期落常量；注册表所有权归 Rust 侧、tauri-specta 生成只读绑定——架构倾向，⏸ 待架构文档收编）
- FTS 查询：`name MATCH` 优先，命中不足时 `path MATCH` 补（搜索框一个输入框，内部两段式）

## 6. 生命周期操作（ADR-005 口径）

| 操作 | 行为 |
|------|------|
| 打开 | 直写计数与时间（§4） |
| 固定/取消固定 | `pinned` 翻转，置顶区独立成组 |
| 从历史移除 | 单条 DELETE（FTS 触发器同步） |
| 清空 | 全表 DELETE（**不含 pinned 项**——固定是用户显式意愿）+ 可撤销 toast（5s，软删内存副本） |
| 断链遗留 | 用户显式操作才删；系统永不自动清理 missing 条目 |

## 7. 隐私与边界

- 全部数据纯本地 SQLite（app-data 目录），文件内容不入库——只存路径与元数据
- 清空即真删（软删仅 5s 撤销窗内的内存副本）
- 历史记录无上限，但首页列表渲染**前 200 条**分页加载，FTS 全量可搜

## 8. 后续行动

- [ ] schema 随工程骨架落 `migrations/001_mru.sql`（rusqlite 手写迁移，不引迁移框架）
- [ ] 扩展名→类型族映射常量与文件类型注册表一并定稿（架构文档待收编 ⏸）
- [ ] 「打开次数」首页展示与直写的联调 AC
