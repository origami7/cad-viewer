import { onMounted, onUnmounted, type Ref } from 'vue'

interface Particle {
  x: number
  y: number
  baseX: number
  baseY: number
  vx: number
  vy: number
}

export function useParticleCanvas(canvasRef: Ref<HTMLCanvasElement | null>) {
  let rafId: number
  let cleanup: (() => void) | undefined

  function init() {
    const canvas = canvasRef.value
    if (!canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = Math.min(window.devicePixelRatio, 2)
    let W = window.innerWidth
    let H = window.innerHeight

    function resize() {
      W = window.innerWidth
      H = window.innerHeight
      canvas!.width = W * dpr
      canvas!.height = H * dpr
      ctx!.scale(dpr, dpr)
    }
    resize()

    const spacing = 60
    const marginX = W * 0.15
    const marginY = H * 0.1
    const contentW = W * 0.7
    const contentH = H * 0.8
    const cols = Math.ceil(contentW / spacing) + 1
    const rows = Math.ceil(contentH / spacing) + 1

    const particles: Particle[] = []
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        particles.push({
          x: marginX + c * spacing,
          y: marginY + r * spacing,
          baseX: marginX + c * spacing,
          baseY: marginY + r * spacing,
          vx: 0,
          vy: 0,
        })
      }
    }

    let mouseX = -1000
    let mouseY = -1000

    function onMouseMove(e: MouseEvent) {
      mouseX = e.clientX
      mouseY = e.clientY
    }
    window.addEventListener('mousemove', onMouseMove)

    let time = 0

    function animate() {
      time += 0.008
      ctx!.clearRect(0, 0, W, H)

      const influenceRadius = 120

      for (const p of particles) {
        const waveX = Math.sin(time + p.baseY * 0.01) * 2.5
        const waveY = Math.cos(time + p.baseX * 0.01) * 2.5

        const dx = p.x - mouseX
        const dy = p.y - mouseY
        const dist = Math.sqrt(dx * dx + dy * dy)

        let mouseForceX = 0
        let mouseForceY = 0

        if (dist < influenceRadius) {
          const force = (1 - dist / influenceRadius) * 10
          mouseForceX = (dx / dist) * force
          mouseForceY = (dy / dist) * force
        }

        const springK = 0.05
        const targetX = p.baseX + waveX
        const targetY = p.baseY + waveY

        p.vx += (targetX - p.x) * springK + mouseForceX * 0.1
        p.vy += (targetY - p.y) * springK + mouseForceY * 0.1
        p.vx *= 0.9
        p.vy *= 0.9
        p.x += p.vx
        p.y += p.vy
      }

      ctx!.strokeStyle = 'rgba(26, 86, 219, 0.06)'
      ctx!.lineWidth = 0.5
      const connectionDist = spacing * 1.3
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x
          const dy = particles[i].y - particles[j].y
          const dist = Math.sqrt(dx * dx + dy * dy)

          if (dist < connectionDist) {
            const alpha = (1 - dist / connectionDist) * 0.1
            ctx!.strokeStyle = `rgba(26, 86, 219, ${alpha})`
            ctx!.beginPath()
            ctx!.moveTo(particles[i].x, particles[i].y)
            ctx!.lineTo(particles[j].x, particles[j].y)
            ctx!.stroke()
          }
        }
      }

      for (const p of particles) {
        const dx = p.x - mouseX
        const dy = p.y - mouseY
        const dist = Math.sqrt(dx * dx + dy * dy)
        const isNearMouse = dist < influenceRadius

        const size = isNearMouse ? 2.2 : 1
        const alpha = isNearMouse ? 0.4 : 0.12

        ctx!.fillStyle = `rgba(26, 86, 219, ${alpha})`
        ctx!.beginPath()
        ctx!.arc(p.x, p.y, size, 0, Math.PI * 2)
        ctx!.fill()

        if (isNearMouse) {
          ctx!.fillStyle = `rgba(224, 36, 36, ${0.25 * (1 - dist / influenceRadius)})`
          ctx!.beginPath()
          ctx!.arc(p.x, p.y, size * 0.6, 0, Math.PI * 2)
          ctx!.fill()
        }
      }

      rafId = requestAnimationFrame(animate)
    }

    rafId = requestAnimationFrame(animate)

    cleanup = () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('resize', resize)
    }
  }

  onMounted(() => {
    init()
  })

  onUnmounted(() => {
    if (cleanup) cleanup()
  })

  return {}
}
