import { defineComponent } from 'vue'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import UnitConverterPane from '../components/UnitConverterPane/index'
import '@/components/ToolPageShell/toolPlain.scss'

export const routeMeta: RouteMeta = {
  title: '能量转换器',
  description: '焦耳、卡路里、大卡、千瓦时、BTU 等能量单位在线互换，输入即算。',
  keywords: ['能量转换', '能量单位', '焦耳', '卡路里', '千瓦时', 'btu'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** 能量转换器（W2）：UnitConverterPane 薄壳，换算内核见 utils/unitConvert.ts */
export default defineComponent({
  name: 'ToolsEnergyConverter',
  setup() {
    return () => (
      <ToolPageShell title="能量转换器" description="焦耳、卡路里、千瓦时等能量单位在线互换，输入即算。">
        <UnitConverterPane groupKey="energy" />
      </ToolPageShell>
    )
  }
})
