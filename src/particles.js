/* Malha de partículas no fundo: pontos brancos, cinzas e alguns verdes,
   ligados por linhas finas. O ponteiro atrai os pontos próximos e cria
   linhas de "captura". Roda em canvas puro, atrás do conteúdo. */

const COLORS = ['#f0f0f0', '#b0b0b0', '#bdbdbd', '#34d399']

function detectQuality() {
  if (typeof navigator === 'undefined') return 'high'
  const { hardwareConcurrency = 8, deviceMemory = 8 } = navigator
  const dpr = window.devicePixelRatio || 1
  if (hardwareConcurrency <= 4 || deviceMemory <= 2) return 'low'
  if (hardwareConcurrency <= 6 || deviceMemory <= 4 || dpr > 3) return 'mid'
  return 'high'
}

export function startParticles(canvas, count = 48) {
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const quality = detectQuality()
  const maxParticles = quality === 'low' ? Math.min(count, 32) : count
  const maxDpr = quality === 'low' ? 1 : quality === 'mid' ? 1.5 : 1.75
  const LINK_DIST = 145
  const GRAB_DIST = 170
  const ATTRACT_DIST = 210
  let width = 0
  let height = 0
  let frame = 0
  let frameCount = 0
  let resizeFrame = 0
  let particles = []
  const pointer = { x: -9999, y: -9999, active: false }

  const createParticle = (x, y) => ({
    x: x ?? Math.random() * width,
    y: y ?? Math.random() * height,
    vx: (Math.random() - 0.5) * 0.85,
    vy: (Math.random() - 0.5) * 0.85,
    size: 1.4 + Math.random() * 2,
    alpha: 0.25 + Math.random() * 0.4,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
  })

  const draw = () => {
    ctx.clearRect(0, 0, width, height)

    // Linhas entre partículas próximas.
    for (let i = 0; i < particles.length; i += 1) {
      const a = particles[i]
      for (let j = i + 1; j < particles.length; j += 1) {
        const b = particles[j]
        const dx = a.x - b.x
        const dy = a.y - b.y
        const dist = Math.hypot(dx, dy)
        if (dist > LINK_DIST) continue
        ctx.strokeStyle = `rgba(240, 240, 240, ${(1 - dist / LINK_DIST) * 0.16})`
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }
    }

    // Linhas de captura até o ponteiro.
    if (pointer.active) {
      for (const p of particles) {
        const dist = Math.hypot(p.x - pointer.x, p.y - pointer.y)
        if (dist > GRAB_DIST) continue
        ctx.strokeStyle = `rgba(240, 240, 240, ${(1 - dist / GRAB_DIST) * 0.36})`
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(pointer.x, pointer.y)
        ctx.stroke()
      }
    }

    // Pontos.
    for (const p of particles) {
      ctx.globalAlpha = p.alpha
      ctx.fillStyle = p.color
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  const tick = () => {
    // O ponteiro atrai os pontos próximos, com limite de velocidade.
    if (pointer.active) {
      for (const p of particles) {
        const dx = pointer.x - p.x
        const dy = pointer.y - p.y
        const dist = Math.hypot(dx, dy)
        if (dist > 0 && dist < ATTRACT_DIST) {
          const pull = (1 - dist / ATTRACT_DIST) * 0.035
          p.vx += (dx / dist) * pull
          p.vy += (dy / dist) * pull
        }
        // Atrito e limite: os pontos não disparam.
        p.vx *= 0.995
        p.vy *= 0.995
        const speed = Math.hypot(p.vx, p.vy)
        if (speed > 1.6) {
          p.vx = (p.vx / speed) * 1.6
          p.vy = (p.vy / speed) * 1.6
        }
        // Mantém um mínimo de movimento para a malha não parar.
        if (speed < 0.12) {
          p.vx += (Math.random() - 0.5) * 0.08
          p.vy += (Math.random() - 0.5) * 0.08
        }
      }
    }

    for (const p of particles) {
      if (!pointer.active) {
        p.vx *= 0.998
        p.vy *= 0.998
        const speed = Math.hypot(p.vx, p.vy)
        if (speed < 0.12) {
          p.vx += (Math.random() - 0.5) * 0.06
          p.vy += (Math.random() - 0.5) * 0.06
        }
      }
      p.x += p.vx
      p.y += p.vy

      // Sai por um lado e volta pelo outro.
      if (p.x < -8) p.x = width + 8
      if (p.x > width + 8) p.x = -8
      if (p.y < -8) p.y = height + 8
      if (p.y > height + 8) p.y = -8
    }

    // Em aparelho fraco o movimento continua, mas o canvas só repinta a cada 2 quadros.
    frameCount += 1
    if (quality !== 'low' || frameCount % 2 === 0) draw()
    frame = window.requestAnimationFrame(tick)
  }

  const resize = () => {
    const nextWidth = canvas.clientWidth || window.innerWidth
    const nextHeight = canvas.clientHeight || window.innerHeight
    if (nextWidth === 0 || nextHeight === 0) return

    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr)
    canvas.width = Math.floor(nextWidth * dpr)
    canvas.height = Math.floor(nextHeight * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    if (particles.length === 0 || width === 0 || height === 0) {
      const density = Math.min(1, (nextWidth * nextHeight) / (1440 * 900))
      const total = Math.max(18, Math.round(maxParticles * Math.max(0.55, density)))
      particles = Array.from({ length: total }, () => createParticle(nextWidth, nextHeight))
    } else {
      const scaleX = nextWidth / width
      const scaleY = nextHeight / height
      for (const p of particles) {
        p.x *= scaleX
        p.y *= scaleY
      }
    }

    width = nextWidth
    height = nextHeight
    if (reduceMotion) draw()
  }

  const onResize = () => {
    if (resizeFrame) return
    resizeFrame = window.requestAnimationFrame(() => {
      resizeFrame = 0
      resize()
    })
  }

  const onPointerMove = (event) => {
    pointer.x = event.clientX
    pointer.y = event.clientY
    pointer.active = true
  }

  const onPointerLeave = () => {
    pointer.active = false
  }

  const onVisibility = () => {
    if (document.hidden) {
      window.cancelAnimationFrame(frame)
      frame = 0
    } else if (!reduceMotion && frame === 0) {
      frame = window.requestAnimationFrame(tick)
    }
  }

  resize()
  window.addEventListener('resize', onResize)
  window.addEventListener('orientationchange', onResize)
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('pointerleave', onPointerLeave, { passive: true })
  document.addEventListener('visibilitychange', onVisibility)

  if (!reduceMotion) frame = window.requestAnimationFrame(tick)
}
