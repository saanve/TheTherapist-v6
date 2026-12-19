# Hindsight-style long-term memory: retain / recall / reflect.
# Local engine runs now. Cloud Hindsight activates when keys are provided
# and its API endpoint is confirmed for the account.
import os, re
from collections import Counter
class LocalHindsightMemory:
    def __init__(self): self.store=[]
    def retain(self, incident: dict):
        iid=incident.get('id')
        self.store=[x for x in self.store if x.get('id')!=iid]
        self.store.append(incident)
        return {'retained': iid, 'total': len(self.store), 'mode': 'local-active'}
    def recall(self, query: str, limit: int=4):
        words=[w for w in re.split(r'\W+', query.lower()) if len(w)>3]
        scored=[]
        for i in self.store:
            text=str(i).lower(); score=sum(1 for w in words if w in text)
            if score: scored.append((score,i))
        scored.sort(key=lambda x:-x[0])
        return [i for _,i in scored[:limit]]
    def reflect(self):
        themes=Counter()
        keys={'connection pool':'connection pool','cache':'caching','memory':'memory','auth':'authentication','timeout':'timeout','database':'database'}
        for i in self.store:
            text=(str(i.get('root_cause') or '')+' '+str(i.get('title') or '')).lower()
            for k,v in keys.items():
                if k in text: themes[v]+=1
        return {'themes': dict(themes), 'total_memories': len(self.store)}
MEMORY=LocalHindsightMemory()
def memory_status():
    return {'local_engine':'active','cloud_key_present':bool(os.getenv('HINDSIGHT_API_KEY')),
            'mode':'local-active, cloud key present' if os.getenv('HINDSIGHT_API_KEY') else 'local-active, cloud key needed'}


def cloud_configured(): return bool(os.getenv('HINDSIGHT_API_KEY'))
def cloud_client():
    from hindsight_client import Hindsight
    return Hindsight(base_url=os.getenv('HINDSIGHT_API_URL','https://api.hindsight.ai'),
                     api_key=os.getenv('HINDSIGHT_API_KEY'))
def bank_id(): return os.getenv('HINDSIGHT_BANK_ID','thetherapist')
def cloud_retain(incident):
    return str(cloud_client().retain(bank_id=bank_id(),content=str(incident)))[:500]
def cloud_recall(query):
    return str(cloud_client().recall(bank_id=bank_id(),query=query))[:4000]
def cloud_reflect(query):
    return str(cloud_client().reflect(bank_id=bank_id(),query=query))[:4000]
def test_hindsight():
    if not cloud_configured(): return {'status':'needs_key'}
    try:
        cloud_recall('TheTherapist connection test')
        return {'status':'online'}
    except Exception as e:
        return {'status':'failed','detail':type(e).__name__}
