import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { initGlobalStyles } from './styles/global-styles'
import { Button, Modal, registerPlugins } from '@pkg/ui'
import * as antd from 'ant-design-vue'
import { initDevConsoleCapture } from './api/client'

const app = createApp(App)

initGlobalStyles()
  .catch((error) => {
    console.error('[file-manager] initGlobalStyles failed:', error)
  })
  .finally(() => {
    initDevConsoleCapture()
    app.use(createPinia())
    app.use(router)
    registerPlugins(app)
    app.component('Button', Button)
    app.component('Modal', Modal)

    // 全局注册 ice-* 前缀组件（保留 antd 原生能力同时让 ConfigProvider prefixCls=ice 生效）
    const ICE_COMPONENTS = [
      'Dropdown', 'Menu', 'MenuItem', 'Tabs', 'TabPane',
      'Input', 'InputPassword', 'InputNumber', 'InputGroup', 'InputSearch', 'Textarea',
      'Select', 'SelectOption', 'Option', 'Form', 'FormItem',
      'Table', 'TableColumn', 'TableColumnGroup',
      'Card', 'Row', 'Col',
      'Alert', 'List', 'ListItem', 'Tag', 'Spin',
      'Radio', 'RadioGroup', 'RadioButton', 'Checkbox', 'CheckboxGroup',
      'Divider', 'Collapse', 'CollapsePanel', 'Space',
      'Upload', 'Switch', 'Result', 'Progress',
      'Tooltip', 'Popover', 'Popconfirm', 'Drawer',
      'Empty', 'Steps', 'Step', 'Badge', 'Avatar',
      'Pagination', 'Descriptions', 'DescriptionsItem',
      'Statistic', 'Skeleton', 'Image', 'ConfigProvider'
    ]
    ICE_COMPONENTS.forEach((name) => {
      const Comp = (antd as any)[name]
      if (Comp) app.component(`ice${name}`, Comp)
    })

    app.mount('#app')
  })
