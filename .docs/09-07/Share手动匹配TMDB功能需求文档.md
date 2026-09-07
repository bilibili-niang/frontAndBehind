# Share 手动匹配 TMDB 功能需求文档

> 日期：2026-09-07
> 版本：v1.0
> 状态：待评审

---

## 1. 需求背景

### 1.1 现状分析

当前 Share 模块的 TMDB 匹配完全自动化，存在以下问题：

| 问题 | 影响 |
|------|------|
| 自动匹配依赖标题清洗 + 相似度算法 | 部分资源标题噪声大，匹配失败率高 |
| 匹配失败后只能等待 7 天重试 | 用户无法主动纠正错误匹配 |
| 无法指定特定 TMDB 条目 | 同名不同版本（如翻拍/续集）无法区分 |
| 批量匹配会覆盖已正确匹配的记录 | 误伤风险 |

### 1.2 期望能力

管理员可在后台列表中对单条资源执行"手动匹配"：
1. 输入关键词搜索 TMDB（电影/剧集）
2. 从搜索结果中选择一个条目
3. 将选中条目的元数据绑定到该资源
4. 手动绑定后，自动匹配逻辑（重新匹配/重新爬取 TMDB）对其失效

---

## 2. 功能设计

### 2.1 交互流程

```
┌─────────────────────────────────────────────────────────────────┐
│  Share 管理列表                                                  │
│  ┌──────┬──────┬──────┬──────┬──────┐                          │
│  │ 详情 │ 检测 │下架  │手动  │ ...  │                          │
│  │      │      │      │匹配  │      │                          │
│  └──────┴──────┴──────┴──┬───┴──────┘                          │
│                          │ 点击                                 │
│                          ▼                                      │
│  ┌───────────────────────────────────────────────────────────┐ │
│  │  手动匹配 TMDB                              [×]           │ │
│  ├───────────────────────────────────────────────────────────┤ │
│  │  资源标题：[某资源标题]                                    │ │
│  │                                                           │ │
│  │  搜索：[请输入关键词...........] [电影▾] [搜索]            │ │
│  │                                                           │ │
│  │  ┌─────────────────────────────────────────────────────┐ │ │
│  │  │  🔍 搜索结果                                        │ │ │
│  │  ├─────────────────────────────────────────────────────┤ │ │
│  │  │  ┌─────┐ 标题 (年份)                    ⭐ 8.5     │ │ │
│  │  │  │海报 │ 原始标题                                      │ │ │
│  │  │  │     │ 类型: 科幻, 冒险                              │ │ │
│  │  │  └─────┘ [选择此项]                                   │ │ │
│  │  ├─────────────────────────────────────────────────────┤ │ │
│  │  │  ┌─────┐ 标题2 (年份)                   ⭐ 7.2     │ │ │
│  │  │  │海报 │ 原始标题2                                     │ │ │
│  │  │  │     │ 类型: 动作                                    │ │ │
│  │  │  └─────┘ [选择此项]                                   │ │ │
│  │  └─────────────────────────────────────────────────────┘ │ │
│  │                                                           │ │
│  │  当前绑定：[已绑定 TMDB 标题 (年份)]  [解除绑定]           │ │
│  │                                                           │ │
│  │                              [取消]  [确认绑定]            │ │
│  └───────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

### 2.2 核心规则

| 规则 | 说明 |
|------|------|
| 手动绑定优先级最高 | `manualMatch=true` 的记录，自动匹配（enrichShareLazy / enrichShareNow / runEnrichJob）跳过 |
| 解除绑定清除标记 | 解除绑定时同时清除 `manualMatch` 标记，恢复自动匹配能力 |
| 批量匹配需过滤 | 批量 TMDB 匹配（batch-ids）应跳过 `manualMatch=true` 的记录 |
| 搜索类型可选 | 支持 movie / tv 两种类型搜索，默认 movie |
| 搜索结果限制 | 单次返回最多 10 条结果（TMDB API 默认 page=1） |

---

## 3. 技术方案

### 3.1 数据库变更

#### 3.1.1 Share 模型新增字段

**文件**: `backend/apps/crossPlatformBackend/src/schema/share/Share.ts`

```typescript
// ShareAttributes 接口新增：
manualMatch: boolean  // 是否手动匹配（手动绑定 TMDB 后为 true）

// Share 类新增列：
@Column({ type: DataType.BOOLEAN, allowNull: false, defaultValue: false })
declare manualMatch: boolean
```

#### 3.1.2 迁移文件

**新建文件**: `backend/apps/crossPlatformBackend/src/migrations/2026-09-07-001-share-manual-match.ts`

```typescript
import { QueryInterface, DataTypes } from 'sequelize'

export default {
  up: async (queryInterface: QueryInterface) => {
    await queryInterface.addColumn('share', 'manualMatch', {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      comment: '是否手动匹配 TMDB（true 时自动匹配逻辑跳过）'
    })
  },
  down: async (queryInterface: QueryInterface) => {
    await queryInterface.removeColumn('share', 'manualMatch')
  }
}
```

### 3.2 后端接口

#### 3.2.1 TMDB 搜索接口

**路由**: `GET /admin/share/tmdb-search`

**参数**:
| 参数 | 类型 | 必需 | 说明 |
|------|------|------|------|
| query | string | 是 | 搜索关键词 |
| type | string | 否 | 类型：movie / tv，默认 movie |
| page | number | 否 | 页码，默认 1 |

**响应**:
```json
{
  "code": 200,
  "success": true,
  "msg": "搜索成功",
  "data": {
    "results": [
      {
        "tmdbId": 12345,
        "mediaType": "movie",
        "title": "影片标题",
        "originalTitle": "Original Title",
        "releaseDate": "2024-01-01",
        "year": 2024,
        "posterPath": "/path/to/poster.jpg",
        "overview": "简介...",
        "voteAverage": 8.5,
        "genres": ["科幻", "冒险"]
      }
    ],
    "totalResults": 50,
    "totalPages": 5
  }
}
```

**实现位置**: `ShareController.ts` 新增方法 `adminTmdbSearch`

**核心逻辑**:
```typescript
// TmdbMetaService 新增方法
async searchTmdb(query: string, type: 'movie' | 'tv' = 'movie', page = 1) {
  const data = await this.tmdbGet(`/3/search/${type}`, {
    query,
    language: 'zh-CN',
    page: String(page)
  })

  const results = (data.results || []).map((item: any) => ({
    tmdbId: item.id,
    mediaType: type,
    title: item.title || item.name || '',
    originalTitle: item.original_title || item.original_name || null,
    releaseDate: item.release_date || item.first_air_date || null,
    year: item.release_date?.slice(0, 4) || item.first_air_date?.slice(0, 4) || null,
    posterPath: item.poster_path ?? null,
    overview: item.overview || '',
    voteAverage: item.vote_average ?? null,
    genres: []  // 搜索接口不返回 genres，需调详情接口补充
  }))

  return {
    results,
    totalResults: data.total_results || 0,
    totalPages: data.total_pages || 0
  }
}
```

#### 3.2.2 手动绑定接口

**路由**: `POST /admin/share/tmdb-manual-bind`

**请求体**:
```json
{
  "shareId": "share_id_here",
  "tmdbId": 12345,
  "mediaType": "movie"
}
```

**响应**:
```json
{
  "code": 200,
  "success": true,
  "msg": "手动绑定成功",
  "data": {
    "tmdbId": 12345,
    "mediaType": "movie",
    "title": "影片标题",
    "originalTitle": "Original Title",
    "releaseDate": "2024-01-01",
    "year": 2024,
    "posterPath": "/path/to/poster.jpg",
    "backdropPath": "/path/to/backdrop.jpg",
    "overview": "简介...",
    "voteAverage": 8.5,
    "genres": ["科幻", "冒险"],
    "retrievedAt": "2026-09-07T12:00:00.000Z"
  }
}
```

**实现位置**: `ShareController.ts` 新增方法 `adminTmdbManualBind`

**核心逻辑**:
```typescript
// TmdbMetaService 新增方法
async manualBindTmdb(shareId: string, tmdbId: number, mediaType: 'movie' | 'tv') {
  // 1. 查询 TMDB 详情
  const detail = await this.tmdbGet(`/3/${mediaType}/${tmdbId}`, { language: 'zh-CN' })

  // 2. 转换为 TmdbMetaColumn
  const meta = tmdbDetailToMeta(detail, mediaType)

  // 3. 更新 share 记录（设置 manualMatch=true）
  await this.shareRepo.update(shareId, {
    tmdbMeta: meta,
    manualMatch: true
  })

  return meta
}
```

#### 3.2.3 解除绑定接口

**路由**: `POST /admin/share/tmdb-unbind`

**请求体**:
```json
{
  "shareId": "share_id_here"
}
```

**响应**:
```json
{
  "code": 200,
  "success": true,
  "msg": "已解除绑定",
  "data": null
}
```

**实现位置**: `ShareController.ts` 新增方法 `adminTmdbUnbind`

**核心逻辑**:
```typescript
// TmdbMetaService 新增方法
async unbindTmdb(shareId: string) {
  await this.shareRepo.update(shareId, {
    tmdbMeta: null,
    manualMatch: false
  })
}
```

### 3.3 修改现有逻辑

#### 3.3.1 TmdbMetaService.enrichShareLazy

**文件**: `backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/index.ts`

**修改点**: 第 294-300 行，在 `needsEnrich` 检查前增加 `manualMatch` 检查

```typescript
async enrichShareLazy(share: {
  id: string
  title: string
  fileTree?: { tree?: { name?: string } | null } | null
  tmdbMeta?: TmdbMetaColumn | null
  manualMatch?: boolean  // 新增
}): Promise<boolean> {
  // 手动匹配的记录跳过自动富化
  if (share.manualMatch) return false
  if (!this.needsEnrich(share.tmdbMeta)) return false
  // ... 原有逻辑
}
```

#### 3.3.2 TmdbMetaService.enrichShareNow

**文件**: 同上

**修改点**: 第 337-351 行，在查询 share 后增加 `manualMatch` 检查

```typescript
async enrichShareNow(id: string): Promise<TmdbMetaColumn> {
  const share = await this.shareRepo.findById(id) as any
  if (!share) throw new BusinessError('分享不存在', 404)

  // 手动匹配的记录拒绝自动富化
  if (share.manualMatch) {
    throw new BusinessError('该资源已手动匹配 TMDB，请先解除绑定后再操作', 400)
  }

  // ... 原有逻辑
}
```

#### 3.3.3 TmdbMetaService.runEnrichJob

**文件**: 同上

**修改点**: 第 422-486 行，在循环内增加 `manualMatch` 检查

```typescript
for (const row of rows) {
  // 手动匹配的记录跳过
  if (row.manualMatch) {
    done++
    // 推送进度（outcome 为 'skipped'）
    await realtimeEventBus.publish({
      key: createShareTmdbEnrichEventKey(jobId, 'progress'),
      data: {
        jobId,
        current: done,
        total: rows.length,
        id: row.id,
        title: row.title,
        outcome: 'skipped',
        summary: { enriched, notFound, failed }
      }
    }).catch(() => {})
    continue
  }
  // ... 原有逻辑
}
```

#### 3.3.4 TmdbMetaColumn 接口扩展

**文件**: `backend/apps/crossPlatformBackend/src/schema/share/Share.ts`

在 `TmdbMetaColumn` 接口中新增可选字段（用于前端展示绑定来源）：

```typescript
export interface TmdbMetaColumn {
  // ... 现有字段
  /** 是否手动匹配（冗余标记，便于前端判断） */
  manualMatched?: boolean
}
```

### 3.4 前端改动

#### 3.4.1 类型定义更新

**文件**: `frontApps/apps/admin/src/api/share/index.ts`

```typescript
// ShareItem 接口新增：
manualMatch: boolean

// TmdbMeta 接口新增：
manualMatched?: boolean

// 新增搜索结果类型
export interface TmdbSearchItem {
  tmdbId: number
  mediaType: 'movie' | 'tv'
  title: string
  originalTitle: string | null
  releaseDate: string | null
  year: number | null
  posterPath: string | null
  overview: string
  voteAverage: number | null
  genres: string[]
}

export interface TmdbSearchResult {
  results: TmdbSearchItem[]
  totalResults: number
  totalPages: number
}
```

#### 3.4.2 API 函数新增

**文件**: `frontApps/apps/admin/src/api/share/index.ts`

```typescript
// TMDB 搜索
export const adminTmdbSearch = (params: {
  query: string
  type?: 'movie' | 'tv'
  page?: number
}): ResponseBody<TmdbSearchResult> =>
  reqResolve(request.get('/api/admin/share/tmdb-search', { params })).reqToast({
    showSuccess: false
  })

// 手动绑定 TMDB
export const adminTmdbManualBind = (data: {
  shareId: string
  tmdbId: number
  mediaType: 'movie' | 'tv'
}): ResponseBody<TmdbMeta> =>
  reqResolve(request.post('/api/admin/share/tmdb-manual-bind', data)).reqToast({
    successMsg: '手动绑定成功'
  })

// 解除绑定
export const adminTmdbUnbind = (data: {
  shareId: string
}): ResponseBody<any> =>
  reqResolve(request.post('/api/admin/share/tmdb-unbind', data)).reqToast({
    successMsg: '已解除绑定'
  })
```

#### 3.4.3 操作列按钮

**文件**: `frontApps/apps/admin/src/views/admin/share/list/index.tsx`

在操作列的 `useTableAction` 中新增"手动匹配"按钮：

```tsx
{
  dataIndex: 'actions',
  title: '操作',
  width: 320,  // 加宽以容纳新按钮
  fixed: 'right',
  customRender: ({ record }: any) =>
    useTableAction({
      list: [
        { title: '详情', type: 'default', onClick: () => handleViewDetail(record) },
        { title: '检测', type: 'primary', onClick: () => handleLinkCheck(record) },
        // 新增：手动匹配按钮
        {
          title: record.tmdbMeta?.manualMatched ? '已手动匹配' : '手动匹配',
          type: record.tmdbMeta?.manualMatched ? 'default' : 'primary',
          onClick: () => handleManualMatch(record)
        },
        ...(record.status === SHARE_STATUS.ONLINE
          ? [{ title: '下架', type: 'danger', onClick: () => handleOffline(record) }]
          : record.status === SHARE_STATUS.OFFLINE
            ? [
                { title: '恢复', type: 'default', onClick: () => handleRestore(record) },
                { title: '删除', type: 'danger', onClick: () => handleRemove(record) }
              ]
            : [])
      ]
    })
}
```

#### 3.4.4 手动匹配弹窗组件

**新建文件**: `frontApps/apps/admin/src/views/admin/share/list/components/TmdbManualMatchModal/index.tsx`

**新建文件**: `frontApps/apps/admin/src/views/admin/share/list/components/TmdbManualMatchModal/index.scss`

组件结构：

```tsx
// index.tsx
import { defineComponent, ref, computed } from 'vue'
import { Button, Input, Select, Tag, message } from '@pkg/ui'
import { adminTmdbSearch, adminTmdbManualBind, adminTmdbUnbind } from '@/api/share'
import type { TmdbSearchItem, ShareItem } from '@/api/share'

export default defineComponent({
  name: 'TmdbManualMatchModal',
  props: {
    share: { type: Object as () => ShareItem, required: true }
  },
  emits: ['success', 'close'],
  setup(props, { emit }) {
    const searchQuery = ref(props.share.title || '')
    const searchType = ref<'movie' | 'tv'>('movie')
    const searchResults = ref<TmdbSearchItem[]>([])
    const searching = ref(false)
    const selectedResult = ref<TmdbSearchItem | null>(null)
    const binding = ref(false)

    // 当前绑定状态
    const currentBind = computed(() => props.share.tmdbMeta)
    const isManualMatch = computed(() => props.share.tmdbMeta?.manualMatched)

    // 搜索 TMDB
    const handleSearch = async () => {
      if (!searchQuery.value.trim()) {
        message.warning('请输入搜索关键词')
        return
      }
      searching.value = true
      try {
        const res = await adminTmdbSearch({
          query: searchQuery.value.trim(),
          type: searchType.value
        })
        if (res?.isSuccess()) {
          searchResults.value = res.getData()?.results || []
          if (!searchResults.value.length) {
            message.info('未找到匹配结果')
          }
        }
      } catch {
        message.error('搜索失败')
      } finally {
        searching.value = false
      }
    }

    // 选择结果
    const handleSelect = (item: TmdbSearchItem) => {
      selectedResult.value = item
    }

    // 确认绑定
    const handleBind = async () => {
      if (!selectedResult.value) {
        message.warning('请先选择一个结果')
        return
      }
      binding.value = true
      try {
        const res = await adminTmdbManualBind({
          shareId: props.share.id,
          tmdbId: selectedResult.value.tmdbId,
          mediaType: selectedResult.value.mediaType
        })
        if (res?.isSuccess()) {
          message.success('绑定成功')
          emit('success')
          emit('close')
        }
      } catch {
        message.error('绑定失败')
      } finally {
        binding.value = false
      }
    }

    // 解除绑定
    const handleUnbind = async () => {
      try {
        const res = await adminTmdbUnbind({ shareId: props.share.id })
        if (res?.isSuccess()) {
          message.success('已解除绑定')
          emit('success')
          emit('close')
        }
      } catch {
        message.error('解除绑定失败')
      }
    }

    return () => (
      <div class="tmdb-manual-match-modal">
        {/* 资源信息 */}
        <div class="tmdb-manual-match-modal__info">
          <span class="label">资源标题：</span>
          <span class="value">{props.share.title}</span>
        </div>

        {/* 当前绑定状态 */}
        {currentBind.value && (
          <div class="tmdb-manual-match-modal__current">
            <span class="label">当前绑定：</span>
            <Tag color={isManualMatch.value ? 'orange' : 'blue'}>
              {isManualMatch.value ? '手动匹配' : '自动匹配'}
            </Tag>
            <span class="value">
              {currentBind.value.title} ({currentBind.value.year || '未知年份'})
            </span>
            {isManualMatch.value && (
              <Button size="small" danger onClick={handleUnbind}>解除绑定</Button>
            )}
          </div>
        )}

        {/* 搜索区域 */}
        <div class="tmdb-manual-match-modal__search">
          <Input
            v-model:value={searchQuery.value}
            placeholder="请输入关键词"
            onPressEnter={handleSearch}
          />
          <Select
            v-model:value={searchType.value}
            options={[
              { label: '电影', value: 'movie' },
              { label: '剧集', value: 'tv' }
            ]}
            style={{ width: 100 }}
          />
          <Button type="primary" loading={searching.value} onClick={handleSearch}>
            搜索
          </Button>
        </div>

        {/* 搜索结果列表 */}
        <div class="tmdb-manual-match-modal__results">
          {searchResults.value.map(item => (
            <div
              key={item.tmdbId}
              class={{
                'result-item': true,
                'result-item--selected': selectedResult.value?.tmdbId === item.tmdbId
              }}
              onClick={() => handleSelect(item)}
            >
              <div class="result-item__poster">
                {item.posterPath ? (
                  <img
                    src={`/api/share/tmdb-image/t/p/w200${item.posterPath}`}
                    alt={item.title}
                  />
                ) : (
                  <div class="result-item__poster-empty">暂无海报</div>
                )}
              </div>
              <div class="result-item__info">
                <div class="result-item__title">
                  {item.title}
                  {item.year && <span class="result-item__year">({item.year})</span>}
                  {item.voteAverage && (
                    <span class="result-item__rating">⭐ {item.voteAverage.toFixed(1)}</span>
                  )}
                </div>
                {item.originalTitle && (
                  <div class="result-item__original">{item.originalTitle}</div>
                )}
                <div class="result-item__genres">
                  {item.genres.map(g => <Tag key={g}>{g}</Tag>)}
                </div>
                {item.overview && (
                  <div class="result-item__overview">{item.overview.slice(0, 100)}...</div>
                )}
                <Button
                  size="small"
                  type={selectedResult.value?.tmdbId === item.tmdbId ? 'primary' : 'default'}
                  onClick={(e: MouseEvent) => {
                    e.stopPropagation()
                    handleSelect(item)
                  }}
                >
                  {selectedResult.value?.tmdbId === item.tmdbId ? '已选择' : '选择此项'}
                </Button>
              </div>
            </div>
          ))}
        </div>

        {/* 底部按钮 */}
        <div class="tmdb-manual-match-modal__footer">
          <Button onClick={() => emit('close')}>取消</Button>
          <Button
            type="primary"
            disabled={!selectedResult.value}
            loading={binding.value}
            onClick={handleBind}
          >
            确认绑定
          </Button>
        </div>
      </div>
    )
  }
})
```

#### 3.4.5 列表页面集成

**文件**: `frontApps/apps/admin/src/views/admin/share/list/index.tsx`

新增 `handleManualMatch` 方法：

```tsx
import TmdbManualMatchModal from './components/TmdbManualMatchModal'

// 在 setup 中新增：
const handleManualMatch = (record: ShareItem) => {
  let modal: { close?: () => void } | null = null
  modal = useModal({
    title: '手动匹配 TMDB',
    width: 760,
    rootClassName: 'tmdb-manual-match-modal-wrapper',
    content: () => (
      <TmdbManualMatchModal
        share={record}
        onSuccess={() => {
          refresh()
        }}
        onClose={() => modal?.close?.()}
      />
    )
  })
}
```

---

## 4. 文件变更清单

### 4.1 新增文件

| 文件路径 | 说明 |
|----------|------|
| `backend/apps/crossPlatformBackend/src/migrations/2026-09-07-001-share-manual-match.ts` | 添加 manualMatch 字段迁移 |
| `frontApps/apps/admin/src/views/admin/share/list/components/TmdbManualMatchModal/index.tsx` | 手动匹配弹窗组件 |
| `frontApps/apps/admin/src/views/admin/share/list/components/TmdbManualMatchModal/index.scss` | 弹窗样式 |

### 4.2 修改文件

| 文件路径 | 修改内容 |
|----------|----------|
| `backend/apps/crossPlatformBackend/src/schema/share/Share.ts` | ShareAttributes + Share 类新增 `manualMatch` 字段；TmdbMetaColumn 新增 `manualMatched` 字段 |
| `backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/index.ts` | 新增 `searchTmdb` / `manualBindTmdb` / `unbindTmdb` 方法；修改 `enrichShareLazy` / `enrichShareNow` / `runEnrichJob` 跳过手动匹配记录 |
| `backend/apps/crossPlatformBackend/src/controller/Share/ShareController.ts` | 新增 `adminTmdbSearch` / `adminTmdbManualBind` / `adminTmdbUnbind` 路由 |
| `frontApps/apps/admin/src/api/share/index.ts` | 新增类型定义 + 3 个 API 函数 |
| `frontApps/apps/admin/src/views/admin/share/list/index.tsx` | 操作列新增"手动匹配"按钮 + `handleManualMatch` 方法 |

---

## 5. 测试流程

### 5.1 数据库迁移测试

```bash
# 1. 执行迁移
cd backend/apps/crossPlatformBackend
pnpm adminBackend:db:migrate

# 2. 验证字段存在
mysql -u root -p -e "DESCRIBE share" | grep manualMatch
# 预期：manualMatch | tinyint(1) | NO | | 0 | |

# 3. 验证默认值
mysql -u root -p -e "SELECT manualMatch, COUNT(*) FROM share GROUP BY manualMatch"
# 预期：所有现有记录 manualMatch = 0
```

### 5.2 后端接口测试

#### 5.2.1 TMDB 搜索接口

```bash
# 测试搜索电影
curl -X GET "http://localhost:3279/api/admin/share/tmdb-search?query=流浪地球&type=movie" \
  -H "Authorization: Bearer <token>"

# 预期响应：
# {
#   "code": 200,
#   "success": true,
#   "data": {
#     "results": [
#       {
#         "tmdbId": 496243,
#         "mediaType": "movie",
#         "title": "流浪地球",
#         "originalTitle": "The Wandering Earth",
#         "releaseDate": "2019-02-05",
#         "year": 2019,
#         "posterPath": "/xxx.jpg",
#         "voteAverage": 7.5,
#         ...
#       }
#     ],
#     "totalResults": 2,
#     "totalPages": 1
#   }
# }

# 测试搜索剧集
curl -X GET "http://localhost:3279/api/admin/share/tmdb-search?query=三体&type=tv" \
  -H "Authorization: Bearer <token>"
```

#### 5.2.2 手动绑定接口

```bash
# 测试手动绑定
curl -X POST "http://localhost:3279/api/admin/share/tmdb-manual-bind" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{
    "shareId": "<share_id>",
    "tmdbId": 496243,
    "mediaType": "movie"
  }'

# 预期响应：
# {
#   "code": 200,
#   "success": true,
#   "msg": "手动绑定成功",
#   "data": {
#     "tmdbId": 496243,
#     "mediaType": "movie",
#     "title": "流浪地球",
#     ...
#   }
# }

# 验证数据库
mysql -u root -p -e "SELECT manualMatch, tmdbMeta->>'$.title' FROM share WHERE id='<share_id>'"
# 预期：manualMatch = 1, title = 流浪地球
```

#### 5.2.3 解除绑定接口

```bash
# 测试解除绑定
curl -X POST "http://localhost:3279/api/admin/share/tmdb-unbind" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"shareId": "<share_id>"}'

# 验证数据库
mysql -u root -p -e "SELECT manualMatch, tmdbMeta FROM share WHERE id='<share_id>'"
# 预期：manualMatch = 0, tmdbMeta = NULL
```

#### 5.2.4 自动匹配跳过测试

```bash
# 1. 先手动绑定一条记录
curl -X POST "http://localhost:3279/api/admin/share/tmdb-manual-bind" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"shareId": "<share_id>", "tmdbId": 496243, "mediaType": "movie"}'

# 2. 尝试对该记录执行自动富化
curl -X POST "http://localhost:3279/api/admin/share/tmdb-enrich/<share_id>" \
  -H "Authorization: Bearer <token>"

# 预期响应：
# {
#   "code": 400,
#   "success": false,
#   "msg": "该资源已手动匹配 TMDB，请先解除绑定后再操作"
# }

# 3. 测试批量匹配跳过
# 先选中多条记录（包含手动匹配的），执行批量匹配
curl -X POST "http://localhost:3279/api/admin/share/tmdb-enrich/batch-ids" \
  -H "Authorization: Bearer <token>" \
  -H "Content-Type: application/json" \
  -d '{"ids": ["<manual_match_id>", "<auto_match_id>"]}'

# 预期：WS 进度推送中，手动匹配的记录 outcome = 'skipped'
```

### 5.3 前端功能测试

#### 5.3.1 操作列按钮显示

1. 打开 Share 管理列表 `http://localhost:3300/admin/share/list`
2. 验证操作列显示"手动匹配"按钮
3. 已手动匹配的记录显示"已手动匹配"样式（不同颜色）

#### 5.3.2 手动匹配弹窗

1. 点击"手动匹配"按钮，弹窗打开
2. 弹窗显示资源标题
3. 输入关键词，选择类型（电影/剧集），点击搜索
4. 搜索结果列表显示：海报、标题、年份、评分、类型
5. 点击"选择此项"高亮选中
6. 点击"确认绑定"，弹窗关闭，列表刷新
7. 该记录的 TMDB 信息更新

#### 5.3.3 解除绑定

1. 对已手动匹配的记录点击"已手动匹配"
2. 弹窗显示当前绑定信息 + "解除绑定"按钮
3. 点击"解除绑定"，确认后解除
4. 该记录的 TMDB 信息清空，manualMatch 恢复为 false

#### 5.3.4 自动匹配跳过验证

1. 手动绑定一条记录 A
2. 选中记录 A + 其他记录，点击批量"匹配 TMDB"
3. 观察 WS 进度推送，记录 A 显示为 skipped
4. 记录 A 的 TMDB 信息保持不变

### 5.4 边界场景测试

| 场景 | 预期行为 |
|------|----------|
| 搜索关键词为空 | 提示"请输入搜索关键词" |
| TMDB API 无结果 | 显示"未找到匹配结果" |
| TMDB API 超时/失败 | 显示错误提示 |
| 未选择结果就点确认 | 提示"请先选择一个结果" |
| 手动匹配后再次点击 | 显示当前绑定信息，可解除 |
| 解除绑定后自动匹配恢复 | 再次执行自动匹配可正常工作 |
| 并发绑定同一资源 | 后请求覆盖前请求（乐观锁可选） |

---

## 6. 注意事项

### 6.1 性能考虑

- TMDB 搜索接口走现有 `tmdbGet` 方法，已有固定 IP 直连 + 失败回退机制
- 搜索结果不缓存（每次实时查询），因为结果可能因 TMDB 数据更新而变化
- 手动绑定需调用 TMDB 详情接口获取完整元数据（genres 等）

### 6.2 数据一致性

- `manualMatch` 字段与 `tmdbMeta` 联动：绑定时设为 true，解除时设为 false
- 批量匹配任务中，手动匹配的记录跳过但计入总数（outcome = 'skipped'）

### 6.3 权限控制

- 所有新增接口复用现有 `permissionMust('share:manage')` 权限校验
- 无需新增权限点

### 6.4 向后兼容

- 新增字段 `manualMatch` 默认值为 `false`，不影响现有数据
- `TmdbMetaColumn.manualMatched` 为可选字段，前端兼容处理

---

## 7. 后续扩展（可选）

| 扩展方向 | 说明 |
|----------|------|
| 批量手动匹配 | 支持多选后批量指定 TMDB ID（需设计交互） |
| 匹配历史记录 | 记录每次匹配操作的日志（自动/手动/解除） |
| 智能推荐 | 搜索时基于资源标题自动推荐最可能的 TMDB 条目 |
| 海报预览 | 弹窗中点击海报可放大预览 |

---

## 8. 提交信息格式

```
feat(share): 新增手动匹配 TMDB 功能

- Share 模型新增 manualMatch 布尔字段（迁移文件 2026-09-07-001）
- TmdbMetaService 新增 searchTmdb / manualBindTmdb / unbindTmdb 方法
- ShareController 新增 3 个路由：tmdb-search / tmdb-manual-bind / tmdb-unbind
- 修改 enrichShareLazy / enrichShareNow / runEnrichJob 跳过 manualMatch 记录
- 前端 API 层新增 3 个接口函数 + 类型定义
- 新增 TmdbManualMatchModal 弹窗组件（搜索 + 选择 + 绑定/解绑）
- 操作列新增"手动匹配"按钮，已匹配记录显示"已手动匹配"样式
```
