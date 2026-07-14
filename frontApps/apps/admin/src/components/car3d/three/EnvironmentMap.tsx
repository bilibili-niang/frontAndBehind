/**
 * 环境贴图组件
 */

import { defineComponent, inject, type Ref, watch, onMounted } from 'vue'
import * as THREE from 'three'
import { useSceneStore } from '@/stores/car3d'
import { useEnvironment } from '@/composables/car3d'

export default defineComponent({
  name: 'EnvironmentMap',
  setup() {
    const sceneStore = useSceneStore()

    // 获取Three.js场景
    const scene = inject<Ref<THREE.Scene | null>>('threeScene')

    if (!scene) {
      console.error('ThreeCanvas scene not provided')
      return
    }

    // 初始化环境管理
    const { environmentConfigs, updateEnvironment, getEnvironmentConfig, getAllEnvironmentConfigs } =
      useEnvironment({
        scene,
        environment: sceneStore.environment as any
      })

    // 监听环境变化
    watch(
      () => sceneStore.environment,
      (newEnv) => {
        updateEnvironment(newEnv)
      },
      { immediate: true }
    )

    return () => null // 3D组件不需要渲染任何DOM
  }
})
