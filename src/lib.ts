/**
 * Core library for EBD Santa Rita on Cloudflare Workers + D1
 * Mantém compatibilidade com a API original (api/_lib.js)
 */

import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';

// ===== Tipos =====
export interface Env {
  DB: D1Database;
  JWT_SECRET: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
}

export interface User {
  id: string;
  email: string;
  nome: string;
  role: 'admin' | 'coordenador' | 'professor';
  ativo: number;
}

export interface MeUser {
  id: string;
  email: string;
  nome: string;
  role: string;
}

export interface D1Result<T = unknown> {
  results: T[];
  success: boolean;
  meta: { duration: number; rows_read: number; rows_written: number };
}

// ===== Utilitários =====
const encoder = new TextEncoder();
const key = (secret: string) => encoder.encode(secret);

function uuid(): string {
  return crypto.randomUUID();
}

function nowISO(): string {
  return new Date().toISOString();
}

// ===== Database Wrapper (compatível com @libsql/client) =====
export class D1Client {
  constructor(private db: D1Database) {}

  async execute(sql: string | { sql: string; args: unknown[] }): Promise<{ rows: unknown[] }> {
    if (typeof sql === 'string') {
      const stmt = this.db.prepare(sql);
      const result = await stmt.all();
      return { rows: result.results };
    }
    const stmt = this.db.prepare(sql.sql).bind(...sql.args);
    const result = await stmt.all();
    return { rows: result.results };
  }

  async batch(statements: string[], _mode?: 'write'): Promise<void> {
    const stmts = statements.map(s => this.db.prepare(s));
    await this.db.batch(stmts);
  }

  // Helpers de conveniência
  async first<T = unknown>(sql: string | { sql: string; args: unknown[] }): Promise<T | null> {
    const res = await this.execute(sql);
    return (res.rows[0] as T) ?? null;
  }

  async all<T = unknown>(sql: string | { sql: string; args: unknown[] }): Promise<T[]> {
    const res = await this.execute(sql);
    return res.rows as T[];
  }

  async run(sql: string | { sql: string; args: unknown[] }): Promise<D1Result> {
    if (typeof sql === 'string') {
      const stmt = this.db.prepare(sql);
      return await stmt.run() as D1Result;
    }
    const stmt = this.db.prepare(sql.sql).bind(...sql.args);
    return await stmt.run() as D1Result;
  }
}

// ===== Schema SQL (idêntico ao original) =====
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,nome TEXT,role TEXT NOT NULL DEFAULT 'professor' CHECK(role IN('admin','coordenador','professor')),ativo INTEGER NOT NULL DEFAULT 1,hash TEXT NOT NULL,criado TEXT DEFAULT CURRENT_TIMESTAMP)`,
  `CREATE TABLE IF NOT EXISTS students(id TEXT PRIMARY KEY,nome TEXT NOT NULL,tel TEXT DEFAULT '',nasc TEXT,turma TEXT NOT NULL DEFAULT '',resp TEXT DEFAULT '',obs TEXT DEFAULT '',criado TEXT,arquivado INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS attendance(id TEXT PRIMARY KEY,sid TEXT NOT NULL REFERENCES students(id) ON DELETE RESTRICT,date TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN('P','A','J')),por TEXT,UNIQUE(sid,date))`,
  `CREATE TABLE IF NOT EXISTS settings(id TEXT PRIMARY KEY,data TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS audit_logs(id TEXT PRIMARY KEY,data TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS ix_att_date ON attendance(date)`,
  `CREATE INDEX IF NOT EXISTS ix_att_sid ON attendance(sid)`,
  `CREATE INDEX IF NOT EXISTS ix_students_turma ON students(turma)`,
  `CREATE INDEX IF NOT EXISTS ix_students_arquivado ON students(arquivado)`,
  `CREATE INDEX IF NOT EXISTS ix_audit_logs_id ON audit_logs(id DESC)`,
];

// ===== Estado de inicialização =====
let initPromise: Promise<void> | null = null;

export async function init(env: Env): Promise<void> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const db = new D1Client(env.DB);

    // Criar tabelas e índices
    await db.batch(SCHEMA, 'write');

    // Seed admin se vazio
    const count = await db.first<{ c: number }>('SELECT COUNT(*) as c FROM users');
    if (!count || count.c === 0) {
      const email = env.ADMIN_EMAIL?.toLowerCase().trim();
      const password = env.ADMIN_PASSWORD;
      if (email && password) {
        const hash = await bcrypt.hash(password, 10);
        await db.run({
          sql: 'INSERT INTO users(id,email,nome,role,hash) VALUES(?,?,?,?,?)',
          args: [uuid(), email, 'Administrador', 'admin', hash],
        });
      }
    }
  })().catch((e) => {
    initPromise = null;
    throw e;
  });

  return initPromise;
}

// ===== JWT =====
export function signToken(userId: string, secret: string): Promise<string> {
  return new SignJWT({})
    .setSubject(userId)
    .setExpirationTime('8h')
    .setProtectedHeader({ alg: 'HS256' })
    .sign(key(secret));
}

export async function verifyToken(token: string, secret: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, key(secret));
    return payload.sub as string;
  } catch {
    return null;
  }
}

// ===== Sessão / Autenticação =====
export async function getMe(env: Env, cookieHeader: string | null): Promise<MeUser | null> {
  await init(env);

  const header = cookieHeader || '';
  console.log('[DEBUG getMe] Cookie header:', header);
  const m = header.match(/(?:^|; )ebd=([^;]+)/);
  if (!m) {
    console.log('[DEBUG getMe] No ebd cookie found');
    return null;
  }

  console.log('[DEBUG getMe] JWT_SECRET present:', !!env.JWT_SECRET, 'len:', env.JWT_SECRET?.length);
  const userId = await verifyToken(m[1], env.JWT_SECRET);
  console.log('[DEBUG getMe] Verified userId:', userId);
  if (!userId) return null;

  const db = new D1Client(env.DB);
  const row = await db.first<User>({
    sql: 'SELECT id,email,nome,role FROM users WHERE id=? AND ativo=1',
    args: [userId],
  });

  if (!row) return null;
  return { id: row.id, email: row.email, nome: row.nome, role: row.role };
}

export function isCoord(user: MeUser | null): boolean {
  return !!user && ['admin', 'coordenador'].includes(user.role);
}

export function isAdmin(user: MeUser | null): boolean {
  return !!user && user.role === 'admin';
}

// ===== Helpers de resposta =====
export const send = (res: Response, status: number, data: unknown): Response => {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
};

export const wrap = (fn: (req: Request, env: Env, ctx: ExecutionContext) => Promise<Response>) => {
  return async (req: Request, env: Env, ctx: ExecutionContext): Promise<Response> => {
    try {
      return await fn(req, env, ctx);
    } catch (e) {
      console.error(e);
      return send(new Response(), 500, { erro: 'Erro interno do servidor.' });
    }
  };
};

// ===== Cookie helpers =====
export function setAuthCookie(res: Response, token: string): Response {
  const headers = new Headers(res.headers);
  headers.set(
    'Set-Cookie',
    `ebd=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800`
  );
  return new Response(res.body, { status: res.status, headers });
}

export function clearAuthCookie(res: Response): Response {
  const headers = new Headers(res.headers);
  headers.set('Set-Cookie', 'ebd=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0');
  return new Response(res.body, { status: res.status, headers });
}

export { bcrypt, uuid, nowISO };