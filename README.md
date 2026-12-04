# EBD Santa Rita — Cloudflare Workers + D1

Sistema de gerenciamento de Escola Bíblica Dominical (EBD) rodando 100% no Cloudflare:
- **Workers** para backend (API) e frontend (Static Assets)
- **D1** para banco de dados SQLite
- **Wrangler** para desenvolvimento e deploy

---

## 1. Pré-requisitos

- Node.js 20+
- Conta Cloudflare com Workers e D1 habilitados
- Wrangler CLI (`npm i -g wrangler` ou `npx wrangler`)
- Autenticado: `wrangler login`

---

## 2. Banco de Dados D1

O banco **já existe** no Cloudflare:
- **Nome**: `ebd-str`
- **ID**: `704dd453-733d-4983-b1e2-c765c568fe75`

Para a **segunda igreja**, crie outro banco D1 e anote o `database_id`.

### Aplicar migrations

```bash
# Local (usa .wrangler/state/d1 local)
npm run migrate:local

# Remoto (produção)
npm run migrate:remote
```

Para instâncias multi-igreja:
```bash
npm run migrate:local:igreja1
npm run migrate:remote:igreja1
npm run migrate:local:igreja2
npm run migrate:remote:igreja2
```

---

## 3. Segredos (Secrets)

Configure no Cloudflare Dashboard ou via CLI:

```bash
# JWT_SECRET (obrigatório, 32+ chars aleatórios)
wrangler secret put JWT_SECRET

# ADMIN_EMAIL e ADMIN_PASSWORD (apenas para seed do primeiro admin)
wrangler secret put ADMIN_EMAIL
wrangler secret put ADMIN_PASSWORD
```

Para cada instância (igreja1, igreja2), configure secrets separados:
```bash
wrangler secret put JWT_SECRET -c wrangler.igreja1.jsonc
wrangler secret put ADMIN_EMAIL -c wrangler.igreja1.jsonc
wrangler secret put ADMIN_PASSWORD -c wrangler.igreja1.jsonc

wrangler secret put JWT_SECRET -c wrangler.igreja2.jsonc
wrangler secret put ADMIN_EMAIL -c wrangler.igreja2.jsonc
wrangler secret put ADMIN_PASSWORD -c wrangler.igreja2.jsonc
```

> **Importante**: Após o primeiro login do admin, você pode remover `ADMIN_PASSWORD` dos secrets.

### Desenvolvimento local

Copie `.dev.vars.example` para `.dev.vars` e preencha:
```bash
cp .dev.vars.example .dev.vars
# edite .dev.vars
```

---

## 4. Desenvolvimento Local

```bash
# Instalar dependências
npm install

# Aplicar migrations local
npm run migrate:local

# Iniciar servidor de desenvolvimento
npm run dev
# ou para instância específica:
npm run dev:igreja1
npm run dev:igreja2
```

Acesse `http://localhost:8787` (ou porta indicada).

---

## 5. Deploy em Produção

### Instância principal (igreja 1 - Santa Rita)
```bash
npm run deploy:igreja1
# ou: wrangler deploy -c wrangler.igreja1.jsonc
```

### Segunda igreja
1. Crie banco D1 no Cloudflare: `wrangler d1 create ebd-str-igreja2`
2. Atualize `database_id` em `wrangler.igreja2.jsonc`
3. Configure secrets para igreja2 (ver seção 3)
4. Deploy:
```bash
npm run deploy:igreja2
```

---

## 6. Arquitetura Multi-Igreja (Duas Instâncias Independentes)

| Recurso | Igreja 1 | Igreja 2 |
|---------|----------|----------|
| Worker | `ebd-santa-rita-igreja1` | `ebd-santa-rita-igreja2` |
| D1 Database | `ebd-str` (id: 704dd453-...) | `ebd-str-igreja2` (novo ID) |
| Secrets | JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD | JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD (diferentes) |
| Código | **Compartilhado** (mesmo repo) | **Compartilhado** (mesmo repo) |
| Config | `wrangler.igreja1.jsonc` | `wrangler.igreja2.jsonc` |

**Isolamento total**: Cada igreja tem seu próprio Worker + D1. Zero compartilhamento de dados.

Para atualizar ambas: `git pull` → `npm run deploy:igreja1 && npm run deploy:igreja2`

---

## 7. Endpoints da API

| Método | Rota | Descrição |
|--------|------|-----------|
| POST | `/api/login` | Login (cookie HttpOnly) |
| POST | `/api/logout` | Logout |
| GET | `/api/me` | Usuário da sessão |
| GET | `/api/data?t=<tabela>` | Listar dados (students, attendance, settings, audit_logs) |
| POST | `/api/data` | Criar/atualizar dados (estilo Firestore) |
| GET | `/api/usuarios` | Listar usuários (admin) |
| POST | `/api/usuarios` | Criar/ativar usuários (admin) |

---

## 8. Perfis e Permissões

| Perfil | Permissões |
|--------|------------|
| **admin** | Tudo: usuários, configurações, auditoria, exclusão |
| **coordenador** | Edita frequência já salva, gerencia turmas, vê auditoria |
| **professor** | Cadastra alunos, registra frequência |

---

## 9. Estrutura do Projeto

```
ebd-santa-rita/
├── src/
│   ├── index.ts          # Entry point (Hono + Static Assets)
│   ├── lib.ts            # DB wrapper, auth, init, helpers
│   └── routes/
│       ├── auth.ts       # /api/login, /api/logout, /api/me
│       ├── data.ts       # /api/data (CRUD genérico)
│       └── usuarios.ts   # /api/usuarios (admin)
├── migrations/
│   └── 0001_initial.sql  # Schema D1
├── public/               # Frontend (servido como Static Assets)
│   ├── index.html        # SPA principal
│   ├── usuarios.html     # Admin usuários
│   └── shim.js           # Camada de dados (compatível)
├── wrangler.jsonc        # Config base
├── wrangler.igreja1.jsonc # Config igreja 1
├── wrangler.igreja2.jsonc # Config igreja 2
├── package.json
├── .dev.vars.example     # Template para dev local
└── README.md
```

---

## 10. Tabelas do Banco (D1)

| Tabela | Finalidade |
|--------|------------|
| `users` | Usuários do sistema (admin, coordenador, professor) |
| `students` | Alunos da EBD |
| `attendance` | Registros de presença (P/A/J) |
| `settings` | Configurações (turmas, regra de falta justificada) |
| `audit_logs` | Log de ações para rastreabilidade |

---

## 11. Comandos Úteis

```bash
# Ver logs em produção
wrangler tail -c wrangler.igreja1.jsonc

# Executar SQL no D1 local
wrangler d1 execute ebd-str --local --command "SELECT * FROM users"

# Executar SQL no D1 remoto
wrangler d1 execute ebd-str --remote --command "SELECT * FROM users"

# Listar migrations aplicadas
wrangler d1 migrations list ebd-str --remote

# Criar novo banco D1 (para igreja2)
wrangler d1 create ebd-str-igreja2
```

---

## 12. Troubleshooting

### Erro: "D1 database not found"
Verifique se o `database_id` no wrangler.jsonc corresponde ao banco criado no Cloudflare.

### Erro: "JWT_SECRET not set"
Configure o secret: `wrangler secret put JWT_SECRET`

### Frontend não carrega / API retorna 404
- Verifique se `assets.directory = "./public"` no wrangler.jsonc
- Certifique-se que `public/index.html` existe
- O fallback SPA está configurado em `src/index.ts`

### bcrypt lento no Workers
Cost 10 é compatível. Se houver timeout, considere reduzir para 8 (menos seguro).

---

## 13. Segurança

- Senhas: **bcryptjs** (cost 10), nunca em texto puro
- Sessão: JWT HS256 (8h) em cookie `HttpOnly; Secure; SameSite=Strict`
- SQL: Prepared statements (`bind()`), sem injeção
- Secrets: Apenas no Cloudflare Dashboard / `.dev.vars` (local), nunca no código
- CORS: Same-origin (frontend + backend no mesmo Worker)

---

## 14. Migração do Vercel/Turso

| Antes (Vercel) | Depois (Cloudflare) |
|----------------|---------------------|
| `@libsql/client` + Turso | `env.DB` (D1 binding) |
| `vercel.json` | `wrangler.jsonc` |
| Vercel Functions | Cloudflare Workers |
| `.env` (Vercel) | Cloudflare Secrets + `.dev.vars` |
| `vercel dev` | `wrangler dev` |

O frontend (`public/`) **não foi alterado** — continua funcionando igual.

---

## 15. Licença

Uso interno — Igreja Santa Rita e segunda igreja parceira.