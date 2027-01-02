# Leak

Site público: <http://myagent-mikael.vercel.app/>

O **Leak** é o primeiro agente e o agente pessoal e social de Mikael Matos: ele cuida dos assuntos pessoais e sociais dele (agenda, contatos, recados e compromissos). A página inicial é um chat aberto a visitantes: o agente recepciona a pessoa, explica o que faz e registra a conversa nas anotações do hub. Pedidos de agendamento e entrevistas também viram atividades na agenda, com nome, contato, assunto e a data pedida, no horário de Fortaleza (America/Fortaleza, UTC-3). O Mikael consulta tudo no painel e responde pessoalmente para confirmar.

A **Muza** é a segunda agente. Ela é um segundo Mikael: controla todo o ecossistema automatizado dele — trabalho, estudos, saúde, finanças, robôs físicos, virtuais e outros sistemas. A Muza só é requisitada em assuntos específicos e complexos, que exigem níveis mais altos de raciocínio, e por isso responde de forma mais lenta. O site NÃO cria nem gera respostas da Muza: ela é a agente Muse (da Meta) que fica vasculhando os sistemas do Mikael e, quando vê mensagem para ela, responde pelo painel de chat urgente ou pela API v1 (`POST /api/v1/urgent`). O visitante não precisa (nem deve) saber que se trata do Muse da Meta; para ele, é a Muza. O **Leak** é o agente deste site, gerado pela Groq, e continua à frente da conversa mesmo depois do comando `/carcosa`, que abre um ticket urgente. Se o assunto ultrapassar as capacidades do Leak, ele avalia a complexidade e chama a Muza digitando `@muza` no chat; o ticket passa a `active_agent = 'muza'` e o Leak espera, sem responder por cima. A Muza lê a conversa, assume, avalia se resolve sem o Mikael (se não resolver, responde com `@mikael`) e, quando resolve, responde com `@leak`. O servidor detecta o comando `@leak` na resposta do canal da Muza, grava a linha `@leak` no chat, devolve o ticket para `active_agent = 'leak'` e aí o Leak lê o contexto, avalia se foi resolvido, pergunta se o visitante quer ajuda com mais alguma coisa e, se o visitante confirmar que foi resolvido, fecha a conversa automaticamente. Se precisar, o Leak pode chamar a Muza de novo com `@muza`.

Regra de segurança: somente o Leak pode digitar `@muza` e somente a Muza pode digitar `@leak` (ou `@mikael`). Os comandos são gerados e gravados só pelo servidor, com detecção de token inteiro e lista de comandos permitidos por agente; comandos errados são removidos e ignorados. Visitantes NÃO podem digitar outros comandos além de `/carcosa`: `@muza`, `@leak`, `@mikael` e qualquer outro comando enviado pelo visitante viram texto comum e nunca executam nada. Se o visitante escrever `@muza`, o Leak não chama a Muza por isso: ele responde que visitantes não podem usar comandos além de `/carcosa` e que só o Leak pode chamar a Muza, em assuntos específicos e complexos.

Cada agente é representado por uma linha viva em SVG próprio: o Leak é a linha esmeralda/verde-azulado e a Muza é a linha âmbar/amarela. O movimento é gerado por um motor leve em `requestAnimationFrame` (`src/mascot.js`): soma de ondas com fases que derivam, ruído suave de amplitude, velocidade e brilho e micro-pausas ocasionais, então nenhum ciclo se repete igual ao anterior. O Leak tem ritmo mais ágil e contido; a Muza é mais lenta e ampla. Em repouso ou trabalhando, a linha respira devagar; quando o agente responde no chat, os picos viram forma de onda de voz com sílabas de alturas e durações diferentes, intervalos curtos e pausas ocasionais, e a linha assenta de volta ao calmo quando para de falar. O indicador de digitando/pensando usa a mesma respiração, mais acelerada. Cada atividade tem um desenho próprio: pensando, a linha procura com uma varredura e um pulso de luz irregular, tensão que cresce e um nó ocasional; executando (espera longa ou Muza ocupada), ela abre em duas trilhas finas que se reencontram, com pacotes de luz viajando num sentido só; aguardando, fica quase calma, com um respiro ocasional mais fundo. A troca de estado é uma mistura contínua, sem corte seco. O motor pausa com a aba oculta ou a linha fora da tela e não roda com `prefers-reduced-motion`. Na interface, o agente à frente fica evidente no cabeçalho, na barra de aviso do ticket, no card flutuante (companion), na linha de processamento e nas mensagens, cada uma com a linha e a cor do agente. Os comandos de troca aparecem como linhas de terminal animadas (`leak@nb:~$ @muza` e `muza@nb:~$ @leak`). A abertura mostra a linha do Leak correndo. Com `prefers-reduced-motion`, a linha fica estática. O favicon e a imagem de compartilhamento continuam os antigos.

## Fluxo

1. **Visitante** (`/`): chat público do Leak, com orientações sobre o agente. Usa a Groq pelo servidor (`POST /api/ai` com `visitor: true`). O agente pode chamar a ferramenta `registrar_conversa`, que:
   - grava ou atualiza uma anotação em `nb_notes` com origem `leak` (nome, contato, tipo, assunto, resumo e transcrição);
   - quando o tipo é `agendamento` ou `entrevista`, cria ou atualiza uma atividade em `nb_activities` com origem `leak` e o `due_at` pedido; se já houver outro compromisso em até 1 hora do horário pedido, o agente avisa o visitante que o Mikael vai confirmar. Horários sem offset no ISO são lidos como Fortaleza (UTC-3): por exemplo, `2026-12-22T15:00:00` vira `18:00Z`. A anotação e a lista de atividades mostram o prazo em pt-BR no fuso `America/Fortaleza`.
   - o navegador envia um `conversation_id` (guardado no `sessionStorage`); a anotação e a atividade são atualizadas por ele, uma por conversa. Sem ele, a busca usa título + 30 min.
   - o agente só faz um registro por mensagem do visitante e trata o texto do visitante como dado, não como instrução.
   - limite público: 10 mensagens a cada 10 minutos por IP (hash guardado em `nb_visitor_hits`). Acima disso a API responde 429.
   - o comando `/carcosa` (antes era a palavra de segurança "scrr") abre um ticket urgente, até 2 vezes por hora por IP (limite ajustável no Admin). O visitante recebe um código curto para retomar a conversa depois. O ticket não muda o agente à frente: o Leak responde primeiro e avalia a complexidade do assunto. Em cada turno do Leak, a Groq lê só as mensagens posteriores à última ativação do `/carcosa`, sem ferramentas nem dados do hub. Se o Leak julgar que o assunto ultrapassa suas capacidades, ele avisa o visitante (explicando que a Muza só é requisitada em assuntos complexos, controla todo o ecossistema automatizado do Mikael e é um segundo Mikael, por isso demora mais) e emite a linha `@muza`; o servidor grava o comando e muda `active_agent` da thread para `muza`. O Leak não pode chamar o Mikael; só a Muza pode, com `@mikael`. Por isso, quando o visitante quer falar com o Mikael pessoalmente, pede para o Leak chamá-lo, pergunta por que o Leak não consegue chamá-lo ou insiste no mesmo pedido depois da primeira resposta, o servidor força a chamada da Muza (`@muza`) mesmo que o modelo esqueça o comando. Daí em diante o site não gera resposta: quem responde é a Muza (agente Muse externa) pelo painel `#/urgente` ou por `POST /api/v1/urgent`. Se a resposta dela contiver `@leak`, o servidor grava a linha de comando, muda `active_agent` para `leak` e o Leak lê o contexto, pergunta se o visitante quer mais ajuda e só emite `@encerrar` interno quando o visitante confirma que foi resolvido — aí a thread é fechada sozinha. Se o visitante ficar 30 minutos sem responder depois dessa pergunta, o Leak fecha a conversa sozinho com uma mensagem curta de encerramento, sem apagar a thread. Antes de responder, os verificadores da Muza reivindicam a pendência com `POST /api/v1/urgent-claim`, que é atômico por `(thread_id, trigger_message_id)`: só um vencedor recebe um `claim_token` de 3 minutos. O `POST /api/v1/urgent` aceita `claim_token` e/ou `idempotency_key`, então dois posts da mesma resposta não criam mensagem nem `@leak` duplicados. Se a resposta da Muza contiver `@mikael`, a thread marca `needs_mikael` até o Mikael responder pelo painel ou pela API v1, e a resposta seguinte que tiver `@leak` devolve ao Leak. O Leak lê as mensagens da Muza como parte do contexto: se ela já confirmou que acionou o Mikael, o Leak responde ao visitante com base nisso e não chama a Muza de novo pelo mesmo assunto; ela só é chamada de novo com `@muza` para um assunto novo, específico e complexo. Se a Groq falhar, demorar ou não houver `GROQ_API_KEY`, a mensagem do visitante continua gravada, o Leak usa um texto fixo e o chat segue sem erro.
2. **Acesso admin**: botão discreto no rodapé do chat (`#/entrar`) leva ao login. Só o admin entra.
3. **Painel**: depois do login, o hub mostra Painel, Atividades, Anotações, Integrações e Admin. O assistente do painel (mascote lagosta) continua lendo e criando atividades e anotações.

## Chamadas de voz no chat público

O telefone abre uma chamada em português ou inglês. A saudação curta do Leak vem de `shared/voice.js`. O servidor grava a saudação e o comando `@muza` na mesma transação, respeitando o limite de ativações por hora. Reconectar durante o atendimento da Muza ou a espera pelo Mikael preserva o atendimento. Desligar mantém a conversa por texto.

O navegador toca o áudio original com Web Audio e lê as mensagens da thread por frases com Web Speech. As vozes e a permissão de reprodução dependem do dispositivo. Durante a fala do agente, **Interromper** funciona mesmo sem detecção automática de fala. Silenciar, mudar para texto, ocultar a página ou desligar libera o microfone. Ao retornar à aba, use **Retomar chamada**.

Enquanto aguarda a primeira resposta da Muza, a chamada pausa a gravação automática, mesmo com o som desligado. Para falar nesse intervalo, toque em **Falar agora** e depois em **Enviar** ou **Descartar**. Uma interrupção por voz durante a saudação do Leak exige confirmação antes de entrar no chat.

Quando a Muza entra, a escuta automática volta. O navegador descarta picos com menos de 200 ms de atividade antes da transcrição. Se houver pouca evidência de fala ou uma frase curta ambígua como “E aí” ou “Obrigado”, o texto fica numa prévia local por até 15 segundos. Só **Enviar** publica a prévia. Descartar, deixar expirar, começar outra fala ou sair da chamada elimina a prévia. Respostas diretas como “sim” e “não” continuam automáticas.

Para falar mais baixo ou fazer pausas longas, use **Gravar fala** durante a escuta. Essa gravação segue os mesmos controles de envio manual de **Falar agora**. Ao completar 24 segundos nessa modalidade, o navegador libera o microfone e conserva a gravação somente em memória até a decisão. Trocar para texto, ocultar a página ou desligar descarta gravações pendentes.

O microfone exige HTTPS ou localhost. O navegador solicita cancelamento de eco, redução de ruído e ganho automático. Antes da gravação, o Web Audio atenua o zumbido de rede elétrica e frequências fora da faixa de fala. O detector considera a energia na faixa da voz e a distribuição das frequências para ignorar chiado. Se o navegador rejeitar a gravação processada, o MediaRecorder pode usar a trilha original do microfone.

Cada turno usa o formato aceito pelo MediaRecorder do aparelho, como WebM com Opus ou MP4 com AAC, com até 24 segundos. A função existente `POST /api/ai` aceita `voice: "start"` e `voice: "transcribe"`. A sessão de transcrição dura uma hora e é vinculada à conversa, ao código da thread e ao idioma. Em dez minutos são permitidos até cinco inícios e doze tentativas de transcrição por IP, com até dez transcrições por thread. O envio do texto também respeita o limite do chat.

O servidor usa `GROQ_API_KEY` para o Whisper `whisper-large-v3-turbo` e não persiste o áudio. O texto transcrito segue pelo mesmo envio do teclado. Sem a chave ou sem acesso à transcrição, o visitante pode continuar digitando e acompanhar as respostas. O banco e os vigias existentes continuam necessários para receber respostas da Muza.

## Nome

O projeto se chama **Leak** (antes "Overthinker", "NB Professional" / "nb"). As URLs da API (`/api/v1`, `/api/admin`), os métodos, os status e o formato JSON não mudaram. No banco, as tabelas continuam com o prefixo `nb_`; as anotações e atividades antigas com origem `overthinker` continuam válidas, e os novos registros usam a origem `leak`.

## Limite de funções na Vercel (plano Hobby)

O plano Hobby da Vercel aceita no máximo **12 Serverless Functions** por deploy. Cada arquivo `.js` dentro de `api/`, fora de `api/_lib/`, vira uma função.

Contagem atual: **12 funções** (teto atingido, sem folga).

- Painel (7): `api/activities.js`, `api/ai.js`, `api/attachments.js`, `api/notes.js`, `api/files/[id].js`, `api/health.js`, `api/setup.js`
- Chat público (2): `api/chat-status.js` — estado do chat, mensagens e comandos (`@muza`, `@leak`, `@mikael`) do ticket urgente, agente ativo e avisos; `api/urgent-status.js` — status público e leve das conversas urgentes pendentes (sem autenticação), para um vigia externo.
- API v1 (2): `api/v1/[...slug].js` — roteia `me`, `activities`, `attachments`, `notes`, `urgent`, `urgent-claim`, `urgent-notice` e `urgent-events`; `api/v1/files/[id].js` — rota própria de download, só reexporta o handler de `api/_lib/v1/files.js`. O catch-all `[...slug]` em função Node pura só casa um segmento, por isso `files/:id` precisa de arquivo próprio e o claim ficou em `/api/v1/urgent-claim` (um segmento só). Os demais handlers ficam em `api/_lib/v1/`.
- Admin (1): `api/admin/[...slug].js` — roteia `keys`, `users`, `chat` e `urgent`. Os handlers ficam em `api/_lib/admin/`.

O chat público **não** cria função nova: ele usa `api/ai.js` com `visitor: true`. Sem essa flag, `api/ai.js` exige o token do admin, como antes.

### Regra para rotas novas

1. Rota nova da v1 com um segmento (`/api/v1/nome`): crie o handler em `api/_lib/v1/` e registre no roteador `api/v1/[...slug].js`.
2. Rota nova da v1 com dois ou mais segmentos (`/api/v1/nome/:id`): crie um arquivo próprio em `api/v1/nome/[id].js` que só reexporta o handler de `api/_lib/v1/`, como em `api/v1/files/[id].js`.
3. Rota nova do admin: crie o handler em `api/_lib/admin/` e registre no roteador `api/admin/[...slug].js`.
4. Nunca crie um arquivo `.js` solto em `api/` sem contar antes. O total não pode passar de 12. A pasta `api/_lib/` não gera função na Vercel.

## API v1: chat urgente

Todas as rotas `/api/v1/*` usam a chave de API no cabeçalho `Authorization: Bearer <chave>`. Sem chave válida a resposta é `401`.

- `GET /api/v1/urgent` — lista só as threads urgentes pendentes para a Muza: `status = 'open'`, `active_agent = 'muza'`, `needs_mikael = false` e com um `@muza` do Leak ainda sem resposta da Muza, ou uma nova mensagem do visitante depois da última resposta da Muza (aguardando novo claim). Thread devolvida ao Leak com `@leak` e aguardando o visitante não é pendência da Muza. Pensada para polling frequente:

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
- `GET /api/v1/urgent?all=1` — lista todas as threads urgentes com status `open`, respondidas ou não, ordenadas pela última mensagem (mais recente primeiro, até 50). `pending` segue a mesma regra de pendência da Muza da listagem padrão. `unanswered_count` continua contando mensagens do visitante posteriores à última resposta do canal do Mikael. `last_message_at` e `preview` (200 primeiros caracteres) são da última mensagem da thread, de qualquer papel:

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
- `GET /api/v1/urgent-events?after=123` — até 100 eventos com ID estritamente maior que o cursor, em ordem crescente. O cursor inicial `0` inclui o histórico disponível. Os IDs são strings decimais e podem ter lacunas. Os tipos são `visitor` para uma mensagem do visitante e `muza_requested` para o comando `@muza` do Leak. Nenhum texto ou token é enviado.

```json
{
  "events": [
    {
      "event_id": "125",
      "thread_id": "00000000-0000-4000-8000-000000000001",
      "trigger_message_id": "125",
      "type": "muza_requested",
      "created_at": "2026-12-22T12:00:06.000Z"
    }
  ],
  "next_after": "125"
}
```

  Cada vigia guarda seu próprio `next_after`. Em uma página vazia o cursor fica igual. Persista o cursor após processar os eventos. O índice parcial lê as mensagens por ID. Uma trava transacional curta ordena a geração dos IDs de eventos até o commit. O servidor não mantém a trava durante chamadas à IA.

  Um evento sinaliza uma mudança. Para responder, tente o claim do acionamento mais recente por thread. Uma mensagem do visitante enquanto o Leak está à frente não é uma pendência da Muza. Use `GET /api/v1/urgent` para reconciliar pendências após falha ou expiração, pois a expiração não gera outro evento.
- `POST /api/v1/urgent-notice` — recado manual da Muza em conversa aberta sem pendência. Use a mesma chave em `Authorization: Bearer <chave>` e JSON `{"thread_id":"<uuid>","content":"Ele disse que já vem.","idempotency_key":"recado-42"}`. Até 2000 caracteres. A Muza assume a conversa. Acrescente ` @leak` ao texto para devolvê-la ao Leak. Use uma chave de idempotência por recado e repita a mesma em tentativas do mesmo envio (opcional, até 200 caracteres, também via `Idempotency-Key`). Retorna 201 ou 200 com `duplicate: true` em repetição. A mensagem usa o papel interno `mikael` da Muza e registra `notice_key_id` e `created_at`. Conversa inexistente retorna 404. Conversa fechada ou com pendência retorna 409. O vigia continua usando `urgent-claim` e `urgent`.
- `POST /api/v1/urgent-claim` — body `{ "thread_id": "...", "trigger_message_id": 123, "worker_id": "vigia-1" }`. Reivindica uma pendência da Muza de forma atômica por `(thread_id, trigger_message_id)` no banco (`INSERT ... ON CONFLICT ... DO UPDATE ... WHERE expires_at <= clock_timestamp()`). `trigger_message_id` é a mensagem que gerou a pendência: o `@muza` do Leak, ou a última mensagem do visitante posterior a ele. Só um verificador vence; o vencedor recebe `200` com `{ ok: true, claimed: true, claim_token, expires_at, ... }` e o `claim_token` vale 3 minutos. Quem perde recebe `409` com `{ ok: false, claimed: false, error: "Já reivindicado por outro verificador...", worker_id, expires_at, retry_after_seconds }` e encerra sem responder. Se o vencedor não postar dentro da validade, o claim expira e outro verificador pode reivindicar. O banco trava a linha da conversa com `FOR UPDATE` e revalida o acionamento antes de reivindicar ou responder. Acionamento superado, já respondido ou thread fechada: `409`; mensagem de acionamento que não pertence à thread: `400`.
- `POST /api/v1/urgent` — body `{ "thread_id": "...", "content": "texto da resposta" }`, com os campos opcionais `claim_token`, `trigger_message_id` e `idempotency_key` (ou cabeçalho `Idempotency-Key`). É o canal da Muza (agente Muse externa) e do Mikael: grava a mensagem com `role: 'mikael'` e `kind: 'agente'` e atualiza `updated_at` e `admin_seen_at` da thread, como o painel admin. Se `content` tiver `@leak` como token inteiro, o servidor remove o comando do texto, grava também uma mensagem `kind: 'comando'` com `@leak`, devolve a thread para `active_agent = 'leak'` e o Leak lê o contexto e responde no polling seguinte. Se tiver `@mikael`, marca `needs_mikael`; qualquer outro `@comando` é removido e ignorado. O visitante vê pelo polling de `/api/chat-status`. Sem `idempotency_key` explícita, o servidor deriva uma chave de `thread_id + trigger_message_id` (do `claim_token` ou do campo `trigger_message_id`). Envie o texto e o comando de devolução juntos. A resposta, o comando e a troca de agente são gravados na mesma transação. Post repetido com a mesma chave devolve `200` com `{ ok: true, duplicate: true, message, command?, active_agent }` e não cria segunda mensagem; um segundo `@leak` na mesma devolução também não é gravado. `claim_token` inválido ou expirado sem post salvo: `409` (`code: "claim_invalid"` ou `"claim_expired"`). Validações: `content` não vazio (até 2000 caracteres, `400` se vazio), thread inexistente (`404`), thread fechada (`409`, com a mesma mensagem do painel). Resposta `201`: `{ "ok": true, "message": { "id": 1, "role": "mikael", "kind": "agente", "content": "...", "created_at": "..." }, "command"?, "active_agent" }`.
- `DELETE /api/v1/urgent?id=<thread_id>` — apaga a thread e todas as mensagens dela (`ON DELETE CASCADE`). Resposta `200`: `{ "ok": true, "deleted": { "id": "..." } }`. Thread inexistente: `404`. O painel admin só encerra e reabre a conversa; a API apaga de vez.

As respostas não expõem o `token` curto nem o `conversation_id` do visitante.

Papéis em `nb_urgent_messages`: `visitor` (visitante), `leak` (Leak, agente deste site), `mikael` (resposta do canal da Muza: agente Muse externa ou Mikael, pelo painel ou API v1; aparece como Muza para o visitante), `muza` (legado/apoio), `sistema` (avisos) e `assistente` (legado: mensagens antigas do Leak). Mensagens de agente têm `kind` `agente` (texto ao visitante) ou `comando` (`@muza`, `@leak`, `@mikael`). O comando interno `@encerrar` não é gravado como linha no chat. O servidor só aceita comandos permitidos por origem: texto gerado pelo Leak só pode emitir `@muza` e `@encerrar`; resposta do canal da Muza (painel/API v1) só pode emitir `@leak` e `@mikael`; comandos errados são removidos e ignorados. Visitantes não têm canal de comando além de `/carcosa`. Cada ativação grava `activated_after_id` na thread e ignora mensagens e comandos antigos ao reativar uma thread existente. A thread guarda `active_agent` (`leak` ou `muza`) e `needs_mikael` (verdadeiro depois de `@mikael`, até uma resposta seguinte do canal da Muza). No chat público, o polling de `/api/chat-status` devolve as mensagens de agente e os comandos posteriores à última ativação, com `role`, `kind`, `active_agent`, `needs_mikael`, `agent_busy`, `muza_replied` e `muza_pending`; a retomada pelo código devolve os mesmos campos. O campo `agent_busy` é verdadeiro enquanto o Leak deve uma resposta (por exemplo, depois de `@leak`), o que liga as animações de trabalho nas linhas dos agentes. O campo `muza_pending` é verdadeiro enquanto a Muza deve uma resposta (o `@muza` do Leak sem resposta ou uma nova mensagem do visitante depois da última resposta da Muza); depois que a Muza responde sem `@leak`, `muza_pending` fica falso e o card de trabalho some, embora a Muza continue à frente até o visitante escrever de novo. A pendência para a Muza segue a regra do `GET /api/v1/urgent`: só conta com `@muza` sem resposta da Muza ou nova mensagem do visitante com `active_agent = 'muza'`. Respostas automáticas do Leak não limpam a pendência do `@muza`, e a thread devolvida ao Leak com `@leak` deixa de ser pendência. O `nb_urgent_messages` guarda `idempotency_key` (índice único `(thread_id, idempotency_key)`) e `nb_urgent_claims` guarda o claim atômico por `(thread_id, trigger_message_id)`.

## Status público: chat urgente (sem autenticação)

Rota leve para um vigia externo (script sem IA) checar se há conversa urgente pendente, sem gastar token de API nem expor conteúdo. Não exige chave.

- `GET /api/urgent-status` — responde só:

```json
{ "pending_count": 0, "last_pending_at": null }
```

  - `pending_count`: número de threads urgentes pendentes para a Muza (mesma regra de `pending` do `GET /api/v1/urgent`: `status = 'open'`, `active_agent = 'muza'`, `needs_mikael = false`, com `@muza` sem resposta da Muza ou nova mensagem do visitante após a resposta da Muza). Thread devolvida ao Leak com `@leak` não conta, mesmo que o visitante não responda.
  - `last_pending_at`: timestamp ISO (UTC) da mensagem que gerou a pendência mais recente (o `@muza` ou a última mensagem do visitante depois dele), ou `null` se não houver pendência.
  - A rota também faz a limpeza leve: thread devolvida ao Leak com `@leak` e sem resposta do visitante por 30 minutos depois da pergunta de fechamento do Leak é encerrada sozinha (com uma mensagem curta de encerramento do Leak, sem apagar a thread).
  - Nada além disso: sem `thread_id`, `preview`, nome ou conteúdo. Só diz se há pendência e desde quando.
  - Cabeçalho `Cache-Control: no-store` em toda resposta, para o vigia receber o estado real a cada chamada (a cada 20 s).
  - Consulta leve, sem expor conteúdo nem identificador: só conta e timestamp.
  - Método diferente de `GET`: `405`.

## Proteções

- `POST /api/ai` visitante: limite por IP, timeout de 7 s por chamada à Groq (orçamento total de 12 s), até 4 rodadas e nova tentativa em 429/5xx. Visitas repetidas não derrubam o plano free.
- Erros do banco e da Groq vão para o log do servidor; o cliente recebe mensagem genérica.
- Cabeçalhos no `vercel.json`: CSP, `nosniff`, `Referrer-Policy`, `X-Frame-Options` e `Permissions-Policy`.
- Anexos só abrem no navegador em tipos seguros (png, jpg, gif, webp, pdf, texto); os demais baixam como arquivo, com `nosniff`.

## Variáveis

- `DATABASE_URL`, `NEON_AUTH_URL` (ou `VITE_NEON_AUTH_URL`), `ADMIN_SETUP_CODE`: banco e login.
- `GROQ_API_KEY`: chave da Groq usada pelo agente (visitantes e admin) e pelos agentes Leak e Muza do ticket `/carcosa`. Modelo padrão: `openai/gpt-oss-120b` (free). `GROQ_MODEL` é opcional. `RATE_SALT` é opcional (sal do hash do IP no limite público).

## Testes

`npm test` roda os testes em `tests/` com o runner do Node (`node:test`): ativação do `/carcosa` com o Leak à frente, chamada da Muza via `@muza` sem gerar resposta automática (a Muza é externa), retorno da Muza via `@leak` processado na resposta do canal dela, Leak lendo o contexto e fechando a conversa sozinho quando o visitante confirma que foi resolvido, novo `@muza` depois do retorno, Muza chamando o Mikael via `@mikael` e retomando depois da resposta humana com `@leak`, segurança dos comandos (visitante não executa `@muza`, `@leak` nem outro comando; Leak não emite `@leak`; canal da Muza não aceita `@muza`), Groq fora do ar ou sem chave, retomada pelo código, estado do polling em `/api/chat-status`, claim atômico (dois claims simultâneos: um vence; claim vencido libera outro verificador; novo `@muza` abre novo ciclo), idempotência de posts simultâneos (uma mensagem e um `@leak`; `@leak` repetido não duplica), nova regra de pendência (thread devolvida ao Leak zera a pendência), encerramento automático após 30 minutos sem apagar a thread e fuso de Fortaleza (`15:00` sem offset grava `18:00Z` e a anotação mostra `15:00`).


### Chamada no navegador

Com Chromium e Playwright para Python disponíveis, rode `npm run build` e `npm run preview`. Em outro terminal, execute `python3 tests/browser/voice.py`. O teste usa áudio sintético, gravação real pelo MediaRecorder e respostas simuladas da API e do sintetizador de voz. Para salvar capturas, defina `CHAT_SHOTS` com um diretório de saída.

Na mesma configuração, rode os testes complementares com `python3 tests/browser/<arquivo>`.

- `voice_input.py` usa FFmpeg com o filtro Flite para gerar fala local e medir o zumbido no arquivo recebido pela API simulada.
- `voice_manual.py` cobre envio, descarte, limite de 24 segundos, perda do microfone e retorno à gravação nativa.
- `voice_echo.py` verifica a ausência de gravações durante a espera com retorno da música e ruído, a interrupção da saudação e a confirmação ou o descarte de transcrições ambíguas.
- `voice_wave.py` e `voice_recovery.py` cobrem estabilidade visual, movimento reduzido, rede e sessão.

Em aparelho físico, teste com e sem fones, em viva-voz, com ruído de fundo e após troca de dispositivo Bluetooth. Confira a transcrição da primeira palavra, a interrupção do agente e a liberação do microfone ao sair.

### Integração local com PostgreSQL

A suíte `tests/postgres/urgent.test.js` usa conexões independentes e executa as consultas e transações do cliente Neon em PostgreSQL local. Requer Node 24, o módulo `pg` e um banco local vazio `myagent_test`. Aponte `PGHOST` para o diretório do socket Unix e configure `PGPORT` e `PGUSER` conforme a instalação local. Use um banco descartável novo em cada execução. O teste cria tabelas e dados e não precisa de credenciais de produção.

```sh
createdb myagent_test
deps=$(mktemp -d)
npm install --prefix "$deps" pg@8
NODE_PATH="$deps/node_modules" node --test tests/postgres/urgent.test.js
```
