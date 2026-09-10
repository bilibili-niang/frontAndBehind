import './styles/settings.scss'
import { PREFIX_CLS } from '@pkg/config'
import { ConfigProvider } from 'ant-design-vue'
import message from './components/message'
import Icon from './components/icon'
import InputNumber from './components/inputNumber'
import Slider from './components/slider'

// 不再调用 ConfigProvider.config({ prefixCls })，该 API 在 antd v4 已被弃用。
// prefix 切换统一由 <ConfigProvider prefixCls={PREFIX_CLS}> 在 BaseApp 中提供。
// 这里仅保留运行时占位以兼容仍引用 PREFIX_CLS 的旧模块：
void PREFIX_CLS
void ConfigProvider

export { default as Button } from './components/button/index'
export { default as RainbowButton } from './components/rainbowButton/index'
export { default as ButtonEffect } from './components/buttonEffect/index'

export { default as Menu } from './components/menu/index'
export { default as Input } from './components/input/index'
export { default as List } from './components/list/index'
export { default as ListItem } from './components/listItem/index'
export { default as ListItemSubtitle } from './components/listItemSubtitle/index'
export { default as ListItemTitle } from './components/listItemTitle/index'
export { default as Modal } from './components/modal/index'
export { default as SourceView } from './components/sourceViewer/index'
export { default as ScrollTab, ScrollTabItem } from './components/scrollTab'
export { default as Select } from './components/select'
export { default as TimePicker } from './components/timePicker'
export type { TimePickerProps } from './components/timePicker'
export { default as ThemeSwitch } from './components/themeSwitch'
export { default as Switch } from './components/switch'
export {
  Checkbox as UiCheckbox,
  CheckboxGroup as UiCheckboxGroup
} from './components/checkbox'
export { default as Empty } from './components/empty'
export { default as EmptyImage } from './components/empty/Image'
export { default as Tabs, TabPane } from './components/tabs'
export { default as PropertyTabs } from './components/propertyTabs'
export { default as ScrollContainer } from './components/scrollContainer'
export { default as Tag } from './components/tag'
export { default as InfoList } from './components/infoList'
export { default as JsonView } from './components/json-view'
export { default as Radio } from './components/radio'
export { default as TestFloat } from './components/test-float'
export { default as ColorPicker } from './components/colorPicker'
export { default as UploadImage } from './components/uploadImage'
export { default as ExpandList } from './components/expandList'
export { default as UiAntIcon } from './components/ant-icon'
export { default as Tooltip } from './components/tooltip'
export { default as Card } from './components/card/index'
export { default as ResourceCard } from './components/resource-card'
export { default as PosterCard } from './components/poster-card'
export { default as Transfer } from './components/transfer/index'
export { default as Table } from './components/table/index'
export { default as Spin } from './components/spin/index'
export { default as Popover } from './components/popover/index'
export { default as UserDropdown } from './components/userDropdown/index'

export {
  ConfigProvider,
  message,
  Icon,
  InputNumber,
  Slider
}

export { AntIcons, UiIconLibrary } from './icons'

export const Result = (nodeContent: any) => {
  return nodeContent
}
export * from 'ant-design-vue'

// 装修组件的封装
export { default as DeckImage } from './deck/deckImage'
export { default as DoodleDecorations } from './components/doodle-decorations/index'
export { registerPlugins } from './plugins'

// 交互 composables
export { useCardTilt } from './composables/use-card-tilt'
