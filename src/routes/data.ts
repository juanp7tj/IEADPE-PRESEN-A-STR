/**
 * Rota genérica de dados: /api/data
 * GET: listar (students, attendance, settings, audit_logs)
 * POST: criar/atualizar (students, attendance, settings, audit_logs)
 * Compatível com shim.js (estilo Firestore)
 */

import { Hono } from 'hono';
import { init, getMe, isCoord, send, wrap, D1Client, uuid, nowISO } from '../lib';

const data = new Hono<{ Bindings: Env }>();

const COLS = {
  students: ['nome', 'tel', 'nasc', 'turma', 'resp', 'obs', 'criado', 'arquivado'],
  attendance: ['sid', 'date', 'status', 'por'],
};
const JT = ['settings', 'audit_logs'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function str(v: unknown, n = 500): string {
  return String(v ?? '').trim().slice(0, n);
}

function clean(table: string, data: Record<string, unknown>, user: { id: string }) {
  const d = data || {};
  if (table === 'students') {
    const nome = str(d.nome, 120);
    const nasc = str(d.nasc, 10);
    const criado = str(d.criado, 10);
    if (!nome) throw 'Nome obrigatório.';
    if ((nasc && !DATE_RE.test(nasc)) || (criado && !DATE_RE.test(criado))) throw 'Data inválida.';
    return {
      nome,
      tel: str(d.tel, 30),
      nasc: nasc || null,
      turma: str(d.turma, 40),
      resp: str(d.resp, 120),
      obs: str(d.obs),
      criado: criado || null,
      arquivado: d.arquivado ? 1 : 0,
    };
  }
  if (!DATE_RE.test(str(d.date, 10)) || !['P', 'A', 'J'].includes(String(d.status)) || !str(d.sid, 80)) {
    throw 'Registro inválido.';
  }
  return { sid: str(d.sid, 80), date: d.date, status: d.status, por: user.id };
}

function out(table: string, row: Record<string, unknown>) {
  if (JT.includes(table)) return JSON.parse(String(row.data));
  const o: Record<string, unknown> = {};
  for (const c of COLS[table as keyof typeof COLS] || []) {
    let v = row[c];
    if (c === 'arquivado') v = !!v;
    else if (v == null) v = '';
    o[c] = v;
  }
  return o;
}

data.get('/data', wrap(async (c) => {
  await init(c.env);
  const user = await getMe(c.env, c.req.header('Cookie') || null);
  if (!user) return send(c.res, 401, { erro: 'Sessão expirada.' });

  const t = String(c.req.query('t') || '');
  if (!(t in COLS || JT.includes(t))) return send(c.res, 400, { erro: 'Tabela inválida.' });
  if (t === 'audit_logs' && !isCoord(user)) return send(c.res, 403, { erro: 'Sem permissão.' });

  const db = new D1Client(c.env.DB);
  const orderBy = t === 'audit_logs' ? ' ORDER BY id DESC LIMIT 200' : '';
  const rows = await db.all<Record<string, unknown>>(`SELECT * FROM ${t}${orderBy}`);
  return send(c.res, 200, { docs: rows.map(r => ({ id: r.id, data: out(t, r) })) });
}));

data.post('/data', wrap(async (c) => {
  await init(c.env);
  const user = await getMe(c.env, c.req.header('Cookie') || null);
  if (!user) return send(c.res, 401, { erro: 'Sessão expirada.' });

  const body = await c.req.json();
  const { t, op, id, data: payload } = body || {};
  const k = str(id, 80);
  if (!k) return send(c.res, 400, { erro: 'Falta id.' });

  const db = new D1Client(c.env.DB);

  try {
    if (t === 'students') {
      if (op === 'update') {
        if (!payload || !('arquivado' in payload)) return send(c.res, 400, { erro: 'Nada a atualizar.' });
        await db.run({
          sql: 'UPDATE students SET arquivado=? WHERE id=?',
          args: [payload.arquivado ? 1 : 0, k],
        });
        return send(c.res, 200, { ok: 1 });
      }
      const v = clean(t, payload, user);
      const cNames = COLS.students;
      const placeholders = ['?', ...cNames.map(() => '?')].join(',');
      const updateSet = cNames.map(x => `${x}=excluded.${x}`).join(',');
      await db.run({
        sql: `INSERT INTO students(id,${cNames.join(',')}) VALUES(${placeholders}) ON CONFLICT(id) DO UPDATE SET ${updateSet}`,
        args: [k, ...cNames.map(x => v[x as keyof typeof v])],
      });
      return send(c.res, 200, { ok: 1 });
    }

    if (t === 'attendance') {
      const v = clean(t, payload, user);
      const exists = await db.first<{ c: number }>({
        sql: 'SELECT 1 as c FROM attendance WHERE id=?',
        args: [k],
      });
      if (exists && !isCoord(user)) return send(c.res, 403, { erro: 'Somente a coordenação edita registros já salvos.' });
      await db.run({
        sql: 'INSERT INTO attendance(id,sid,date,status,por) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status,por=excluded.por',
        args: [k, v.sid, v.date, v.status, v.por],
      });
      return send(c.res, 200, { ok: 1 });
    }

    if (t === 'settings') {
      if (!isCoord(user)) return send(c.res, 403, { erro: 'Sem permissão.' });
      await db.run({
        sql: 'INSERT INTO settings(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',
        args: [k, JSON.stringify(payload || {}).slice(0, 10000)],
      });
      return send(c.res, 200, { ok: 1 });
    }

    if (t === 'audit_logs') {
      await db.run({
        sql: 'INSERT OR IGNORE INTO audit_logs(id,data) VALUES(?,?)',
        args: [k, JSON.stringify({ ...(payload || {}), uid: user.id }).slice(0, 2000)],
      });
      return send(c.res, 200, { ok: 1 });
    }

    return send(c.res, 400, { erro: 'Requisição inválida.' });
  } catch (e) {
    if (typeof e === 'string') return send(c.res, 400, { erro: e });
    throw e;
  }
}));

export default data;