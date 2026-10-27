/**
 * Share 类型 · misc：文件播放地址 / 夸克播放配置 / 举报
 * （2026-10-27 自单文件 types.ts 按域拆分，类型定义逐字搬移）
 */

export interface ShareFilePlayUrl {
  /** 后端流代理端点（浏览器直连 CDN 失败时 onError 降级用） */
  proxyUrl: string;
  /** 夸克 CDN 原画直链（浏览器登录夸克时自动携带凭据直连，流量不过服务器） */
  directUrl: string;
  name: string;
  duration: number | null;
  resolution: string | null;
}

export interface QuarkPlayConfigStatus {
  configured: boolean;
  cookiePreview: string;
  updatedAt: string | null;
}

export interface ShareReportItem {
  id: string;
  reportShareId: string;
  reportType: string;
  reason: string;
  contact: string | null;
  status: number;
  handleNote: string | null;
  createdAt: string;
  /** 关联资源快照（后台列表展示用，后端富化） */
  share?: { id: string; title: string; url: string; platform: string } | null;
}
