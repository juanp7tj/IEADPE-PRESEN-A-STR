# EBD — Cloudflare Workers + D1
Frontend (pasta `public/`) e backend (`src/`) rodam no mesmo Worker; banco = Cloudflare D1 (binding `DB`). Sem Vercel, Turso ou libSQL.
## Estrutura
`src/worker.js` (rotas /api/*) · `src/lib.js` (sessão, hash) · `migrations/0001_init.sql` · `wrangler.jsonc` · `public/` (index, usuarios, shim)
## Primeira vez (igreja 1 — banco `ebd-str` já existe)
```
npm install
npx wrangler login
npm run migrate:1                         # cria as tabelas no D1 existente
npx wrangler secret put JWT_SECRET        # texto aleatório, 32+ caracteres
npx wrangler secret put ADMIN_EMAIL       # seu e-mail (cria o 1º admin no 1º login)
npx wrangler secret put ADMIN_PASSWORD    # senha com 8+ caracteres
npm run deploy:1
```
O `name` em `wrangler.jsonc` deve ser igual ao do Worker já criado, senão será criado um Worker novo. Depois do 1º login, `npx wrangler secret delete ADMIN_PASSWORD`. Usuários: `/usuarios.html`.
## Igreja 2 (independente)
1. `npx wrangler d1 create ebd-igreja2` e cole o `database_id` em `env.igreja2` no `wrangler.jsonc`; ajuste nome e cores.
2. `npm run migrate:2`; `npx wrangler secret put JWT_SECRET --env igreja2` (use OUTRO valor), idem `ADMIN_EMAIL` e `ADMIN_PASSWORD`.
3. `npm run deploy:2`. Atualizações futuras: `npm run deploy:all` (mesmo código, bancos e usuários separados).
## Desenvolvimento local
Copie `.dev.vars.example` para `.dev.vars` · `npm run migrate:local` · `npm run dev` (http://localhost:8787) · `npm run smoke` com `BASE`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` definidos.
## Atenção
- **bcryptjs e o plano Free:** o Free limita a CPU a ~10 ms; o bcrypt pode estourar (erro 1102). Soluções: plano Workers Paid, ou `HASH_ALGO=pbkdf2` em `vars` (hash nativo). O login aceita os dois formatos.
- Cookies são `Secure`: no Safari local use https (`wrangler dev --local-protocol https`).
