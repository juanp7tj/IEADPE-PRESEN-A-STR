/**
 * EBD Santa Rita - Cloudflare Workers Entry Point
 * Frontend (Static Assets) + Backend (Hono API)
 */

import { Hono } from 'hono';
import { serveStatic } from 'hono/cloudflare-workers';
import auth from './routes/auth';
import data from './routes/data';
import usuarios from './routes/usuarios';

type Env = {
  DB: D1Database;
  JWT_SECRET: string;
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
};

const app = new Hono<{ Bindings: Env }>();

// ===== API Routes =====
app.route('/api', auth);
app.route('/api', data);
app.route('/api', usuarios);

// Health check
app.get('/api/health', (c) => c.json({ ok: true, service: 'ebd-santa-rita' }));

// ===== Static Assets (Frontend) =====
// Serve public/ files at root
app.get('*', serveStatic({ root: './public' }));
// SPA fallback: index.html for non-API routes
app.get('*', serveStatic({ path: './public/index.html' }));

export default app;