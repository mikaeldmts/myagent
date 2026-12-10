import './style.css'
import { authClient, authConfigured } from './auth.js'
import { health, callApi } from './api.js'

const STORAGE = {
  groq: 'nb:groqKey',
}

const ADMIN_EMAIL = 'mikaelmatos.adm@gmail.com'

const VIEWS = {
  painel: 'Painel',
  atividades: 'Atividades',
  integracoes: 'Integrações',
  admin: 'Admin',
}

const ICONS = {
  painel: '<rect x="3.5" y="3.5" width="7" height="7" rx="2"/><rect x="13.5" y="3.5" width="7" height="7" rx="2"/><rect x="3.5" y="13.5" width="7" height="7" rx="2"/><rect x="13.5" y="13.5" width="7" height="7" rx="2"/>',
  atividades: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="M4 6l1.2 1.2L7.5 4.5M4 12l1.2 1.2L7.5 10.5M4 18l1.2 1.2L7.5 16.5"/>',
  integracoes: '<path d="M12 3l8 4.5-8 4.5-8-4.5L12 3z"/><path d="M4 12l8 4.5 8-4.5"/><path d="M4 16.5L12 21l8-4.5"/>',
  admin: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
  logout: '<path d="M9 21H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/>',
  bolt: '<path d="M13 2.5L4.5 13.5H11l-1 8 8.5-11H12l1-8z"/>',
  sparkle: '<path d="M12 3l2.4 5.6L20 11l-5.6 2.4L12 19l-2.4-5.6L4 11l5.6-2.4L12 3z"/>',
  notion: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9 16.5V7.5l6 9V7.5"/>',
  code: '<path d="M8 8l-4 4 4 4"/><path d="M16 8l4 4-4 4"/>',
  arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M10.8 12.2L20 3M17 6l2 2M15 8l2 2"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
}

function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`
}

const state = {
  user: null,
  token: '',
  ready: false,
  groqKey: localStorage.getItem(STORAGE.groq) || '',
  view: 'painel',
  health: null,
  notice: '',
  adminUsers: null,
  adminKeys: null,
  adminError: '',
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

function isAdmin() {
  return Boolean(state.user && state.user.email.toLowerCase() === ADMIN_EMAIL)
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

function apiBase() {
  return `${location.origin}/api/v1`
}

function friendlyError(message) {
  const text = String(message || '').toLowerCase()
  if (text.includes('invalid email or password') || text.includes('invalid credentials')) {
    return 'E-mail ou senha inválidos.'
  }
  if (text.includes('already exists') || text.includes('user already')) {
    return 'Este e-mail já tem uma conta.'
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

async function sessionToken() {
  // The Neon Auth token lasts 15 minutes, so ask for a fresh one each time.
  try {
    const session = await authClient.getSession()
    const token = session?.data?.session?.token || session?.data?.token || ''
    if (token) {
      state.token = token
      return token
    }
  } catch {
    // Fall back to the last known token.
  }
  return state.token || ''
}

const app = document.querySelector('#app')

function render() {
  if (!state.ready) {
    app.innerHTML = `<div class="boot"><span class="spinner"></span></div>`
    return
  }
  if (!state.user) {
    if (state.health && state.health.adminExists === false) {
      app.innerHTML = setupHTML()
      bindSetup()
      return
    }
    app.innerHTML = loginHTML()
    bindLogin()
  } else {
    app.innerHTML = shellHTML()
    bindShell()
  }
}

/* ---------- Boot ---------- */

async function init() {
  render()
  state.health = await health()

  if (authConfigured) {
    try {
      const session = await authClient.getSession()
      const user = session?.data?.user
      if (user) {
        state.user = { email: user.email, name: user.name }
        state.token = session?.data?.session?.token || ''
      }
    } catch (error) {
      console.error('Falha ao ler a sessão do Neon.', error)
    }
  }

  state.ready = true
  render()
}

/* ---------- Setup (one-time admin) ---------- */

function envCheckHTML() {
  const env = state.health?.env
  if (!env) return ''
  const items = [
    ['ADMIN_SETUP_CODE', env.ADMIN_SETUP_CODE],
    ['DATABASE_URL', env.DATABASE_URL],
    ['NEON_AUTH_URL', env.NEON_AUTH_URL],
  ]
  const missing = items.filter(([, ok]) => !ok).map(([name]) => name)
  const rows = items
    .map(([name, ok]) => `<li><span>${esc(name)}</span><b class="${ok ? 'ok' : 'bad'}">${ok ? 'ok' : 'faltando'}</b></li>`)
    .join('')
  return `
      <div class="env-check">
        <p class="env-check-title">O servidor vê estas variáveis:</p>
        <ul>${rows}</ul>
        ${missing.length ? `<p class="hint">Falta ${missing.map(esc).join(', ')}. Adicione no Vercel e faça um novo deploy.</p>` : '<p class="hint">Tudo presente. Se o erro continuar, o deploy em uso é antigo.</p>'}
        <p class="hint env-build">Página: <code>${esc(typeof __BUILD__ === 'string' ? __BUILD__ : 'local')}</code> · Servidor: <code>${esc(state.health?.deploy?.commit || 'n/d')}</code></p>
      </div>`
}

function setupHTML() {
  return `
  <div class="login-screen">
    <div class="aurora" aria-hidden="true">
      <span class="aurora-blob a"></span>
      <span class="aurora-blob b"></span>
      <span class="aurora-blob c"></span>
    </div>
    <form class="login-card" id="setup-form" novalidate>
      <div class="brand">
        <span class="brand-mark">NB</span>
        <span class="brand-text"><strong>NB Professional</strong><small>Configuração inicial</small></span>
      </div>
      <div class="login-head">
        <h1>Criar conta admin</h1>
        <p class="muted">Apenas uma vez. Depois, só você cria novos acessos pelo painel.</p>
      </div>
      <p class="setup-email">${esc(ADMIN_EMAIL)}</p>
      <label class="field">Código de configuração
        <input id="setup-code" type="password" placeholder="ADMIN_SETUP_CODE" autocomplete="off" />
      </label>
      <label class="field">Nome
        <input id="setup-name" type="text" value="Mikael Matos" autocomplete="name" />
      </label>
      <label class="field">Senha do admin
        <input id="setup-password" type="password" placeholder="Mínimo de 8 caracteres" autocomplete="new-password" />
      </label>
      <p class="form-error" id="setup-error" role="alert" hidden></p>
      <button class="btn primary block" type="submit" id="setup-submit">
        <span>Criar conta admin</span>${icon('arrow')}
      </button>
      ${envCheckHTML()}
      <p class="hint">Precisa do valor de ADMIN_SETUP_CODE no Vercel. Ele não fica no código.</p>
    </form>
  </div>`
}

function bindSetup() {
  const form = document.querySelector('#setup-form')
  const error = document.querySelector('#setup-error')

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const code = form.querySelector('#setup-code').value.trim()
    const name = form.querySelector('#setup-name').value.trim()
    const password = form.querySelector('#setup-password').value
    const button = form.querySelector('#setup-submit')

    if (password.length < 8) {
      showError(error, 'A senha precisa de pelo menos 8 caracteres.')
      return
    }

    button.disabled = true
    button.querySelector('span').textContent = 'Criando...'
    error.hidden = true

    try {
      await callApi('/api/setup', '', {
        method: 'POST',
        body: JSON.stringify({ code, password, name }),
      })
      state.health = { ...(state.health || {}), adminExists: true }
      state.notice = 'Conta admin criada. Entre com seu e-mail e a senha.'
      render()
    } catch (err) {
      showError(error, err.message)
      button.disabled = false
      button.querySelector('span').textContent = 'Criar conta admin'
    }
  })
}

/* ---------- Login ---------- */

function loginHTML() {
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
        <h1>Bem-vindo de volta</h1>
        <p class="muted">Entre para acessar o seu hub.</p>
      </div>
      ${state.notice ? `<p class="form-success">${esc(state.notice)}</p>` : ''}
      ${!authConfigured ? '<p class="form-error">Banco Neon não configurado: falta a variável VITE_NEON_AUTH_URL no deploy.</p>' : ''}
      <label class="field">E-mail
        <input id="email" type="email" placeholder="voce@nb.com" autocomplete="email" />
      </label>
      <label class="field">Senha
        <input id="password" type="password" placeholder="Sua senha" autocomplete="current-password" />
      </label>
      <p class="form-error" id="login-error" role="alert" hidden></p>
      <button class="btn primary block" type="submit" id="login-submit" ${!authConfigured ? 'disabled' : ''}>
        <span>Entrar</span>${icon('arrow')}
      </button>
      <p class="hint">Novos acessos são criados pelo administrador dentro do hub.</p>
    </form>
  </div>`
}

function bindLogin() {
  const form = document.querySelector('#login-form')
  const error = document.querySelector('#login-error')

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    const email = form.querySelector('#email').value.trim()
    const password = form.querySelector('#password').value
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
    button.querySelector('span').textContent = 'Entrando...'

    try {
      const result = await authClient.signIn.email({ email, password })
      if (result?.error) throw new Error(result.error.message)

      const session = await authClient.getSession()
      const user = session?.data?.user
      if (!user) throw new Error('Sessão não encontrada após o login.')

      state.user = { email: user.email, name: user.name }
      state.token = session?.data?.session?.token || ''
      state.view = 'painel'
      state.notice = ''
      render()
    } catch (err) {
      showError(error, friendlyError(err.message))
      button.disabled = false
      button.classList.remove('loading')
      button.querySelector('span').textContent = 'Entrar'
    }
  })
}

function showError(node, message) {
  node.textContent = message
  node.hidden = false
}

/** Error block for API calls. Shows the server diagnostic, when it sends one. */
function apiErrorHTML(error) {
  const diag = error?.diag ? `<small class="diag">${esc(JSON.stringify(error.diag))}</small>` : ''
  return `<p class="form-error">${esc(error?.message || 'Falha na API.')}${diag}</p>`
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
          .filter(([key]) => key !== 'admin' || isAdmin())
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
          <h1>${VIEWS[state.view] || 'Painel'}</h1>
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
  if (state.view === 'admin' && isAdmin()) return adminHTML()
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
    state.token = ''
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
  if (state.view === 'admin' && isAdmin()) bindAdmin()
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
        <li><span class="dot ok"></span> API da NB <span class="list-meta">Ativa</span></li>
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
      <p class="muted">Veja as atividades que o Meta Muse enviou e crie as suas.</p>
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
        <h2>Atividades do hub</h2>
        <p class="muted">As atividades que o Meta Muse envia pela API aparecem aqui.</p>
      </div>
      <button class="btn ghost sm" id="ativ-reload">${icon('bolt')}<span>Atualizar</span></button>
    </div>
    <div id="ativ-list" class="admin-list"><p class="hint">Carregando...</p></div>
  </div>

  <div class="panel">
    <div class="panel-head">
      <div>
        <h2>Nova atividade</h2>
        <p class="muted">Uma por linha. A prioridade vale para todas as linhas.</p>
      </div>
    </div>
    <label class="field">Atividades
      <textarea id="activities" rows="5" placeholder="Ex.: Revisar proposta do cliente&#10;Enviar relatório semanal"></textarea>
    </label>
    <label class="field">Prioridade
      <select id="ativ-priority">
        <option value="media">Média</option>
        <option value="alta">Alta</option>
        <option value="baixa">Baixa</option>
      </select>
    </label>
    <div class="actions">
      <button class="btn primary" id="ativ-add">${icon('sparkle')}<span>Adicionar ao hub</span></button>
      <span class="hint">A mesma lista que o app externo lê pela API.</span>
    </div>
    <p class="form-error" id="ativ-error" role="alert" hidden></p>
  </div>`
}

function activityItemHTML(activity) {
  const done = activity.status === 'feita'
  const created = new Date(activity.created_at)
  const stamp = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(created)
  const due = activity.due_at
    ? ` · para ${new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' }).format(new Date(activity.due_at))}`
    : ''
  const notes = activity.description ? ` · ${esc(activity.description)}` : ''

  return `<li class="${done ? 'done' : ''}">
    <span class="item-meta">
      <strong>${esc(activity.title)}</strong>
      <small>${esc(activity.source)} · ${esc(stamp)}${due}${notes}</small>
    </span>
    <span class="badge ${activity.priority === 'alta' ? 'off' : 'neutral'}">${esc(activity.priority)}</span>
    <button class="btn ghost sm" data-toggle="${esc(activity.id)}" data-status="${done ? 'aberta' : 'feita'}">${done ? 'Reabrir' : 'Concluir'}</button>
  </li>`
}

async function loadActivities(token) {
  const target = document.querySelector('#ativ-list')
  if (!target) return
  try {
    const data = await callApi('/api/activities', token)
    const activities = data.activities || []
    target.innerHTML = activities.length
      ? `<ul class="admin-items">${activities.map(activityItemHTML).join('')}</ul>`
      : '<p class="hint">Nenhuma atividade ainda. O que o Meta Muse enviar vai aparecer aqui.</p>'

    target.querySelectorAll('[data-toggle]').forEach((button) => {
      button.addEventListener('click', async () => {
        button.disabled = true
        try {
          await callApi(`/api/activities?id=${encodeURIComponent(button.dataset.toggle)}`, token, {
            method: 'PATCH',
            body: JSON.stringify({ status: button.dataset.status }),
          })
          loadActivities(token)
        } catch (err) {
          button.disabled = false
          target.insertAdjacentHTML('beforeend', apiErrorHTML(err))
        }
      })
    })
  } catch (err) {
    target.innerHTML = apiErrorHTML(err)
  }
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

    <article class="card">
      <div class="card-head">
        <span class="card-icon accent">${icon('code')}</span>
        <span class="badge ok">Ativa</span>
      </div>
      <h2>API da NB</h2>
      <p class="muted">Use a API própria para ligar apps externos ao seu hub.</p>
      <div class="endpoint">
        <span class="method">GET</span>
        <code>${esc(apiBase())}/activities</code>
      </div>
      <p class="hint">Envie o cabeçalho <code>Authorization: Bearer &lt;chave&gt;</code>.</p>
      ${isAdmin()
        ? `<button class="btn secondary" data-goto="admin">Gerenciar chaves ${icon('arrow')}</button>`
        : '<p class="hint">Peça uma chave ao administrador.</p>'}
    </article>

    <article class="card">
      <div class="card-head">
        <span class="card-icon accent">${icon('sparkle')}</span>
        <span class="badge ok">Conectado</span>
      </div>
      <h2>Meta Muse</h2>
      <p class="muted">Conectado pela API da NB. As atividades enviadas aparecem em Atividades.</p>
      <button class="btn secondary" data-goto="atividades">
        Ver atividades ${icon('arrow')}
      </button>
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

/* ---------- Admin ---------- */

function adminHTML() {
  return `
  <div class="admin-grid">
    <div class="panel">
      <div class="panel-head">
        <div>
          <h2>Membros</h2>
          <p class="muted">Crie acessos para a sua equipe. Só você pode criar contas.</p>
        </div>
      </div>
      <form id="member-form" class="form-grid" novalidate>
        <label class="field">Nome
          <input id="member-name" type="text" placeholder="Nome da pessoa" autocomplete="off" />
        </label>
        <label class="field">E-mail
          <input id="member-email" type="email" placeholder="pessoa@nb.com" autocomplete="off" />
        </label>
        <label class="field">Senha inicial
          <input id="member-password" type="text" placeholder="Mínimo de 8 caracteres" autocomplete="off" />
        </label>
        <p class="form-error" id="member-error" role="alert" hidden></p>
        <p class="form-success" id="member-success" hidden></p>
        <button class="btn primary" type="submit" id="member-submit">Criar acesso</button>
      </form>
      <div id="member-list" class="admin-list"><p class="hint">Carregando...</p></div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <div>
          <h2>Chaves de API</h2>
          <p class="muted">Cada app externo recebe uma chave própria.</p>
        </div>
      </div>
      <form id="key-form" class="form-grid" novalidate>
        <label class="field">Nome do app
          <input id="key-name" type="text" placeholder="Ex.: Meta Muse" autocomplete="off" />
        </label>
        <p class="form-error" id="key-error" role="alert" hidden></p>
        <button class="btn primary" type="submit" id="key-submit">Gerar chave</button>
      </form>
      <div id="key-reveal"></div>
      <div id="key-list" class="admin-list"><p class="hint">Carregando...</p></div>
    </div>

    <div class="panel span-2">
      <div class="panel-head">
        <div>
          <h2>Documentação da API</h2>
          <p class="muted">Base: <code>${esc(apiBase())}</code></p>
        </div>
        <span class="badge neutral">v1</span>
      </div>
      <div class="endpoint"><span class="method">GET</span><code>/me</code><span class="endpoint-note">Confere a chave.</span></div>
      <div class="endpoint"><span class="method">GET</span><code>/activities</code><span class="endpoint-note">Lista as atividades.</span></div>
      <div class="endpoint"><span class="method">POST</span><code>/activities</code><span class="endpoint-note">Cria uma atividade.</span></div>
      <div class="endpoint"><span class="method">PATCH</span><code>/activities?id=...</code><span class="endpoint-note">Conclui ou reabre (só na sessão do hub).</span></div>
      <pre class="code-block"><code>curl -X POST ${esc(apiBase())}/activities \\
  -H "Authorization: Bearer SUA_CHAVE" \\
  -H "Content-Type: application/json" \\
  -d '{"title":"Revisar proposta","priority":"alta","description":"Cliente X","due_at":"2026-12-12T14:00:00Z"}'</code></pre>
      <p class="hint">Prioridades: alta, media, baixa. Campos opcionais: <code>description</code> e <code>due_at</code> (ou <code>due_date</code>). No Meta Muse, use este endereço e a chave como credencial HTTP.</p>
    </div>
  </div>`
}

async function bindAdmin() {
  const token = await sessionToken()
  loadMembers(token)
  loadKeys(token)

  const memberForm = document.querySelector('#member-form')
  memberForm.addEventListener('submit', async (event) => {
    event.preventDefault()
    const error = document.querySelector('#member-error')
    const success = document.querySelector('#member-success')
    const name = document.querySelector('#member-name').value.trim()
    const email = document.querySelector('#member-email').value.trim()
    const password = document.querySelector('#member-password').value

    error.hidden = true
    success.hidden = true

    try {
      await callApi('/api/admin/users', token, {
        method: 'POST',
        body: JSON.stringify({ name, email, password }),
      })
      success.textContent = `Acesso criado para ${email}.`
      success.hidden = false
      memberForm.reset()
      loadMembers(token)
    } catch (err) {
      showError(error, err.message)
    }
  })

  const keyForm = document.querySelector('#key-form')
  keyForm.addEventListener('submit', async (event) => {
    event.preventDefault()
    const error = document.querySelector('#key-error')
    const name = document.querySelector('#key-name').value.trim() || 'Nova chave'
    error.hidden = true

    try {
      const data = await callApi('/api/admin/keys', token, {
        method: 'POST',
        body: JSON.stringify({ name }),
      })
      document.querySelector('#key-reveal').innerHTML = `
        <div class="result">
          <h3>Chave criada: ${esc(name)}</h3>
          <p class="muted">Copie agora. Ela não aparece de novo.</p>
          <div class="key-line"><code>${esc(data.secret)}</code></div>
        </div>`
      keyForm.reset()
      loadKeys(token)
    } catch (err) {
      showError(error, err.message)
    }
  })
}

async function loadMembers(token) {
  const target = document.querySelector('#member-list')
  if (!target) return
  try {
    const data = await callApi('/api/admin/users', token)
    const users = data.users || []
    target.innerHTML = users.length
      ? `<ul class="admin-items">${users
          .map(
            (user) => `<li>
              <span class="avatar sm">${esc((user.name || user.email)[0].toUpperCase())}</span>
              <span class="item-meta"><strong>${esc(user.name || 'Sem nome')}</strong><small>${esc(user.email)}</small></span>
              ${user.email.toLowerCase() === ADMIN_EMAIL ? '<span class="badge neutral">Admin</span>' : ''}
            </li>`
          )
          .join('')}</ul>`
      : '<p class="hint">Nenhum membro ainda.</p>'
  } catch (err) {
    target.innerHTML = apiErrorHTML(err)
  }
}

async function loadKeys(token) {
  const target = document.querySelector('#key-list')
  if (!target) return
  try {
    const data = await callApi('/api/admin/keys', token)
    const keys = data.keys || []
    target.innerHTML = keys.length
      ? `<ul class="admin-items">${keys
          .map(
            (key) => `<li>
              <span class="card-icon sm">${icon('key')}</span>
              <span class="item-meta"><strong>${esc(key.name)}</strong><small>${esc(key.prefix)}… ${key.revoked_at ? '· revogada' : key.last_used_at ? '· usada' : '· nunca usada'}</small></span>
              ${key.revoked_at ? '' : `<button class="btn ghost sm" data-revoke="${esc(key.id)}">Revogar</button>`}
            </li>`
          )
          .join('')}</ul>`
      : '<p class="hint">Nenhuma chave ainda.</p>'

    target.querySelectorAll('[data-revoke]').forEach((button) => {
      button.addEventListener('click', async () => {
        button.disabled = true
        try {
          await callApi(`/api/admin/keys?id=${encodeURIComponent(button.dataset.revoke)}`, token, {
            method: 'DELETE',
          })
          loadKeys(token)
        } catch (err) {
          button.disabled = false
          target.insertAdjacentHTML('beforeend', apiErrorHTML(err))
        }
      })
    })
  } catch (err) {
    target.innerHTML = apiErrorHTML(err)
  }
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
  const error = document.querySelector('#ativ-error')
  const addButton = document.querySelector('#ativ-add')
  const reload = document.querySelector('#ativ-reload')

  reload.addEventListener('click', async () => {
    reload.disabled = true
    await loadActivities(await sessionToken())
    reload.disabled = false
  })

  addButton.addEventListener('click', async () => {
    const textarea = document.querySelector('#activities')
    const priority = document.querySelector('#ativ-priority').value
    const lines = textarea.value.split('\n').map((line) => line.trim()).filter(Boolean)

    if (lines.length === 0) {
      showError(error, 'Liste pelo menos uma atividade.')
      return
    }

    error.hidden = true
    addButton.disabled = true
    try {
      const token = await sessionToken()
      for (const line of lines) {
        await callApi('/api/activities', token, {
          method: 'POST',
          body: JSON.stringify({ title: line, priority }),
        })
      }
      textarea.value = ''
      await loadActivities(token)
    } catch (err) {
      showError(error, err.message)
    } finally {
      addButton.disabled = false
    }
  })

  sessionToken().then((token) => loadActivities(token))
}

init()
