import { defineComponent, onBeforeUnmount, ref } from 'vue'
import { Button, Tag } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '@/components/ToolPageShell/index'
import '@/components/ToolPageShell/toolPlain.scss'
import './index.scss'
import { downloadBlob, downloadDataUrl } from '../utils/download'

export const routeMeta: RouteMeta = {
  title: '摄像头录制',
  description: '摄像头拍照与录制（需浏览器授权，拒绝时给出降级指引），画面不出浏览器。',
  keywords: ['摄像头', '录制', '拍照', 'camera'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

/** 摄像头录制（W4 D 类）：getUserMedia + MediaRecorder；权限拒绝降级提示（FR-D7） */
export default defineComponent({
  name: 'ToolsCameraRecorder',
  setup() {
    const videoRef = ref<HTMLVideoElement | null>(null)
    const streamRef = ref<MediaStream | null>(null)
    const recorderRef = ref<MediaRecorder | null>(null)
    const chunksRef = ref<Blob[]>([])
    const active = ref(false)
    const recording = ref(false)
    const error = ref('')
    const photoUrl = ref('')
    const videoUrl = ref('')
    // 录像 Blob 引用：videoUrl 只用于预览，下载直接走 downloadBlob（自动 revoke）
    let lastVideoBlob: Blob | null = null

    const start = async () => {
      error.value = ''
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
        streamRef.value = stream
        active.value = true
        requestAnimationFrame(() => {
          if (videoRef.value) {
            videoRef.value.srcObject = stream
            void videoRef.value.play()
          }
        })
      } catch (e) {
        const err = e as DOMException
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          error.value = '摄像头权限被拒绝：请点击地址栏锁图标 → 允许摄像头后重试'
        } else if (err.name === 'NotFoundError') {
          error.value = '未检测到摄像头设备'
        } else {
          error.value = `无法启动摄像头：${err.message}`
        }
      }
    }

    const stop = () => {
      if (recorderRef.value?.state === 'recording') recorderRef.value.stop()
      streamRef.value?.getTracks().forEach((track) => track.stop())
      streamRef.value = null
      active.value = false
      recording.value = false
    }

    const capturePhoto = () => {
      const video = videoRef.value
      if (!video) return
      const canvas = document.createElement('canvas')
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.drawImage(video, 0, 0)
      photoUrl.value = canvas.toDataURL('image/png')
    }

    const toggleRecord = () => {
      if (!streamRef.value) return
      if (recording.value) {
        recorderRef.value?.stop()
        recording.value = false
        return
      }
      try {
        const recorder = new MediaRecorder(streamRef.value)
        chunksRef.value = []
        recorder.ondataavailable = (event) => {
          if (event.data.size > 0) chunksRef.value.push(event.data)
        }
        recorder.onstop = () => {
          const blob = new Blob(chunksRef.value, { type: 'video/webm' })
          lastVideoBlob = blob
          // 重新录制会覆盖预览地址，旧 blob URL 先释放，避免泄漏
          if (videoUrl.value) URL.revokeObjectURL(videoUrl.value)
          videoUrl.value = URL.createObjectURL(blob)
        }
        recorder.start()
        recorderRef.value = recorder
        recording.value = true
      } catch (e) {
        error.value = `录制启动失败：${(e as Error).message}`
      }
    }

    const downloadPhoto = () => {
      if (!photoUrl.value) return
      downloadDataUrl(photoUrl.value, `photo-${Date.now()}.png`)
    }

    const downloadVideo = () => {
      if (!lastVideoBlob) return
      downloadBlob(lastVideoBlob, `record-${Date.now()}.webm`)
    }

    onBeforeUnmount(() => {
      stop()
      if (videoUrl.value) URL.revokeObjectURL(videoUrl.value)
    })

    return () => (
      <ToolPageShell title="摄像头录制" description="拍照/录像全程本地处理，不上传任何画面。">
        <div class="tool-plain__panel">
          {error.value ? <div class="transform-pane__error" role="alert">{error.value}</div> : null}
          {!active.value ? (
            <Button type="primary" onClick={start}>启动摄像头</Button>
          ) : (
            <>
              <video ref={videoRef} class="camera-pane__video" muted playsinline />
              <div class="tool-plain__divider" />
              <div class="tool-plain__controls">
                <Button onClick={capturePhoto}>拍照</Button>
                <Button type="primary" danger={recording.value} onClick={toggleRecord}>
                  {recording.value ? '停止录制' : '开始录制'}
                </Button>
                {recording.value ? <Tag color="red">录制中…</Tag> : null}
                <Button onClick={stop}>关闭摄像头</Button>
              </div>
            </>
          )}
          {photoUrl.value ? (
            <>
              <div class="tool-plain__divider" />
              <span class="tool-plain__label">照片</span>
              <div class="svg-pane__preview"><img src={photoUrl.value} alt="拍摄照片" /></div>
              <Button onClick={downloadPhoto}>下载照片</Button>
            </>
          ) : null}
          {videoUrl.value ? (
            <>
              <div class="tool-plain__divider" />
              <span class="tool-plain__label">录像（WebM）</span>
              <video class="camera-pane__video" src={videoUrl.value} controls />
              <Button onClick={downloadVideo}>下载录像</Button>
            </>
          ) : null}
        </div>
      </ToolPageShell>
    )
  }
})
