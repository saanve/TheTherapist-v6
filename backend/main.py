# FastAPI + PostgreSQL + JWT auth + RBAC + Groq prepared
import os, time, hmac, hashlib, base64, json, secrets, httpx
from fastapi import FastAPI, HTTPException, Header, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel
app=FastAPI(title='TheTherapist API')
def init_db():
    try:
        with db() as c:
            c.execute('create table if not exists users(id text primary key,name text,email text unique,password_hash text,role text,created_at timestamp default current_timestamp)')
            c.execute('create table if not exists incidents(id text primary key,title text,description text,service text,severity text,status text,error_message text,root_cause text,resolution text,failed_attempts text,lessons_learned text,notes text,source text,created_at timestamp default current_timestamp,updated_at timestamp default current_timestamp)')
            c.execute('create table if not exists audit_logs(id text primary key,user_email text,role text,action text,created_at timestamp default current_timestamp)')
            c.commit()
    except Exception:
        pass
@app.on_event('startup')
def startup_init(): init_db()
app.add_middleware(CORSMiddleware,allow_origin_regex=r'http://(localhost|127\.0\.0\.1)(:\d+)?',allow_methods=['*'],allow_headers=['*'])
def load_env_files():
    from pathlib import Path
    for p in [Path(__file__).parent/'.env',Path(__file__).parent.parent/'.env']:
        if p.exists():
            for line in p.read_text(encoding='utf-8').splitlines():
                line=line.strip()
                if line and not line.startswith('#') and '=' in line:
                    k,v=line.split('=',1)
                    if v.strip(): os.environ.setdefault(k.strip(),v.strip())
load_env_files()
SECRET=os.getenv('JWT_SECRET','change-this-secret-in-production')
class Incident(BaseModel):
 id:str;title:str;description:str='';service:str;severity:str;status:str;error_message:str=''
 root_cause:str|None=None;resolution:str|None=None;failed_attempts:str|None=None;lessons_learned:str|None=None;notes:str|None=None;source:str='User'
class AuthIn(BaseModel):
 name:str='';email:str;password:str
class _Cur:
 def __init__(self,cur):self.cur=cur
 def fetchone(self):
  r=self.cur.fetchone();return dict(r) if r else None
 def fetchall(self):return [dict(r) for r in self.cur.fetchall()]
class LocalDB:
 # Local SQLite database so backend runs without Docker/Postgres.
 # When DATABASE_URL is set, PostgreSQL is used instead.
 def __init__(self):
  import sqlite3
  self.conn=sqlite3.connect('thetherapist.db',check_same_thread=False)
  self.conn.row_factory=sqlite3.Row
  self.conn.executescript("""
  create table if not exists users(id text primary key,name text,email text unique,password_hash text,role text,created_at text default current_timestamp);
  create table if not exists incidents(id text primary key,title text,description text,service text,severity text,status text,error_message text,root_cause text,resolution text,failed_attempts text,lessons_learned text,notes text,source text,created_at text default current_timestamp,updated_at text default current_timestamp);
  create table if not exists audit_logs(id text primary key,user_email text,role text,action text,created_at text default current_timestamp);
  """);self.conn.commit()
 def execute(self,sql,params=()):return _Cur(self.conn.execute(sql.replace('%s','?'),params))
 def commit(self):self.conn.commit()
 def __enter__(self):return self
 def __exit__(self,*a):self.conn.close()
def db():
 url=os.getenv('DATABASE_URL')
 if not url:return LocalDB()
 import psycopg;from psycopg.rows import dict_row;return psycopg.connect(url,row_factory=dict_row)
def hash_pw(pw,salt=None):
 salt=salt or secrets.token_hex(16)
 h=hashlib.pbkdf2_hmac('sha256',pw.encode(),bytes.fromhex(salt),200000).hex()
 return f'{salt}${h}'
def verify_pw(pw,stored):
 try:salt,_=stored.split('$',1);return hmac.compare_digest(hash_pw(pw,salt),stored)
 except Exception:return False
def b64(x):return base64.urlsafe_b64encode(x).decode().rstrip('=')
def make_token(user):
 head=b64(json.dumps({'alg':'HS256','typ':'JWT'}).encode())
 body=b64(json.dumps({'sub':user['id'],'email':user['email'],'role':user['role'],'exp':int(time.time())+8*3600}).encode())
 sig=b64(hmac.new(SECRET.encode(),f'{head}.{body}'.encode(),hashlib.sha256).digest())
 return f'{head}.{body}.{sig}'
def current_user(authorization:str|None=Header(default=None)):
 if not authorization or not authorization.startswith('Bearer '):raise HTTPException(401,'Login required')
 token=authorization[7:]
 try:
  head,body,sig=token.split('.')
  exp=b64(hmac.new(SECRET.encode(),f'{head}.{body}'.encode(),hashlib.sha256).digest())
  if not hmac.compare_digest(sig,exp):raise ValueError()
  payload=json.loads(base64.urlsafe_b64decode(body+'='*(-len(body)%4)))
  if payload['exp']<time.time():raise HTTPException(401,'Session expired')
  return payload
 except HTTPException:raise
 except Exception:raise HTTPException(401,'Invalid token')
def require(*roles):
 def dep(user=Depends(current_user)):
  if user['role'] not in roles:raise HTTPException(403,'Not authorized for this action')
  return user
 return dep
@app.get('/health')
def health():return {'ok':True,'database':'postgresql-configured' if os.getenv('DATABASE_URL') else 'sqlite-local-connected','postgresql':bool(os.getenv('DATABASE_URL')),'groq':bool(os.getenv('GROQ_API_KEY')),'hindsight_cloud':bool(os.getenv('HINDSIGHT_API_KEY')),'auth':'JWT + RBAC'}
@app.get('/metrics',response_class=PlainTextResponse)
def metrics():return '# HELP thetherapist_up Backend up\n# TYPE thetherapist_up gauge\nthetherapist_up 1\n'
@app.post('/auth/register')
def register(a:AuthIn):
 if len(a.password)<6:raise HTTPException(400,'Password minimum 6 characters')
 uid='usr-'+secrets.token_hex(6)
 with db() as c:
  exists=c.execute('select id from users where email=%s',(a.email.lower(),)).fetchone()
  if exists:raise HTTPException(409,'Email already registered')
  # Self-signup can never create Admin. Admin promotes roles.
  c.execute('insert into users(id,name,email,password_hash,role) values(%s,%s,%s,%s,%s)',(uid,a.name or a.email,a.email.lower(),hash_pw(a.password),'Engineer'));c.commit()
 return {'token':make_token({'id':uid,'email':a.email.lower(),'role':'Engineer'}),'role':'Engineer'}
@app.post('/auth/login')
def login(a:AuthIn):
 with db() as c:user=c.execute('select * from users where email=%s',(a.email.lower(),)).fetchone()
 if not user or not verify_pw(a.password,user['password_hash']):raise HTTPException(401,'Invalid email or password')
 return {'token':make_token(user),'user':{'id':user['id'],'name':user['name'],'email':user['email'],'role':user['role']}}
@app.get('/auth/me')
def me(user=Depends(current_user)):return user
@app.get('/incidents')
def lst(user=Depends(current_user)):
 with db() as c:return c.execute('select * from incidents order by created_at desc').fetchall()
@app.post('/incidents')
def create(i:Incident,user=Depends(require('Admin','Engineer'))):
 with db() as c:c.execute('insert into incidents(id,title,description,service,severity,status,error_message,root_cause,resolution,failed_attempts,lessons_learned,notes,source) values(%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)',tuple(i.model_dump().values()));c.commit()
 return i
@app.put('/incidents/{iid}')
def update(iid:str,i:Incident,user=Depends(require('Admin','Engineer'))):
 with db() as c:c.execute('update incidents set title=%s,description=%s,service=%s,severity=%s,status=%s,error_message=%s,root_cause=%s,resolution=%s,failed_attempts=%s,lessons_learned=%s,notes=%s,source=%s,updated_at=now() where id=%s',(i.title,i.description,i.service,i.severity,i.status,i.error_message,i.root_cause,i.resolution,i.failed_attempts,i.lessons_learned,i.notes,i.source,iid));c.commit()
 return i
@app.delete('/incidents/{iid}')
def delete(iid:str,user=Depends(require('Admin'))):
 with db() as c:c.execute('delete from incidents where id=%s',(iid,));c.commit()
 return {'deleted':iid}
@app.post('/ai/ask')
async def ask(payload:dict,user=Depends(current_user)):
 k=os.getenv('GROQ_API_KEY')
 if not k:raise HTTPException(501,'GROQ_API_KEY not configured')
 async with httpx.AsyncClient(timeout=60) as cl:
  r=await cl.post('https://api.groq.com/openai/v1/chat/completions',headers={'Authorization':f'Bearer {k}'},json={'model':'openai/gpt-oss-120b','messages':[{'role':'user','content':str(payload)}]})
 return r.json()


# ---- All-stack integrations: Hindsight memory, LangGraph agent, Band bus, Supabase ----
from integrations.memory import MEMORY, memory_status
from integrations.agent import run_agent, agent_status
from integrations.band_bus import publish, list_messages, band_status
from integrations.supabase_sync import supabase_status, sync_incidents
@app.get('/integrations/status')
def integrations_status():
    return {'database':'postgresql-configured' if os.getenv('DATABASE_URL') else 'sqlite-local-connected','postgresql':bool(os.getenv('DATABASE_URL')),'hindsight':memory_status(),'agent':agent_status(),'band':band_status(),
            'supabase':supabase_status(),'prometheus':'/metrics endpoint active',
            'grafana':'datasource provisioned in compose monitoring profile',
            'loki':'compose monitoring profile','docker':'compose ready, Docker Desktop required to run'}
@app.post('/memory/retain')
def memory_retain(payload:dict,user=Depends(require('Admin','Engineer'))):
    return MEMORY.retain(payload.get('incident',payload))
@app.post('/memory/recall')
def memory_recall(payload:dict,user=Depends(current_user)):
    return {'results':MEMORY.recall(str(payload.get('query','')))}
@app.get('/memory/reflect')
def memory_reflect(user=Depends(current_user)): return MEMORY.reflect()
@app.post('/agent/run')
def agent_run(payload:dict,user=Depends(require('Admin','Engineer','Viewer'))):
    return run_agent(str(payload.get('question','')), payload.get('incidents') or [])
@app.get('/band/messages')
def band_get(user=Depends(current_user)): return {'messages':list_messages()}
@app.post('/band/messages')
def band_post(payload:dict,user=Depends(require('Admin','Engineer'))):
    return publish(str(payload.get('sender','engineer')),str(payload.get('recipient','therapist-agent')),str(payload.get('content','')))
@app.post('/supabase/sync')
def supabase_sync(payload:dict,user=Depends(require('Admin'))):
    return sync_incidents(payload.get('incidents') or [])


@app.get('/integrations/test')
def integrations_test():
    import httpx as _httpx
    result={}
    # Groq online test
    gk=os.getenv('GROQ_API_KEY')
    if not gk: result['groq']={'status':'needs_key'}
    else:
        try:
            r=_httpx.get('https://api.groq.com/openai/v1/models',headers={'Authorization':'Bearer '+gk},timeout=15)
            result['groq']={'status':'online' if r.status_code<300 else 'failed','code':r.status_code}
        except Exception as e: result['groq']={'status':'failed','detail':type(e).__name__}
    from integrations.memory import test_hindsight
    from integrations.band_bus import test_band
    from integrations.supabase_sync import test_supabase
    result['hindsight']=test_hindsight()
    result['band']=test_band()
    result['supabase']=test_supabase()
    if not os.getenv('DATABASE_URL'):
        result['postgresql']={'status':'needs_key','database':'sqlite-local-connected'}
    else:
        try:
            init_db()
            with db() as c: c.execute('select 1').fetchone()
            result['postgresql']={'status':'online'}
        except Exception as e: result['postgresql']={'status':'failed','detail':type(e).__name__}
    result['fastapi']={'status':'online'}
    return result
