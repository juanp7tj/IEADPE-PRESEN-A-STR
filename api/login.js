import {db,init,bcrypt,sign,wrap,send} from './_lib.js';
export default wrap(async(req,res)=>{if(req.method!=='POST')return send(res,405,{});await init();
 const{email='',senha=''}=req.body||{};
 const r=(await db.execute({sql:'SELECT id,hash FROM users WHERE email=? AND ativo=1',args:[String(email).toLowerCase().trim()]})).rows[0];
 if(!r||!(await bcrypt.compare(String(senha),r.hash))){await new Promise(s=>setTimeout(s,700));return send(res,401,{erro:'E-mail ou senha incorretos.'})}
 res.setHeader('Set-Cookie',`ebd=${await sign(r.id)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800`);send(res,200,{ok:1})});
