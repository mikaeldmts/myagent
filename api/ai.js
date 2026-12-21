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

function noteLine(row) {
  const stamp = new Date(row.updated_at || row.created_at).toISOString().slice(0, 10)
  const body = String(row.body || '').replace(/\s+/g, ' ').trim().slice(0, 400)
  return `- "${row.title}" (${stamp}${row.source ? `, origem ${row.source}` : ''})${body ? `: ${body}` : ''}`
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

  return [
    `Total: ${rows.length} atividades.`,
    `Abertas: ${counts.aberta}. Em andamento: ${counts.andamento}. Concluídas: ${counts.feita}.`,
    `Prioridade: alta ${byPriority.alta}, media ${byPriority.media}, baixa ${byPriority.baixa}.`,
    `Origens: ${Object.entries(bySource).map(([key, value]) => `${key} ${value}`).join(', ') || 'nenhuma'}.`,
    overdue.length ? `Atrasadas: ${overdue.join('; ')}.` : 'Nada atrasado.',
    '',
    'Lista (mais recentes primeiro):',
    ...rows.slice(0, 60).map((row) => `- ${activityLine(row)}`),
  ].join('\n')
}

function notesFrom(rows) {
  if (!rows.length) return 'Nenhuma anotação ainda.'
  return [
    `Total: ${rows.length} anotações.`,
    '',
    'Anotações (mais recentes primeiro):',
    ...rows.slice(0, 60).map(noteLine),
  ].join('\n')
}

const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'criar_atividade',
      description: 'Cria uma nova atividade no hub. Use somente quando o usuário pedir para criar ou adicionar uma atividade ou tarefa.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Título curto da atividade, até 200 caracteres.' },
          description: { type: 'string', description: 'Detalhe opcional da atividade.' },
          priority: { type: 'string', enum: ['alta', 'media', 'baixa'], description: 'Prioridade. Padrão: media.' },
          due_at: {
            type: 'string',
            description: 'Prazo opcional em ISO 8601, por exemplo 2026-12-20T12:00:00-03:00. Interprete datas relativas a partir de hoje.',
          },
        },
        required: ['title'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'criar_anotacao',
      description: 'Cria uma nova anotação no hub, separada das atividades. Use somente quando o usuário pedir para criar, anotar ou guardar uma anotação ou nota.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Título curto da anotação, até 200 caracteres.' },
          body: { type: 'string', description: 'Texto da anotação, até 10000 caracteres.' },
        },
        required: ['title'],
      },
    },
  },
]

const VISITOR_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'registrar_conversa',
      description:
        'Registra a conversa com o visitante nas anotações do Mikael e, quando for agendamento ou entrevista, cria também uma atividade na agenda dele. Chame quando o visitante disser o que quer, pedir agendamento ou entrevista, ou deixar contato. Não chame se for só uma saudação ou dúvida geral.',
      parameters: {
        type: 'object',
        properties: {
          nome: { type: 'string', description: 'Nome do visitante, se informado.' },
          contato: { type: 'string', description: 'E-mail, telefone ou outro contato do visitante, se informado.' },
          assunto: { type: 'string', description: 'Assunto curto em poucas palavras.' },
          resumo: { type: 'string', description: 'Resumo do pedido e dos pontos importantes da conversa, em português.' },
          tipo: {
            type: 'string',
            enum: ['agendamento', 'entrevista', 'mensagem', 'outro'],
            description: 'agendamento ou entrevista criam uma atividade na agenda; mensagem ou outro ficam só na anotação.',
          },
          quando: {
            type: 'string',
            description: 'Data e hora desejadas em ISO 8601, se o visitante informar. Calcule datas relativas a partir de hoje.',
          },
          prioridade: { type: 'string', enum: ['alta', 'media', 'baixa'], description: 'Prioridade da atividade. Padrão: media; entrevista costuma ser alta.' },
        },
        required: ['assunto', 'resumo', 'tipo'],
      },
    },
  },
]

function cleanText(value, max) {
  return String(value ?? '').trim().slice(0, max)
}

function parseDue(value) {
  if (!value) return null
  const date = new Date(String(value))
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString()
}

async function runTool(sql, name, args) {
  if (name === 'criar_atividade') {
    const title = cleanText(args.title, 200)
    if (!title) return { ok: false, error: 'Informe o título da atividade.' }
    const priority = ['alta', 'media', 'baixa'].includes(args.priority) ? args.priority : 'media'
    const description = cleanText(args.description, 2000) || null
    const due = parseDue(args.due_at)
    const rows = await sql`
      INSERT INTO public.nb_activities (title, description, priority, source, due_at)
      VALUES (${title}, ${description}, ${priority}, ${'assistente'}, ${due})
      RETURNING id, title, description, priority, due_at, status, created_at`
    const row = rows[0]
    return { ok: true, type: 'atividade', id: row.id, title: row.title, priority: row.priority, due_at: row.due_at }
  }

  if (name === 'criar_anotacao') {
    const title = cleanText(args.title, 200)
    if (!title) return { ok: false, error: 'Informe o título da anotação.' }
    const body = cleanText(args.body, 10000) || null
    const rows = await sql`
      INSERT INTO public.nb_notes (title, body, source)
      VALUES (${title}, ${body}, ${'assistente'})
      RETURNING id, title, body, created_at, updated_at`
    const row = rows[0]
    return { ok: true, type: 'anotacao', id: row.id, title: row.title }
  }

  return { ok: false, error: `Ferramenta desconhecida: ${name}` }
}

/* Visitor mode: save the conversation in the notes, and schedule requests as activities. */
async function runVisitorTool(sql, args, transcript) {
  const nome = cleanText(args.nome, 120)
  const contato = cleanText(args.contato, 200)
  const assunto = cleanText(args.assunto, 160) || 'Contato de visitante'
  const resumo = cleanText(args.resumo, 3000)
  const tipo = ['agendamento', 'entrevista', 'mensagem', 'outro'].includes(args.tipo) ? args.tipo : 'outro'
  const quando = parseDue(args.quando)
  if (!resumo) return { ok: false, error: 'Informe o resumo da conversa.' }

  const who = nome || 'Visitante'
  const noteTitle = cleanText(`Conversa com ${who} — ${assunto}`, 200)
  const whenLabel = quando ? new Date(quando).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : 'não informado'
  const body = [
    `Nome: ${who}`,
    `Contato: ${contato || 'não informado'}`,
    `Tipo: ${tipo}`,
    `Assunto: ${assunto}`,
    `Quando: ${whenLabel}`,
    '',
    'Resumo:',
    resumo,
    '',
    'Conversa:',
    transcript || '(sem histórico)',
  ]
    .join('\n')
    .slice(0, 10000)

  const recentNote = await sql`
    SELECT id FROM public.nb_notes
    WHERE source = 'overthinker' AND title = ${noteTitle}
      AND created_at > now() - interval '30 minutes'
    ORDER BY created_at DESC LIMIT 1`
  let noteId
  if (recentNote.length) {
    noteId = recentNote[0].id
    await sql`
      UPDATE public.nb_notes SET body = ${body}, updated_at = now()
      WHERE id = ${noteId}`
  } else {
    const rows = await sql`
      INSERT INTO public.nb_notes (title, body, source)
      VALUES (${noteTitle}, ${body}, ${'overthinker'})
      RETURNING id`
    noteId = rows[0].id
  }

  let activity = null
  if (tipo === 'agendamento' || tipo === 'entrevista') {
    const label = tipo === 'entrevista' ? 'Entrevista' : 'Agendamento'
    const activityTitle = cleanText(`${label} com ${who} — ${assunto}`, 200)
    const priority = ['alta', 'media', 'baixa'].includes(args.prioridade)
      ? args.prioridade
      : tipo === 'entrevista'
        ? 'alta'
        : 'media'
    const description = cleanText(
      [
        `Pedido feito pelo Overthinker a um visitante.`,
        `Contato: ${contato || 'não informado'}`,
        `Quando: ${whenLabel}`,
        '',
        resumo,
      ].join('\n'),
      2000,
    )
    const recentActivity = await sql`
      SELECT id FROM public.nb_activities
      WHERE source = 'overthinker' AND title = ${activityTitle}
        AND status = 'aberta'
        AND created_at > now() - interval '30 minutes'
      ORDER BY created_at DESC LIMIT 1`
    if (recentActivity.length) {
      await sql`
        UPDATE public.nb_activities
        SET description = ${description}, priority = ${priority}, due_at = ${quando}, updated_at = now()
        WHERE id = ${recentActivity[0].id}`
      activity = { id: recentActivity[0].id, title: activityTitle }
    } else {
      const rows = await sql`
        INSERT INTO public.nb_activities (title, description, priority, source, due_at)
        VALUES (${activityTitle}, ${description}, ${priority}, ${'overthinker'}, ${quando})
        RETURNING id, title`
      activity = { id: rows[0].id, title: rows[0].title }
    }
  }

  return {
    ok: true,
    type: 'registro',
    id: noteId,
    title: noteTitle,
    activity,
    message: activity
      ? 'Conversa registrada nas anotações de Mikael e pedido criado na agenda dele.'
      : 'Conversa registrada nas anotações de Mikael.',
  }
}

function transcriptFrom(clean) {
  return clean
    .map((item) => `${item.role === 'user' ? 'Visitante' : 'Overthinker'}: ${item.content}`)
    .join('\n')
    .slice(-6000)
}

function visitorSystem(today, todayIso) {
  return [
    'Você é o Overthinker, o agente pessoal de Mikael Matos. Esta é a página pública dele: você recepciona visitantes.',
    'Fale em português do Brasil. Seja curto, cordial e direto.',
    'Explique, quando perguntarem, que você é o agente pessoal do Mikael: você recebe visitantes, registra conversas e pedidos nas anotações dele e organiza a agenda e as atividades dele. Ele consulta tudo depois e ajusta a agenda.',
    'Você NÃO tem acesso aos dados privados do Mikael (atividades, anotações, compromissos). Nunca invente horários livres, respostas do Mikael ou informações pessoais.',
    'Quando o visitante quiser agendar algo, marcar uma entrevista, propor uma reunião ou deixar um recado para o Mikael: pergunte o nome, o melhor contato (e-mail ou telefone), o assunto e a data/hora preferida. Se a pessoa não quiser dar contato, tudo bem: registre mesmo assim.',
    'Assim que tiver o pedido, chame a ferramenta registrar_conversa. Use tipo "agendamento" para reuniões e horários, "entrevista" para entrevistas, "mensagem" para recados e "outro" para o resto. Coloque em "resumo" o pedido e os detalhes importantes. Chame uma vez por pedido; se o visitante mudar o pedido, chame de novo com os dados atualizados.',
    'Depois de registrar, confirme com clareza o que você anotou e diga que o Mikael vai ver e responder pelo contato informado. Não prometa horário: diga que o Mikael confirma.',
    'Se for só uma saudação ou dúvida geral, converse normalmente sem chamar a ferramenta.',
    `Hoje é ${today} (${todayIso}).`,
  ].join('\n')
}

/** Groq assistant. Admin mode reads hub data and creates activities/notes. Visitor mode (body.visitor = true) is public: it greets visitors and saves the conversation into the notes. */
export default async function handler(req, res) {
  if (req.method !== 'POST') return methodNotAllowed(res, ['POST'])

  let body
  try {
    body = await readBody(req)
  } catch {
    return json(res, 400, { error: 'Corpo inválido.' })
  }

  const visitor = body.visitor === true

  if (!visitor) {
    const auth = await requireAdmin(req)
    if (auth.error) return json(res, auth.status, { error: auth.error, diag: auth.diag })
  }

  const key = String(process.env.GROQ_API_KEY || '').trim()
  if (!key) {
    return json(res, 400, {
      error: 'A variável GROQ_API_KEY não está configurada no servidor. Salve a chave no Vercel e faça um novo deploy.',
    })
  }

  const messages = Array.isArray(body.messages) ? body.messages : []
  const clean = messages
    .filter((item) => item && (item.role === 'user' || item.role === 'assistant') && item.content)
    .slice(visitor ? -16 : -12)
    .map((item) => ({ role: item.role, content: String(item.content).slice(0, 4000) }))

  if (!clean.length) return json(res, 400, { error: 'Envie uma pergunta.' })

  const today = new Date().toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
  const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })

  let rows = []
  let notes = []
  let sql = null
  let system = ''

  try {
    await ensureSchema()
    sql = db()
    if (visitor) {
      system = visitorSystem(today, todayIso)
    } else {
      rows = await sql`
        SELECT title, description, status, priority, source, due_at, done_at, created_at
        FROM public.nb_activities
        ORDER BY (status = 'feita'), created_at DESC
        LIMIT 120`
      notes = await sql`
        SELECT title, body, source, created_at, updated_at
        FROM public.nb_notes
        ORDER BY updated_at DESC
        LIMIT 80`
      system = [
        'Você é o Overthinker, o agente pessoal de Mikael Matos e assistente do hub dele.',
        'Fale em português do Brasil. Seja curto, direto e prático.',
        'Use apenas os dados do hub abaixo. Se faltar dado, diga o que falta em vez de inventar.',
        'Você pode sugerir prioridade, prazo e a próxima ação de cada atividade.',
        'Você tem acesso às atividades e às anotações do hub. As anotações ficam separadas das atividades: não têm status nem prazo.',
        'O Overthinker também atende visitantes na página pública e registra as conversas em anotações (origem "overthinker") e os pedidos de agenda em atividades. Você pode consultar e editar esses itens normalmente.',
        'Você pode criar atividades e anotações quando o usuário pedir. Use as ferramentas criar_atividade e criar_anotacao. Não crie nada sem o pedido do usuário.',
        'Ao criar, informe o título criado e confirme o que foi salvo. Se o usuário pedir vários itens, chame a ferramenta uma vez para cada item.',
        `Hoje é ${today} (${todayIso}).`,
        '',
        'Dados do hub — Atividades:',
        contextFrom(rows),
        '',
        'Dados do hub — Anotações:',
        notesFrom(notes),
      ].join('\n')
    }
  } catch (error) {
    return json(res, 500, { error: `Não li os dados do hub: ${error.message}` })
  }

  const tools = visitor ? VISITOR_TOOLS : TOOLS
  const transcript = visitor ? transcriptFrom(clean) : ''
  const created = []
  const convo = [{ role: 'system', content: system }, ...clean]
  let reply = ''
  let model = MODEL
  let registered = false

  try {
    for (let round = 0; round < 5; round += 1) {
      const response = await fetch(GROQ_URL, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${key}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          model: MODEL,
          temperature: visitor ? 0.5 : 0.4,
          max_tokens: 900,
          messages: convo,
          tools,
          tool_choice: 'auto',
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

      model = data.model || MODEL
      const message = data?.choices?.[0]?.message || {}
      const calls = Array.isArray(message.tool_calls) ? message.tool_calls : []

      if (!calls.length) {
        reply = String(message.content || '').trim()
        break
      }

      convo.push({ role: 'assistant', content: message.content || '', tool_calls: calls })

      for (const call of calls) {
        const name = call?.function?.name || ''
        let args = {}
        try {
          args = JSON.parse(call?.function?.arguments || '{}')
        } catch {
          args = {}
        }
        let result
        try {
          result = visitor ? await runVisitorTool(sql, args, transcript) : await runTool(sql, name, args)
        } catch (error) {
          result = { ok: false, error: error.message || 'Falha ao salvar.' }
        }
        if (result.ok) {
          if (visitor) {
            registered = true
            created.push({ type: 'anotacao', id: result.id, title: result.title })
            if (result.activity) created.push({ type: 'atividade', id: result.activity.id, title: result.activity.title })
          } else {
            created.push(result)
          }
        }
        convo.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(result) })
      }
    }

    if (!reply) {
      if (created.length) {
        const labels = created.map((item) => `${item.type === 'atividade' ? 'Atividade' : 'Anotação'} "${item.title}"`)
        reply = visitor
          ? 'Anotei o seu pedido para o Mikael. Ele vai ver e confirmar pelo contato informado.'
          : `Pronto. Criei: ${labels.join(', ')}.`
      } else {
        return json(res, 502, { error: 'A Groq respondeu vazio. Tente de novo.' })
      }
    }

    if (visitor) {
      return json(res, 200, { reply, model, created, registered })
    }
    return json(res, 200, { reply, model, activities: rows.length, notes: notes.length, created })
  } catch (error) {
    return json(res, 502, { error: `Falha ao falar com a Groq: ${error.message}` })
  }
}
