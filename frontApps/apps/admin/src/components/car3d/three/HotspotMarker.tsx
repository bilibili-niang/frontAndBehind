/**
 * 热点标注组件
 */

import { defineComponent, inject, type Ref, watch, onMounted, onBeforeUnmount } from 'vue'
import * as THREE from 'three'
import { useCarStore, useInteractionStore } from '@/stores/car3d'
import type { Hotspot } from '@/types/car3d'

export default defineComponent({
  name: 'HotspotMarker',
  setup() {
    const carStore = useCarStore()
    const interactionStore = useInteractionStore()

    // 获取Three.js场景
    const scene = inject<Ref<THREE.Scene | null>>('threeScene')

    if (!scene) {
      console.error('ThreeCanvas scene not provided')
      return
    }

    // 热点标记对象
    const hotspotMarkers: THREE.Mesh[] = []

    // 创建热点标记
    const createHotspotMarker = (hotspot: Hotspot) => {
      // 创建球体标记
      const geometry = new THREE.SphereGeometry(0.08, 16, 16)
      const material = new THREE.MeshStandardMaterial({
        color: 0x00d4ff,
        emissive: 0x00d4ff,
        emissiveIntensity: 0.5,
        transparent: true,
        opacity: 0.8
      })

      const marker = new THREE.Mesh(geometry, material)
      marker.position.set(...hotspot.position)
      marker.userData = { hotspotId: hotspot.id, hotspot }

      // 添加呼吸动画
      const animate = () => {
        const time = Date.now() * 0.001
        const scale = 1 + Math.sin(time * 2) * 0.2
        marker.scale.set(scale, scale, scale)
        material.opacity = 0.6 + Math.sin(time * 2) * 0.4
        requestAnimationFrame(animate)
      }
      animate()

      return marker
    }

    // 更新热点标记
    const updateHotspotMarkers = () => {
      if (!scene.value || !carStore.currentCar) return

      // 移除旧标记
      hotspotMarkers.forEach((marker) => {
        scene.value!.remove(marker)
        marker.geometry.dispose()
        ;(marker.material as THREE.Material).dispose()
      })
      hotspotMarkers.length = 0

      // 创建新标记
      carStore.currentCarHotspots.forEach((hotspot) => {
        const marker = createHotspotMarker(hotspot)
        scene.value!.add(marker)
        hotspotMarkers.push(marker)
      })
    }

    // 监听车型变化
    watch(
      () => carStore.currentCar,
      () => {
        updateHotspotMarkers()
      },
      { immediate: true }
    )

    // 清理
    onBeforeUnmount(() => {
      hotspotMarkers.forEach((marker) => {
        scene.value?.remove(marker)
        marker.geometry.dispose()
        ;(marker.material as THREE.Material).dispose()
      })
    })

    return () => null // 3D组件不需要渲染任何DOM
  }
})
