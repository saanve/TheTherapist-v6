# Supabase PostgREST sync. Runs when SUPABASE_URL and a key are set.
import os, httpx
def _cfg():
    return os.getenv('SUPABASE_URL','').rstrip('/'), os.getenv('SUPABASE_SERVICE_KEY') or os.getenv('SUPABASE_ANON_KEY')
def supabase_status():
    url,key=_cfg()
    return {'configured':bool(url and key),'mode':'cloud-ready' if url and key else 'code wired, SUPABASE_URL and key needed'}
def sync_incidents(incidents):
    url,key=_cfg()
    if not url or not key: return {'synced':0,'mode':'not-configured'}
    r=httpx.post(url+'/rest/v1/incidents',json=incidents,timeout=20,headers={
        'apikey':key,'Authorization':'Bearer '+key,'Content-Type':'application/json',
        'Prefer':'resolution=merge-duplicates'})
    r.raise_for_status()
    return {'synced':len(incidents),'mode':'supabase-cloud'}


def test_supabase():
    url,key=_cfg()
    if not url or not key: return {'status':'needs_key'}
    try:
        r=httpx.get(url+'/rest/v1/',headers={'apikey':key,'Authorization':'Bearer '+key},timeout=15)
        return {'status':'online' if r.status_code<400 else 'failed','code':r.status_code}
    except Exception as e:
        return {'status':'failed','detail':type(e).__name__}
