import {createClient} from '@libsql/client';
import {SignJWT,jwtVerify} from 'jose';
import bcrypt from 'bcryptjs';
export {bcrypt};
export const db=createClient({url:process.env.TURSO_DATABASE_URL,authToken:process.env.TURSO_AUTH_TOKEN});
const S=[
`CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,email TEXT UNIQUE NOT NULL,nome TEXT,role TEXT NOT NULL DEFAULT 'professor' CHECK(role IN('admin','coordenador','professor')),ativo INTEGER NOT NULL DEFAULT 1,hash TEXT NOT NULL,criado TEXT DEFAULT CURRENT_TIMESTAMP)`,
`CREATE TABLE IF NOT EXISTS students(id TEXT PRIMARY KEY,nome TEXT NOT NULL,tel TEXT DEFAULT '',nasc TEXT,turma TEXT NOT NULL DEFAULT '',resp TEXT DEFAULT '',obs TEXT DEFAULT '',criado TEXT,arquivado INTEGER NOT NULL DEFAULT 0)`,
`CREATE TABLE IF NOT EXISTS attendance(id TEXT PRIMARY KEY,sid TEXT NOT NULL REFERENCES students(id) ON DELETE RESTRICT,date TEXT NOT NULL,status TEXT NOT NULL CHECK(status IN('P','A','J')),por TEXT,UNIQUE(sid,date))`,
`CREATE TABLE IF NOT EXISTS settings(id TEXT PRIMARY KEY,data TEXT NOT NULL)`,
`CREATE TABLE IF NOT EXISTS audit_logs(id TEXT PRIMARY KEY,data TEXT NOT NULL)`,
`CREATE INDEX IF NOT EXISTS ix_att_date ON attendance(date)`];
let ready;
export function init(){return ready||(ready=(async()=>{await db.batch(S,'write');
 const n=(await db.execute('SELECT COUNT(*) c FROM users')).rows[0].c;const{ADMIN_EMAIL:e,ADMIN_PASSWORD:p}=process.env;
 if(!n&&e&&p)await db.execute({sql:'INSERT INTO users(id,email,nome,role,hash) VALUES(?,?,?,?,?)',args:[crypto.randomUUID(),e.toLowerCase().trim(),'Administrador','admin',await bcrypt.hash(p,10)]})})().catch(x=>{ready=null;throw x}))}
const key=()=>new TextEncoder().encode(process.env.JWT_SECRET||'');
export const sign=id=>new SignJWT({}).setSubject(id).setExpirationTime('8h').setProtectedHeader({alg:'HS256'}).sign(key());
export async function me(req){await init();const m=(req.headers.cookie||'').match(/(?:^|; )ebd=([^;]+)/);if(!m)return null;
 try{const{payload}=await jwtVerify(m[1],key());const r=(await db.execute({sql:'SELECT id,email,nome,role FROM users WHERE id=? AND ativo=1',args:[payload.sub]})).rows[0];return r?{id:r.id,email:r.email,nome:r.nome,role:r.role}:null}catch{return null}}
export const coord=u=>!!u&&['admin','coordenador'].includes(u.role);
export const send=(res,c,o)=>res.status(c).json(o);
export const wrap=f=>async(req,res)=>{try{await f(req,res)}catch(e){console.error(e);res.status(500).json({erro:'Erro interno do servidor.'})}};
