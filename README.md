# nb

## Limite de funções na Vercel (plano Hobby)

O plano Hobby da Vercel aceita no máximo **12 Serverless Functions** por deploy. Cada arquivo `.js` dentro de `api/`, fora de `api/_lib/`, vira uma função.

Contagem atual: **9 funções** (folga de 3).

- Painel (7): `api/activities.js`, `api/ai.js`, `api/attachments.js`, `api/notes.js`, `api/files/[id].js`, `api/health.js`, `api/setup.js`
- API v1 (1): `api/v1/[...slug].js` — roteia `me`, `activities`, `attachments`, `notes` e `files/:id`. Os handlers ficam em `api/_lib/v1/`.
- Admin (1): `api/admin/[...slug].js` — roteia `keys` e `users`. Os handlers ficam em `api/_lib/admin/`.

### Regra para rotas novas

1. Rota nova da v1: crie o handler em `api/_lib/v1/` e registre no roteador `api/v1/[...slug].js`.
2. Rota nova do admin: crie o handler em `api/_lib/admin/` e registre no roteador `api/admin/[...slug].js`.
3. Nunca crie um arquivo `.js` solto em `api/` sem contar antes. O total precisa ficar em 9, com teto de 12. A pasta `api/_lib/` não gera função na Vercel.
