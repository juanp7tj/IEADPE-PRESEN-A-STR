import {hashPw,checkPw,sign,me,coord,json,sleep} from './lib.js';
const COLS={students:['nome','tel','nasc','turma','resp','obs','criado','arquivado'],attendance:['sid','date','status','por']};
const JT=['settings','audit_logs'],D=/^\d{4}-\d{2}-\d{2}$/,ROLES=['admin','coordenador','professor'];
const str=(v,n=500)=>String(v??'').trim().slice(0,n);
const CK='; HttpOnly; Secure; SameSite=Strict; Path=/';
function clean(t,d,u){d=d||{};
 if(t==='students'){const nome=str(d.nome,120),nasc=str(d.nasc,10),criado=str(d.criado,10);if(!nome)throw 'Nome obrigatório.';if((nasc&&!D.test(nasc))||(criado&&!D.test(criado)))throw 'Data inválida.';
  return{nome,tel:str(d.tel,30),nasc:nasc||null,turma:str(d.turma,40),resp:str(d.resp,120),obs:str(d.obs),criado:criado||null,arquivado:d.arquivado?1:0}}
 if(!D.test(str(d.date,10))||!['P','A','J'].includes(d.status)||!str(d.sid,80))throw 'Registro inválido.';
 return{sid:str(d.sid,80),date:d.date,status:d.status,por:u.id}}
const out=(t,r)=>{if(JT.includes(t))return JSON.parse(r.data);const o={};for(const c of COLS[t]){let v=r[c];if(c==='arquivado')v=!!v;else if(v==null)v='';o[c]=v}return o};
const body=async req=>{try{return await req.json()}catch{return{}}};

async function bootstrap(env,em,senha){ // cria o 1º admin com ADMIN_EMAIL/ADMIN_PASSWORD (secrets), só se o banco não tiver usuários
 if(!env.ADMIN_EMAIL||!env.ADMIN_PASSWORD||em!==env.ADMIN_EMAIL.toLowerCase().trim()||senha!==env.ADMIN_PASSWORD)return null;
 if((await env.DB.prepare('SELECT COUNT(*) c FROM users').first()).c>0)return null;
 const id=crypto.randomUUID(),hash=await hashPw(env,senha);
 await env.DB.prepare('INSERT INTO users(id,email,nome,role,hash) VALUES(?,?,?,?,?)').bind(id,em,'Administrador','admin',hash).run();return{id,hash}}

async function api(req,env,url){const p=url.pathname,M=req.method;
 if(!env.DB)return json({erro:'Banco D1 (binding DB) não configurado.'},500);
 if(!env.JWT_SECRET||env.JWT_SECRET.length<32)return json({erro:'JWT_SECRET ausente ou curto (mínimo 32 caracteres).'},500);
 if(p==='/api/config')return json({nome:env.NOME_IGREJA||'EBD',sub:env.SUBTITULO||'',escura:env.COR_ESCURA||'',principal:env.COR_PRINCIPAL||''});
 if(M!=='GET'){ // proteção CSRF: mesma origem + JSON (além do cookie SameSite=Strict)
  const o=req.headers.get('origin');if(o&&o!==url.origin)return json({erro:'Origem não permitida.'},403);
  if(!(req.headers.get('content-type')||'').includes('application/json'))return json({erro:'Content-Type inválido.'},415)}
 if(p==='/api/login'){if(M!=='POST')return json({},405);const b=await body(req),em=str(b.email,200).toLowerCase(),senha=String(b.senha||'');
  let r=await env.DB.prepare('SELECT id,hash FROM users WHERE email=? AND ativo=1').bind(em).first();if(!r)r=await bootstrap(env,em,senha);
  if(!r||!(await checkPw(senha,r.hash))){await sleep(700);return json({erro:'E-mail ou senha incorretos.'},401)}
  return json({ok:1},200,{'set-cookie':`ebd=${await sign(env,r.id)}${CK}; Max-Age=28800`})}
 if(p==='/api/logout')return json({ok:1},200,{'set-cookie':`ebd=${CK}; Max-Age=0`});
 const u=await me(req,env);
 if(p==='/api/me')return u?json(u):json({erro:'Não autenticado'},401);
 if(!u)return json({erro:'Sessão expirada.'},401);

 if(p==='/api/usuarios'){if(u.role!=='admin')return json({erro:'Somente administradores.'},403);
  if(M==='GET'){const{results}=await env.DB.prepare('SELECT id,email,nome,role,ativo FROM users ORDER BY nome').all();return json({users:results.map(r=>({...r,ativo:!!r.ativo}))})}
  const b=await body(req);
  if(b.acao==='criar'){const email=str(b.email,200).toLowerCase(),senha=String(b.senha||'');
   if(!/^\S+@\S+\.\S+$/.test(email)||senha.length<8||!ROLES.includes(b.role))return json({erro:'Dados inválidos (senha com 8 ou mais caracteres).'},400);
   try{await env.DB.prepare('INSERT INTO users(id,email,nome,role,hash) VALUES(?,?,?,?,?)').bind(crypto.randomUUID(),email,str(b.nome,100),b.role,await hashPw(env,senha)).run()}catch{return json({erro:'E-mail já cadastrado.'},409)}
   await env.DB.prepare('INSERT OR IGNORE INTO audit_logs(id,data) VALUES(?,?)').bind(Date.now()+'_u'+crypto.randomUUID().slice(0,4),JSON.stringify({acao:'novo_usuario',det:email,uid:u.id,em:new Date().toISOString()})).run();return json({ok:1})}
  if(b.acao==='ativo'){if(b.id===u.id)return json({erro:'Você não pode desativar a si mesmo.'},400);await env.DB.prepare('UPDATE users SET ativo=? WHERE id=?').bind(b.ativo?1:0,String(b.id)).run();return json({ok:1})}
  return json({erro:'Ação inválida.'},400)}

 if(p==='/api/data'){
  if(M==='GET'){const t=url.searchParams.get('t');if(!(t in COLS||JT.includes(t)))return json({erro:'Tabela inválida.'},400);
   if(t==='audit_logs'&&!coord(u))return json({erro:'Sem permissão.'},403);
   const{results}=await env.DB.prepare('SELECT * FROM '+t+(t==='audit_logs'?' ORDER BY id DESC LIMIT 200':'')).all();
   return json({docs:results.map(r=>({id:r.id,data:out(t,r)}))})}
  if(M!=='POST')return json({},405);
  const{t,op,id,data}=await body(req),k=str(id,80);if(!k)return json({erro:'Falta id.'},400);
  try{
   if(t==='students'){
    if(op==='update'){if(!data||!('arquivado' in data))return json({erro:'Nada a atualizar.'},400);await env.DB.prepare('UPDATE students SET arquivado=? WHERE id=?').bind(data.arquivado?1:0,k).run();return json({ok:1})}
    const v=clean(t,data,u),c=COLS.students;
    await env.DB.prepare(`INSERT INTO students(id,${c}) VALUES(?${',?'.repeat(c.length)}) ON CONFLICT(id) DO UPDATE SET ${c.map(x=>x+'=excluded.'+x)}`).bind(k,...c.map(x=>v[x])).run();return json({ok:1})}
   if(t==='attendance'){const v=clean(t,data,u);
    if(await env.DB.prepare('SELECT 1 x FROM attendance WHERE id=?').bind(k).first()&&!coord(u))return json({erro:'Somente a coordenação edita registros já salvos.'},403);
    await env.DB.prepare('INSERT INTO attendance(id,sid,date,status,por) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status,por=excluded.por').bind(k,v.sid,v.date,v.status,v.por).run();return json({ok:1})}
   if(t==='settings'){if(!coord(u))return json({erro:'Sem permissão.'},403);
    await env.DB.prepare('INSERT INTO settings(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data').bind(k,JSON.stringify(data||{}).slice(0,10000)).run();return json({ok:1})}
   if(t==='audit_logs'){await env.DB.prepare('INSERT OR IGNORE INTO audit_logs(id,data) VALUES(?,?)').bind(k,JSON.stringify({...(data||{}),uid:u.id}).slice(0,2000)).run();return json({ok:1})}
  }catch(e){if(typeof e==='string')return json({erro:e},400);if(String(e.message).includes('FOREIGN KEY'))return json({erro:'Aluno inexistente.'},400);throw e}
  return json({erro:'Requisição inválida.'},400)}
 return json({erro:'Rota não encontrada.'},404)}

export default{async fetch(req,env){const url=new URL(req.url);
 if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(req);
 try{return await api(req,env,url)}catch(e){console.error(e);return json({erro:'Erro interno do servidor.'},500)}}};
