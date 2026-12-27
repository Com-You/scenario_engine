# 役ごとのサブエージェントが書いた文章を、物語に足す
import re
from pathlib import Path
from people import L
HERE=Path(__file__).resolve().parent
ROLES=['sumie','riku','akari','kurobe','hina']
def parse(p):
    out={}
    for b in re.split(r'^## ',p.read_text(encoding='utf-8'),flags=re.M)[1:]:
        k,_,v=b.partition('\n'); out[k.strip()]=[x.strip().replace('? ','？　').replace('?','？') for x in re.split(r'^---$',v,flags=re.M)]
    return out
def merge(acts,talks):
    A={a['id']:a for a in acts}; T={t['id']:t for t in talks}; part={r:[[],[],[]] for r in ROLES}
    R1={r:parse(HERE/'takes'/f'{r}.txt') for r in ROLES}; R2={r:parse(HERE/'replies'/f'{r}.txt') for r in ROLES}
    used=set()
    for r in ROLES:
        for k,v in R1[r].items():
            if k.startswith('part/'):
                part[r][int(k[-1])]=[L(x) for x in v]
            elif k.endswith('/cold'): T[k[:-5]]['cold']['takes']=[L(x) for x in v]
            elif k in T: T[k]['takes']=[L(x) for x in v]
            else:
                a=A[k]; assert a['who']==r
                if a.get('with'):
                    out=[]
                    for i,x in enumerate(v):
                        y=R2[a['with']][f'{k}/{i+1}'][0]; used.add((a['with'],f'{k}/{i+1}'))
                        ls=x.split('\n')
                        # 灯里が部屋を出てくる行は、黒部の返事のあと
                        out.append('\n'.join(ls[:-1]+[y,ls[-1]]) if k=='a_kurobe' else x+'\n'+y)
                    v=out
                a['takes']=[L(x) for x in v]
    left={(r,k) for r in ROLES for k in R2[r]}-used; assert not left,left
    return part
