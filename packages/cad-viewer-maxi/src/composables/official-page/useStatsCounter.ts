import { onMounted, onUnmounted, type Ref,ref } from 'vue'

export interface StatItem {
  value: number
  suffix: string
  label: string
}

export function useStatsCounter(
  statsRef: Ref<HTMLElement | null>,
  targetStats: StatItem[],
) {
  const animatedStats = ref<number[]>(targetStats.map(() => 0))

  function animateCounter(index: number, target: number) {
    const duration = 2000
    const startTime = performance.now()

    function animate(currentTime: number) {
      const elapsed = currentTime - startTime
      const progress = Math.min(elapsed / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3)
      animatedStats.value[index] = Math.round(eased * target)
      if (progress < 1) {
        requestAnimationFrame(animate)
      }
    }
    requestAnimationFrame(animate)
  }

  let observer: IntersectionObserver | undefined

  onMounted(() => {
    const statsSection = statsRef.value
    if (!statsSection) {
      const retryTimeout = setTimeout(() => {
        const el = statsRef.value
        if (el) observe()
      }, 100)
      onUnmounted(() => clearTimeout(retryTimeout))
      return
    }
    observe()
  })

  function observe() {
    observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            targetStats.forEach((stat, index) => {
              animateCounter(index, stat.value)
            })
            observer!.disconnect()
          }
        })
      },
      { threshold: 0.5 },
    )
    observer.observe(statsRef.value!)
  }

  onUnmounted(() => {
    if (observer) observer.disconnect()
  })

  return { animatedStats }
}
