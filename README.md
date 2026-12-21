# Overthinker

Site público: <http://myagent-mikael.vercel.app/>

O Overthinker é o agente pessoal de Mikael Matos. A página inicial é um chat aberto a visitantes: o agente recepciona a pessoa, explica o que faz e registra a conversa nas anotações do hub. Pedidos de agendamento e entrevistas também viram atividades na agenda, com nome, contato, assunto e a data pedida. O Mikael consulta tudo no painel e ajusta a agenda.

## Fluxo

1. **Visitante** (`/`): chat público do Overthinker, com orientações sobre o agente. Usa a Groq pelo servidor (`POST /api/ai` com `visitor: true`). O agente pode chamar a ferramenta `registrar_conversa`, que:
   - grava ou atualiza uma anotação em `nb_notes` com origem `overthinker` (nome, contato, tipo, assunto, resumo e transcrição);
   - quando o tipo é `agendamento` ou `entrevista`, cria ou atualiza uma atividade em `nb_activities` com origem `overthinker` e o `due_at` pedido.
2. **Acesso admin**: botão discreto no rodapé do chat (`#/entrar`) leva ao login. Só o admin entra.
3. **Painel**: depois do login, o hub mostra Painel, Atividades, Anotações, Integrações e Admin. O assistente do painel (mascote lagosta) continua lendo e criando atividades e anotações.

## Nome

O projeto se chama **Overthinker** (antes "NB Professional" / "nb"). As URLs da API (`/api/v1`, `/api/admin`), os métodos, os status e o formato JSON não mudaram. No banco, as tabelas continuam com o prefixo `nb_`.

## Ligação com o portfólio

O botão **visite meu portfólio**, no topo do chat público, abre <https://datazeromi.vercel.app/> em outra aba. Esse é o site do repositório `mikaeldmts/dashboard`. O dashboard já tem links de volta para o Overthinker: no portal de boas-vindas e no menu, como "Overthinker (myagent)", para <https://myagent-mikael.vercel.app/>.

## Limite de funções na Vercel (plano Hobby)

O plano Hobby da Vercel aceita no máximo **12 Serverless Functions** por deploy. Cada arquivo `.js` dentro de `api/`, fora de `api/_lib/`, vira uma função.

Contagem atual: **10 funções** (folga de 2).

- Painel (7): `api/activities.js`, `api/ai.js`, `api/attachments.js`, `api/notes.js`, `api/files/[id].js`, `api/health.js`, `api/setup.js`
- API v1 (2): `api/v1/[...slug].js` — roteia `me`, `activities`, `attachments` e `notes`; `api/v1/files/[id].js` — rota própria de download, só reexporta o handler de `api/_lib/v1/files.js`. O catch-all `[...slug]` em função Node pura só casa um segmento, por isso `files/:id` precisa de arquivo próprio. Os demais handlers ficam em `api/_lib/v1/`.
- Admin (1): `api/admin/[...slug].js` — roteia `keys` e `users`. Os handlers ficam em `api/_lib/admin/`.

O chat público **não** cria função nova: ele usa `api/ai.js` com `visitor: true`. Sem essa flag, `api/ai.js` exige o token do admin, como antes.

### Regra para rotas novas

1. Rota nova da v1 com um segmento (`/api/v1/nome`): crie o handler em `api/_lib/v1/` e registre no roteador `api/v1/[...slug].js`.
2. Rota nova da v1 com dois ou mais segmentos (`/api/v1/nome/:id`): crie um arquivo próprio em `api/v1/nome/[id].js` que só reexporta o handler de `api/_lib/v1/`, como em `api/v1/files/[id].js`.
3. Rota nova do admin: crie o handler em `api/_lib/admin/` e registre no roteador `api/admin/[...slug].js`.
4. Nunca crie um arquivo `.js` solto em `api/` sem contar antes. O total precisa ficar em 10, com teto de 12. A pasta `api/_lib/` não gera função na Vercel.

## Variáveis

- `DATABASE_URL`, `NEON_AUTH_URL` (ou `VITE_NEON_AUTH_URL`), `ADMIN_SETUP_CODE`: banco e login.
- `GROQ_API_KEY`: chave da Groq usada pelo agente (visitantes e admin). Modelo padrão: `openai/gpt-oss-120b` (free). `GROQ_MODEL` é opcional.
