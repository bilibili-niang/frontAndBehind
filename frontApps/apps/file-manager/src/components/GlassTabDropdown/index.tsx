import { defineComponent, computed, PropType } from 'vue'
import { DownOutlined } from '@ant-design/icons-vue'
import { Icon } from '@pkg/ui'
import './index.scss'

interface TabOption {
  value: string
  label: string
  icon: string
}

export default defineComponent({
  name: 'GlassTabDropdown',

  props: {
    modelValue: {
      type: String as PropType<string>,
      required: true
    },
    options: {
      type: Array as PropType<TabOption[]>,
      required: true
    }
  },

  emits: ['update:modelValue', 'change'],

  setup(props, { emit }) {
    const activeInfo = computed(() =>
      props.options.find(item => item.value === props.modelValue)
    )

    function handleMenuClick({ key }: { key: string }) {
      emit('update:modelValue', key)
      emit('change', key)
    }

    return () => (
      <a-dropdown
        trigger={['click']}
        placement="bottomLeft"
        overlayClassName="tab-dropdown-overlay"
        v-slots={{
          overlay: () => (
            <a-menu
              selectedKeys={[props.modelValue]}
              onClick={handleMenuClick}
              class="tab-dropdown__menu"
              items={props.options.map(tab => ({
                key: tab.value,
                label: (
                  <div class="tab-dropdown__menu-item">
                    <Icon name={tab.icon} />
                    <span>{tab.label}</span>
                  </div>
                )
              }))}
            />
          )
        }}
      >
        <button type="button" class="tab-dropdown__trigger">
          <Icon name={activeInfo.value?.icon || 'folder'} />
          <span class="tab-dropdown__label">{activeInfo.value?.label || '选择功能'}</span>
          <DownOutlined />
        </button>
      </a-dropdown>
    )
  }
})
