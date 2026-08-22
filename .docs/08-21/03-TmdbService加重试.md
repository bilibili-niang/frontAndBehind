# ENG-003 TmdbService 失败重试

| 项 | 值 |
|----|----|
| 编号 | ENG-003 |
| 类型 | fix（健壮性 / 配额保护）|
| 优先级 | **P0** |
| 模块 | Share（后端）|
| 上游 | `service/Share/TmdbService/index.ts:73-96`（现状 0 重试） |

---

## 1. 目标

`TmdbService.scrape()` 当前 3 次 axios 调用均无重试，单次网络抖动/5xx 即返回 null：
- 用户体验：`POST /share/scrape` 莫名其妙失败
- 配额浪费：TMDB 1000 次/天免费配额被抖动吃掉
- 可观测性差：catch 仅 console.error，调用方分不清"网络失败/限流/未找到"

复用现有 `withRetry` 工具（`utils/seo/retry.ts:63-100`），加重试 + 抛错而非吞错。

## 2. 不做（明确剔除）

- ❌ 不引入 axios-retry 第三方包（项目已有 withRetry）
- ❌ 不动缓存 LRU 24h TTL
- ❌ 不动用户限流（60次/小时）
- ❌ 不改 TMDB API Key 配置

## 3. 接口契约

无破坏性变更：
- 成功路径不变
- 失败路径变化：原本 catch 后 return null → 改为 throw，**调用方** `ScrapeController` 现有 catch 已统一返 500

| 场景 | 现状 | 改动后 |
|------|------|--------|
| 首次 5xx | catch + return null | 重试 2 次（800ms/3.2s 退避）→ 仍失败 throw |
| 首次 429 | catch + return null | **不重试**（避免触发配额上限）→ 直接 throw |
| 首次网络断开 | catch + return null | 重试 2 次 → 仍失败 throw |
| 缓存命中 | 直接返缓存 | 不变（不触发重试） |

## 4. 改动清单

| 文件 | 改动 |
|------|------|
| `backend/apps/crossPlatformBackend/src/service/Share/TmdbService/index.ts` | 三处 axios 调用包 `withRetry`；catch 不再吞错 |

### 4.1 新增 import

```typescript
import { withRetry } from '@/utils/seo'
```

### 4.2 `scrape()` 主流程（L73-96 改写）

```typescript
async scrape(title: string, year?: number): Promise<MovieDetail | TvDetail | null> {
  const cacheKey = `${title.toLowerCase().trim()}_${year || ''}`
  const cached = this.getCache(cacheKey)
  if (cached !== undefined) return cached

  try {
    // 1. 搜索电影
    const movieResult = await withRetry(
      () => this.search(title, 'movie', year),
      { maxRetries: 2, initialDelayMs: 800, maxDelayMs: 5000 }
    )
    if (movieResult) {
      const detail = await withRetry(
        () => this.getMovieDetail(movieResult.id),
        { maxRetries: 2, initialDelayMs: 800, maxDelayMs: 5000 }
      )
      this.setCache(cacheKey, detail)
      return detail
    }

    // 2. 搜索 TV
    const tvResult = await withRetry(
      () => this.search(title, 'tv', year),
      { maxRetries: 2, initialDelayMs: 800, maxDelayMs: 5000 }
    )
    if (tvResult) {
      const detail = await withRetry(
        () => this.getTvDetail(tvResult.id),
        { maxRetries: 2, initialDelayMs: 800, maxDelayMs: 5000 }
      )
      this.setCache(cacheKey, detail)
      return detail
    }

    // 3. 未找到
    this.setCache(cacheKey, null, 60 * 60 * 1000)
    return null
  } catch (e: any) {
    console.error('[TmdbService] scrape 重试后仍失败:', e?.message)
    throw e  // ← 不再吞错
  }
}
```

### 4.3 withRetry 的 shouldRetry 谓词

`utils/seo/retry.ts:63-100` 现有 `shouldRetry` 仅对网络错误重试，**已自动过滤 4xx/429**（[推断]，未读全文），符合"429 不重试"约束。如未过滤，需补：

```typescript
const shouldRetry = (err: any) => {
  if (err?.response?.status === 429) return false
  if (err?.response?.status >= 400 && err?.response?.status < 500) return false
  return true  // 5xx / 网络错误 / ECONNRESET / ETIMEDOUT
}
```

## 5. 风险

| 风险 | 概率 | 影响 | 缓解 |
|------|------|------|------|
| 重试导致响应延迟 | 中 | 单接口 RT 翻倍（800ms+3.2s+3.2s ≈ 7s） | 仅 5xx/网络错重试，正常路径不变 |
| withRetry 现有签名不匹配 | 低 | 编译失败 | grep `withRetry` 全后端仅 SeoCronService 在用，参考其调用方式 |
| ScrapeController 现有 catch 处理不了 throw | 极低 | 调用 500 | catch 已是 `try/catch (err)` 通用结构，throw 自然落入 catch |

## 6. 验收

- [ ] TMDB API mock 返 5xx，scrape 重试 2 次后 throw
- [ ] TMDB API mock 返 429，scrape 不重试直接 throw
- [ ] 缓存命中时不触发重试
- [ ] 现有单测 `backend/.test/crossPlatformBackend/unit/service/resume.test.ts` 通过
- [ ] `pnpm -C backend/apps/crossPlatformBackend adminBackend:typecheck` 通过
- [ ] `pnpm -C backend/apps/crossPlatformBackend adminBackend:lint` 通过

---

## 附录 A：完整代码片段

### A.1 TmdbService 头部追加

```typescript
import { withRetry } from '@/utils/seo'

// 现有 import 保持不变
```

### A.2 scrape() 完整重写

参见 §4.2。

---

> 文档结束。