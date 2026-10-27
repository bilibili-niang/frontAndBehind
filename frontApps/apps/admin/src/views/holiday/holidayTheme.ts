// 中国传统/现代节日主色调
const FESTIVAL_COLORS: Record<string, string> = {
  元旦: '#ef4444',
  春节: '#dc2626',
  元宵节: '#f59e0b',
  清明节: '#10b981',
  劳动节: '#0d9488',
  端午节: '#16a34a',
  七夕节: '#ec4899',
  中秋节: '#f59e0b',
  重阳节: '#ea580c',
  国庆节: '#dc2626',
  中秋: '#f59e0b',
  国庆: '#dc2626'
}

// 注入节日主色到 Holiday 对象
export function getAccent(name: string): string {
  return FESTIVAL_COLORS[name] || ''
}

const FESTIVAL_ACCENT_CLASSES: Record<string, string> = {
  元旦: 'holiday-page__card--accent-danger',
  春节: 'holiday-page__card--accent-danger',
  元宵节: 'holiday-page__card--accent-warning',
  清明节: 'holiday-page__card--accent-success',
  劳动节: 'holiday-page__card--accent-teal',
  端午节: 'holiday-page__card--accent-success',
  七夕节: 'holiday-page__card--accent-pink',
  中秋节: 'holiday-page__card--accent-warning',
  重阳节: 'holiday-page__card--accent-orange',
  国庆节: 'holiday-page__card--accent-danger',
  中秋: 'holiday-page__card--accent-warning',
  国庆: 'holiday-page__card--accent-danger'
}

export function getAccentClass(name: string): string {
  return FESTIVAL_ACCENT_CLASSES[name] || 'holiday-page__card--accent-primary'
}
