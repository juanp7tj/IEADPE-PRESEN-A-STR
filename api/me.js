import {me,wrap,send} from './_lib.js';
export default wrap(async(req,res)=>{const u=await me(req);u?send(res,200,u):send(res,401,{erro:'Não autenticado'})});
