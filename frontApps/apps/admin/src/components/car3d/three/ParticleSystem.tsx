/**
 * 粒子系统组件
 */

import { defineComponent, inject, type Ref, watch, onBeforeUnmount } from 'vue'
import * as THREE from 'three'
import { useInteractionStore, useCarStore } from '@/stores/car3d'
import { useAirflowSimulation } from '@/composables/car3d'

export default defineComponent({
  name: 'ParticleSystem',
  setup() {
    const interactionStore = useInteractionStore()
    const carStore = useCarStore()

    // 获取Three.js场景
    const scene = inject<Ref<THREE.Scene | null>>('threeScene')

    if (!scene) {
      console.error('ThreeCanvas scene not provided')
      return
    }

    // 初始化气流模拟
    const { particles, createParticleSystem, removeParticles, dispose } = useAirflowSimulation({
      scene,
      airflow: interactionStore.airflow as any,
      carGroup: carStore.currentCar as any // 这里需要传递carGroup，暂时用currentCar
    })

    // 清理
    onBeforeUnmount(() => {
      dispose()
    })

    return () => null // 3D组件不需要渲染任何DOM
  }
})
