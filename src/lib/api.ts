import type {Incident} from '../types'
export const API_URL=(import.meta as any).env?.VITE_API_URL||'http://localhost:8000'
async function fetchJson(path:string,options:any={},timeout=4000){
 const c=new AbortController();const t=setTimeout(()=>c.abort(),timeout)
 try{const r=await fetch(API_URL+path,{...options,signal:c.signal,headers:{'Content-Type':'application/json',...(options.headers||{})}})
  if(!r.ok)throw new Error(String(r.status));return await r.json()}finally{clearTimeout(t)}}
export async function getBackendStatus(){
 try{const health=await fetchJson('/health');const integrations=await fetchJson('/integrations/status');let test=null;try{test=await fetchJson('/integrations/test',{},30000)}catch{}
  return {connected:true,health,integrations,test}}catch{return {connected:false}}}
async function backendToken():Promise<string>{
 const saved=localStorage.getItem('thetherapist_backend_token');if(saved)return saved
 const body=JSON.stringify({name:'Demo Admin',email:'admin@thetherapist.local',password:'admin123'})
 try{const r=await fetchJson('/auth/login',{method:'POST',body});localStorage.setItem('thetherapist_backend_token',r.token);return r.token}
 catch{const r=await fetchJson('/auth/register',{method:'POST',body});localStorage.setItem('thetherapist_backend_token',r.token);return r.token}}
export async function askBackend(question:string,incidents:Incident[]){
 const token=await backendToken()
 return fetchJson('/agent/run',{method:'POST',headers:{Authorization:'Bearer '+token},
  body:JSON.stringify({question,incidents})},45000)}
export async function syncBackend(incidents:Incident[]){
 const token=await backendToken();const h={Authorization:'Bearer '+token}
 const existing=await fetchJson('/incidents',{headers:h});const ids=new Set((existing||[]).map((i:any)=>i.id))
 let added=0
 for(const i of incidents){if(!ids.has(i.id)){await fetchJson('/incidents',{method:'POST',headers:h,body:JSON.stringify(i)});added++}}
 return {added,total:incidents.length}}
