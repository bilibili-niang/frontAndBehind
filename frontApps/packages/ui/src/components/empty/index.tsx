import { defineComponent } from 'vue'
import { Empty } from 'ant-design-vue'
import EmptyImage from './Image'
import './index.scss'

// 包装 ant-design-vue Empty：统一替换默认"文档"插图为本项目自定义插图
// image 为 slot / 具名图片时保持原行为，仅默认 PRESENTED_IMAGE_SIMPLE/DEFAULT 换图
export default defineComponent({
  name: 'IceEmpty',
  inheritAttrs: false,
  setup(_, { slots, attrs }) {
    return () => (
      <Empty {...attrs} v-slots={{ ...slots, image: slots.image || (() => <EmptyImage />) }} />
    )
  }
})
