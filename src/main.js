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
    <form class="login-card" id="login-form" novalidate>
      <div class="brand">
        <span class="brand-mark">NB</span>
        <span class="brand-text"><strong>NB Professional</strong><small>Hub de trabalho</small></span>
      </div>
      <h1>${isSignup ? 'Criar conta' : 'Entrar'}</h1>
      <p class="muted">${isSignup ? 'Crie seu acesso ao hub.' : 'Acesse o hub da equipe.'}</p>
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
      <button class="btn primary" type="submit" id="login-submit" ${!authConfigured ? 'disabled' : ''}>
        ${isSignup ? 'Criar conta' : 'Entrar'}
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
    button.textContent = state.mode === 'signup' ? 'Criando...' : 'Entrando...'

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
      button.textContent = state.mode === 'signup' ? 'Criar conta' : 'Entrar'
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
              `<button class="nav-item${state.view === key ? ' active' : ''}" data-view="${key}">${label}</button>`
          )
          .join('')}
      </nav>
      <div class="sidebar-foot">
        <div class="user-chip">
          <span class="avatar">${esc((name[0] || 'U').toUpperCase())}</span>
          <span class="user-meta"><strong>${name}</strong><small>${email}</small></span>
        </div>
        <button class="btn ghost" id="logout">Sair</button>
      </div>
    </aside>
    <main class="content">
      <header class="topbar">
        <h1>${VIEWS[state.view]}</h1>
        <span class="status ${state.groqKey ? 'ok' : 'off'}">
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
  <div class="cards">
    <article class="card">
      <div class="card-head"><h2>Integrações</h2></div>
      <p class="muted">Conecte as ferramentas de IA que apoiam o dia a dia.</p>
      <ul class="integration-list">
        <li><span class="badge ${state.groqKey ? 'ok' : 'off'}">${state.groqKey ? 'Conectada' : 'Pendente'}</span> Groq</li>
        <li><span class="badge off">Em breve</span> Meta Muse</li>
        <li><span class="badge off">Em breve</span> Notion</li>
      </ul>
      <button class="btn secondary" data-goto="integracoes">Gerenciar integrações</button>
    </article>
    <article class="card">
      <div class="card-head"><h2>Atividades do dia</h2></div>
      <p class="muted">Organize as tarefas com apoio da IA Groq.</p>
      <button class="btn secondary" data-goto="atividades">Abrir atividades</button>
    </article>
  </div>`
}

function atividadesHTML() {
  return `
  <div class="panel">
    <h2>Separação de atividades diárias</h2>
    <p class="muted">Liste suas atividades, uma por linha. A IA Groq vai separar e priorizar.</p>
    <label class="field">Atividades
      <textarea id="activities" rows="8" placeholder="Ex.: Revisar proposta do cliente&#10;Enviar relatório semanal&#10;Reunião com o time às 14h"></textarea>
    </label>
    <div class="actions">
      <button class="btn primary" id="separate">Separar com Groq</button>
      <span class="status ${state.groqKey ? 'ok' : 'off'}">${state.groqKey ? 'Groq conectada' : 'Groq não conectada'}</span>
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
        <h2>Groq</h2>
        <span class="badge ${state.groqKey ? 'ok' : 'off'}">${state.groqKey ? 'Conectada' : 'Não conectada'}</span>
      </div>
      <p class="muted">Cole sua chave de API da Groq para ativar a separação de atividades.</p>
      <label class="field">Chave da API Groq
        <input id="groq-key" type="password" placeholder="gsk_..." value="${esc(state.groqKey)}" autocomplete="off" />
      </label>
      <div class="actions">
        <button class="btn primary" id="groq-save">Salvar</button>
        ${state.groqKey ? '<button class="btn ghost light" id="groq-remove">Remover</button>' : ''}
      </div>
      <p class="hint">Crie uma chave em <a href="https://console.groq.com/keys" target="_blank" rel="noopener">console.groq.com/keys</a>. A chave fica salva só neste navegador.</p>
    </article>

    <article class="card">
      <div class="card-head">
        <h2>Meta Muse</h2>
        <span class="badge off">Em breve</span>
      </div>
      <p class="muted">Espaço reservado para a futura integração com a IA da Meta.</p>
      <button class="btn secondary" disabled>Conectar (em breve)</button>
    </article>

    <article class="card">
      <div class="card-head">
        <h2>Notion</h2>
        <span class="badge off">Em breve</span>
      </div>
      <p class="muted">Espaço reservado para sincronizar tarefas e páginas do Notion.</p>
      <button class="btn secondary" disabled>Conectar (em breve)</button>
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
