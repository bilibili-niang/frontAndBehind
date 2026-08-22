# ENG-001 Resume 公开接口加 isPublic 字段

| 项 | 值 |
|----|----|
| 编号 | ENG-001 |
| 类型 | fix（安全 / 数据合规）|
| 优先级 | **P0** |
| 模块 | Resume（后端）|
| 文档 | `.docs/08-21/01-Resume公开接口加isPublic字段.md` |
| 上游 | `.docs/06-23/SEO主动推送URL索引Phase4实施记录.md` §5.1；`PUBLIC_API_README.md` §0、§2 |

---

## 1. 目标

修复 Resume 公开接口（`/api/resume/public-list`、`/api/resume/public-detail/:id`）在 env `RESUME_PUBLIC_V2_ENABLED=true` 时返回**所有未删除简历**的数据泄露风险。

启用公开接口前**必须**满足：
1. `resume` 表有 `isPublic` 字段
2. `ResumeRepository.findPublicList` / `findPublicById` 过滤 `isPublic=1`
3. 已有数据默认 `isPublic=0`（私密），管理员审核后才公开

## 2. 不做（明确剔除）

- ❌ 不做公开审核后台 UI（属 RES-005，阶段 3）
- ❌ 不动 `PUBLIC_API_README.md` 既有安全策略
- ❌ 不改 env 默认值（仍 `false`）
- ❌ 不增加新的 DTO 字段（公开响应契约不变）

## 3. 接口契约

无破坏性变更：
- `GET /resume/public-list?limit=N` 响应结构不变
- `GET /resume/public-detail/:id` 响应结构不变
- **行为变更**：`isPublic=0` 的简历在公开列表/详情中**不返回**

## 4. 数据模型

### 4.1 新增字段

| 字段 | 类型 | 默认 | 注释 |
|------|------|------|------|
| `isPublic` | TINYINT(1) UNSIGNED | 0 | 是否公开：1 公开 0 私密 |

### 4.2 Schema 变更

`backend/apps/crossPlatformBackend/src/schema/resume/index.ts`：

```typescript
@Column({
  type: DataType.TINYINT,
  allowNull: false,
  defaultValue: 0,
  comment: '是否公开：1公开 0私密'
})
declare isPublic: number
```

### 4.3 数据迁移（手动执行）

由于 `adminBackend:db:migrate` 引用不存在的 `scripts/migrate.ts`，本轮**不创建 runner**，由 ops 手动执行以下 SQL：

```sql
ALTER TABLE resume
ADD COLUMN isPublic TINYINT UNSIGNED NOT NULL DEFAULT 0
COMMENT '是否公开：1公开 0私密';

-- 历史数据默认全部私密（已包含在 DEFAULT 0）
-- 管理员审核后：UPDATE resume SET isPublic = 1 WHERE id IN (?, ?, ?);
```

**或** 通过 `scripts/init-db.ts` 的 `seq.sync({ alter: true })` 自动同步（开发环境推荐）。

## 5. 改动清单

| 文件 | 改动 |
|------|------|
| `backend/apps/crossPlatformBackend/src/schema/resume/index.ts` | 加 `isPublic` 列定义 |
| `backend/apps/crossPlatformBackend/src/repository/ResumeRepository.ts` | `findPublicList` 加 `where: { isPublic: 1 }`；`findPublicById` 加 `where: { id, isPublic: 1 }`；删除 TODO 注释 |

## 6. 风险

| 风险 | 概率 | 影响 | 缓解 |
|------|------|------|------|
| 现有依赖 `isPublic` 不存在的代码 | 低 | 编译失败 | grep `isPublic` 仅在 PUBLIC_API_README/Repository 出现，安全 |
| 历史数据误公开 | **零**（默认 0） | 无 | 字段默认值兜底 |
| `sync({ alter: true })` 加列失败 | 低 | dev 环境停摆 | 手动 SQL 兜底 |

## 7. 验收

- [ ] `SELECT isPublic FROM resume LIMIT 1` 返回字段存在且默认 0
- [ ] 未设置 `RESUME_PUBLIC_V2_ENABLED` 时 `GET /resume/public-list` 返 503（同现状）
- [ ] 设置 `RESUME_PUBLIC_V2_ENABLED=true` 后，仅 `isPublic=1` 简历返回
- [ ] `pnpm -C backend/apps/crossPlatformBackend adminBackend:typecheck` 通过
- [ ] `pnpm -C backend/apps/crossPlatformBackend adminBackend:lint` 通过
- [ ] 单测 `backend/.test/crossPlatformBackend/unit/service/resume.test.ts` 通过

---

## 附录 A：完整代码片段

### A.1 schema/resume/index.ts（新增字段）

在 `userId` 列定义后追加：

```typescript
@Column({
  type: DataType.TINYINT,
  allowNull: false,
  defaultValue: 0,
  comment: '是否公开：1公开 0私密'
})
declare isPublic: number
```

### A.2 ResumeRepository.ts 改动

`findPublicList` (L98-118) 改 `where`：

```typescript
async findPublicList(limit: number): Promise<Array<{
  id: string | number
  title: string | null
  img: string | null
  updatedAt?: string
}>> {
  const records = await this.model.findAll({
    attributes: ['id', 'title', 'img', 'updatedAt'],
    where: { isPublic: 1 },  // ← 新增
    limit,
    order: [['updatedAt', 'DESC']]
  })
  // ... rest unchanged
}
```

`findPublicById` (L131-137) 改 `where`：

```typescript
async findPublicById(id: string): Promise<Record<string, unknown> | null> {
  const record = await this.model.findOne({ where: { id, isPublic: 1 } })  // ← 改
  // ... rest unchanged
}
```

删除 L77-93 与 L120-129 的安全警告 + TODO 注释块。

---

> 文档结束。