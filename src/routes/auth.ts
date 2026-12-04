/**
 * Rotas de autenticação: /api/login, /api/logout, /api/me
 * Compatíveis com a API original
 */

import { Hono } from 'hono';
import { getMe, signToken, init, send, wrap, bcrypt, setAuthCookie, clearAuthCookie, D1Client } from '../lib';

const auth = new Hono<{ Bindings: Env }>();

// POST /api/login
auth.post('/login', wrap(async (c) => {
  await init(c.env);
  const body = await c.req.json();
  const email = String(body?.email || '').toLowerCase().trim();
  const senha = String(body?.senha || '');

  const db = new D1Client(c.env.DB);
  const row = await db.first<{ id: string; hash: string }>({
    sql: 'SELECT id, hash FROM users WHERE email=? AND ativo=1',
    args: [email],
  });

  if (!row || !(await bcrypt.compare(senha, row.hash))) {
    await new Promise(r => setTimeout(r, 700));
    return send(c.res, 401, { erro: 'E-mail ou senha incorretos.' });
  }

  const token = await signToken(row.id, c.env.JWT_SECRET);
  const res = send(c.res, 200, { ok: 1 });
  return setAuthCookie(res, token);
}));

// POST /api/logout
auth.post('/logout', wrap(async (c) => {
  const res = send(c.res, 200, { ok: 1 });
  return clearAuthCookie(res);
}));

// GET /api/me
auth.get('/me', wrap(async (c) => {
  const cookieHeader = c.req.header('Cookie') || '';
  console.log('[DEBUG /api/me] Cookie header:', cookieHeader);
  const user = await getMe(c.env, cookieHeader);
  console.log('[DEBUG /api/me] User:', user);
  if (user) {
    return send(c.res, 200, user);
  }
  return send(c.res, 401, { erro: 'Não autenticado' });
}));

// Debug: test JWT verify
auth.get('/api/debug-jwt', wrap(async (c) => {
  const { verifyToken } = await import('../lib');
  const cookieHeader = c.req.header('Cookie') || '';
  console.log('[DEBUG /debug-jwt] Cookie header:', cookieHeader);
  const m = cookieHeader.match(/(?:^|; )ebd=([^;]+)/);
  if (!m) return send(c.res, 400, { erro: 'Sem cookie ebd' });
  const token = m[1];
  const secret = c.env.JWT_SECRET;
  console.log('[DEBUG /debug-jwt] JWT_SECRET:', secret ? 'SET (len=' + secret.length + ')' : 'UNDEFINED');
  console.log('[DEBUG /debug-jwt] Token:', token.substring(0, 30) + '...');
  try {
    const sub = await verifyToken(token, secret);
    console.log('[DEBUG /debug-jwt] Verified sub:', sub);
    return send(c.res, 200, { sub, secretLen: secret?.length });
  } catch (e) {
    console.error('[DEBUG /debug-jwt] Verify error:', e);
    return send(c.res, 500, { erro: String(e) });
  }
}));

export default auth;