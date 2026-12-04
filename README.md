# EBD Santa Rita — Vercel + Turso
**1. Turso** (app.turso.tech): *Create Database* (região mais próxima). Na página do banco copie a **URL** (`libsql://...`) e gere um **token** (*Generate Token*, permissão de leitura e escrita). As tabelas são criadas sozinhas no primeiro acesso.
**2. GitHub**: suba esta pasta inteira em um repositório (privado).
**3. Vercel**: *Add New > Project*, importe o repositório (Framework: Other; não precisa de build). Em *Environment Variables* cadastre:
- `TURSO_DATABASE_URL` e `TURSO_AUTH_TOKEN` (do passo 1)
- `JWT_SECRET`: texto aleatório com 32+ caracteres
- `ADMIN_EMAIL` e `ADMIN_PASSWORD`: seu primeiro acesso de administrador (senha com 8+ caracteres)
Clique em *Deploy*.
**4. Use**: abra o site, entre com o e-mail e senha do admin. Para criar professores e coordenadores, acesse `/usuarios.html`. Depois do primeiro login pode apagar `ADMIN_PASSWORD` nas variáveis.
**Perfis**: admin (tudo), coordenador (edita frequência salva, turmas, histórico), professor (cadastra alunos e registra frequência).
**Segurança**: a chave do Turso fica só no servidor (nunca no navegador); senhas em bcrypt; sessão em cookie HttpOnly de 8 horas; permissões checadas no servidor.
**Teste local**: `npm i -g vercel`, copie `.env.example` para `.env` e rode `vercel dev`.
