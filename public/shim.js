// Camada de dados: chama a API do Worker (/api), que usa o Cloudflare D1
(()=>{const api=async(u,o={})=>{const r=await fetch(u,{credentials:'same-origin',headers:{'content-type':'application/json'},...o});const j=await r.json().catch(()=>({}));if(!r.ok){const e=new Error(j.erro||r.status);e.status=r.status;throw e}return j};
const post=b=>({method:'POST',body:JSON.stringify(b)});
const col=t=>({async get(){const{docs}=await api('/api/data?t='+t);return{docs:docs.map(d=>({id:d.id,data:()=>d.data}))}},
 onSnapshot(cb,err){const run=()=>this.get().then(cb,err||(()=>{}));run();setInterval(run,20000);return()=>{}},
 doc:id=>({set:d=>api('/api/data',post({t,op:'set',id,data:d})),update:p=>api('/api/data',post({t,op:'update',id,data:p}))})});
window.ebdDL={save:async({filename,data})=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'text/csv;charset=utf-8'}));a.download=filename;a.click()}};
function login(){return new Promise(res=>{hideSplash();const d=document.createElement('div');d.className='modal';d.style.zIndex=90;d.style.placeItems='center';
 d.innerHTML=`<div style="border-radius:22px"><h2>Entrar no EBD Santa Rita</h2><form><label>E-mail</label><input type="email" name="e" required autocomplete="username"><label>Senha</label><input type="password" name="p" required autocomplete="current-password"><p id="le" style="color:var(--bad);margin:8px 0 0"></p><button class="btn" style="width:100%;margin-top:12px">Entrar</button></form></div>`;
 d.querySelector('form').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{await api('/api/login',post({email:f.get('e'),senha:f.get('p')}));d.remove();res(await api('/api/me'))}catch(er){d.querySelector('#le').textContent=er.message}};document.body.appendChild(d)})}
window.shimInit=async()=>{try{const c=await api('/api/config');document.title=c.nome;window.EBD_SUB=c.sub||'Santa Rita';const s=document.querySelector('#sp h1 span');if(s)s.textContent=window.EBD_SUB;const r=document.documentElement.style;if(c.escura)r.setProperty('--navy',c.escura);if(c.principal)r.setProperty('--blue',c.principal)}catch(e){}
 let u;try{u=await api('/api/me')}catch(e){if(e.status!==401)throw e;u=await login()}
 const b=document.createElement('button');b.className='btn ghost sm';b.textContent='Sair';b.style.cssText='position:fixed;top:10px;right:10px;z-index:20';b.onclick=async()=>{await api('/api/logout',{method:'POST'});location.reload()};document.body.appendChild(b);
 return[{collection:col},{canEdit:async()=>['admin','coordenador'].includes(u.role),id:async()=>u.id}]}})();
