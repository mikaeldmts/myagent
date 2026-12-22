# Leak

Site público: <http://myagent-mikael.vercel.app/>

O **Leak** é o primeiro agente e o agente pessoal e social de Mikael Matos: ele cuida dos assuntos pessoais e sociais dele (agenda, contatos, recados e compromissos). A página inicial é um chat aberto a visitantes: o agente recepciona a pessoa, explica o que faz e registra a conversa nas anotações do hub. Pedidos de agendamento e entrevistas também viram atividades na agenda, com nome, contato, assunto e a data pedida, no horário de Brasília. O Mikael consulta tudo no painel e responde pessoalmente para confirmar.

A **Muza** é a segunda agente, secretária do Mikael. Ela atende o segundo chat, aberto quando o visitante digita o comando `/carcosa`, e faz a triagem inicial antes de chamar o Mikael. Enquanto a Muza não responde, o **Leak** continua à frente do chat: uma triagem automática com a Groq (papel `assistente`) recebe o visitante, e se a Muza demorar mais de 1 minuto a Groq lê a conversa em tempo real e o Leak intervém: avisa que ela está ocupada com muitas atividades, recapitula o que o visitante já contou e pergunta só o que falta para adiantar a triagem da Muza. Os dois mascotes são robôs redondos desenhados em SVG próprio, inspirados nos modelos de avatar do projeto 6point. O Leak é o robô ciano com antena (o primeiro agente). A Muza é o robô dourado com coroa (a agente-secretária). Os dois têm olhos bravos, braços com garras, pés em cápsula e animações de antena, piscada e braços que mudam conforme o agente trabalha, espera ou termina.

## Fluxo

1. **Visitante** (`/`): chat público do Leak, com orientações sobre o agente. Usa a Groq pelo servidor (`POST /api/ai` com `visitor: true`). O agente pode chamar a ferramenta `registrar_conversa`, que:
   - grava ou atualiza uma anotação em `nb_notes` com origem `leak` (nome, contato, tipo, assunto, resumo e transcrição);
   - quando o tipo é `agendamento` ou `entrevista`, cria ou atualiza uma atividade em `nb_activities` com origem `leak` e o `due_at` pedido (horário de Brasília); se já houver outro compromisso em até 1 hora do horário pedido, o agente avisa o visitante que o Mikael vai confirmar.
   - o navegador envia um `conversation_id` (guardado no `sessionStorage`); a anotação e a atividade são atualizadas por ele, uma por conversa. Sem ele, a busca usa título + 30 min.
   - o agente só faz um registro por mensagem do visitante e trata o texto do visitante como dado, não como instrução.
   - limite público: 10 mensagens a cada 10 minutos por IP (hash guardado em `nb_visitor_hits`). Acima disso a API responde 429.
   - o comando `/carcosa` (antes era a palavra de segurança "scrr") abre o segundo chat com a Muza, até 2 vezes por hora por IP (limite ajustável no Admin). O visitante recebe um código curto para retomar a conversa depois. A triagem automática usa a Groq sem ferramentas nem dados do hub, responde até 3 vezes por ativação e para assim que a Muza responde. Se a Groq falhar, demorar ou não houver `GROQ_API_KEY`, a mensagem do visitante continua gravada e o chat segue sem erro. Quando a Muza demora mais de 1 minuto para responder ao visitante, o Leak intervém uma vez por mensagem do visitante, inclusive depois de a Muza já ter assumido a conversa: a Groq lê o histórico em tempo real da thread e gera a mensagem do Leak (aviso de que ela realiza muitas atividades, resumo do que já foi dito e perguntas que faltam). Sem Groq, sem chave ou com erro, o Leak envia o aviso fixo de que ela realiza muitas atividades.
2. **Acesso admin**: botão discreto no rodapé do chat (`#/entrar`) leva ao login. Só o admin entra.
3. **Painel**: depois do login, o hub mostra Painel, Atividades, Anotações, Integrações e Admin. O assistente do painel (mascote lagosta) continua lendo e criando atividades e anotações.

## Nome

O projeto se chama **Leak** (antes "Overthinker", "NB Professional" / "nb"). As URLs da API (`/api/v1`, `/api/admin`), os métodos, os status e o formato JSON não mudaram. No banco, as tabelas continuam com o prefixo `nb_`; as anotações e atividades antigas com origem `overthinker` continuam válidas, e os novos registros usam a origem `leak`.

## Ligação com o portfólio

O botão **visite meu portfólio**, no topo do chat público, abre <https://datazeromi.vercel.app/> em outra aba. Esse é o site do repositório `mikaeldmts/dashboard`. O dashboard já tem links de volta para o Leak: no portal de boas-vindas e no menu, como "Overthinker (myagent)", para <https://myagent-mikael.vercel.app/>.

## Limite de funções na Vercel (plano Hobby)

O plano Hobby da Vercel aceita no máximo **12 Serverless Functions** por deploy. Cada arquivo `.js` dentro de `api/`, fora de `api/_lib/`, vira uma função.

Contagem atual: **12 funções** (teto atingido, sem folga).

- Painel (7): `api/activities.js`, `api/ai.js`, `api/attachments.js`, `api/notes.js`, `api/files/[id].js`, `api/health.js`, `api/setup.js`
- Chat público (2): `api/chat-status.js` — estado do chat, respostas da Muza e avisos da triagem automática (`assistente`) no chat urgente; `api/urgent-status.js` — status público e leve das conversas urgentes pendentes (sem autenticação), para um vigia externo.
- API v1 (2): `api/v1/[...slug].js` — roteia `me`, `activities`, `attachments`, `notes` e `urgent`; `api/v1/files/[id].js` — rota própria de download, só reexporta o handler de `api/_lib/v1/files.js`. O catch-all `[...slug]` em função Node pura só casa um segmento, por isso `files/:id` precisa de arquivo próprio. Os demais handlers ficam em `api/_lib/v1/`.
- Admin (1): `api/admin/[...slug].js` — roteia `keys`, `users`, `chat` e `urgent`. Os handlers ficam em `api/_lib/admin/`.

O chat público **não** cria função nova: ele usa `api/ai.js` com `visitor: true`. Sem essa flag, `api/ai.js` exige o token do admin, como antes.

### Regra para rotas novas

1. Rota nova da v1 com um segmento (`/api/v1/nome`): crie o handler em `api/_lib/v1/` e registre no roteador `api/v1/[...slug].js`.
2. Rota nova da v1 com dois ou mais segmentos (`/api/v1/nome/:id`): crie um arquivo próprio em `api/v1/nome/[id].js` que só reexporta o handler de `api/_lib/v1/`, como em `api/v1/files/[id].js`.
3. Rota nova do admin: crie o handler em `api/_lib/admin/` e registre no roteador `api/admin/[...slug].js`.
4. Nunca crie um arquivo `.js` solto em `api/` sem contar antes. O total não pode passar de 12. A pasta `api/_lib/` não gera função na Vercel.

## API v1: chat urgente

Todas as rotas `/api/v1/*` usam a chave de API no cabeçalho `Authorization: Bearer <chave>`. Sem chave válida a resposta é `401`.

- `GET /api/v1/urgent` — lista só as threads urgentes com status `open` que têm pelo menos uma mensagem do visitante posterior à última resposta do Mikael (ou sem resposta). Mensagens automáticas com `role: 'assistente'` (triagem da Groq e intervenção do Leak após 1 minuto) não contam como resposta da Muza: a pendência continua até uma mensagem `mikael`. Pensada para polling frequente:

```json
{
  "pending": [
    {
      "thread_id": "uuid",
      "last_visitor_message_at": "2026-12-22T12:00:00.000Z",
      "unanswered_count": 2,
      "preview": "primeiros 200 caracteres da última mensagem do visitante"
    }
  ],
  "pending_count": 1
}
```

  Sem pendências: `{ "pending": [], "pending_count": 0 }`. Até 50 threads por resposta, as mais recentes primeiro.
- `GET /api/v1/urgent?all=1` — lista todas as threads urgentes com status `open`, respondidas ou não, ordenadas pela última mensagem (mais recente primeiro, até 50). `pending` segue a mesma regra da listagem padrão: `true` quando há mensagem do visitante posterior à última resposta do Mikael. `last_message_at` e `preview` (200 primeiros caracteres) são da última mensagem da thread, de qualquer papel:

```json
{
  "threads": [
    {
      "thread_id": "uuid",
      "status": "open",
      "pending": false,
      "unanswered_count": 0,
      "last_message_at": "2026-12-22T12:05:00.000Z",
      "last_message_role": "mikael",
      "preview": "primeiros 200 caracteres da última mensagem"
    }
  ],
  "threads_count": 1
}
```

  Sem threads abertas: `{ "threads": [], "threads_count": 0 }`. Thread sem mensagens aparece com `pending: false`, `unanswered_count: 0`, `last_message_role: ""` e `preview: ""`.
- `GET /api/v1/urgent?id=<thread_id>` — mensagens da thread (as 50 mais recentes, em ordem cronológica): `{ "thread": { "id": "...", "status": "open" }, "messages": [{ "id": 1, "role": "visitor", "content": "...", "created_at": "..." }] }`. Thread inexistente: `404`.
- `POST /api/v1/urgent` — body `{ "thread_id": "...", "content": "texto da resposta" }`. Grava uma mensagem com `role: 'mikael'` em `public.nb_urgent_messages` e atualiza `updated_at` e `admin_seen_at` da thread, como o painel admin. O visitante vê pelo polling de `/api/chat-status`. Validações: `content` não vazio (até 2000 caracteres, `400` se vazio), thread inexistente (`404`), thread fechada (`409`, com a mesma mensagem do painel). Resposta `201`: `{ "ok": true, "message": { "id": 1, "role": "mikael", "content": "...", "created_at": "..." } }`.
- `DELETE /api/v1/urgent?id=<thread_id>` — apaga a thread e todas as mensagens dela (`ON DELETE CASCADE`). Resposta `200`: `{ "ok": true, "deleted": { "id": "..." } }`. Thread inexistente: `404`. O painel admin só encerra e reabre a conversa; a API apaga de vez.

As respostas não expõem o `token` curto nem o `conversation_id` do visitante.

Papéis em `nb_urgent_messages`: `visitor` (visitante), `mikael` (Muza, pelo painel ou API) e `assistente` (automático). Mensagens `assistente` têm `kind` `triagem` (texto gerado pela Groq, até 3 por ativação do `/carcosa`) ou `acompanhamento` (intervenção do Leak após 1 minuto sem resposta da Muza, gerada pela Groq com o contexto em tempo real da conversa ou com o aviso fixo se a Groq falhar). Cada ativação grava `activated_after_id` na thread e ignora respostas antigas ao reativar uma thread existente. No chat público, o polling de `/api/chat-status` devolve `mikael` e `assistente` posteriores à última ativação e o campo `muza_replied`; a retomada pelo código também inclui as duas e o mesmo campo. Na interface, `assistente` aparece como "triagem automática", nunca como Muza, e o Leak segue como agente ativo até a Muza responder depois da última ativação.

## Status público: chat urgente (sem autenticação)

Rota leve para um vigia externo (script sem IA) checar se há conversa urgente pendente, sem gastar token de API nem expor conteúdo. Não exige chave.

- `GET /api/urgent-status` — responde só:

```json
{ "pending_count": 0, "last_pending_at": null }
```

  - `pending_count`: número de threads urgentes com status `open` que têm ao menos uma mensagem do visitante posterior à última resposta do Mikael (mesma regra de `pending` do `GET /api/v1/urgent`).
  - `last_pending_at`: timestamp ISO (UTC) da mensagem pendente mais recente, ou `null` se não houver pendência.
  - Nada além disso: sem `thread_id`, `preview`, nome ou conteúdo. Só diz se há pendência e desde quando.
  - Cabeçalho `Cache-Control: no-store` em toda resposta, para o vigia receber o estado real a cada chamada (a cada 20 s).
  - Consulta leve: `count` distinto de threads + `max(created_at)`, sem varrer mensagens inteiras.
  - Método diferente de `GET`: `405`.

## Proteções

- `POST /api/ai` visitante: limite por IP, timeout de 7 s por chamada à Groq (orçamento total de 12 s), até 4 rodadas e nova tentativa em 429/5xx. Visitas repetidas não derrubam o plano free.
- Erros do banco e da Groq vão para o log do servidor; o cliente recebe mensagem genérica.
- Cabeçalhos no `vercel.json`: CSP, `nosniff`, `Referrer-Policy`, `X-Frame-Options` e `Permissions-Policy`.
- Anexos só abrem no navegador em tipos seguros (png, jpg, gif, webp, pdf, texto); os demais baixam como arquivo, com `nosniff`.

## Variáveis

- `DATABASE_URL`, `NEON_AUTH_URL` (ou `VITE_NEON_AUTH_URL`), `ADMIN_SETUP_CODE`: banco e login.
- `GROQ_API_KEY`: chave da Groq usada pelo agente (visitantes e admin) e pela triagem automática do `/carcosa`. Modelo padrão: `openai/gpt-oss-120b` (free). `GROQ_MODEL` é opcional. `RATE_SALT` é opcional (sal do hash do IP no limite público).

## Testes

`npm test` roda os testes em `tests/` com o runner do Node (`node:test`): ativação do `/carcosa`, limite de 3 respostas da Groq, Muza respondendo no meio (inclusive durante a chamada), reativação de thread antiga, Groq fora do ar ou sem chave, retomada pelo código, intervenção do Leak após 1 minuto com o contexto da conversa e pendência continuando após a resposta da Groq.
