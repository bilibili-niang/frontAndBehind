import { onMounted, onUnmounted, ref } from 'vue'

/**
 * 使用滚动动画的 composable
 * 基于 Intersection Observer 实现元素进入视口时的动画效果
 */
export function useScrollAnimation() {
  const animatedElements = ref<HTMLElement[]>([])

  /**
   * 观察元素进入视口
   */
  const observeElements = () => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('animate-in')
            observer.unobserve(entry.target)
          }
        })
      },
      {
        threshold: 0.1,
        rootMargin: '0px 0px -50px 0px'
      }
    )

    document.querySelectorAll('[data-animate]').forEach((el) => {
      observer.observe(el)
      animatedElements.value.push(el as HTMLElement)
    })
  }

  onMounted(() => {
    requestAnimationFrame(() => {
      observeElements()
    })
  })

  onUnmounted(() => {
    animatedElements.value = []
  })

  return {
    observeElements
  }
}
