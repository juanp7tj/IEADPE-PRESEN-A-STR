/**
 * Rota de gerenciamento de usuários (admin): /api/usuarios
 * GET: listar usuários
 * POST: criar usuário, ativar/desativar
 */

import { Hono } from 'hono';
import { init, getMe, isAdmin, send, wrap, bcrypt, D1Client, uuid } from '../lib';

const usuarios = new Hono<{ Bindings: Env }>();

// GET /api/usuarios - listar
usuarios.get('/usuarios', wrap(async (c) => {
  await init(c.env);
  const user = await getMe(c.env, c.req.header('Cookie') || null);
  if (!user || !isAdmin(user)) return send(c.res, 403, { erro: 'Somente administradores.' });

  const db = new D1Client(c.env.DB);
  const rows = await db.all<{ id: string; email: string; nome: string; role: string; ativo: number }>(
    'SELECT id,email,nome,role,ativo FROM users ORDER BY nome'
  );
  return send(c.res, 200, {
    users: rows.map(r => ({ id: r.id, email: r.email, nome: r.nome, role: r.role, ativo: !!r.ativo })),
  });
}));

// POST /api/usuarios - ações admin
usuarios.post('/usuarios', wrap(async (c) => {
  await init(c.env);
  const user = await getMe(c.env, c.req.header('Cookie') || null);
  if (!user || !isAdmin(user)) return send(c.res, 403, { erro: 'Somente administradores.' });

  const body = await c.req.json();
  const b = body || {};

  if (b.acao === 'criar') {
    const email = String(b.email || '').toLowerCase().trim();
    const senha = String(b.senha || '');
    const nome = String(b.nome || '').slice(0, 100);
    const role = b.role;

    if (!/^\S+@\S+\.\S+$/.test(email) || senha.length < 8 || !['admin', 'coordenador', 'professor'].includes(role)) {
      return send(c.res, 400, { erro: 'Dados inválidos (senha com 8 ou mais caracteres).' });
    }

    const db = new D1Client(c.env.DB);
    try {
      await db.run({
        sql: 'INSERT INTO users(id,email,nome,role,hash) VALUES(?,?,?,?,?)',
        args: [uuid(), email, nome, role, await bcrypt.hash(senha, 10)],
      });
    } catch {
      return send(c.res, 409, { erro: 'E-mail já cadastrado.' });
    }
    return send(c.res, 200, { ok: 1 });
  }

  if (b.acao === 'ativo') {
    if (b.id === user.id) return send(c.res, 400, { erro: 'Você não pode desativar a si mesmo.' });
    const db = new D1Client(c.env.DB);
    await db.run({
      sql: 'UPDATE users SET ativo=? WHERE id=?',
      args: [b.ativo ? 1 : 0, String(b.id)],
    });
    return send(c.res, 200, { ok: 1 });
  }

  return send(c.res, 400, { erro: 'Ação inválida.' });
}));

export default usuarios;