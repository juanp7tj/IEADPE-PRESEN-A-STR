import {db,me,coord,wrap,send} from './_lib.js';
const COLS={students:['nome','tel','nasc','turma','resp','obs','criado','arquivado'],attendance:['sid','date','status','por']};
const JT=['settings','audit_logs'],D=/^\d{4}-\d{2}-\d{2}$/;
const str=(v,n=500)=>String(v??'').trim().slice(0,n);
function clean(t,d,u){d=d||{};
 if(t==='students'){const nome=str(d.nome,120),nasc=str(d.nasc,10),criado=str(d.criado,10);if(!nome)throw 'Nome obrigatório.';if((nasc&&!D.test(nasc))||(criado&&!D.test(criado)))throw 'Data inválida.';
  return{nome,tel:str(d.tel,30),nasc:nasc||null,turma:str(d.turma,40),resp:str(d.resp,120),obs:str(d.obs),criado:criado||null,arquivado:d.arquivado?1:0}}
 if(!D.test(str(d.date,10))||!['P','A','J'].includes(d.status)||!str(d.sid,80))throw 'Registro inválido.';
 return{sid:str(d.sid,80),date:d.date,status:d.status,por:u.id}}
const out=(t,r)=>{if(JT.includes(t))return JSON.parse(r.data);const o={};for(const c of COLS[t]){let v=r[c];if(c==='arquivado')v=!!v;else if(v==null)v='';o[c]=v}return o};
export default wrap(async(req,res)=>{const u=await me(req);if(!u)return send(res,401,{erro:'Sessão expirada.'});
 if(req.method==='GET'){const t=String(req.query.t);if(!(t in COLS||JT.includes(t)))return send(res,400,{erro:'Tabela inválida.'});
  if(t==='audit_logs'&&!coord(u))return send(res,403,{erro:'Sem permissão.'});
  const rows=(await db.execute('SELECT * FROM '+t+(t==='audit_logs'?' ORDER BY id DESC LIMIT 200':''))).rows;
  return send(res,200,{docs:rows.map(r=>({id:r.id,data:out(t,r)}))})}
 if(req.method!=='POST')return send(res,405,{});
 const{t,op,id,data}=req.body||{},k=str(id,80);if(!k)return send(res,400,{erro:'Falta id.'});
 try{
  if(t==='students'){
   if(op==='update'){if(!data||!('arquivado' in data))return send(res,400,{erro:'Nada a atualizar.'});await db.execute({sql:'UPDATE students SET arquivado=? WHERE id=?',args:[data.arquivado?1:0,k]});return send(res,200,{ok:1})}
   const v=clean(t,data,u),c=COLS.students;
   await db.execute({sql:`INSERT INTO students(id,${c}) VALUES(?${',?'.repeat(c.length)}) ON CONFLICT(id) DO UPDATE SET ${c.map(x=>x+'=excluded.'+x)}`,args:[k,...c.map(x=>v[x])]});return send(res,200,{ok:1})}
  if(t==='attendance'){const v=clean(t,data,u);
   const ex=(await db.execute({sql:'SELECT 1 FROM attendance WHERE id=?',args:[k]})).rows.length;
   if(ex&&!coord(u))return send(res,403,{erro:'Somente a coordenação edita registros já salvos.'});
   await db.execute({sql:'INSERT INTO attendance(id,sid,date,status,por) VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status,por=excluded.por',args:[k,v.sid,v.date,v.status,v.por]});return send(res,200,{ok:1})}
  if(t==='settings'){if(!coord(u))return send(res,403,{erro:'Sem permissão.'});
   await db.execute({sql:'INSERT INTO settings(id,data) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data',args:[k,JSON.stringify(data||{}).slice(0,10000)]});return send(res,200,{ok:1})}
  if(t==='audit_logs'){await db.execute({sql:'INSERT OR IGNORE INTO audit_logs(id,data) VALUES(?,?)',args:[k,JSON.stringify({...(data||{}),uid:u.id}).slice(0,2000)]});return send(res,200,{ok:1})}
 }catch(e){if(typeof e==='string')return send(res,400,{erro:e});throw e}
 send(res,400,{erro:'Requisição inválida.'})});
