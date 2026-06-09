import { ref, watch, readonly } from 'vue'
import { GRID_COLUMN_OPTIONS, DEFAULT_GRID_COLUMNS } from '../constants'

export type ListLayoutMode = 'table' | 'grid'

export interface ListLayoutConfig {
  enabled: boolean
  mode: ListLayoutMode
  gridColumns: number
  gridColumnOptions: number[]
  persistKey?: string
}

export interface UseListLayoutOptions {
  persistKey?: string
  defaultMode?: ListLayoutMode
  defaultGridColumns?: number
  gridColumnOptions?: number[]
}

function readPersistedValue<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (raw) {
      return JSON.parse(raw) as T
    }
  } catch {}
  return fallback
}

function persistValue(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}

export function useListLayout(options: UseListLayoutOptions = {}) {
  const {
    persistKey = 'file-manager:list-layout-preference',
    defaultMode = 'table',
    defaultGridColumns = DEFAULT_GRID_COLUMNS,
    gridColumnOptions = GRID_COLUMN_OPTIONS
  } = options

  const persisted = readPersistedValue<{ mode: ListLayoutMode; gridColumns: number }>(persistKey, {
    mode: defaultMode,
    gridColumns: defaultGridColumns
  })

  const mode = ref<ListLayoutMode>(persisted.mode)
  const gridColumns = ref<number>(
    gridColumnOptions.includes(persisted.gridColumns) ? persisted.gridColumns : defaultGridColumns
  )

  watch([mode, gridColumns], () => {
    persistValue(persistKey, { mode: mode.value, gridColumns: gridColumns.value })
  })

  function setMode(newMode: ListLayoutMode) {
    mode.value = newMode
  }

  function toggleMode() {
    mode.value = mode.value === 'table' ? 'grid' : 'table'
  }

  function setGridColumns(columns: number) {
    if (gridColumnOptions.includes(columns)) {
      gridColumns.value = columns
    }
  }

  function isTable(): boolean {
    return mode.value === 'table'
  }

  function isGrid(): boolean {
    return mode.value === 'grid'
  }

  const config = ref<ListLayoutConfig>({
    enabled: true,
    mode: mode.value,
    gridColumns: gridColumns.value,
    gridColumnOptions,
    persistKey
  })

  watch([mode, gridColumns], () => {
    config.value = {
      ...config.value,
      mode: mode.value,
      gridColumns: gridColumns.value
    }
  })

  return {
    mode: readonly(mode),
    gridColumns: readonly(gridColumns),
    config: readonly(config),
    gridColumnOptions,
    setMode,
    toggleMode,
    setGridColumns,
    isTable,
    isGrid
  }
}
