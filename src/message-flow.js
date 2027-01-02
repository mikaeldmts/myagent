// A cadência acompanha a articulação de cada agente. O limite de grupos evita
// uma animação por palavra em respostas grandes. Nunca partimos uma palavra.
export function phrasing(words, agent, duration) {
  const groups = []
  const target = Math.max(1, Math.ceil(words.length / Math.min(52, duration / (agent === 'muza' ? 116 : 92))))
  let weight = 0
  let start = 0
  for (let i = 0; i < words.length; i++) {
    const tail = words[i].trimEnd()
    const pause = /[.!?…]["”’)]?$/.test(tail) ? 1.1 : /[,;:]$/.test(tail) ? .55 : 0
    const count = i + 1 - start
    if (i + 1 < words.length && count < target && !(pause && count >= target * .65)) continue
    groups.push({ start, end: i + 1, at: weight })
    weight += .78 + .24 * count / target + pause + Math.min(.36, tail.length * .027)
    start = i + 1
  }
  for (const group of groups) group.at = group.at / weight * (duration - 140)
  return groups
}

// O Markdown final já está no DOM. O leitor de tela tem o conteúdo inteiro,
// com links e listas reais. Os invólucros temporários só controlam a pintura.
export function revealMessage(body, agent, duration, complete) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT)
  const words = []
  const runs = []
  while (walker.nextNode()) {
    const node = walker.currentNode
    const tokens = node.data.match(/\s*\S+\s*/gu)
    if (!tokens) continue
    runs.push({ node, start: words.length, end: words.length + tokens.length })
    words.push(...tokens)
  }
  const groups = phrasing(words, agent, duration)
  let index = 0
  for (const { node, start, end } of runs) {
    const fragment = document.createDocumentFragment()
    for (let i = start; i < end;) {
      const group = groups[index]
      const span = document.createElement('span')
      span.className = 'ot-phrase'
      span.textContent = words.slice(i, Math.min(group.end, end)).join('')
      fragment.append(span)
      group.parts ??= []
      group.parts.push(span)
      i = group.end
      if (i <= end) index++
    }
    node.replaceWith(fragment)
  }

  const events = new AbortController()
  const options = { signal: events.signal }
  const started = performance.now()
  let timer
  let next = 0
  function cancel() {
    clearTimeout(timer)
    events.abort()
    delete body.dataset.type
    body.style.removeProperty('max-height')
    for (const group of groups) {
      for (const span of group.parts) span.replaceWith(span.firstChild)
    }
  }
  function finish() {
    cancel()
    complete()
  }
  function advance() {
    const elapsed = performance.now() - started
    if (elapsed >= duration || !body.isConnected || reduced.matches || document.hidden) return finish()
    // Recupera de uma vez o tempo perdido se o dispositivo atrasou um quadro.
    while (next < groups.length && groups[next].at <= elapsed) {
      for (const span of groups[next++].parts) span.classList.add('shown')
    }
    if (next) {
      const current = groups[next - 1]
      // A onda lê somente o trecho revelado, inclusive as pausas de pontuação.
      body.dataset.type = words.slice(0, current.end).join('').trimEnd()
      if (next === groups.length) body.style.removeProperty('max-height')
      else {
        const rect = current.parts.at(-1).getBoundingClientRect()
        body.style.maxHeight = Math.ceil(rect.bottom - body.getBoundingClientRect().top + 3) + 'px'
      }
    }
    timer = setTimeout(advance, Math.max(1, (groups[next]?.at ?? duration) - elapsed))
  }
  body.addEventListener('focusin', finish, options)
  reduced.addEventListener('change', finish, options)
  document.addEventListener('visibilitychange', finish, options)
  advance()
  return cancel
}
