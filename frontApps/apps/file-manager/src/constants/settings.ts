export const SCHEDULE_OPTIONS = [
  { label: '每天凌晨 2 点', value: '0 2 * * *' },
  { label: '每天凌晨 3 点', value: '0 3 * * *' },
  { label: '每天凌晨 4 点', value: '0 4 * * *' },
  { label: '每天中午 12 点', value: '0 12 * * *' },
  { label: '每天晚上 8 点', value: '0 20 * * *' }
] as const

export const DATABASE_MAINTENANCE_LIMITS = {
  searchHistoryLimit: 1000,
  debugLogsLimit: 2000,
  calculatorHistoryLimit: 500,
  qrcodeHistoryLimit: 500,
  fileAccessHistoryLimit: 1000,
  vacuum: true
} as const

export const FILE_OPEN_VIEWER_LABELS = {
  editor: '文本编辑器',
  image: '图片查看器',
  pdf: 'PDF查看器',
  docx: 'DOCX查看器',
  media: '媒体播放器'
} as const

export const FILE_OPEN_VIEWER_OPTIONS = [
  { label: '文本编辑器', value: 'editor' },
  { label: '图片查看器', value: 'image' },
  { label: 'PDF查看器', value: 'pdf' },
  { label: 'DOCX查看器', value: 'docx' },
  { label: '媒体播放器', value: 'media' }
] as const

export const FILE_OPEN_COLUMNS = [
  { title: '扩展名', dataIndex: 'extension', key: 'extension', width: 100 },
  { title: '打开方式', key: 'open_method', width: 120 },
  { title: '内部查看器', key: 'internal_viewer', width: 140 },
  { title: '操作', key: 'actions', width: 280 }
] as const
