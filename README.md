# nb

## Limite de funções na Vercel (plano Hobby)

O plano Hobby da Vercel aceita no máximo **12 Serverless Functions** por deploy. Cada arquivo `.js` dentro de `api/`, fora de `api/_lib/`, vira uma função.

Contagem atual: **10 funções** (folga de 2).

- Painel (7): `api/activities.js`, `api/ai.js`, `api/attachments.js`, `api/notes.js`, `api/files/[id].js`, `api/health.js`, `api/setup.js`
- API v1 (2): `api/v1/[...slug].js` — roteia `me`, `activities`, `attachments` e `notes`; `api/v1/files/[id].js` — rota própria de download, só reexporta o handler de `api/_lib/v1/files.js`. O catch-all `[...slug]` em função Node pura só casa um segmento, por isso `files/:id` precisa de arquivo próprio. Os demais handlers ficam em `api/_lib/v1/`.
- Admin (1): `api/admin/[...slug].js` — roteia `keys` e `users`. Os handlers ficam em `api/_lib/admin/`.

### Regra para rotas novas

1. Rota nova da v1 com um segmento (`/api/v1/nome`): crie o handler em `api/_lib/v1/` e registre no roteador `api/v1/[...slug].js`.
2. Rota nova da v1 com dois ou mais segmentos (`/api/v1/nome/:id`): crie um arquivo próprio em `api/v1/nome/[id].js` que só reexporta o handler de `api/_lib/v1/`, como em `api/v1/files/[id].js`.
3. Rota nova do admin: crie o handler em `api/_lib/admin/` e registre no roteador `api/admin/[...slug].js`.
4. Nunca crie um arquivo `.js` solto em `api/` sem contar antes. O total precisa ficar em 10, com teto de 12. A pasta `api/_lib/` não gera função na Vercel.
