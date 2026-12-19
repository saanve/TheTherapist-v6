import {useEffect,useMemo,useRef,useState} from 'react'
import {LayoutDashboard,AlertTriangle,Bot,BookOpen,Monitor,Settings,Plus,Search,Pencil,Trash2,X,Send,Sparkles,Activity,CheckCircle2,Clock,Flame,Database,Download,RotateCcw,ShieldCheck,Eye,Upload,HeartPulse,TrendingUp,Lightbulb,LogOut,Lock,UserPlus,Users,ScrollText} from 'lucide-react'
import type {Incident,Severity,Status} from './types'
import {loadIncidents,saveIncidents,seed} from './lib/store'
import {answerQuestion} from './lib/ai'
import {getBackendStatus,askBackend,syncBackend,API_URL} from './lib/api'
import {loadUsers,saveUsers,loadSessionUser,saveSession,clearSession,hashPassword,loadAudit,saveAudit} from './lib/auth'
import type {User,Role,AuditEntry} from './lib/auth'
type Page='Overview'|'Incidents'|'AI Assistant'|'Knowledge Base'|'Monitoring'|'Settings'
const pages:{name:Page,icon:any}[]=[{name:'Overview',icon:LayoutDashboard},{name:'Incidents',icon:AlertTriangle},{name:'AI Assistant',icon:Bot},{name:'Knowledge Base',icon:BookOpen},{name:'Monitoring',icon:Monitor},{name:'Settings',icon:Settings}]
const sevColor:Record<Severity,string>={Critical:'#fb7185',High:'#fb923c',Medium:'#facc15',Low:'#38bdf8'}
const sevRank:Record<Severity,number>={Critical:0,High:1,Medium:2,Low:3}
const empty=():Partial<Incident>=>({title:'',description:'',service:'',severity:'High',status:'Open',error_message:'',root_cause:'',resolution:'',failed_attempts:'',lessons_learned:'',notes:''})
const fmt=(s:string)=>new Date(s).toLocaleDateString(undefined,{day:'numeric',month:'short',year:'numeric'})
function related(target:Incident,list:Incident[]){
 const words=(target.title+' '+target.description+' '+target.error_message+' '+(target.root_cause||'')).toLowerCase().split(/\W+/).filter(w=>w.length>4)
 return list.filter(i=>i.id!==target.id).map(i=>({i,s:(i.service===target.service?3:0)+words.filter(w=>JSON.stringify(i).toLowerCase().includes(w)).length})).filter(x=>x.s>2).sort((a,b)=>b.s-a.s).slice(0,3)}
export default function App(){
 const [users,setUsers]=useState<User[]>(()=>loadUsers())
 const [currentUser,setCurrentUser]=useState<User|null>(()=>loadSessionUser(loadUsers()))
 const [audit,setAudit]=useState<AuditEntry[]>(()=>loadAudit())
 const [authMode,setAuthMode]=useState<'login'|'signup'>('login')
 const [authForm,setAuthForm]=useState({name:'',email:'',password:'',role:'Engineer' as Role})
 const [authError,setAuthError]=useState('');const [authLoading,setAuthLoading]=useState(false)
 const [backend,setBackend]=useState<any>(null)
 const [page,setPage]=useState<Page>('Overview')
 const [incidents,setIncidents]=useState<Incident[]>(()=>loadIncidents())
 const [search,setSearch]=useState('');const [sev,setSev]=useState('All');const [stat,setStat]=useState('All');const [sort,setSort]=useState('newest')
 const [form,setForm]=useState<Partial<Incident>|null>(null);const [del,setDel]=useState<Incident|null>(null)
 const [selectedId,setSelectedId]=useState<string|null>(null);const [notesDraft,setNotesDraft]=useState('')
 const [msgs,setMsgs]=useState<{role:'user'|'ai',text:string}[]>([{role:'ai',text:'I am TheTherapist AI (Light V6 Online). I read your real incident records. Ask latest, unresolved, critical, similar failures, lessons, or recommendations.'}])
 const [input,setInput]=useState('');const [loading,setLoading]=useState(false);const endRef=useRef<HTMLDivElement>(null)
 useEffect(()=>{saveIncidents(incidents)},[incidents])
 useEffect(()=>{getBackendStatus().then(setBackend)},[])
 useEffect(()=>{saveUsers(users)},[users])
 useEffect(()=>{saveAudit(audit)},[audit])
 useEffect(()=>{endRef.current?.scrollIntoView({behavior:'smooth'})},[msgs,loading,page])
 const selected=incidents.find(i=>i.id===selectedId)||null
 const stats=useMemo(()=>({total:incidents.length,active:incidents.filter(i=>i.status!=='Resolved').length,open:incidents.filter(i=>i.status==='Open').length,inv:incidents.filter(i=>i.status==='Investigating').length,resolved:incidents.filter(i=>i.status==='Resolved').length,critical:incidents.filter(i=>i.severity==='Critical'&&i.status!=='Resolved').length}),[incidents])
 const filtered=useMemo(()=>{let l=incidents.filter(i=>(sev==='All'||i.severity===sev)&&(stat==='All'||i.status===stat)&&JSON.stringify(i).toLowerCase().includes(search.toLowerCase()))
  if(sort==='newest')l=[...l].sort((a,b)=>+new Date(b.created_at)-+new Date(a.created_at))
  if(sort==='oldest')l=[...l].sort((a,b)=>+new Date(a.created_at)-+new Date(b.created_at))
  if(sort==='severity')l=[...l].sort((a,b)=>sevRank[a.severity]-sevRank[b.severity])
  if(sort==='service')l=[...l].sort((a,b)=>a.service.localeCompare(b.service));return l},[incidents,search,sev,stat,sort])
 const recent=[...incidents].sort((a,b)=>+new Date(b.created_at)-+new Date(a.created_at)).slice(0,5)
 const trend=Array.from({length:7},(_,k)=>{const day=new Date();day.setDate(day.getDate()-(6-k));const label=day.toLocaleDateString(undefined,{weekday:'short'});const count=incidents.filter(i=>new Date(i.created_at).toDateString()===day.toDateString()).length;return{label,count}})
 const trendMax=Math.max(1,...trend.map(t=>t.count))
 const services=useMemo(()=>{const map:Record<string,Incident[]>={};incidents.forEach(i=>{(map[i.service]=map[i.service]||[]).push(i)});return Object.entries(map).map(([service,list])=>{const active=list.filter(i=>i.status!=='Resolved');const crit=active.filter(i=>i.severity==='Critical').length;return{service,total:list.length,active:active.length,crit,status:crit?'Critical':active.length?'At risk':'Healthy',color:crit?'#f43f5e':active.length?'#f59e0b':'#10b981'}}).sort((a,b)=>b.active-a.active)},[incidents])
 const recommendations=incidents.filter(i=>i.status!=='Resolved').slice(0,3).map(i=>{const rel=related(i,incidents).find(x=>x.i.resolution);return{incident:i,text:rel?`Similar ${rel.i.id} was fixed by: ${rel.i.resolution}`:`Investigate ${i.service}: check recent deploys, error rate, and ${i.error_message||'symptoms'}. No resolved match yet, evidence limited.`}})
 const canWrite=currentUser?.role==='Admin'||currentUser?.role==='Engineer'
 const canDelete=currentUser?.role==='Admin';const canAdmin=canDelete
 function logAudit(action:string,user:User|null=currentUser){if(!user)return;setAudit(a=>[{id:'aud-'+Date.now()+Math.random(),user:user.email,role:user.role,action,at:new Date().toISOString()},...a].slice(0,100))}
 async function handleAuth(e:any){e.preventDefault();setAuthError('');const email=authForm.email.trim().toLowerCase()
  if(!email.includes('@')){setAuthError('Enter valid email');return}
  if(authForm.password.length<6){setAuthError('Password minimum 6 characters');return}
  setAuthLoading(true)
  try{const hash=await hashPassword(authForm.password)
   if(authMode==='signup'){
    if(!authForm.name.trim()){setAuthError('Enter your name');return}
    if(users.some(u=>u.email===email)){setAuthError('Email already registered. Login instead.');return}
    const user:User={id:'usr-'+Date.now(),name:authForm.name.trim(),email,passwordHash:hash,role:authForm.role,created_at:new Date().toISOString()}
    setUsers(u=>[...u,user]);saveSession(user.id);setCurrentUser(user);logAudit('Signup + login',user)
   }else{const user=users.find(u=>u.email===email)
    if(!user||user.passwordHash!==hash){setAuthError('Invalid email or password');return}
    saveSession(user.id);setCurrentUser(user);logAudit('Login',user)}
  }catch{setAuthError('Authentication failed. Try again.')}finally{setAuthLoading(false)}}
 function logout(){logAudit('Logout');clearSession();setCurrentUser(null)}
 function fillDemo(email:string,password:string){setAuthMode('login');setAuthForm({name:'',email,password,role:'Engineer'});setAuthError('')}
 function openDetail(i:Incident){setSelectedId(i.id);setNotesDraft(i.notes||'')}
 function save(){if(!canWrite){alert('Viewer role is read-only');return}if(!form?.title?.trim()||!form?.service?.trim()){alert('Title and service required');return}const now=new Date().toISOString()
  if(form.id)setIncidents(l=>l.map(i=>i.id===form.id?{...i,...form,updated_at:now} as Incident:i))
  else setIncidents(l=>[{...empty(),...form,id:'INC-'+Math.floor(1000+Math.random()*9000),source:'User',created_at:now,updated_at:now} as Incident,...l]);logAudit(form.id?'Edited incident '+form.id:'Created incident '+form.title);setForm(null)}
 async function ask(text:string){const q=text.trim();if(!q||loading)return;setMsgs(m=>[...m,{role:'user',text:q}]);setInput('');setLoading(true)
  try{const r=await askBackend(q,incidents);setBackend((b:any)=>b?.connected?b:{connected:true})
   setMsgs(m=>[...m,{role:'ai',text:r.answer+'\n\n[Connected backend agent: '+r.engine+' | Groq: '+r.groq+']'}])}
  catch{setMsgs(m=>[...m,{role:'ai',text:answerQuestion(q,incidents)+'\n\n[Backend offline, local mode. Start backend to connect.]'}])}
  setLoading(false)}
 function exportJson(){if(!canAdmin){alert('Admin only');return}logAudit('Exported incidents JSON');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(incidents,null,2)],{type:'application/json'}));a.download='thetherapist-incidents.json';a.click()}
 function importJson(file:File){if(!canAdmin){alert('Admin only');return}const r=new FileReader();r.onload=()=>{try{const data=JSON.parse(String(r.result));const arr=Array.isArray(data)?data:data.incidents;if(!Array.isArray(arr))throw new Error('bad');const now=new Date().toISOString();const clean=arr.filter((x:any)=>x.title&&x.service).map((x:any,n:number)=>({id:x.id||'INC-IMP'+Date.now()+n,title:x.title,description:x.description||'',service:x.service,severity:['Critical','High','Medium','Low'].includes(x.severity)?x.severity:'Medium',status:['Open','Investigating','Resolved'].includes(x.status)?x.status:'Open',error_message:x.error_message||x.error||'',root_cause:x.root_cause||'',resolution:x.resolution||'',failed_attempts:x.failed_attempts||'',lessons_learned:x.lessons_learned||'',notes:x.notes||'',source:'User',created_at:x.created_at||now,updated_at:now}));setIncidents(l=>[...clean,...l]);alert('Imported '+clean.length+' incidents')}catch{alert('Import failed: use JSON array with title and service')}};r.readAsText(file)}
 const themes=[['Connection pools',['connection','pool']],['Caching',['cache','cdn','redis']],['Memory',['memory','oom','leak']],['Auth',['auth','jwt','token']],['Timeouts',['timeout','502','gateway']]].map(([label,keys]:any)=>({label,count:incidents.filter(i=>keys.some((k:string)=>JSON.stringify(i).toLowerCase().includes(k))).length}))
 if(!currentUser)return <div className="authWrap"><div className="authCard">
   <div className="logo" style={{padding:0}}><div className="logoMark"><Sparkles size={20}/></div><div><b>TheTherapist</b><span>AI incident memory · Light V6 Online</span></div></div>
   <h1 style={{fontSize:32,marginTop:22}}>{authMode==='login'?'Welcome back':'Create account'}</h1>
   <p className="sub">Login required. Role-based access protects create, edit, delete and admin actions.</p>
   <div className="authTabs"><button className={authMode==='login'?'active':''} onClick={()=>setAuthMode('login')}>Login</button><button className={authMode==='signup'?'active':''} onClick={()=>setAuthMode('signup')}>Sign up</button></div>
   <form onSubmit={handleAuth} style={{display:'grid',gap:14}}>
    {authMode==='signup'&&<div className="field"><label>Name</label><input className="input" value={authForm.name} onChange={e=>setAuthForm({...authForm,name:e.target.value})} placeholder="Your name"/></div>}
    <div className="field"><label>Email</label><input className="input" type="email" value={authForm.email} onChange={e=>setAuthForm({...authForm,email:e.target.value})} placeholder="you@company.com"/></div>
    <div className="field"><label>Password</label><input className="input" type="password" value={authForm.password} onChange={e=>setAuthForm({...authForm,password:e.target.value})} placeholder="Minimum 6 characters"/></div>
    {authMode==='signup'&&<div className="field"><label>Role</label><select className="select" value={authForm.role} onChange={e=>setAuthForm({...authForm,role:e.target.value as Role})}><option>Engineer</option><option>Viewer</option></select><span className="muted" style={{fontSize:12}}>Admin cannot be self-created. Admin promotes users in Settings.</span></div>}
    {authError&&<div className="errorBox">{authError}</div>}
    <button className="btn" style={{justifyContent:'center'}} disabled={authLoading}>{authMode==='login'?<Lock size={17}/>:<UserPlus size={17}/>} {authLoading?'Please wait...':authMode==='login'?'Login':'Create account'}</button>
   </form>
   <p className="muted" style={{marginTop:22,marginBottom:0}}><b>Demo accounts — click to fill:</b></p>
   <div className="demoGrid">
    <button className="demoBtn" onClick={()=>fillDemo('admin@thetherapist.local','admin123')}><b>Admin</b> · admin@thetherapist.local / admin123</button>
    <button className="demoBtn" onClick={()=>fillDemo('engineer@thetherapist.local','engineer123')}><b>Engineer</b> · engineer@thetherapist.local / engineer123</button>
    <button className="demoBtn" onClick={()=>fillDemo('viewer@thetherapist.local','viewer123')}><b>Viewer</b> · viewer@thetherapist.local / viewer123</button>
   </div>
   <p className="muted" style={{fontSize:12}}>Passwords hashed, session expires in 8 hours. Change demo accounts in production.</p>
  </div></div>
 return <div className="layout">
  <aside className="sidebar"><div className="logo"><div className="logoMark"><Sparkles size={20}/></div><div><b>TheTherapist</b><span>AI incident memory · Light V6 Online</span></div></div>
   <nav className="nav">{pages.map(p=>{const Icon=p.icon;return <button key={p.name} className={page===p.name?'active':''} onClick={()=>setPage(p.name)}><Icon size={18}/>{p.name}</button>})}</nav>
   <div className="userCard"><b>{currentUser?.name}</b><div className="mono" style={{fontSize:12}}>{currentUser?.email}</div><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginTop:10}}><span className="roleBadge">{currentUser?.role}</span><button className="btnGhost" style={{padding:'8px 11px'}} onClick={logout}><LogOut size={15}/> Logout</button></div></div>
   <div className="sideFoot" style={{marginTop:12}}><ShieldCheck size={16}/> <b>Light V6 Online</b> · localhost:5180<br/>Recommendations only. Never executes production fixes.</div></aside>
  <main className="main" key={page}>
  {page==='Overview'&&<><div className="head"><div><h1>Overview</h1><p className="sub">Remember failures. Learn from resolutions. Every number is calculated from real incident records. Sample data is labelled Sample.</p></div>{canWrite&&<button className="btn" onClick={()=>setForm(empty())}><Plus size={18}/> Create Incident</button>}</div>
   <div className="grid stats">{[['Total incidents',stats.total,Activity],['Active',stats.active,Clock],['Open',stats.open,AlertTriangle],['Resolved',stats.resolved,CheckCircle2],['Critical active',stats.critical,Flame]].map(([label,num,Icon]:any)=><div className="card" key={label}><div className="statLabel"><Icon size={15}/>{label}</div><div className="statNum">{num}</div>{label==='Active'&&<div className="muted">{stats.inv} investigating</div>}</div>)}</div>
   <div className="grid two" style={{marginTop:16}}><div className="card"><h3>Recent incidents</h3>{recent.map(i=><div key={i.id} style={{display:'flex',justifyContent:'space-between',gap:14,padding:'13px 0',borderTop:'1px solid #e3f0ee'}}><div><b className="clickable" onClick={()=>openDetail(i)}>{i.title}</b><div className="mono">{i.id} · {i.service} · {fmt(i.created_at)} · {i.source||'Sample'}</div></div><span className={'badge '+i.severity}>{i.severity}</span></div>)}{!recent.length&&<p className="muted">No incidents yet. Create your first incident.</p>}</div>
   <div className="card"><h3>Severity distribution</h3>{(Object.keys(sevColor) as Severity[]).map(s=>{const n=incidents.filter(i=>i.severity===s).length;return <div className="barRow" key={s}><span>{s}</span><div className="bar"><i style={{width:(stats.total?n/stats.total*100:0)+'%',background:sevColor[s]}}/></div><b>{n}</b></div>})}</div></div>
   <div className="grid three" style={{marginTop:16}}>
    <div className="card"><h3><TrendingUp size={17}/> Incident trend · 7 days</h3><div className="trend">{trend.map(t=><div className="trendCol" key={t.label}><b>{t.count}</b><div className="trendBar" style={{height:(t.count/trendMax*90+8)+'px'}}/><span>{t.label}</span></div>)}</div></div>
    <div className="card"><h3><HeartPulse size={17}/> System health</h3>{services.slice(0,5).map(s=><div key={s.service} style={{display:'flex',justifyContent:'space-between',padding:'10px 0',borderTop:'1px solid #e3f0ee'}}><span><span className="healthDot" style={{background:s.color}}/>{s.service}</span><b>{s.status}</b></div>)}{!services.length&&<p className="muted">No services yet.</p>}</div>
    <div className="card"><h3><Lightbulb size={17}/> AI recommendations</h3>{recommendations.map(r=><div className="rec" key={r.incident.id}><b className="clickable" onClick={()=>openDetail(r.incident)}>{r.incident.id} · {r.incident.service}</b><div className="muted">{r.text}</div></div>)}{!recommendations.length&&<p className="muted">No active incidents, no recommendations needed.</p>}</div>
   </div></>}

  {page==='Incidents'&&<><div className="head"><div><h1>Incidents</h1><p className="sub">Full CRUD. Click title or eye for details, timeline, related history and notes.</p></div>{canWrite&&<button className="btn" onClick={()=>setForm(empty())}><Plus size={18}/> Add Incident</button>}</div>
   <div className="card"><div className="toolbar"><div style={{position:'relative',flex:'1 1 260px'}}><Search size={17} style={{position:'absolute',left:13,top:14,color:'#7a97a0'}}/><input className="input" style={{width:'100%',paddingLeft:40}} placeholder="Search title, service, ID, error..." value={search} onChange={e=>setSearch(e.target.value)}/></div>
   <select className="select" value={sev} onChange={e=>setSev(e.target.value)}><option>All</option><option>Critical</option><option>High</option><option>Medium</option><option>Low</option></select>
   <select className="select" value={stat} onChange={e=>setStat(e.target.value)}><option>All</option><option>Open</option><option>Investigating</option><option>Resolved</option></select>
   <select className="select" value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="severity">Severity</option><option value="service">Service A-Z</option></select></div>
   <div style={{overflowX:'auto'}}><table><thead><tr><th>Incident</th><th>ID</th><th>Severity</th><th>Status</th><th>Service</th><th>Created</th><th>Source</th><th>Actions</th></tr></thead><tbody>
   {filtered.map(i=><tr key={i.id}><td><b className="clickable" onClick={()=>openDetail(i)}>{i.title}</b><div className="muted" style={{fontSize:13}}>{i.error_message}</div></td><td className="mono">{i.id}</td><td><span className={'badge '+i.severity}>{i.severity}</span></td><td><span className={'badge '+i.status}>{i.status}</span></td><td>{i.service}</td><td>{fmt(i.created_at)}</td><td><span className={'badge '+(i.source==='User'?'Resolved':'Low')}>{i.source||'Sample'}</span></td>
   <td style={{whiteSpace:'nowrap'}}><button className="iconBtn" title="View details" onClick={()=>openDetail(i)}><Eye size={16}/></button>{canWrite&&<button className="iconBtn" title="Edit" onClick={()=>setForm({...i})}><Pencil size={16}/></button>}{canDelete&&<button className="iconBtn danger" title="Delete (Admin only)" onClick={()=>setDel(i)}><Trash2 size={16}/></button>}</td></tr>)}
   </tbody></table></div>{!filtered.length&&<p className="muted">No incidents match. Clear filters or add a new incident.</p>}</div></>}

  {page==='AI Assistant'&&<><div className="head"><div><h1>TheTherapist AI</h1><p className="sub">Real conversational assistant over your incident records and historical knowledge. No invented history.</p></div><button className="btnGhost" onClick={()=>setMsgs([{role:'ai',text:'Conversation cleared. Ask me about incidents or product.'}])}>Clear conversation</button></div>
   <div className="notice"><b>Groq:</b> GPT-OSS 120B backend function is prepared. Set <span className="mono">GROQ_API_KEY</span> in backend env to enable it. Until then local incident intelligence answers from real records, clearly, not pretending Groq is live.</div>
   <div className="card chatWrap"><div className="chips">{['What is the latest incident?','Which incidents remain unresolved?','Show all critical incidents','What could be causing database connection error?','What lessons did we learn?','Identify recurring patterns','Recommend investigation steps for checkout timeout'].map(q=><button className="chip" key={q} onClick={()=>ask(q)}>{q}</button>)}</div>
   <div className="messages">{msgs.map((m,n)=><div key={n} className={'msg '+m.role}>{m.text}</div>)}{loading&&<div className="msg ai">Thinking through incident history...</div>}<div ref={endRef}/></div>
   <form style={{display:'flex',gap:10}} onSubmit={e=>{e.preventDefault();ask(input)}}><input className="input" style={{flex:1}} placeholder="Ask and press Enter..." value={input} onChange={e=>setInput(e.target.value)}/><button className="btn" disabled={loading}><Send size={17}/> Send</button></form></div></>}

  {page==='Knowledge Base'&&<><div className="head"><div><h1>Knowledge Base</h1><p className="sub">Hindsight-style memory: Retain, Recall, Reflect. Local memory works now; Hindsight service connects with its key.</p></div></div>
   <div className="grid three"><div className="card"><h3>Retain</h3><p className="muted">{incidents.filter(i=>i.root_cause||i.resolution).length} incidents stored with symptoms, root cause, fix, failed attempts and lessons.</p></div>
   <div className="card"><h3>Recall</h3><p className="muted">Open any incident detail or ask AI “similar to...” to retrieve related historical incidents with similarity reasons.</p><button className="btnGhost" onClick={()=>setPage('AI Assistant')}><Bot size={16}/> Ask recall</button></div>
   <div className="card"><h3>Reflect</h3>{themes.map(t=><div key={t.label} style={{display:'flex',justifyContent:'space-between',padding:'8px 0',borderTop:'1px solid #e3f0ee'}}><span>{t.label}</span><b>{t.count}</b></div>)}</div></div>
   <div className="grid kb" style={{marginTop:16}}>{incidents.filter(i=>i.root_cause||i.resolution||i.failed_attempts||i.lessons_learned).map(i=><div className="card" key={i.id}><div style={{display:'flex',justifyContent:'space-between',gap:12}}><h3 className="clickable" onClick={()=>openDetail(i)}>{i.title}</h3><span className={'badge '+i.status}>{i.status}</span></div><div className="mono">{i.id} · {i.service} · {i.source||'Sample'}</div>
   {i.root_cause&&<div className="kv"><b>Root cause</b><div className="muted">{i.root_cause}</div></div>}{i.resolution&&<div className="kv"><b>Successful resolution</b><div className="muted">{i.resolution}</div></div>}{i.failed_attempts&&<div className="kv"><b>Failed attempts</b><div className="muted">{i.failed_attempts}</div></div>}{i.lessons_learned&&<div className="kv"><b>Lesson</b><div className="muted">{i.lessons_learned}</div></div>}</div>)}</div>
   {!incidents.some(i=>i.root_cause||i.resolution)&&<div className="card muted" style={{marginTop:16}}>No knowledge yet. Resolve an incident with root cause + resolution.</div>}</>}

  {page==='Monitoring'&&<><div className="head"><div><h1>Monitoring</h1><p className="sub">Service health derived from real incident records. Prometheus, Grafana and Loki are prepared integrations, not fake-connected.</p></div></div>
   <div className="grid three">{[['Prometheus','Not configured'],['Grafana','Not configured'],['Loki','Not configured']].map(([a,b])=><div className="card" key={a}><h3>{a}</h3><p className="muted">{b}. Add service URL/credentials in backend env to connect live metrics/logs.</p></div>)}</div>
   <div className="card" style={{marginTop:16}}><h3>Service health from incidents</h3><div style={{overflowX:'auto'}}><table><thead><tr><th>Service</th><th>Health</th><th>Total</th><th>Active</th><th>Critical active</th></tr></thead><tbody>{services.map(s=><tr key={s.service}><td><b>{s.service}</b></td><td><span className="healthDot" style={{background:s.color}}/>{s.status}</td><td>{s.total}</td><td>{s.active}</td><td>{s.crit}</td></tr>)}</tbody></table></div>{!services.length&&<p className="muted">No services yet.</p>}</div>
   <div className="card" style={{marginTop:16}}><h3>Incident trend · last 7 days</h3><div className="trend">{trend.map(t=><div className="trendCol" key={t.label}><b>{t.count}</b><div className="trendBar" style={{height:(t.count/trendMax*90+8)+'px'}}/><span>{t.label}</span></div>)}</div></div></>}

  {page==='Settings'&&<><div className="head"><div><h1>Settings</h1><p className="sub">Core works now. External services clearly show configured or prepared status.</p></div></div>
   <div className="card" style={{marginBottom:16}}><h3><Activity size={18}/> Live connections</h3>
   {[['FastAPI backend',backend?.connected?'Connected: '+API_URL:'Not running. Start backend, then Refresh'],
     ['Database',backend?.connected?(backend.health?.database||'connected'):'Unknown, backend offline'],
     ['PostgreSQL / Supabase DB',backend?.test?.postgresql?.status==='online'?'Online':backend?.test?.postgresql?.status==='failed'?'Failed, check DATABASE_URL':'Needs DATABASE_URL'],
     ['Groq AI',backend?.test?.groq?.status==='online'?'Online':backend?.test?.groq?.status==='failed'?'Failed, check GROQ_API_KEY':'Needs GROQ_API_KEY'],
     ['Hindsight',backend?.test?.hindsight?.status==='online'?'Online':backend?.test?.hindsight?.status==='failed'?'Failed, check HINDSIGHT_API_KEY':'Needs HINDSIGHT_API_KEY'],['Band',backend?.test?.band?.status==='online'?'Online':backend?.test?.band?.status==='failed'?'Failed, check BAND_API_KEY':'Needs BAND_API_KEY'],['Supabase API',backend?.test?.supabase?.status==='online'?'Online':backend?.test?.supabase?.status==='failed'?'Failed, check Supabase keys':'Needs SUPABASE_URL and service key']].map(([a,b])=><div key={a} style={{display:'flex',justifyContent:'space-between',gap:16,padding:'12px 0',borderTop:'1px solid #e3f0ee'}}><b>{a}</b><span className="muted">{b}</span></div>)}
   <div style={{display:'flex',gap:10,marginTop:14,flexWrap:'wrap'}}>
    <button className="btnGhost" onClick={async()=>setBackend(await getBackendStatus())}><RotateCcw size={16}/> Refresh connection</button>
    <button className="btnGhost" onClick={async()=>{try{const r=await syncBackend(incidents);alert('Synced to backend database. Added '+r.added+' of '+r.total)}catch{alert('Backend offline. Start backend first.')}}}><Database size={16}/> Sync incidents to backend</button>
   </div></div>
   <div className="grid two"><div className="card"><h3><Database size={18}/> Integrations</h3>{[['Authentication','Active: login / signup / 8h session'],['Authorization RBAC','Active: Admin / Engineer / Viewer'],['Docker','Compose ready, Docker Desktop needed to run'],['Audit log','Active: Admin view in Settings'],['Hindsight memory','Local retain/recall/reflect active, cloud key needed'],['FastAPI backend','Agent + memory + auth endpoints wired'],['PostgreSQL','Schema ready, DATABASE_URL needed'],['Groq GPT-OSS 120B','Local fallback active, GROQ_API_KEY for cloud'],['LangGraph','Recall-Reflect-Recommend workflow wired in backend'],['Band','Local agent bus active, key/webhook for cloud'],['Supabase','Sync code wired, URL and key needed'],['Prometheus','Backend /metrics endpoint ready'],['Grafana','Prometheus + Loki datasources provisioned'],['Loki','Compose monitoring profile ready']].map(([a,b])=><div key={a} style={{display:'flex',justifyContent:'space-between',gap:16,padding:'12px 0',borderTop:'1px solid #e3f0ee'}}><b>{a}</b><span className="muted">{b}</span></div>)}</div>
   <div className="card"><h3>Data</h3><p className="muted">{incidents.length} records · {incidents.filter(i=>i.source==='User').length} user-created · {incidents.filter(i=>i.source!=='User').length} sample. Import JSON from SRE/LogHub/Kaggle exports after converting to title/service fields.</p>
   {canAdmin?<div style={{display:'grid',gap:12}}><button className="btnGhost" onClick={exportJson}><Download size={16}/> Export JSON</button>
   <label className="btnGhost" style={{cursor:'pointer'}}><Upload size={16}/> Import JSON<input type="file" accept="application/json" style={{display:'none'}} onChange={e=>{const f=e.target.files?.[0];if(f)importJson(f)}}/></label>
   <button className="btnGhost" onClick={()=>{if(confirm('Restore sample incidents?'))setIncidents(seed)}}><RotateCcw size={16}/> Restore sample data</button>
   <button className="btnGhost" onClick={()=>{if(confirm('Delete all incidents?')){logAudit('Cleared all incidents');setIncidents([])}}}><Trash2 size={16}/> Clear all incidents</button></div>:<p className="muted">Data actions are Admin only. Your role: <b>{currentUser?.role}</b></p>}
   <p className="muted" style={{marginTop:16}}>API keys only in backend env, never frontend.</p></div></div>
   {canAdmin&&<div className="grid two" style={{marginTop:16}}>
    <div className="card"><h3><Users size={18}/> User management</h3>{users.map(u=><div key={u.id} style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,padding:'12px 0',borderTop:'1px solid #e3f0ee'}}><div><b>{u.name}</b><div className="mono">{u.email}</div></div><div style={{display:'flex',gap:8,alignItems:'center'}}><select className="select" value={u.role} disabled={u.id===currentUser?.id} onChange={e=>{const role=e.target.value as Role;setUsers(list=>list.map(x=>x.id===u.id?{...x,role}:x));logAudit('Changed role '+u.email+' to '+role)}}><option>Admin</option><option>Engineer</option><option>Viewer</option></select>{u.id!==currentUser?.id&&<button className="iconBtn danger" title="Delete user" onClick={()=>{if(confirm('Delete user '+u.email+'?')){setUsers(list=>list.filter(x=>x.id!==u.id));logAudit('Deleted user '+u.email)}}}><Trash2 size={16}/></button>}</div></div>)}</div>
    <div className="card"><h3><ScrollText size={18}/> Audit log</h3>{audit.slice(0,12).map(a=><div key={a.id} style={{padding:'10px 0',borderTop:'1px solid #e3f0ee'}}><b>{a.action}</b><div className="mono">{a.user} · {a.role} · {fmt(a.at)}</div></div>)}{!audit.length&&<p className="muted">No activity yet.</p>}</div>
   </div>}</>}
  </main>

  {selected&&<div className="overlay" onClick={()=>setSelectedId(null)}><div className="modal" onClick={e=>e.stopPropagation()}>
   <div style={{display:'flex',justifyContent:'space-between',gap:16}}><div><h2 style={{margin:0}}>{selected.title}</h2><div className="mono">{selected.id} · {selected.service} · {selected.source||'Sample'}</div></div><button className="iconBtn" onClick={()=>setSelectedId(null)}><X size={18}/></button></div>
   <div style={{display:'flex',gap:8,margin:'16px 0'}}><span className={'badge '+selected.severity}>{selected.severity}</span><span className={'badge '+selected.status}>{selected.status}</span></div>
   <div className="detailGrid"><div className="kv"><b>Description</b><div className="muted">{selected.description||'Not recorded'}</div></div>
   <div className="kv"><b>Symptoms / error</b><div className="muted">{selected.error_message||'Not recorded'}</div></div>
   <div className="kv"><b>Timeline</b><div className="muted">Created {fmt(selected.created_at)}<br/>Updated {fmt(selected.updated_at)}<br/>Status {selected.status}</div></div>
   <div className="kv"><b>Root cause</b><div className="muted">{selected.root_cause||'Not identified yet'}</div></div>
   <div className="kv"><b>Failed attempts</b><div className="muted">{selected.failed_attempts||'None recorded'}</div></div>
   <div className="kv"><b>Successful resolution</b><div className="muted">{selected.resolution||'Not resolved yet'}</div></div></div>
   <div className="kv"><b>Related historical incidents</b>{related(selected,incidents).map(x=><div className="muted" key={x.i.id}>• <span className="clickable" onClick={()=>openDetail(x.i)}>{x.i.id} {x.i.title}</span> — similarity {x.s}, fix: {x.i.resolution||'not resolved'}</div>)}{!related(selected,incidents).length&&<div className="muted">No strong historical match. Evidence limited.</div>}</div>
   <div className="kv"><b>AI recommendation</b><div className="muted">{related(selected,incidents).find(x=>x.i.resolution)?'Try the related successful fix above, verify metrics, avoid failed attempts.':'Check recent deploys, service health in Monitoring, and compare error rate. No resolved match yet.'} Recommendation only.</div></div>
   <div className="field" style={{marginTop:16}}><label>Investigation notes</label><textarea className="input" rows={3} value={notesDraft} onChange={e=>setNotesDraft(e.target.value)} placeholder="Add investigation notes..."/></div>
   <div style={{display:'flex',justifyContent:'flex-end',gap:10,marginTop:18,flexWrap:'wrap'}}>{canWrite&&<button className="btnGhost" onClick={()=>{setIncidents(l=>l.map(i=>i.id===selected.id?{...i,notes:notesDraft,updated_at:new Date().toISOString()}:i));logAudit('Saved notes '+selected.id);alert('Notes saved')}}>Save notes</button>}
   {canWrite&&<button className="btnGhost" onClick={()=>setForm({...selected})}><Pencil size={16}/> Edit</button>}
   {canDelete&&<button className="btnDanger" onClick={()=>setDel(selected)}><Trash2 size={16}/> Delete</button>}</div>
  </div></div>}

  {form&&<div className="overlay" onClick={()=>setForm(null)}><div className="modal" onClick={e=>e.stopPropagation()}>
   <div style={{display:'flex',justifyContent:'space-between'}}><h2 style={{margin:0}}>{form.id?'Edit Incident':'Create Incident'}</h2><button className="iconBtn" onClick={()=>setForm(null)}><X size={18}/></button></div>
   <div className="formGrid" style={{marginTop:20}}>
   <div className="field full"><label>Incident title *</label><input className="input" value={form.title||''} onChange={e=>setForm({...form,title:e.target.value})}/></div>
   <div className="field full"><label>Description</label><textarea className="input" rows={3} value={form.description||''} onChange={e=>setForm({...form,description:e.target.value})}/></div>
   <div className="field"><label>Application / service *</label><input className="input" value={form.service||''} onChange={e=>setForm({...form,service:e.target.value})}/></div>
   <div className="field"><label>Error message / symptoms</label><input className="input" value={form.error_message||''} onChange={e=>setForm({...form,error_message:e.target.value})}/></div>
   <div className="field"><label>Severity</label><select className="select" value={form.severity} onChange={e=>setForm({...form,severity:e.target.value as Severity})}><option>Critical</option><option>High</option><option>Medium</option><option>Low</option></select></div>
   <div className="field"><label>Status</label><select className="select" value={form.status} onChange={e=>setForm({...form,status:e.target.value as Status})}><option>Open</option><option>Investigating</option><option>Resolved</option></select></div>
   <div className="field full"><label>Root cause (optional)</label><textarea className="input" rows={2} value={form.root_cause||''} onChange={e=>setForm({...form,root_cause:e.target.value})}/></div>
   <div className="field full"><label>Resolution (optional)</label><textarea className="input" rows={2} value={form.resolution||''} onChange={e=>setForm({...form,resolution:e.target.value})}/></div>
   <div className="field"><label>Failed attempts</label><textarea className="input" rows={2} value={form.failed_attempts||''} onChange={e=>setForm({...form,failed_attempts:e.target.value})}/></div>
   <div className="field"><label>Lessons learned</label><textarea className="input" rows={2} value={form.lessons_learned||''} onChange={e=>setForm({...form,lessons_learned:e.target.value})}/></div>
   <div className="field full"><label>Investigation notes</label><textarea className="input" rows={2} value={form.notes||''} onChange={e=>setForm({...form,notes:e.target.value})}/></div></div>
   <div style={{display:'flex',justifyContent:'flex-end',gap:10,marginTop:22}}><button className="btnGhost" onClick={()=>setForm(null)}>Cancel</button><button className="btn" onClick={save}>{form.id?'Save changes':'Create Incident'}</button></div>
  </div></div>}

  {del&&<div className="overlay" onClick={()=>setDel(null)}><div className="modal" style={{width:'min(480px,100%)'}} onClick={e=>e.stopPropagation()}>
   <h2 style={{marginTop:0}}>Delete incident</h2><p className="muted">Are you sure you want to delete this incident? This action cannot be undone.</p>
   <p><b>{del.title}</b><br/><span className="mono">{del.id} · {del.service}</span></p>
   <div style={{display:'flex',justifyContent:'flex-end',gap:10,marginTop:22}}><button className="btnGhost" onClick={()=>setDel(null)}>Cancel</button>
   <button className="btnDanger" onClick={()=>{if(!canDelete){alert('Admin only');return}logAudit('Deleted incident '+del.id);setIncidents(l=>l.filter(i=>i.id!==del.id));setDel(null);setSelectedId(null)}}>Confirm Delete</button></div>
  </div></div>}
 </div>
}
