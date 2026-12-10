import './style.css'
import { authClient, authConfigured } from './auth.js'

const STORAGE = {
  groq: 'nb:groqKey',
}

const VIEWS = {
  painel: 'Painel',
  atividades: 'Atividades',
  integracoes: 'Integrações',
}

const ICONS = {
  painel: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  atividades: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="M4 6l1.2 1.2L7.5 4.5M4 12l1.2 1.2L7.5 10.5M4 18l1.2 1.2L7.5 16.5"/>',
  integracoes: '<path d="M12 3l8 4.5-8 4.5-8-4.5L12 3z"/><path d="M4 12l8 4.5 8-4.5"/><path d="M4 16.5L12 21l8-4.5"/>',
  logout: '<path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
  bolt: '<path d="M13 2.5L4.5 13.5H11l-1 8 8.5-11H12l1-8z"/>',
  sparkle: '<path d="M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4L12 3z"/>',
  notion: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 16.5V7.5l6 9V7.5"/>',
  arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M17 6l2 2M15 8l2 2"/>',
}

function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`
}

const state = {
  user: null,
  ready: false,
  mode: 'signin',
  groqKey: localStorage.getItem(STORAGE.groq) || '',
  view: 'painel',
}

function esc(value) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
  return String(value).replace(/[&<>"']/g, (c) => map[c])
}

function displayName(user) {
  if (!user) return ''
  if (user.name) return user.name
  return user.email.split('@')[0]
}

function greeting() {
  const hour = new Date().getHours()
  if (hour < 12) return 'Bom dia'
  if (hour < 18) return 'Boa tarde'
  return 'Boa noite'
}

function dateLabel() {
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date())
}

function friendlyError(message) {
  const text = String(message || '').toLowerCase()
  if (text.includes('invalid email or password') || text.includes('invalid credentials')) {
    return 'E-mail ou senha inválidos.'
  }
  if (text.includes('already exists') || text.includes('user already')) {
    return 'Este e-mail já tem uma conta. Faça login.'
  }
  if (text.includes('password') && text.includes('least')) {
    return 'A senha é muito curta.'
  }
  if (text.includes('invalid email')) {
    return 'Informe um e-mail válido.'
  }
  if (text.includes('email not verified')) {
    return 'Confirme seu e-mail antes de entrar.'
  }
  return message || 'Não foi possível concluir. Tente de novo.'
}

const app = document.querySelector('#app')

function render() {
  if (!state.ready) {
    app.innerHTML = `<div class="boot"><span class="spinner"></span></div>`
    return
  }
  if (!state.user) {
    app.innerHTML = loginHTML()
    bindLogin()
  } else {
    app.innerHTML = shellHTML()
    bindShell()
  }
}

/* ---------- Auth boot ---------- */

async function init() {
  render()
  if (!authConfigured) {
    state.ready = true
    render()
    return
  }
  try {
    const session = await authClient.getSession()
    const user = session?.data?.user
    if (user) state.user = { email: user.email, name: user.name }
  } catch (error) {
    console.error('Falha ao ler a sessão do Neon.', error)
  }
  state.ready = true
  render()
}

/* ---------- Login ---------- */

function loginHTML() {
  const isSignup = state.mode === 'signup'
  return `
  <div class="login-screen">
    <div class="aurora" aria-hidden="true">
      <span class="aurora-blob a"></span>
      <span class="aurora-blob b"></span>
      <span class="aurora-blob c"></span>
    </div>
    <form class="login-card" id="login-form" novalidate>
      <div class="brand">
        <span class="brand-mark">NB</span>
        <span class="brand-text"><strong>NB Professional</strong><small>Hub de trabalho</small></span>
      </div>
      <div class="login-head">
        <h1>${isSignup ? 'Criar conta' : 'Bem-vindo de volta'}</h1>
        <p class="muted">${isSignup ? 'Crie seu acesso ao hub da equipe.' : 'Entre para acessar o seu hub.'}</p>
      </div>
      ${!authConfigured ? '<p class="form-error">Banco Neon não configurado: falta a variável VITE_NEON_AUTH_URL no deploy.</p>' : ''}
      ${isSignup
        ? `<label class="field">Nome
             <input id="name" type="text" placeholder="Seu nome" autocomplete="name" />
           </label>`
        : ''}
      <label class="field">E-mail
        <input id="email" type="email" placeholder="voce@nb.com" autocomplete="email" />
      </label>
      <label class="field">Senha
        <input id="password" type="password" placeholder="Sua senha" autocomplete="${isSignup ? 'new-password' : 'current-password'}" />
      </label>
      <p class="form-error" id="login-error" role="alert" hidden></p>
      <button class="btn primary block" type="submit" id="login-submit" ${!authConfigured ? 'disabled' : ''}>
        <span>${isSignup ? 'Criar conta' : 'Entrar'}</span>
        ${icon('arrow')}
      </button>
      <p class="hint">
        ${isSignup ? 'Já tem conta?' : 'Ainda não tem conta?'}
        <a href="#" id="switch-mode">${isSignup ? 'Entrar' : 'Criar conta'}</a>
      </p>
    </form>
  </div>`
}

function bindLogin() {
  const form = document.querySelector('#login-form')
  const error = document.querySelector('#login-error')

  document.querySelector('#switch-mode').addEventListener('click', (event) => {
    event.preventDefault()
    state.mode = state.mode === 'signup' ? 'signin' : 'signup'
    render()
  })

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const email = form.querySelector('#email').value.trim()
    const password = form.querySelector('#password').value
    const nameInput = form.querySelector('#name')
    const name = nameInput ? nameInput.value.trim() : ''
    const button = form.querySelector('#login-submit')

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      showError(error, 'Informe um e-mail válido.')
      return
    }
    if (password.length < 8) {
      showError(error, 'A senha precisa de pelo menos 8 caracteres.')
      return
    }

    error.hidden = true
    button.disabled = true
    button.classList.add('loading')
    button.querySelector('span').textContent = state.mode === 'signup' ? 'Criando...' : 'Entrando...'

    try {
      if (state.mode === 'signup') {
        const result = await authClient.signUp.email({
          email,
          password,
          name: name || email.split('@')[0],
        })
        if (result?.error) throw new Error(result.error.message)
      } else {
        const result = await authClient.signIn.email({ email, password })
        if (result?.error) throw new Error(result.error.message)
      }

      const session = await authClient.getSession()
      const user = session?.data?.user

      if (user) {
        state.user = { email: user.email, name: user.name }
        state.view = 'painel'
        render()
        return
      }

      if (state.mode === 'signup') {
        throw new Error('Conta criada. Confirme seu e-mail para entrar.')
      }
      throw new Error('Sessão não encontrada após o login.')
    } catch (err) {
      showError(error, friendlyError(err.message))
      button.disabled = false
      button.classList.remove('loading')
      button.querySelector('span').textContent = state.mode === 'signup' ? 'Criar conta' : 'Entrar'
    }
  })
}

function showError(node, message) {
  node.textContent = message
  node.hidden = false
}

/* ---------- Shell ---------- */

function shellHTML() {
  const name = esc(displayName(state.user))
  const email = esc(state.user.email)
  return `
  <div class="shell">
    <aside class="sidebar">
      <div class="brand">
        <span class="brand-mark">NB</span>
        <span class="brand-text"><strong>NB Professional</strong><small>Hub de trabalho</small></span>
      </div>
      <nav class="nav">
        ${Object.entries(VIEWS)
          .map(
            ([key, label]) =>
              `<button class="nav-item${state.view === key ? ' active' : ''}" data-view="${key}">
                 ${icon(key)}
                 <span>${label}</span>
               </button>`
          )
          .join('')}
      </nav>
      <div class="sidebar-foot">
        <div class="user-chip">
          <span class="avatar">${esc((name[0] || 'U').toUpperCase())}</span>
          <span class="user-meta"><strong>${name}</strong><small>${email}</small></span>
        </div>
        <button class="btn ghost block" id="logout">${icon('logout')}<span>Sair</span></button>
      </div>
    </aside>
    <main class="content">
      <header class="topbar">
        <div class="topbar-title">
          <p class="eyebrow">${esc(dateLabel())}</p>
          <h1>${VIEWS[state.view]}</h1>
        </div>
        <span class="status ${state.groqKey ? 'ok' : 'off'}">
          <span class="status-dot"></span>
          ${state.groqKey ? 'Groq conectada' : 'Groq não conectada'}
        </span>
      </header>
      <section class="view">${viewHTML()}</section>
    </main>
  </div>`
}

function viewHTML() {
  if (state.view === 'atividades') return atividadesHTML()
  if (state.view === 'integracoes') return integracoesHTML()
  return painelHTML()
}

function bindShell() {
  document.querySelector('#logout').addEventListener('click', async () => {
    try {
      if (authClient) await authClient.signOut()
    } catch (error) {
      console.error('Falha ao sair.', error)
    }
    state.user = null
    state.view = 'painel'
    render()
  })

  document.querySelectorAll('.nav-item').forEach((button) => {
    button.addEventListener('click', () => {
      state.view = button.dataset.view
      render()
    })
  })

  document.querySelectorAll('[data-goto]').forEach((button) => {
    button.addEventListener('click', () => {
      state.view = button.dataset.goto
      render()
    })
  })

  if (state.view === 'integracoes') bindIntegracoes()
  if (state.view === 'atividades') bindAtividades()
}

/* ---------- Views ---------- */

function painelHTML() {
  return `
  <section class="hero">
    <div class="hero-content">
      <p class="eyebrow">Visão geral</p>
      <h2>${greeting()}, ${esc(displayName(state.user))}</h2>
      <p class="muted">Seu hub de trabalho da NB Professional. Organize o dia e conecte suas ferramentas de IA.</p>
    </div>
    <div class="hero-glow" aria-hidden="true"></div>
  </section>

  <div class="cards">
    <article class="card">
      <div class="card-head">
        <span class="card-icon">${icon('integracoes')}</span>
        <span class="badge ${state.groqKey ? 'ok' : 'off'}">${state.groqKey ? '1 ativa' : 'Pendente'}</span>
      </div>
      <h2>Integrações</h2>
      <p class="muted">Conecte as ferramentas de IA que apoiam o dia a dia.</p>
      <ul class="integration-list">
        <li><span class="dot ${state.groqKey ? 'ok' : 'off'}"></span> Groq <span class="list-meta">${state.groqKey ? 'Conectada' : 'Pendente'}</span></li>
        <li><span class="dot off"></span> Meta Muse <span class="list-meta">Em breve</span></li>
        <li><span class="dot off"></span> Notion <span class="list-meta">Em breve</span></li>
      </ul>
      <button class="btn secondary" data-goto="integracoes">
        Gerenciar integrações ${icon('arrow')}
      </button>
    </article>
    <article class="card">
      <div class="card-head">
        <span class="card-icon">${icon('atividades')}</span>
        <span class="badge neutral">Diário</span>
      </div>
      <h2>Atividades do dia</h2>
      <p class="muted">Liste suas tarefas e deixe a IA Groq separar e priorizar.</p>
      <button class="btn secondary" data-goto="atividades">
        Abrir atividades ${icon('arrow')}
      </button>
    </article>
  </div>`
}

function atividadesHTML() {
  return `
  <div class="panel">
    <div class="panel-head">
      <div>
        <h2>Separação de atividades diárias</h2>
        <p class="muted">Liste suas atividades, uma por linha. A IA Groq vai separar e priorizar.</p>
      </div>
      <span class="status ${state.groqKey ? 'ok' : 'off'}"><span class="status-dot"></span>${state.groqKey ? 'Groq pronta' : 'Groq pendente'}</span>
    </div>
    <label class="field">Atividades
      <textarea id="activities" rows="8" placeholder="Ex.: Revisar proposta do cliente&#10;Enviar relatório semanal&#10;Reunião com o time às 14h"></textarea>
    </label>
    <div class="actions">
      <button class="btn primary" id="separate">${icon('sparkle')}<span>Separar com Groq</span></button>
      <span class="hint">Nada é enviado sem sua chave.</span>
    </div>
    <p class="form-error" id="ativ-error" role="alert" hidden></p>
    <div id="ativ-result"></div>
  </div>`
}

function integracoesHTML() {
  return `
  <div class="cards">
    <article class="card">
      <div class="card-head">
        <span class="card-icon accent">${icon('bolt')}</span>
        <span class="badge ${state.groqKey ? 'ok' : 'off'}">${state.groqKey ? 'Conectada' : 'Não conectada'}</span>
      </div>
      <h2>Groq</h2>
      <p class="muted">Cole sua chave de API da Groq para ativar a separação de atividades.</p>
      <label class="field">Chave da API Groq
        <input id="groq-key" type="password" placeholder="gsk_..." value="${esc(state.groqKey)}" autocomplete="off" />
      </label>
      <div class="actions">
        <button class="btn primary" id="groq-save">Salvar</button>
        ${state.groqKey ? '<button class="btn ghost" id="groq-remove">Remover</button>' : ''}
      </div>
      <p class="hint">Crie uma chave em <a href="https://console.groq.com/keys" target="_blank" rel="noopener">console.groq.com/keys</a>. A chave fica salva só neste navegador.</p>
    </article>

    <article class="card muted-card">
      <div class="card-head">
        <span class="card-icon">${icon('sparkle')}</span>
        <span class="badge off">Em breve</span>
      </div>
      <h2>Meta Muse</h2>
      <p class="muted">Espaço reservado para a futura integração com a IA da Meta.</p>
      <button class="btn secondary" disabled>Conectar</button>
    </article>

    <article class="card muted-card">
      <div class="card-head">
        <span class="card-icon">${icon('notion')}</span>
        <span class="badge off">Em breve</span>
      </div>
      <h2>Notion</h2>
      <p class="muted">Espaço reservado para sincronizar tarefas e páginas do Notion.</p>
      <button class="btn secondary" disabled>Conectar</button>
    </article>
  </div>`
}

/* ---------- Bindings ---------- */

function bindIntegracoes() {
  const input = document.querySelector('#groq-key')

  document.querySelector('#groq-save').addEventListener('click', () => {
    const key = input.value.trim()
    if (!key) return
    state.groqKey = key
    localStorage.setItem(STORAGE.groq, key)
    render()
  })

  const remove = document.querySelector('#groq-remove')
  if (remove) {
    remove.addEventListener('click', () => {
      state.groqKey = ''
      localStorage.removeItem(STORAGE.groq)
      render()
    })
  }
}

function bindAtividades() {
  const button = document.querySelector('#separate')
  const error = document.querySelector('#ativ-error')

  button.addEventListener('click', () => {
    const text = document.querySelector('#activities').value
    const lines = text.split('\n').map((line) => line.trim()).filter(Boolean)

    if (!state.groqKey) {
      showError(error, 'Adicione sua chave Groq em Integrações primeiro.')
      return
    }
    if (lines.length === 0) {
      showError(error, 'Liste pelo menos uma atividade.')
      return
    }

    error.hidden = true
    document.querySelector('#ativ-result').innerHTML = `
      <div class="result">
        <h3>${lines.length} atividade(s) encontrada(s)</h3>
        <p class="muted">Prévia local. A análise com a Groq será ativada em breve. Sua chave já está salva.</p>
        <ol>${lines.map((line) => `<li>${esc(line)}</li>`).join('')}</ol>
      </div>`
  })
}

init()
