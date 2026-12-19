export type Role='Admin'|'Engineer'|'Viewer'
export interface User{id:string;name:string;email:string;passwordHash:string;role:Role;created_at:string}
export interface AuditEntry{id:string;user:string;role:string;action:string;at:string}
const UKEY='thetherapist_v3_users',SKEY='thetherapist_v3_session',AKEY='thetherapist_v3_audit'
export const seedUsers:User[]=[
{id:'usr-admin',name:'Demo Admin',email:'admin@thetherapist.local',passwordHash:'240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9',role:'Admin',created_at:new Date().toISOString()},
{id:'usr-engineer',name:'Demo Engineer',email:'engineer@thetherapist.local',passwordHash:'80ca306ac6e68366dd0a26125c9647e0c61fac6668cec6016f5fe30fb12e99bd',role:'Engineer',created_at:new Date().toISOString()},
{id:'usr-viewer',name:'Demo Viewer',email:'viewer@thetherapist.local',passwordHash:'65375049b9e4d7cad6c9ba286fdeb9394b28135a3e84136404cfccfdcc438894',role:'Viewer',created_at:new Date().toISOString()}]
export function loadUsers():User[]{try{const r=localStorage.getItem(UKEY);if(r)return JSON.parse(r)}catch{} localStorage.setItem(UKEY,JSON.stringify(seedUsers));return seedUsers}
export function saveUsers(u:User[]){localStorage.setItem(UKEY,JSON.stringify(u))}
export async function hashPassword(pw:string):Promise<string>{
 const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(pw))
 return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('')}
export function saveSession(userId:string){localStorage.setItem(SKEY,JSON.stringify({userId,expires:Date.now()+8*60*60*1000}))}
export function loadSessionUser(users:User[]):User|null{
 try{const r=localStorage.getItem(SKEY);if(!r)return null;const s=JSON.parse(r)
 if(Date.now()>s.expires){localStorage.removeItem(SKEY);return null}
 return users.find(u=>u.id===s.userId)||null}catch{return null}}
export function clearSession(){localStorage.removeItem(SKEY)}
export function loadAudit():AuditEntry[]{try{return JSON.parse(localStorage.getItem(AKEY)||'[]')}catch{return[]}}
export function saveAudit(a:AuditEntry[]){localStorage.setItem(AKEY,JSON.stringify(a.slice(0,100)))}
