/**
 * 组件测试页
 * 集中展示 @pkg/ui Button 的 type / color / variant / size / effect 组合
 * 用于肉眼对比不同属性下的视觉表现,以及回归测试
 */
// @ts-nocheck - 临时方案：UI 组件 props 类型不完整（1 处 TS2322 报错），统一在 ui 库重构时再放开
import {defineComponent} from 'vue'
import {
  Button,
  RainbowButton,
  ButtonEffect
} from '@pkg/ui'
import {defineRouteMeta} from '@/router/routeMeta'
import './index.scss'

/**
 * button type 全集
 */
const TYPE_OPTIONS: Array<{
  key: string,
  label: string
}> = [
  {key: 'default', label: 'default'},
  {key: 'primary', label: 'primary'},
  {key: 'dashed', label: 'dashed'},
  {key: 'link', label: 'link'},
  {key: 'text', label: 'text'},
  {key: 'danger', label: 'danger'}
]

/**
 * size 全集
 */
const SIZE_OPTIONS: Array<{
  key: any,
  label: string
}> = [
  {key: 'x-small', label: 'x-small'},
  {key: 'small', label: 'small'},
  {key: 'default', label: 'default'},
  {key: 'large', label: 'large'},
  {key: 'x-large', label: 'x-large'}
]

/**
 * variant 全集
 */
const VARIANT_OPTIONS: Array<{
  key: any,
  label: string
}> = [
  {key: 'text', label: 'text'},
  {key: 'flat', label: 'flat'},
  {key: 'elevated', label: 'elevated'},
  {key: 'tonal', label: 'tonal'},
  {key: 'outlined', label: 'outlined'},
  {key: 'plain', label: 'plain'}
]

/**
 * 液态玻璃效果开关
 */
const EFFECT_OPTIONS: Array<{
  key: any,
  label: string
}> = [
  {key: 'default', label: 'default'},
  {key: 'liquid-glass', label: 'liquid-glass'}
]

export default defineComponent({
  name: 'ComponentsTest',
  setup() {
    /**
     * 通用 section 标题渲染
     */
    const renderTitle = (text: string) => <h3
      class="components-test__title">{text}</h3>
    
    /**
     * 通用一行按钮组渲染
     */
    const renderRow = (label: string, children: any) => (
      <div class="components-test__row">
        <div
          class="components-test__row-label">{label}</div>
        <div
          class="components-test__row-buttons">{children}</div>
      </div>
    )
    
    return () => (
      <div class="components-test">
        <h2
          class="components-test__heading">Button
          组件测试</h2>
        
        {/* type 全集 */}
        {renderTitle('type')}
        {renderRow('type 全集', TYPE_OPTIONS.map(opt => (
          <Button key={opt.key}
                  type={opt.key as any}>{opt.label}</Button>
        )))}
        
        {/* size 全集 */}
        {renderTitle('size')}
        {renderRow('size 全集', SIZE_OPTIONS.map(opt => (
          <Button key={opt.key} type="primary"
                  size={opt.key}>{opt.label}</Button>
        )))}
        
        {/* variant 全集 */}
        {renderTitle('variant')}
        {renderRow('variant 全集', VARIANT_OPTIONS.map(opt => (
          <Button key={opt.key}
                  variant={opt.key}>{opt.label}</Button>
        )))}
        
        {/* variant + color 组合 */}
        {renderTitle('variant + color')}
        {renderRow('color=primary', VARIANT_OPTIONS.map(opt => (
          <Button key={opt.key} color="primary"
                  variant={opt.key}>primary
            / {opt.label}</Button>
        )))}
        {renderRow('color=danger', VARIANT_OPTIONS.map(opt => (
          <Button key={opt.key} color="danger"
                  variant={opt.key}>danger
            / {opt.label}</Button>
        )))}
        
        {/* effect 液态玻璃 */}
        {renderTitle('effect (液态玻璃)')}
        {renderRow('effect 全集', EFFECT_OPTIONS.map(opt => (
          <Button key={opt.key} type="primary"
                  effect={opt.key}>{opt.label}</Button>
        )))}
        
        {/* 状态 */}
        {renderTitle('状态')}
        {renderRow('loading / disabled', [
          <Button key="loading" type="primary"
                  loading>loading</Button>,
          <Button key="disabled" type="primary"
                  disabled>disabled</Button>,
          <Button key="both" type="primary"
                  loading disabled>loading +
            disabled</Button>
        ])}
        
        {/* 复合组件 */}
        {renderTitle('复合组件')}
        {renderRow('RainbowButton / ButtonEffect', [
          <RainbowButton key="rainbow"
                         type="primary">RainbowButton</RainbowButton>,
          <ButtonEffect key="effect"
                        type="primary">ButtonEffect</ButtonEffect>
        ])}
      </div>
    )
  }
})

/**
 * 路由元信息
 * @pkg/core 的 router 自动 glob 读取所有 view 文件的 routeMeta 导出
 * 缺失会导致页面加载报 "does not provide an export named 'routeMeta'" 错误
 *
 * pureInterface: true 触发 MainLayout 隐藏 SidebarMenu 但保留顶部栏
 * (用于测试页等需要全宽展示但仍要保留导航/返回的场景)
 */
export const routeMeta = defineRouteMeta({
  title: '组件测试页',
  order: 1,
  hideInMenu: true,
  requiresAuth: false,
  pureInterface: true
})
