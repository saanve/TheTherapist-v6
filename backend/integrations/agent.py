# LangGraph agent workflow: recall -> reflect -> recommend.
# Uses real LangGraph when installed (Docker backend), same nodes locally otherwise.
# Groq GPT-OSS 120B is called when GROQ_API_KEY is set, local recommendation otherwise.
import os, httpx
from typing import TypedDict
from integrations.memory import MEMORY, cloud_configured, cloud_retain, cloud_recall
from integrations.band_bus import publish
class AgentState(TypedDict,total=False):
    question:str; recalled:list; themes:dict; answer:str; steps:list; groq:str
def recall_node(s):
    publish('therapist-agent','memory-agent','Recall similar incidents: '+s['question'])
    return {'recalled':MEMORY.recall(s['question']),'steps':['recall']}
def reflect_node(s):
    publish('memory-agent','therapist-agent','Reflecting on recurring root causes')
    return {'themes':MEMORY.reflect()['themes'],'steps':s.get('steps',[])+['reflect']}
def recommend_node(s):
    recalled=s.get('recalled',[])
    resolved=[i for i in recalled if i.get('status')=='Resolved' and i.get('resolution')]
    if resolved:
        local='Similar resolved incident '+str(resolved[0].get('id'))+': '+str(resolved[0].get('title'))+'. Past fix: '+str(resolved[0].get('resolution'))+'. Check this first, verify before applying. Advisory only.'
    elif recalled:
        local='Found '+str(len(recalled))+' similar incident(s), none with a confirmed fix yet. Compare symptoms, root cause and failed attempts before acting. Advisory only.'
    else:
        local='No similar historical incident in memory. I will not invent history. Check logs, recent deploys, dependency health and resource saturation. Advisory only.'
    key=os.getenv('GROQ_API_KEY')
    if key:
        try:
            r=httpx.post('https://api.groq.com/openai/v1/chat/completions',timeout=40,
                headers={'Authorization':'Bearer '+key},
                json={'model':'openai/gpt-oss-120b','messages':[
                    {'role':'system','content':'You are TheTherapist incident assistant. Advisory only, never execute fixes. Use only provided history.'},
                    {'role':'user','content':'Question: '+s['question']+'\nHistory: '+str(recalled)[:4000]}]})
            r.raise_for_status()
            return {'answer':r.json()['choices'][0]['message']['content'],'groq':'used','steps':s.get('steps',[])+['groq-recommend']}
        except Exception:
            return {'answer':local,'groq':'key present but call failed, local fallback used','steps':s.get('steps',[])+['local-recommend']}
    return {'answer':local,'groq':'not-configured, local fallback used','steps':s.get('steps',[])+['local-recommend']}
def run_agent(question, incidents=None):
    for i in (incidents or []): MEMORY.retain(i)
    cloud_context=''
    if cloud_configured():
        try:
            for i in (incidents or [])[:20]: cloud_retain(i)
            cloud_context=cloud_recall(question)
        except Exception:
            cloud_context=''
    state={'question':question}
    try:
        from langgraph.graph import StateGraph, END
        g=StateGraph(AgentState)
        g.add_node('recall',recall_node); g.add_node('reflect',reflect_node); g.add_node('recommend',recommend_node)
        g.set_entry_point('recall'); g.add_edge('recall','reflect'); g.add_edge('reflect','recommend'); g.add_edge('recommend',END)
        out=g.compile().invoke(state); engine='langgraph'
    except Exception:
        out=dict(state)
        for node in (recall_node,reflect_node,recommend_node): out.update(node(out))
        engine='local-workflow, langgraph installs in Docker backend'
    publish('therapist-agent','engineer',out.get('answer',''))
    return {'answer':out.get('answer'),'steps':out.get('steps',[]),'themes':out.get('themes',{}),
            'recalled_ids':[i.get('id') for i in out.get('recalled',[])],'engine':engine,'groq':out.get('groq'),'hindsight_cloud':'online' if cloud_context else ('configured' if cloud_configured() else 'needs_key')}
def agent_status():
    try:
        import langgraph; lg='installed'
    except Exception: lg='installs in Docker backend, local workflow fallback active'
    return {'langgraph':lg,'groq_key_present':bool(os.getenv('GROQ_API_KEY')),
            'groq_mode':'cloud-ready' if os.getenv('GROQ_API_KEY') else 'local fallback active, GROQ_API_KEY needed'}
