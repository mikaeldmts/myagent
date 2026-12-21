/* Vagalumes âmbar no fundo escuro, desenhados em canvas puro.
   Cada um pisca no próprio ritmo e vaga devagar, sem capturar cliques.
   Em aparelho fraco usa menos partículas, menos pixels e metade dos quadros. */

function detectQuality() {
  if (typeof navigator === 'undefined') return 'high'
  const { hardwareConcurrency = 8, deviceMemory = 8 } = navigator
  const dpr = window.devicePixelRatio || 1
  if (hardwareConcurrency <= 4 || deviceMemory <= 2) return 'low'
  if (hardwareConcurrency <= 6 || deviceMemory <= 4 || dpr > 3) return 'mid'
  return 'high'
}

export function startFireflies(canvas, count = 24) {
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const quality = detectQuality()
  const fireflyCount = quality === 'low' ? Math.min(count, 12) : quality === 'mid' ? Math.min(count, 22) : count
  const maxDpr = quality === 'low' ? 1 : quality === 'mid' ? 1.5 : 1.75
  let width = 0
  let height = 0
  let frame = 0
  let frameCount = 0
  let resizeFrame = 0
  let flies = []

  const steer = (fly) => {
    const angle = Math.random() * Math.PI * 2
    const speed = 0.04 + Math.random() * 0.12
    fly.vx = Math.cos(angle) * speed
    fly.vy = Math.sin(angle) * speed * 0.7
  }

  const createFirefly = (areaWidth, areaHeight) => {
    const fly = {
      x: Math.random() * areaWidth,
      y: Math.random() * areaHeight,
      radius: 1.1 + Math.random() * 1.7,
      vx: 0,
      vy: 0,
      alpha: 0.38 + Math.random() * 0.42,
      hue: 44 + Math.random() * 20,
      phase: Math.random() * Math.PI * 2,
      blink: 0.5 + Math.random() * 1.1,
      wobble: Math.random() * Math.PI * 2,
    }
    steer(fly)
    return fly
  }

  const draw = () => {
    ctx.clearRect(0, 0, width, height)
    ctx.globalCompositeOperation = 'lighter'

    for (const fly of flies) {
      const pulse = 0.5 + 0.5 * Math.sin(fly.phase)
      const glow = fly.alpha * (0.2 + 0.8 * pulse)
      const radius = fly.radius * 5.2
      const gradient = ctx.createRadialGradient(fly.x, fly.y, 0, fly.x, fly.y, radius)
      gradient.addColorStop(0, `hsla(${fly.hue}, 100%, 84%, ${glow})`)
      gradient.addColorStop(0.32, `hsla(${fly.hue}, 100%, 66%, ${glow * 0.5})`)
      gradient.addColorStop(1, `hsla(${fly.hue}, 100%, 54%, 0)`)
      ctx.fillStyle = gradient
      ctx.beginPath()
      ctx.arc(fly.x, fly.y, radius, 0, Math.PI * 2)
      ctx.fill()

      // Núcleo claro: é o ponto que faz o vagalume aparecer no escuro.
      ctx.fillStyle = `hsla(${fly.hue + 6}, 100%, 95%, ${glow})`
      ctx.beginPath()
      ctx.arc(fly.x, fly.y, fly.radius * 0.55, 0, Math.PI * 2)
      ctx.fill()
    }

    ctx.globalCompositeOperation = 'source-over'
  }

  const tick = () => {
    for (const fly of flies) {
      fly.phase += 0.03 * fly.blink
      fly.wobble += 0.014
      fly.x += fly.vx + Math.sin(fly.wobble) * 0.1
      fly.y += fly.vy + Math.cos(fly.wobble * 0.8) * 0.08
      if (Math.random() < 0.004) steer(fly)

      // Atravessa a borda em vez de sumir: o vagalume volta do outro lado.
      if (fly.x < -24) fly.x = width + 24
      if (fly.x > width + 24) fly.x = -24
      if (fly.y < -24) fly.y = height + 24
      if (fly.y > height + 24) fly.y = -24
    }
    // Em aparelho fraco o movimento continua, mas o canvas só repinta a cada 2 quadros.
    frameCount += 1
    if (quality !== 'low' || frameCount % 2 === 0) draw()
    frame = window.requestAnimationFrame(tick)
  }

  /* Redimensiona sem recriar os vagalumes: só reescala as posições. */
  const resize = () => {
    const nextWidth = canvas.clientWidth
    const nextHeight = canvas.clientHeight
    if (nextWidth === 0 || nextHeight === 0) return

    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr)
    canvas.width = Math.floor(nextWidth * dpr)
    canvas.height = Math.floor(nextHeight * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    if (flies.length === 0 || width === 0 || height === 0) {
      flies = Array.from({ length: fireflyCount }, () => createFirefly(nextWidth, nextHeight))
    } else {
      const scaleX = nextWidth / width
      const scaleY = nextHeight / height
      for (const fly of flies) {
        fly.x = Math.min(fly.x * scaleX, nextWidth + 24)
        fly.y = Math.min(fly.y * scaleY, nextHeight + 24)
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
  document.addEventListener('visibilitychange', onVisibility)

  if (!reduceMotion) frame = window.requestAnimationFrame(tick)
}
