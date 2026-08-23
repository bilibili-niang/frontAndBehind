/**
 * 相机控制和视角切换
 */

import { watch, type Ref } from 'vue'
import * as THREE from 'three'
import gsap from 'gsap'
import type { CameraViewType, CameraPosition } from '@/types/car3d'

export interface UseCameraControlOptions {
  camera: Ref<THREE.PerspectiveCamera | null>
  controls: Ref<any | null> // OrbitControls
  cameraView: Ref<CameraViewType>
}

export function useCameraControl(options: UseCameraControlOptions) {
  const { camera, controls, cameraView } = options

  // 预设视角配置
  const viewPresets: Record<CameraViewType, CameraPosition> = {
    default: {
      position: [5, 2, 5],
      target: [0, 0.5, 0],
      fov: 45
    },
    driver: {
      position: [-0.3, 1.5, 0.5],
      target: [0, 1.2, 2],
      fov: 60
    },
    engine: {
      position: [0, 2.5, 2.5],
      target: [0, 0.8, 2],
      fov: 50
    },
    undercarriage: {
      position: [0, 0.3, -1],
      target: [0, 0, 0],
      fov: 60
    },
    exploded: {
      position: [6, 3, 6],
      target: [0, 1, 0],
      fov: 50
    },
    driving: {
      position: [0, 1.8, -4],
      target: [0, 1, -8],
      fov: 50
    }
  }

  // 切换视角
  const switchView = (viewType: CameraViewType, duration = 0.6) => {
    if (!camera.value || !controls.value) return

    const preset = viewPresets[viewType]
    if (!preset) return

    // 临时禁用控制器自动旋转
    const wasAutoRotating = controls.value.autoRotate
    controls.value.autoRotate = false

    // 动画过渡到目标位置
    gsap.to(camera.value.position, {
      x: preset.position[0],
      y: preset.position[1],
      z: preset.position[2],
      duration,
      ease: 'power3.inOut',
      onUpdate: () => {
        camera.value!.updateProjectionMatrix()
      }
    })

    // 动画过渡到目标看向点
    gsap.to(controls.value.target, {
      x: preset.target[0],
      y: preset.target[1],
      z: preset.target[2],
      duration,
      ease: 'power3.inOut',
      onComplete: () => {
        controls.value.update()
        // 恢复自动旋转
        controls.value.autoRotate = wasAutoRotating
      }
    })

    // 如果有FOV变化
    if (preset.fov && camera.value.fov !== preset.fov) {
      gsap.to(camera.value, {
        fov: preset.fov,
        duration,
        ease: 'power3.inOut',
        onUpdate: () => {
          camera.value!.updateProjectionMatrix()
        }
      })
    }
  }

  // 监听视角变化
  watch(cameraView, (newView) => {
    switchView(newView)
  })

  // 获取当前视角配置
  const getCurrentViewPreset = (): CameraPosition => {
    return viewPresets[cameraView.value]
  }

  // 重置到默认视角
  const resetToDefault = () => {
    switchView('default')
  }

  return {
    viewPresets,
    switchView,
    getCurrentViewPreset,
    resetToDefault
  }
}
