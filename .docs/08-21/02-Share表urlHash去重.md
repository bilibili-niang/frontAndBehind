# ENG-002 Share 表 urlHash 去重

| 项 | 值 |
|----|----|
| 编号 | ENG-002 |
| 类型 | fix（数据完整性 / 防刷）|
| 优先级 | **P0** |
| 模块 | Share（后端）|
| 上游 | `migrations/2026-07-17-001-share.ts:43-68`（现状无 url 索引） |

---

## 1. 目标

`share` 表的 `url` 字段当前无任何索引/唯一约束，导致：
- 同一 URL 可被无限次收录（用户刷量、SEO 重复推送）
- 数据库层无去重防线（仅 Service 层校验 title 重复，绕不过）

加 `urlHash` 字段（`CHAR(64)`，存 SHA-256(url)）+ UNIQUE 索引，DB 层强制去重。

## 2. 不做（明确剔除）

- ❌ 不接网盘爬虫（属 PAN-001~005，阶段 4）
- ❌ 不引入 BullMQ/Redis（保持"无队列"现状）
- ❌ 不改 `share.url` 现有 STRING(500) 类型
- ❌ 不动 TMDB 元数据逻辑

## 3. 接口契约

| 接口 | 现状 | 改动后 |
|------|------|--------|
| `POST /share/create` 同 URL 第二次请求 | 200 + 新建行 | **409 + 业务异常** "该分享链接已存在" |
| `GET /share/list` | 返回所有行 | 不变 |
| 响应码 | `{ code, success, msg, data }` | 同 |

## 4. 数据模型

### 4.1 新增字段

| 字段 | 类型 | 默认 | 注释 |
|------|------|------|------|
| `urlHash` | CHAR(64) | （空串） | SHA-256(url) 的十六进制 |

### 4.2 Schema 变更

`backend/apps/crossPlatformBackend/src/schema/share/Share.ts`：

```typescript
@Column({
  type: DataType.CHAR(64),
  allowNull: false,
  defaultValue: '',
  comment: 'SHA-256(url) 用于 DB 层去重'
})
declare urlHash: string
```

`indexes` 数组追加：

```typescript
{ fields: ['urlHash'], unique: true, name: 'uk_share_urlHash' }
```

### 4.3 Service 写入

`backend/apps/crossPlatformBackend/src/service/Share/ShareService/index.ts` 的 `create()`：

```typescript
import { createHash } from 'crypto'

const urlHash = createHash('sha256').update(data.url.trim()).digest('hex')

return seq.transaction(async () => {
  return this.shareRepo.create({
    userId,
    title: data.title.trim(),
    url: data.url.trim(),
    urlHash,  // ← 新增
    platform,
    categoryId: data.categoryId,
    description: data.description || null,
    coverImage: data.coverImage || null,
    extractCode: data.extractCode || null,
    scrapedData: data.scrapedData || null,
    status: SHARE_STATUS.ONLINE
  } as any)
})
```

### 4.4 Controller 捕获唯一约束冲突

`backend/apps/crossPlatformBackend/src/controller/Share/ShareController.ts` 的 `create()` catch：

```typescript
import { UniqueConstraintError } from 'sequelize'

} catch (err: any) {
  if (err instanceof UniqueConstraintError && err.errors.some(e => e.path === 'urlHash')) {
    ctx.body = ctxBody({
      success: false,
      code: 409,
      msg: '该分享链接已存在，请勿重复发布',
      data: null
    })
    return
  }
  // ... 通用错误处理
}
```

## 5. 软删与 urlHash 的关系（设计抉择）

`share` 表启用 `paranoid: true`（`schema/share/Share.ts`），被软删的 URL 会与新插入的相同 `urlHash` 冲突。

**待大哥拍板**：
- 选项 A：允许冲突（删除迁移脚本里去掉 UNIQUE，仅依赖应用层查重）—— 推荐（MySQL 不支持 partial unique index）
- 选项 B：保留 UNIQUE，但要求先硬删旧记录 —— 不推荐（丢失历史）
- 选项 C：在应用层 `findOne({ paranoid: false })` 查重，跳过软删 —— 中等

**本轮默认**：选项 A（去掉 UNIQUE，仅靠应用层捕获）。如大哥坚持 DB 层强制，改为选项 C。

## 6. 改动清单

| 文件 | 改动 |
|------|------|
| `backend/apps/crossPlatformBackend/src/schema/share/Share.ts` | 加 `urlHash` 列 + index |
| `backend/apps/crossPlatformBackend/src/service/Share/ShareService/index.ts` | `create()` 计算 hash |
| `backend/apps/crossPlatformBackend/src/controller/Share/ShareController.ts` | `create()` catch `UniqueConstraintError` |

## 7. 风险

| 风险 | 概率 | 影响 | 缓解 |
|------|------|------|------|
| 历史 URL 冲突导致插入失败 | 中 | 老用户无法重新发布 | backfill 时用 SHA-256 计算已有 urlHash，避免新增默认空串冲突 |
| `paranoid` 与 UNIQUE 冲突 | 中 | 设计抉择 | 待大哥拍板 |
| 跨进程 race condition | 低 | 两个并发请求同时插入同 URL | UNIQUE 索引兜底，最后一个失败抛 UniqueConstraintError |

## 8. 验收

- [ ] `share` 表有 `urlHash CHAR(64)` 列
- [ ] 同 URL 第二次 POST 返 409 + "该分享链接已存在"
- [ ] 不同 URL 创建成功
- [ ] `pnpm -C backend/apps/crossPlatformBackend adminBackend:typecheck` 通过
- [ ] `pnpm -C backend/apps/crossPlatformBackend adminBackend:lint` 通过

---

## 附录 A：完整代码片段

### A.1 schema 完整追加

```typescript
import { Column, DataType, Table, Index } from 'sequelize-typescript'
// ... existing imports

// 在 share.url 列定义后追加：
@Column({
  type: DataType.CHAR(64),
  allowNull: false,
  defaultValue: '',
  comment: 'SHA-256(url) 用于 DB 层去重'
})
declare urlHash: string

// ShareAttributes 接口追加：
export interface ShareAttributes {
  // ... existing
  urlHash: string
}

// @Table 装饰器的 indexes 数组追加：
indexes: [
  // ... existing
  { fields: ['urlHash'], unique: true, name: 'uk_share_urlHash' }
]
```

### A.2 Service 完整 create() 方法

参见 §4.3。

### A.3 Controller 完整 catch

参见 §4.4。

---

> 文档结束。