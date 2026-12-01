import { defineComponent } from 'vue'
import { UserDropdown } from '@pkg/ui'
import ThemeToggle from '../themeToggle'
import ThemeColorPicker from '../themeColorPicker'
import { useUserDropdown } from '@/composables/useUserDropdown'

/**
 * 应用级用户下拉菜单
 * LandingHeader 和 MainLayout 共用此组件
 */
export default defineComponent({
  name: 'AppUserDropdown',
  props: {
    // 宿主可追加菜单项（如 MainLayout 的专注模式入口），落地页不传保持原样
    extraMenuItems: {
      type: Array as () => { label: string, onClick: () => void, danger?: boolean }[],
      default: () => []
    }
  },
  setup(props) {
    const { auth, userName, avatar, initials, menuItems } = useUserDropdown()
    const allMenuItems = () => [...menuItems.value, ...props.extraMenuItems]

    return () =>
      auth.isLogin ? (
        <UserDropdown
          userName={userName.value}
          avatar={avatar.value}
          initials={initials.value}
          menuItems={allMenuItems()}
          v-slots={{
            infoRight: () => (
              <>
                <ThemeToggle />
                <ThemeColorPicker />
              </>
            )
          }}
        />
      ) : null
  }
})
