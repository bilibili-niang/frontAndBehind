import { defineComponent, ref, watch, PropType, computed } from 'vue'
import { debounce } from 'lodash-es'
import { Input, Tag } from '@pkg/ui'

/**
 * 搜索语法解析结果接口
 */
export interface ParsedQuery {
  keywords: string[]
  extensions?: string[]
  sizeRange?: { min?: number; max?: number }
  dateRange?: { from?: string; to?: string }
  pathPattern?: string
  isRegex: boolean
  regexPattern?: string
}

/**
 * SearchBox 组件 Props
 */
export interface SearchBoxProps {
  modelValue: string
  loading?: boolean
  placeholder?: string
  showAdvancedFilters?: boolean
  debounceDelay?: number
}

/**
 * SearchBox 组件 Emits
 */
export interface SearchBoxEmits {
  (e: 'update:modelValue', value: string): void
  (e: 'search', query: string): void
  (e: 'clear'): void
  (e: 'focus'): void
  (e: 'blur'): void
}

export default defineComponent({
  name: 'SearchBox',

  props: {
    modelValue: {
      type: String,
      required: true
    },
    loading: {
      type: Boolean,
      default: false
    },
    placeholder: {
      type: String,
      default: '搜索文件... 支持语法：ext:pdf size:>10mb'
    },
    showAdvancedFilters: {
      type: Boolean,
      default: true
    },
    debounceDelay: {
      type: Number,
      default: 300
    }
  },

  emits: ['update:modelValue', 'search', 'clear', 'focus', 'blur'],

  setup(props, { emit }) {
    const internalValue = ref(props.modelValue)
    const isFocused = ref(false)

    const parsedQuery = computed<ParsedQuery>(() => {
      return parseSearchQuery(internalValue.value)
    })

    const hasAdvancedSyntax = computed(() => {
      const { extensions, sizeRange, dateRange, pathPattern, isRegex } = parsedQuery.value
      return !!(extensions?.length || sizeRange || dateRange || pathPattern || isRegex)
    })

    function parseSearchQuery(query: string): ParsedQuery {
      const result: ParsedQuery = { keywords: [], isRegex: false }
      if (!query.trim()) return result

      const parts = query.split(/\s+/).filter(Boolean)
      for (const part of parts) {
        if (part.startsWith('regex:')) {
          result.isRegex = true
          result.regexPattern = part.slice(6)
          continue
        }

        if (part.toLowerCase().startsWith('ext:')) {
          const exts = part.slice(4).split(',').map(e => e.trim().toLowerCase())
          result.extensions = [...(result.extensions || []), ...exts]
          continue
        }

        const sizeMatch = part.match(/^size:(<|>|)?(\d+(?:\.\d+)?)(kb|mb|gb|tb)?$/i)
        if (sizeMatch) {
          const operator = sizeMatch[1] || ''
          const value = parseFloat(sizeMatch[2])
          const unit = (sizeMatch[3] || 'mb').toLowerCase()
          let bytes = value
          switch (unit) {
            case 'kb': bytes *= 1024; break
            case 'mb': bytes *= 1024 * 1024; break
            case 'gb': bytes *= 1024 * 1024 * 1024; break
            case 'tb': bytes *= 1024 * 1024 * 1024 * 1024; break
          }
          if (!result.sizeRange) result.sizeRange = {}
          if (operator === '<') result.sizeRange.max = bytes
          else if (operator === '>') result.sizeRange.min = bytes
          else {
            result.sizeRange.min = bytes * 0.9
            result.sizeRange.max = bytes * 1.1
          }
          continue
        }

        if (part.toLowerCase().startsWith('date:')) {
          const dateStr = part.slice(5)
          if (!result.dateRange) result.dateRange = {}
          if (dateStr === 'today') {
            const today = new Date()
            result.dateRange.from = today.toISOString().split('T')[0]
            today.setDate(today.getDate() + 1)
            result.dateRange.to = today.toISOString().split('T')[0]
          } else if (dateStr === 'yesterday') {
            const yesterday = new Date()
            yesterday.setDate(yesterday.getDate() - 1)
            result.dateRange.from = yesterday.toISOString().split('T')[0]
            result.dateRange.to = yesterday.toISOString().split('T')[0]
          } else if (dateStr.startsWith('>')) {
            result.dateRange.from = dateStr.slice(1)
          } else if (dateStr.startsWith('<')) {
            result.dateRange.to = dateStr.slice(1)
          } else {
            result.dateRange.from = dateStr
            result.dateRange.to = dateStr
          }
          continue
        }

        if (part.toLowerCase().startsWith('path:')) {
          result.pathPattern = part.slice(5)
          continue
        }

        if (part.includes('*') || part.includes('?')) {
          result.keywords.push(part.replace(/\*/g, '%').replace(/\?/g, '_'))
        } else {
          result.keywords.push(part)
        }
      }
      return result
    }

    const debouncedSearch = debounce((value: string) => {
      emit('update:modelValue', value)
      emit('search', value)
    }, props.debounceDelay)

    function handleInput(e: any) {
      const value = e?.target?.value ?? e
      internalValue.value = value
      debouncedSearch(value)
    }

    function handleKeydown(event: KeyboardEvent) {
      if (event.key === 'Enter') {
        event.preventDefault()
        debouncedSearch.cancel()
        emit('update:modelValue', internalValue.value)
        emit('search', internalValue.value)
      } else if (event.key === 'Escape') {
        handleClear()
      }
    }

    function handleClear() {
      internalValue.value = ''
      emit('update:modelValue', '')
      emit('clear')
    }

    function handleFocus() {
      isFocused.value = true
      emit('focus')
    }

    function handleBlur() {
      isFocused.value = false
      emit('blur')
    }

    watch(() => props.modelValue, (newVal) => {
      if (newVal !== internalValue.value) {
        internalValue.value = newVal
      }
    })

    return () => (
      <div class={['search-box', { 'search-box--focused': isFocused.value }]}>
        <Input.Search
          value={internalValue.value}
          onInput={handleInput}
          placeholder={props.placeholder}
          loading={props.loading}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onKeydown={handleKeydown}
          class="search-input"
        />

        {hasAdvancedSyntax.value && (
          <div class="syntax-hint">
            <Tag color="blue" style={{ marginRight: '4px' }}>
              高级语法已启用
            </Tag>
            {parsedQuery.value.extensions && (
              <Tag color="green" style={{ marginRight: '4px' }}>
                ext: {parsedQuery.value.extensions.join(', ')}
              </Tag>
            )}
            {parsedQuery.value.sizeRange && (
              <Tag color="orange">
                size: {parsedQuery.value.sizeRange.min ? `>${formatSize(parsedQuery.value.sizeRange.min)}` : ''}{parsedQuery.value.sizeRange.max ? `<${formatSize(parsedQuery.value.sizeRange.max)}` : ''}
              </Tag>
            )}
          </div>
        )}
      </div>
    )
  }
})

function formatSize(bytes: number): string {
  if (!bytes) return '0B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let i = 0
  while (bytes >= 1024 && i < units.length - 1) {
    bytes /= 1024
    i++
  }
  return `${bytes.toFixed(1)}${units[i]}`
}
