import {db,me,bcrypt,wrap,send} from './_lib.js';
export default wrap(async(req,res)=>{const u=await me(req);if(!u||u.role!=='admin')return send(res,403,{erro:'Somente administradores.'});
 if(req.method==='GET')return send(res,200,{users:(await db.execute('SELECT id,email,nome,role,ativo FROM users ORDER BY nome')).rows.map(r=>({id:r.id,email:r.email,nome:r.nome,role:r.role,ativo:!!r.ativo}))});
 const b=req.body||{};
 if(b.acao==='criar'){const email=String(b.email||'').toLowerCase().trim(),senha=String(b.senha||'');
  if(!/^\S+@\S+\.\S+$/.test(email)||senha.length<8||!['admin','coordenador','professor'].includes(b.role))return send(res,400,{erro:'Dados inválidos (senha com 8 ou mais caracteres).'});
  try{await db.execute({sql:'INSERT INTO users(id,email,nome,role,hash) VALUES(?,?,?,?,?)',args:[crypto.randomUUID(),email,String(b.nome||'').slice(0,100),b.role,await bcrypt.hash(senha,10)]})}catch{return send(res,409,{erro:'E-mail já cadastrado.'})}
  return send(res,200,{ok:1})}
 if(b.acao==='ativo'){if(b.id===u.id)return send(res,400,{erro:'Você não pode desativar a si mesmo.'});await db.execute({sql:'UPDATE users SET ativo=? WHERE id=?',args:[b.ativo?1:0,String(b.id)]});return send(res,200,{ok:1})}
 send(res,400,{erro:'Ação inválida.'})});
