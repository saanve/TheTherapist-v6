create table if not exists public.users(
 id text primary key,name text not null,email text unique not null,password_hash text not null,
 role text not null check(role in ('Admin','Engineer','Viewer')),
 created_at timestamptz not null default now());
create table if not exists public.incidents(
 id text primary key,title text not null,description text default '',service text not null,
 severity text check(severity in ('Critical','High','Medium','Low')),
 status text check(status in ('Open','Investigating','Resolved')),
 error_message text default '',root_cause text,resolution text,failed_attempts text,
 lessons_learned text,notes text,source text default 'User',
 created_at timestamptz default now(),updated_at timestamptz default now());
create table if not exists public.audit_logs(
 id text primary key,user_email text,role text,action text,created_at timestamptz default now());
alter table public.incidents enable row level security;
alter table public.users enable row level security;
alter table public.audit_logs enable row level security;
