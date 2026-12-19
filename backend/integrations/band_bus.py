# Band-style agent communication bus.
# Local bus runs now. If BAND_WEBHOOK_URL is set, messages are also forwarded.
import os, time, httpx
MESSAGES=[]
def publish(sender, recipient, content):
    msg={'id':'msg-'+str(int(time.time()*1000)),'sender':sender,'recipient':recipient,'content':content,'at':time.time()}
    MESSAGES.append(msg)
    url=os.getenv('BAND_WEBHOOK_URL')
    if url:
        try: httpx.post(url,json=msg,timeout=5)
        except Exception: pass
    return msg
def list_messages(limit=50): return MESSAGES[-limit:]
def band_status():
    return {'local_bus':'active','cloud_key_present':bool(os.getenv('BAND_API_KEY')),
            'webhook_present':bool(os.getenv('BAND_WEBHOOK_URL')),
            'mode':'local-active, cloud key/webhook needed' if not os.getenv('BAND_API_KEY') else 'local-active, cloud key present'}


def test_band():
    key=os.getenv('BAND_API_KEY')
    if not key: return {'status':'needs_key'}
    try:
        r=httpx.get('https://app.band.ai/api/v1/agent/me',headers={'X-API-Key':key},timeout=15)
        return {'status':'online' if r.status_code<300 else 'failed','code':r.status_code}
    except Exception as e:
        return {'status':'failed','detail':type(e).__name__}
