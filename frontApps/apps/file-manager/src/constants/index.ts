/**
 * 常量统一入口
 */

export {
  FILE_CATEGORIES,
  EXTENSION_TO_CATEGORY,
  FILE_TYPE_OPTIONS,
  type FileCategory
} from './file'

export {
  API_BASE_URL,
  API_ENDPOINTS,
  DEFAULT_PAGE_SIZE,
  MAX_HISTORY_ITEMS
} from './api'

export {
  SNACKBAR_DURATION,
  DEBOUNCE_DELAY,
  PREVIEW_DELAY,
  FILE_ICON_SIZE
} from './ui'

export {
  DEV_PATH,
  ECHO_TAB_PATHS,
  NON_ECHO_TAB_PATHS,
  ALL_TAB_PATHS,
  isEchoTabPath,
  isValidTabPath,
  isDevPath,
  getValidEchoPath,
  type EchoTabPath,
  type NonEchoTabPath,
  type TabPath
} from './tabs'
