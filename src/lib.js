import {SignJWT,jwtVerify} from 'jose';
import bcrypt from 'bcryptjs';
bcrypt.setRandomFallback(n=>Array.from(crypto.getRandomValues(new Uint8Array(n))));
const enc=new TextEncoder(),b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))),unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const pbk=async(pw,salt,it)=>crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:it},await crypto.subtle.importKey('raw',enc.encode(pw),'PBKDF2',false,['deriveBits']),256);
// bcryptjs por padrão. HASH_ALGO=pbkdf2 usa WebCrypto nativo (útil no plano Free, que limita a CPU).
export async function hashPw(env,pw){if(env.HASH_ALGO==='pbkdf2'){const s=crypto.getRandomValues(new Uint8Array(16));return`pbkdf2$100000$${b64(s)}$${b64(await pbk(pw,s,100000))}`}return bcrypt.hash(pw,10)}
export async function checkPw(pw,h){if(h.startsWith('pbkdf2$')){const[,it,s,d]=h.split('$');return b64(await pbk(pw,unb64(s),+it))===d}return bcrypt.compare(pw,h)}
const key=env=>enc.encode(env.JWT_SECRET);
export const sign=(env,id)=>new SignJWT({}).setSubject(id).setExpirationTime('8h').setProtectedHeader({alg:'HS256'}).sign(key(env));
export async function me(req,env){const m=(req.headers.get('cookie')||'').match(/(?:^|; )ebd=([^;]+)/);if(!m)return null;
 try{const{payload}=await jwtVerify(m[1],key(env));return await env.DB.prepare('SELECT id,email,nome,role FROM users WHERE id=? AND ativo=1').bind(payload.sub).first()}catch{return null}}
export const coord=u=>!!u&&(u.role==='admin'||u.role==='coordenador');
export const json=(o,s=200,h={})=>new Response(JSON.stringify(o),{status:s,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff',...h}});
export const sleep=ms=>new Promise(r=>setTimeout(r,ms));
