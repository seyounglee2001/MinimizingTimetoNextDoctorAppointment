# Usage (from the site folder): python tools/build_data.py path/to/model_exports
# Expects CSV files whose names contain: doctor_weekly_schedule_by_minute, added_capacity_plan, shift_reallocation_plan, scenario_summary, ...
import pandas as pd, json, glob, os, sys
import sys
U=(sys.argv[1] if len(sys.argv)>1 else 'exports').rstrip('/')+'/'
f=lambda k: glob.glob(U+'*'+k+'*.csv')[0]
d=pd.read_csv(f('doctor_weekly_schedule_by_minute'))
d['t']=pd.to_datetime(d.minute_pt.str[:19]); d['h']=d.t.dt.dayofweek*24+d.t.dt.hour
docs=sorted(d.doctor_id.unique())
DAYS=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday']
opt={};ps={};st={}
for doc,g in d.groupby('doctor_id'):
    a=g.groupby(['h','status']).size().unstack(fill_value=0).reindex(range(168),fill_value=0)
    for c in ['PATIENT_SERVICE','AVAILABLE']:
        if c not in a: a[c]=0
    opt[doc]=((a.PATIENT_SERVICE+a.AVAILABLE)/15).tolist()
    ps[doc]=(a.PATIENT_SERVICE/15).tolist()
    s=g.dropna(subset=['assigned_state']).groupby('h').assigned_state.agg(lambda x: x.value_counts().to_dict())
    st[doc]={int(k):v for k,v in s.items()}
hw=lambda day,t: DAYS.index(day)*24+int(t[:2])
add=pd.read_csv(f('added_capacity_plan')); mv=pd.read_csv(f('shift_reallocation_plan'))
base={k:list(v) for k,v in opt.items()}
for r in add.itertuples(): base[r.doctor_id][hw(r.day,r.time)]-=r.added_slots
for r in mv.itertuples():
    base[r.doctor_id][hw(r.from_day,r.from_time)]+=r.moved_slots
    base[r.doctor_id][hw(r.to_day,r.to_time)]-=r.moved_slots
neg=[(k,i,v) for k,l in base.items() for i,v in enumerate(l) if v<0]
print('neg',neg[:5])
for k in docs: print(k[:10], sum(base[k]), sum(opt[k]))
tot=lambda m:[sum(m[k][i] for k in docs) for i in range(168)]
print('base',tot(base)[5:12]); print('opt',tot(opt)[5:12])
lic=d.groupby('doctor_id').licensed_states.first().to_dict()
out={'docs':docs,'sched':{'optimized':opt,'baseline':base,'booked':ps,'states':st},'licensed':lic}
tables={}
for k in ['physician_utilization','license_marginal_value','demand_sensitivity','license_decisions','selected_licenses','added_capacity_plan','shift_reallocation_plan','roster_audit','capacity_sensitivity','state_results','scenario_summary']:
    t=pd.read_csv(f(k)); tables[k]=json.loads(t.to_json(orient='records'))
    os.makedirs('data',exist_ok=True); t.to_csv(f'data/{k}.csv',index=False)
out['t']=tables
open('data/data.js','w').write('window.DATA='+json.dumps(out,separators=(',',':'))+';\n'+open(os.path.join(os.path.dirname(__file__),'us_states.js')).read())
print(os.path.getsize('data/data.js'))
