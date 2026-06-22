import {defineComponent} from "vue";
import {
  defineRouteMeta
} from "@/router/routeMeta"

import * as antDV from 'ant-design-vue'

import {Button} from '@pkg/ui'

console.log('antDV')
console.log(antDV)

export default defineComponent({
  name: 'TestIndex',
  setup() {
    return () => <div>
      你好
      <Button>
        按钮
      </Button>
    </div>
  }
})

export const routeMeta = defineRouteMeta({
  title: 'other',
  order: 2,
  hideInMenu: true,
  requiresAuth: false,
  pureInterface: true
})
