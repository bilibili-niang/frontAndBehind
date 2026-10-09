/**
 * TMDB 海报 URL 构造（走后端图片代理）
 *
 * 背景：image.tmdb.org 在部分网络环境 DNS 污染/连接重置，浏览器直接加载 posterPath 失败。
 * 后端 /api/share/tmdb-image/:path 经 b-cdn 真源/固定 IP/原域名三级上游转发。
 * 这里拼接相对后端 baseURL 的代理地址；baseURL 为空（同源部署）时直接同源路径。
 */
const API_BASE =
  (import.meta as any).env?.VITE_APP_BASE_API ||
  (import.meta as any).env?.VITE_APP_REQUEST_BASE_URL ||
  ((import.meta as any).env?.MODE === 'development' ? (import.meta as any).env?.VITE_APP_PROXY_TARGET : '') ||
  ''

export function tmdbImageUrl(posterPath: string | null | undefined, size = 'w500'): string | null {
  if (!posterPath) return null
  // 完整 URL（如 Bangumi lain 反代海报，国内可直连）原样返回
  if (/^https?:\/\//.test(posterPath)) return posterPath
  // 后端图片代理根相对路径（如豆瓣封面 /api/share/douban-image/...，2026-10-09）拼 baseURL 透传
  if (posterPath.startsWith('/api/')) return `${API_BASE}${posterPath}`
  // TMDB 原生相对路径走 TMDB 代理拼接
  return `${API_BASE}/api/share/tmdb-image/t/p/${size}${posterPath}`
}
