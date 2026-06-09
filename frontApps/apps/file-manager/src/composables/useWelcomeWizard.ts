import { ref, inject } from 'vue'
import { configApi } from '@/api'
import { message } from '@pkg/ui'

export function useWelcomeWizard() {
  const showWelcomeWizard = ref(false)
  const showSnackbar =
    inject('showSnackbar', null) as
      | ((message: string, type?: 'success' | 'error' | 'warning' | 'info') => void)
      | null

  const notify = (text: string, type: 'success' | 'error' | 'warning' | 'info' = 'info') => {
    if (showSnackbar) {
      showSnackbar(text, type)
      return
    }
    if (type === 'success') message.success(text)
    else if (type === 'error') message.error(text)
    else if (type === 'warning') message.warning(text)
    else message.info(text)
  }

  async function checkFirstTime() {
    try {
      const config = await configApi.loadConfig()

      if (!config || !config.mysql || !config.mysql.host) {
        showWelcomeWizard.value = true
      }
    } catch (error) {
      console.error('Check first time error:', error)
      showWelcomeWizard.value = true
    }
  }

  function onWizardComplete() {
    showWelcomeWizard.value = false
    notify('配置完成，欢迎使用！', 'success')
  }

  return {
    showWelcomeWizard,
    checkFirstTime,
    onWizardComplete
  }
}
