import { db, ensureSchema } from './_lib/db.js'
import { requireAdmin } from './_lib/auth.js'
import { json, readBody, methodNotAllowed } from './_lib/http.js'

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'
// Free plan model on Groq.
const MODEL = process.env.GROQ_MODEL || 'openai/gpt-oss-120b'

function activityLine(row) {
  const parts = [`[${row.status}] ${row.title}`]
  parts.push(`prioridade ${row.priority}`)
  parts.push(`origem ${row.source}`)
  if (row.due_at) parts.push(`prazo ${new Date(row.due_at).toISOString().slice(0, 16).replace('T', ' ')}`)
  if (row.description) parts.push(`nota: ${String(row.description).slice(0, 200)}`)
  return parts.join(' · ')
}

function contextFrom(rows) {
  const counts = { aberta: 0, andamento: 0, feita: 0 }
  const byPriority = { alta: 0, media: 0, baixa: 0 }
  const bySource = {}
  const now = Date.now()
  const overdue = []

  for (const row of rows) {
    counts[row.status] = (counts[row.status] || 0) + 1
    byPriority[row.priority] = (byPriority[row.priority] || 0) + 1
    bySource[row.source] = (bySource[row.source] || 0) + 1
    if (row.status !== 'feita' && row.due_at && new Date(row.due_at).getTime() < now) {
      overdue.push(row.title)
    }
  }

  const lines = [
    `Total: ${rows.length} atividades.`,
    `Abertas: ${counts.aberta}. Em andamento: ${counts.andamento}. Concluídas: ${counts.feita}.`,
    `Prioridade: alta ${byPriority.alta}, media ${byPriority.media}, baixa ${byPriority.baixa}.`,
    `Origens: ${Object.entries(bySource).map(([key, value]) => `${key} ${value}`).join(', ') || 'nenhuma'}.`,
    overdue.length ? `Atrasadas: ${overdue.join('; ')}.` : 'Nada atrasado.',
    '',
    'Lista (mais recentes primeiro):',
    ...rows.slice(0, 60).map((row) => `- ${activityLine(row)}`),
  ]
  return lines.join('\n')
}

/** Groq assistant that reads the hub activities and answers about them. */
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  const auth = await requireAdmin(req)
  if (auth.error) return json(res, auth.status, { error: auth.error, diag: auth.diag })

  const key = String(process.env.GROQ_API_KEY || '').trim()
  if (!key) {
    return json(res, 400, {
      error: 'A variável GROQ_API_KEY não está configurada no servidor. Salve a chave no Vercel e faça um novo deploy.',
    })
  }

  let body
  try {
    body = await readBody(req)
  } catch {
    return json(res, 400, { error: 'Corpo inválido.' })
  }

  const messages = Array.isArray(body.messages) ? body.messages : []
  const clean = messages
    .filter((item) => item && (item.role === 'user' || item.role === 'assistant') && item.content)
    .slice(-12)
    .map((item) => ({ role: item.role, content: String(item.content).slice(0, 4000) }))

  if (!clean.length) return json(res, 400, { error: 'Envie uma pergunta.' })

  let rows = []
  try {
    await ensureSchema()
    const sql = db()
    rows = await sql`
      SELECT title, description, status, priority, source, due_at, done_at, created_at
      FROM public.nb_activities
      ORDER BY (status = 'feita'), created_at DESC
      LIMIT 120`
  } catch (error) {
    return json(res, 500, { error: `Não li as atividades: ${error.message}` })
  }

  const today = new Date().toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })

  const system = [
    'Você é o assistente do hub NB Professional, usado por Mikael Matos.',
    'Fale em português do Brasil. Seja curto, direto e prático.',
    'Use apenas os dados do hub abaixo. Se faltar dado, diga o que falta em vez de inventar.',
    'Você pode sugerir prioridade, prazo e a próxima ação de cada atividade.',
    `Hoje é ${today}.`,
    '',
    'Dados do hub:',
    contextFrom(rows),
  ].join('\n')

  try {
    const response = await fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${key}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.4,
        max_tokens: 900,
        messages: [{ role: 'system', content: system }, ...clean],
      }),
    })

    const data = await response.json().catch(() => ({}))
    if (!response.ok) {
      const detail = data?.error?.message || `HTTP ${response.status}`
      const hint =
        response.status === 401
          ? ' Confira a variável GROQ_API_KEY no servidor.'
          : response.status === 429
            ? ' Limite do plano free da Groq atingido. Tente mais tarde.'
            : ''
      return json(res, response.status === 401 ? 400 : 502, { error: `Groq: ${detail}.${hint}` })
    }

    const reply = data?.choices?.[0]?.message?.content?.trim()
    if (!reply) return json(res, 502, { error: 'A Groq respondeu vazio. Tente de novo.' })

    return json(res, 200, { reply, model: data.model || MODEL, activities: rows.length })
  } catch (error) {
    return json(res, 502, { error: `Falha ao falar com a Groq: ${error.message}` })
  }
}
