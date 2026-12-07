/* Prosper Medical dashboard — plain JS, no build step. Data comes from data/data.js (window.DATA). */
(function () {
'use strict';
const D = window.DATA, T = D.t;
const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const DAY3 = DAYS.map(d => d.slice(0,3));
const C = { s1:'#38667B', s2:'#e07a3f', s3:'#3CA5B8', good:'#0aac23', crit:'#dc3c3d', ink2:'#5f6470', grid:'#e7e7e7', axis:'#c2c2c2' };
const BLUE = ['#eef7f9','#d6eef2','#bfe4eb','#a6d9e3','#8ccfdc','#6fc2d2','#52b5c6','#3CA5B8','#3592a5','#317f93','#2e6f84','#2a5f72','#244f5f','#1d404d'];
const RED = ['#fde4e4','#f8b8b8','#ef8585','#e05656','#c03434'];

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const el = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); Object.entries(attrs).forEach(([k,v]) => e.setAttribute(k,v)); e.innerHTML = html; return e; };
const docs = D.docs;
const docLabel = id => `P${docs.indexOf(id)+1} · ${id.slice(4,10)}`;
const pct = v => v == null || isNaN(v) ? '–' : (v*100).toFixed(1) + '%';
const money = v => v == null || isNaN(v) ? '–' : '$' + Math.round(v).toLocaleString();
const num = v => v == null || isNaN(v) ? '–' : (+v).toLocaleString(undefined,{maximumFractionDigits:1});
const hourLabel = h => `${DAY3[Math.floor(h/24)]} ${String(h%24).padStart(2,'0')}:00`;
const rampColor = (ramp, t) => ramp[Math.max(0, Math.min(ramp.length-1, Math.round(t*(ramp.length-1))))];
const textOn = hex => { if (!/^#[0-9a-f]{6}$/i.test(hex)) return '#191919'; const n = parseInt(hex.slice(1),16); const l = (0.299*(n>>16) + 0.587*((n>>8)&255) + 0.114*(n&255)); return l > 150 ? '#191919' : '#ffffff'; };
const tip = $('#tip');
function showTip(e, html){ tip.innerHTML = html; tip.style.display = 'block'; const x = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 10); const y = e.clientY + 16 + tip.offsetHeight > innerHeight ? e.clientY - tip.offsetHeight - 10 : e.clientY + 16; tip.style.left = x + 'px'; tip.style.top = y + 'px'; }
function hideTip(){ tip.style.display = 'none'; }
function fillSelect(sel, opts, value){ sel.innerHTML = opts.map(([v,l]) => `<option value="${v}">${l}</option>`).join(''); if (value != null) sel.value = value; }

/* Sortable table. cols: [{key,label,fmt,num,get}] */
function table(target, rows, cols, opts = {}) {
  const t = typeof target === 'string' ? $(target) : target;
  let sortKey = opts.sort || null, asc = opts.asc ?? false;
  function render(){
    let r = rows.slice();
    if (sortKey) { const c = cols.find(c => c.key === sortKey); const g = c.get || (x => x[c.key]);
      r.sort((a,b) => { const A = g(a), B = g(b); if (A == null) return 1; if (B == null) return -1; return (A > B ? 1 : A < B ? -1 : 0) * (asc ? 1 : -1); }); }
    t.innerHTML = '<thead><tr>' + cols.map(c => `<th data-k="${c.key}" class="${c.num?'num':''} ${c.key===sortKey?'sorted'+(asc?' asc':''):''}">${c.label}</th>`).join('') + '</tr></thead><tbody>' +
      (r.length ? r.map(x => `<tr class="${opts.rowClass ? opts.rowClass(x) : ''}">` + cols.map(c => { const v = c.get ? c.get(x) : x[c.key]; return `<td class="${c.num?'num':''}">${c.fmt ? c.fmt(v,x) : (v ?? '–')}</td>`; }).join('') + '</tr>').join('')
        : `<tr><td colspan="${cols.length}" class="muted">No rows match the filters.</td></tr>`) + '</tbody>';
    t.querySelectorAll('th').forEach(th => th.onclick = () => { const k = th.dataset.k; if (sortKey === k) asc = !asc; else { sortKey = k; asc = false; } render(); });
  }
  render();
}

Chart.defaults.font.family = 'Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
Chart.defaults.color = C.ink2;
Chart.defaults.plugins.tooltip.backgroundColor = '#191919';
Chart.defaults.plugins.legend.labels.boxWidth = 12;
const charts = {};
function chart(id, cfg){ if (charts[id]) charts[id].destroy(); charts[id] = new Chart(document.getElementById(id), cfg); return charts[id]; }
const scaleY = (fmt, extra = {}) => ({ beginAtZero:true, grid:{color:C.grid}, border:{color:C.axis}, ticks:{callback: v => fmt(v)}, ...extra });
const metricFmt = k => /coverage|utilization/.test(k) ? pct : /revenue|penalty|cost/.test(k) ? money : num;
const metricName = { demand_coverage:'Demand coverage', served_demand:'Served appointments', unmet_demand:'Unmet appointments', adjusted_revenue:'Adjusted revenue', wait_penalty:'Wait penalty', minimum_physician_utilization:'Min physician utilization', average_physician_utilization:'Avg physician utilization', new_licenses:'New licenses', added_slots:'Added slots' };

/* ---------- tabs ---------- */
const rendered = {};
function showTab(){
  const id = (location.hash || '#licensing').slice(1).split('?')[0];
  const tab = document.getElementById(id) ? id : 'licensing';
  document.querySelectorAll('.tab').forEach(s => s.classList.toggle('active', s.id === tab));
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('active', a.dataset.tab === tab));
  if (!rendered[tab]) { rendered[tab] = true; ({licensing, scheduling, sensitivity})[tab](); }
  window.scrollTo(0,0); setTimeout(() => window.scrollTo(0,0), 0);
}
addEventListener('hashchange', showTab);

/* ================= LICENSING ================= */
function licensing(){
  const dec = T.license_decisions, states = [...new Set(dec.map(d => d.state))].sort();
  const SR = Object.fromEntries(T.state_results.map(s => [s.state, s]));
  const has = {}; dec.forEach(d => { (has[d.state] ||= []).push(d); });
  const nLic = st => has[st].filter(d => d.decision !== 'DO_NOT_BUY').length;
  const mv = Object.fromEntries(T.license_marginal_value.map(m => [m.doctor_id+m.state, m]));

  // ---- at-a-glance summary (all text derived from the data so it stays true after a new model run) ----
  const SC = Object.fromEntries(T.scenario_summary.map(s => [s.scenario, s]));
  const base = SC['Baseline'], full = SC['Integrated'], lic = SC['Licensing Only'], shift = SC['Shift Only'], addc = SC['Added Capacity Only'];
  const recRows = T.selected_licenses.map(s => { const m = mv[s.doctor_id+s.state] || {}, loss = m.adjusted_revenue_loss_without_license || 0;
    return {...s, inc:m.incremental_appointments ?? null, loss, be: loss > 0 ? Math.ceil(s.license_cost/loss) : null, verdict: loss > 0 ? 'buy' : 'review'}; });
  const licCost = recRows.reduce((a,r) => a + r.license_cost, 0), licGain = recRows.reduce((a,r) => a + (r.loss || 0), 0);
  const below90 = T.state_results.filter(s => s.forecast_demand > 0 && s.demand_coverage < .9).length;
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  $('#licKpis').innerHTML = [
    ['Forecast demand served', `${pct(base.demand_coverage)} → ${pct(full.demand_coverage)}`, `today's schedule → full plan (${full.served_demand} of ${full.forecast_demand} visits)`],
    ['Licenses recommended', `${recRows.length}`, recRows.length ? `${recRows.map(r => r.state).join(', ')} · ${money(licCost)} one-time` : 'none this week'],
    ['Revenue lost without them', `${money(licGain)}/wk`, 'from re-running the model with each license removed'],
    ['States under 90% served', `${below90}`, 'after the full plan'],
  ].map(([l,v,s]) => `<div class="kpi"><div class="lab">${l}</div><div class="val">${v}</div><div class="sub">${s}</div></div>`).join('');
  const optional = recRows.filter(r => r.verdict === 'review');
  const desc = recRows.map(r => `${r.state} for ${docLabel(r.doctor_id)} (${money(r.license_cost)}, about ${plural(r.assigned_appointments, 'visit')} a week)`).join('; ');
  const extra = (s) => s.served_demand - base.served_demand;
  let vh;
  if (!recRows.length) vh = `<h3>No new licenses recommended this week.</h3><p>The current license coverage is enough to serve the forecast. Schedule changes drive the improvement.</p>`;
  else if (optional.length === recRows.length) vh = `<h3>Treat new licenses as optional this week.</h3><p>The model picked ${plural(recRows.length,'license')}: ${desc}. When the model was re-run without ${recRows.length > 1 ? 'them' : 'it'}, no visits or revenue were lost, so review before buying. Schedule changes do the heavy lifting: moving existing slots alone serves <b>${extra(shift)} more visits</b> than today, while buying licenses alone adds ${extra(lic)}.</p>`;
  else vh = `<h3>Buy ${recRows.filter(r => r.verdict === 'buy').map(r => r.state).join(', ')}.</h3><p>${desc}. ${recRows.filter(r => r.verdict === 'buy').map(r => `${r.state} protects ${money(r.loss)}/wk and pays back in about ${r.be} weeks`).join('; ')}.${optional.length ? ` ${optional.map(r => r.state).join(', ')} showed no loss when removed, so review before buying.` : ''}</p>`;
  $('#licVerdict').innerHTML = `<div class="v-icon">${optional.length === recRows.length ? '!' : '✓'}</div><div>${vh}<a class="go" href="#scheduling">Review the schedule changes →</a></div>`;

  // lever chart: extra visits served vs today's schedule
  const levers = [['Buy licenses only', lic], ['Add paid slots only', addc], ['Move existing slots only', shift], ['Full plan (all three)', full]];
  const valueLabels = { id:'valueLabels', afterDatasetsDraw(ch){ const {ctx} = ch; ctx.save(); ctx.font = '600 12px Inter,system-ui,sans-serif'; ctx.fillStyle = '#2d3238'; ctx.textBaseline = 'middle';
    ch.getDatasetMeta(0).data.forEach((b,i) => { const s = levers[i][1]; ctx.fillText(`+${extra(s)} visits · ${pct(s.demand_coverage)} served`, b.x + 8, b.y); }); ctx.restore(); } };
  chart('leverChart', { type:'bar', plugins:[valueLabels], data:{ labels:levers.map(l => l[0]), datasets:[{ data:levers.map(l => extra(l[1])),
      backgroundColor:levers.map(l => l[1] === full ? C.s1 : l[1] === lic ? '#c9a27e' : '#8ccfdc'), borderRadius:4, borderSkipped:'start', barThickness:26 }]},
    options:{ indexAxis:'y', maintainAspectRatio:false, layout:{padding:{right:190}}, plugins:{ legend:{display:false}, tooltip:{callbacks:{label:c => { const s = levers[c.dataIndex][1]; return [`${extra(s)} more visits than today`, `${pct(s.demand_coverage)} of demand served`, `Adjusted revenue ${money(s.adjusted_revenue)}/wk`]; }}} },
      scales:{ x:{beginAtZero:true, grid:{color:C.grid}, title:{display:true, text:`Extra visits served per week vs today's schedule (${base.served_demand} visits)`}}, y:{grid:{display:false}, ticks:{color:'#2d3238', font:{size:12.5}}} } } });

  // recommended purchases table (click a row to focus its state)
  table('#recTable', recRows, [
    {key:'verdict', label:'Verdict', fmt:v => v === 'buy' ? '<span class="pill good">✓ Buy</span>' : '<span class="pill warn">Review before buying</span>'},
    {key:'state', label:'State', fmt:v => `<b>${v}</b>`},
    {key:'doctor_id', label:'Physician', fmt:docLabel},
    {key:'license_cost', label:'One-time cost', num:1, fmt:money},
    {key:'assigned_appointments', label:'Visits it handles / wk', num:1},
    {key:'inc', label:'Extra visits vs. no license', num:1, fmt:v => v == null ? '–' : (v>0?'+':'')+v},
    {key:'loss', label:'Revenue lost without it / wk', num:1, fmt:money},
    {key:'be', label:'Pays back in', num:1, fmt:v => v ? `${v} weeks` : 'no measured payback'},
    {key:'go', label:'', fmt:() => '<span class="go">View on map →</span>'},
  ], { rowClass:() => 'clickable' });
  $('#recTable').addEventListener('click', e => { const tr = e.target.closest('tbody tr'); if (!tr) return; const st = tr.querySelector('td b')?.textContent; if (!st) return;
    selState = st; drawMap(); statePanel(st); $('#usMap').scrollIntoView({behavior:'smooth', block:'center'}); });

  // ---- US map ----
  const US = window.US_STATES || {};
  if (!Object.keys(US).length) $('#usMap').innerHTML = '<p class="muted">Map data did not load. Make sure data/data.js from the latest zip is uploaded.</p>';
  const recCount = st => has[st].filter(d => d.decision === 'BUY').length;
  const maxRec = Math.max(1, ...states.map(recCount));
  // Share of demand met, 6 bins; lower bound inclusive. Red = less met, blue = more met.
  const CUTS = [.5,.75,.85,.9,.95];
  const BIN_LABELS = ['Under 50%','50–74.9%','75–84.9%','85–89.9%','90–94.9%','95–100%'];
  const DIV = ['#67000d','#a50f15','#d32f2f','#ef6b5b','#f7a99c','#fde0d9']; // single red hue: dark = least met, light = most met
  const NODEMAND = 'url(#nodemand)';
  const binOf = v => { let i = 0; while (i < CUTS.length && v >= CUTS[i]) i++; return i; };
  function stateFill(st){
    const s = SR[st];
    if (!s || !s.forecast_demand) return NODEMAND;
    return DIV[binOf(s.demand_coverage)];
  }
  const SMALL = ['VT','NH','MA','RI','CT','NJ','DE','MD','DC'];
  function drawMap(){
    let svg = `<svg viewBox="0 0 1000 615" xmlns="http://www.w3.org/2000/svg" font-size="10.5" font-weight="600"><defs><pattern id="nodemand" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#ffffff"/><line x1="0" y1="0" x2="0" y2="6" stroke="#b9b2a7" stroke-width="2"/></pattern></defs>`;
    states.forEach(st => { const g = US[st]; if (!g) return;
      svg += `<path class="st${st===selState?' sel':''}${recCount(st)?' rec':''}" data-s="${st}" d="${g.d}" fill="${stateFill(st)}"/>`; });
    states.forEach(st => { const g = US[st]; if (!g || SMALL.includes(st)) return; const f = stateFill(st), mark = recCount(st) ? '✓ ' : '';
      svg += `<text class="lbl" x="${g.c[0]}" y="${g.c[1]+4}" text-anchor="middle" fill="${textOn(f)}">${mark}${st}</text>`; });
    SMALL.forEach((st,i) => { const g = US[st], y = 118 + i*23, f = stateFill(st);
      svg += `<line x1="${g.c[0]}" y1="${g.c[1]}" x2="928" y2="${y}" stroke="#9aa0aa" stroke-width=".8"/>
        <rect class="st${st===selState?' sel':''}" data-s="${st}" x="930" y="${y-8}" width="22" height="16" rx="3" fill="${f}"/>
        <text x="957" y="${y+4}" fill="#191919">${recCount(st)?'✓ ':''}${st}</text>`; });
    $('#usMap').innerHTML = svg + '</svg>';
    $('#usMap').querySelectorAll('.st').forEach(p => {
      const st = p.dataset.s;
      p.onmousemove = e => { const s = SR[st], n = recCount(st); showTip(e, `<b>${st}</b>${n ? ` · <b style="color:#7be08a">${n} recommended buy${n>1?'s':''}</b>` : ''}<br>Demand ${s.forecast_demand}/wk · served ${s.served_demand} · unmet ${s.unmet_demand}<br>Demand met ${pct(s.demand_coverage)}<br>${nLic(st)} of ${docs.length} physicians licensed`); };
      p.onmouseleave = hideTip; p.onclick = () => { selState = st; drawMap(); statePanel(st); };
    });
    // legend: one swatch per bin, with how many states fall in it
    const counts = DIV.map(() => 0); let none = 0;
    states.forEach(st => { const s = SR[st]; if (!s || !s.forecast_demand) none++; else counts[binOf(s.demand_coverage)]++; });
    const ticks = ['0%','50%','75%','85%','90%','95%','100%'];
    $('#mapLegend').innerHTML = `<div class="lg-title">Share of state demand met <span class="muted">(served ÷ demand) · darker red = less demand met, lighter = more met</span></div>
      <div class="gauge-wrap">
        <div class="gauge">${DIV.map((c,i) => `<div class="gseg" style="background:${c}" title="${BIN_LABELS[i]}: ${counts[i]} states"></div>`).join('')}</div>
        <div class="gticks">${ticks.map((t,i) => `<span style="left:${i/6*100}%">${t}</span>`).join('')}</div>
        <div class="gcounts">${counts.map(n => `<span>${n} state${n===1?'':'s'}</span>`).join('')}</div>
      </div>
      <div class="lg-foot"><span class="lgs hatch"></span> No demand this week (${none} state${none===1?'':'s'}) &nbsp;·&nbsp; <b>✓</b> + dark outline = recommended license buy</div>`;
  }
  function statePanel(st){
    const s = SR[st], rows = has[st];
    const buys = rows.filter(r => r.decision === 'BUY');
    const lic = rows.filter(r => r.decision === 'EXISTING').map(r => docLabel(r.doctor_id));
    const cand = rows.filter(r => r.decision === 'DO_NOT_BUY').sort((a,b) => a.cost - b.cost);
    let h = `<h3>${st} ${buys.length ? '<span class="pill good">✓ recommended buy</span>' : ''}</h3>
      <div class="statrow"><div><b>${s.forecast_demand}</b><span>demand / wk</span></div><div><b>${s.served_demand}</b><span>served</span></div><div><b>${s.unmet_demand}</b><span>unmet</span></div><div><b>${pct(s.demand_coverage)}</b><span>met</span></div></div>`;
    h += `<p class="ph">Licensed physicians (${lic.length + buys.length}/${docs.length})</p><div class="muted">${[...lic, ...buys.map(b => docLabel(b.doctor_id) + ' (new)')].join(', ') || 'none'}</div>
      <p class="ph">Could still license</p>${cand.length ? `<ul>${cand.map(c => `<li>${docLabel(c.doctor_id)} · ${money(c.cost)}</li>`).join('')}</ul>` : '<div class="muted">Every physician is already licensed here.</div>'}`;
    $('#statePanel').innerHTML = h;
  }
  let selState = T.selected_licenses[0]?.state || null;
  drawMap(); if (selState) statePanel(selState);

  // matrix
  const docOpts = [['all','All physicians'], ...docs.map(d => [d, docLabel(d)])];
  fillSelect($('#matDoc'), docOpts, 'all'); fillSelect($('#candDoc'), docOpts, 'all');
  fillSelect($('#candState'), [['all','All states'], ...states.map(s => [s,s])], 'all');
  const lookup = {}; dec.forEach(d => lookup[d.doctor_id+d.state] = d);
  function drawMatrix(){
    const dsel = $('#matDoc').value, mode = $('#matStates').value, maxC = +$('#matCost').value;
    $('#matCostVal').textContent = money(maxC);
    const rowsDocs = dsel === 'all' ? docs : [dsel];
    const cols = states.filter(st => mode === 'all' || (mode === 'unmet' ? SR[st].unmet_demand > 0 : rowsDocs.some(d => lookup[d+st].decision !== 'EXISTING')));
    let h = '<table><thead><tr><th></th>' + cols.map(s => `<th>${s}</th>`).join('') + '</tr></thead><tbody>';
    rowsDocs.forEach(d => {
      h += `<tr><th class="rowh">${docLabel(d)}</th>` + cols.map(st => {
        const x = lookup[d+st]; const cls = x.decision === 'EXISTING' ? 'exist' : x.decision === 'BUY' ? 'buy' : (x.cost <= maxC ? 'cand' : 'faded');
        return `<td class="c ${cls}" data-d="${d}" data-s="${st}">${x.decision === 'BUY' ? '✓' : ''}</td>`; }).join('') + '</tr>';
    });
    $('#matrix').innerHTML = h + '</tbody></table>';
    $('#matrix').querySelectorAll('td.c').forEach(td => {
      td.onmousemove = e => { const x = lookup[td.dataset.d+td.dataset.s], s = SR[td.dataset.s];
        const lab = x.decision === 'EXISTING' ? 'Already licensed' : x.decision === 'BUY' ? `<b style="color:#7be08a">Recommended buy</b> · ${money(x.cost)}` : `Not purchased · ${money(x.cost)}`;
        showTip(e, `<b>${docLabel(x.doctor_id)} · ${x.state}</b><br>${lab}<br>State unmet: ${s.unmet_demand} of ${s.forecast_demand} (coverage ${pct(s.demand_coverage)})`); };
      td.onmouseleave = hideTip;
    });
  }
  ['#matDoc','#matStates'].forEach(s => $(s).onchange = drawMatrix); $('#matCost').oninput = drawMatrix; drawMatrix();

  // candidate table
  function drawCand(){
    const dsel = $('#candDoc').value, ssel = $('#candState').value, onlyUnmet = $('#candUnmet').checked;
    const rows = dec.filter(d => d.decision === 'DO_NOT_BUY' && (dsel === 'all' || d.doctor_id === dsel) && (ssel === 'all' || d.state === ssel) && (!onlyUnmet || SR[d.state].unmet_demand > 0))
      .map(d => ({...d, unmet:SR[d.state].unmet_demand, demand:SR[d.state].forecast_demand, cov:SR[d.state].demand_coverage, nlic:nLic(d.state), ratio: d.cost ? SR[d.state].unmet_demand / d.cost * 1000 : null}));
    table('#candTable', rows, [
      {key:'state', label:'State'}, {key:'doctor_id', label:'Physician', fmt:docLabel},
      {key:'cost', label:'License cost', num:1, fmt:money},
      {key:'demand', label:'State visits / wk', num:1}, {key:'unmet', label:'Unserved visits', num:1},
      {key:'cov', label:'Share served', num:1, fmt:pct}, {key:'nlic', label:'Physicians licensed there', num:1, fmt:v => `${v}/${docs.length}`},
      {key:'ratio', label:'Unserved visits per $1k', num:1, fmt:v => v == null ? '–' : v.toFixed(2)},
    ], { sort:'ratio' });
  }
  ['#candDoc','#candState','#candUnmet'].forEach(s => $(s).onchange = drawCand); drawCand();
}

/* ================= SCHEDULING ================= */
function scheduling(){
  const S = D.sched;
  fillSelect($('#schDoc'), [['all','All physicians'], ...docs.map(d => [d, docLabel(d)])], 'all');
  fillSelect($('#schDay'), [['all','Whole week'], ...DAYS.map((d,i) => [i, d])], 'all');
  const sum = (m, ds, h) => ds.reduce((a,d) => a + S[m][d][h], 0);
  const util = Object.fromEntries(T.physician_utilization.map(u => [u.doctor_id, u]));

  // ================= schedule change planner =================
  const hw = (day, t) => DAYS.indexOf(day)*24 + parseInt(t);
  const CH = [
    ...T.shift_reallocation_plan.map((m,i) => ({id:`m${i}`, type:'move', doc:m.doctor_id, fromH:hw(m.from_day,m.from_time), toH:hw(m.to_day,m.to_time), slots:m.moved_slots, cost:0})),
    ...T.added_capacity_plan.map((r,i) => ({id:`a${i}`, type:'add', doc:r.doctor_id, fromH:null, toH:hw(r.day,r.time), slots:r.added_slots, cost:r.weekly_cost})),
  ];
  const PLAN_KEY = 'prosper-plan:' + docs.length + ':' + CH.map(c => c.doc.slice(4,8) + c.fromH + '>' + c.toH + 'x' + c.slots).join('|').length + ':' + CH.length;
  let DEC = {};
  try { DEC = JSON.parse(localStorage.getItem(PLAN_KEY) || '{}') || {}; } catch (e) { DEC = {}; }
  const saveDec = () => { try { localStorage.setItem(PLAN_KEY, JSON.stringify(DEC)); } catch (e) {} };
  const status = c => DEC[c.id] || 'pending';
  const slotLabel = n => `${n} slot${n===1?'':'s'} (${n*15} min)`;
  const hourText = h => `${DAYS[Math.floor(h/24)]} ${String(h%24).padStart(2,'0')}:00`;
  const patientsIn = (d, h) => { const s = S.states[d][h]; if (!s) return ''; return Object.entries(s).sort((a,b) => b[1]-a[1]).map(([k,v]) => `${k} ${Math.round(v/15)}`).join(', '); };
  function computeApproved(){
    const A = {}; docs.forEach(d => A[d] = S.baseline[d].slice());
    CH.forEach(c => { if (status(c) !== 'approved') return; A[c.doc][c.toH] += c.slots; if (c.type === 'move') A[c.doc][c.fromH] -= c.slots; });
    S.approved = A;
  }
  function planRows(){
    const ds = docsSel(), day = $('#schDay').value, st = $('#planStatus').value, ty = $('#planType').value;
    return CH.filter(c => ds.includes(c.doc) && (ty === 'all' || c.type === ty) && (st === 'all' || status(c) === st)
      && (day === 'all' || Math.floor(c.toH/24) == day || (c.fromH != null && Math.floor(c.fromH/24) == day)));
  }
  function drawPlanSummary(){
    const tally = (type, s) => CH.filter(c => c.type === type && status(c) === s).reduce((a,c) => a + c.slots, 0);
    const tot = type => CH.filter(c => c.type === type).reduce((a,c) => a + c.slots, 0);
    const decided = CH.filter(c => status(c) !== 'pending').length;
    const addCostAppr = CH.filter(c => c.type === 'add' && status(c) === 'approved').reduce((a,c) => a + c.cost, 0);
    const addCostAll = CH.filter(c => c.type === 'add').reduce((a,c) => a + c.cost, 0);
    const full = T.scenario_summary.find(s => s.scenario === 'Integrated'), base = T.scenario_summary.find(s => s.scenario === 'Baseline');
    const allApproved = decided === CH.length && CH.every(c => status(c) === 'approved');
    $('#planSummary').innerHTML = `
      <div class="ps"><div class="lab">Decisions made</div><div class="val">${decided} <span class="of">of ${CH.length}</span></div>
        <div class="pbar"><span style="width:${CH.length ? decided/CH.length*100 : 0}%"></span></div></div>
      <div class="ps"><div class="lab">Slot moves approved</div><div class="val">${tally('move','approved')} <span class="of">of ${tot('move')} slots</span></div>
        <div class="sub">${tally('move','declined')} declined · no extra pay</div></div>
      <div class="ps"><div class="lab">Added slots approved</div><div class="val">${tally('add','approved')} <span class="of">of ${tot('add')} slots</span></div>
        <div class="sub">${money(addCostAppr)}/wk bonus pay of ${money(addCostAll)}/wk</div></div>
      <div class="ps wide"><div class="lab">What the full plan delivers</div><div class="val">${pct(full.demand_coverage)} <span class="of">served vs ${pct(base.demand_coverage)} today</span></div>
        <div class="sub">${allApproved ? '✓ You have approved every change.' : `Based on approving all changes; the model hasn't been re-run for partial plans. Use "Only my approved changes" on the schedule below to see your version.`}</div></div>`;
  }
  function drawPlanner(){
    computeApproved(); drawPlanSummary();
    const rows = planRows(), byDoc = {};
    rows.forEach(c => (byDoc[c.doc] ||= []).push(c));
    const order = docs.filter(d => byDoc[d]);
    if (!order.length) { $('#planTable').innerHTML = '<tbody><tr><td class="muted">No changes match these filters.</td></tr></tbody>'; return; }
    let h = '<thead><tr><th>Change</th><th>From</th><th>To</th><th class="num">Slots</th><th>Patients booked with this physician in the new hour</th><th class="num">Bonus pay / wk</th><th>Decision</th></tr></thead>';
    order.forEach(d => {
      const list = byDoc[d].sort((x,y) => x.toH - y.toH || (x.fromH ?? -1) - (y.fromH ?? -1));
      const ap = list.filter(c => status(c) === 'approved').length;
      h += `<tbody class="pgroup"><tr class="pg-head"><td colspan="7"><div class="pg-flex"><span><b>${docLabel(d)}</b> <span class="muted">· ${list.length} change${list.length===1?'':'s'} shown · ${ap} approved</span></span>
        <span class="pg-actions"><button class="btn sm" data-gapprove="${d}">Approve all for ${docLabel(d).split(' ')[0]}</button><button class="btn sm ghost" data-gview="${d}">Show on schedule</button><button class="btn sm ghost" data-gcopy="${d}">Copy message</button></span></div></td></tr>`;
      list.forEach(c => {
        const s = status(c);
        h += `<tr class="pr ${s}" data-id="${c.id}">
          <td>${c.type === 'move' ? '<span class="tag move">Move</span>' : '<span class="tag add">Add</span>'}</td>
          <td>${c.fromH == null ? '<span class="muted">new slots</span>' : hourText(c.fromH)}</td>
          <td><b>${hourText(c.toH)}</b></td>
          <td class="num">${slotLabel(c.slots)}</td>
          <td class="muted">${patientsIn(c.doc, c.toH) || '–'}</td>
          <td class="num">${c.cost ? money(c.cost) : '–'}</td>
          <td><div class="seg"><button class="ok ${s==='approved'?'on':''}" data-set="approved" data-id="${c.id}">✓ Approve</button><button class="no ${s==='declined'?'on':''}" data-set="declined" data-id="${c.id}">✕ Decline</button></div></td></tr>`;
      });
      h += '</tbody>';
    });
    $('#planTable').innerHTML = h;
  }
  function decide(ids, s){ ids.forEach(id => { if (s === 'pending') delete DEC[id]; else DEC[id] = s; }); saveDec(); drawPlanner(); drawCap(); drawHeat(); }
  $('#planTable').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.set) { const id = b.dataset.id; decide([id], DEC[id] === b.dataset.set ? 'pending' : b.dataset.set); }
    else if (b.dataset.gapprove) decide(planRows().filter(c => c.doc === b.dataset.gapprove).map(c => c.id), 'approved');
    else if (b.dataset.gview) { $('#schDoc').value = b.dataset.gview; drawAll(); $('#heatPrev').scrollIntoView({behavior:'smooth', block:'center'}); }
    else if (b.dataset.gcopy) copyMessage(b.dataset.gcopy, b);
  });
  $('#planApproveAll').onclick = () => decide(planRows().map(c => c.id), 'approved');
  $('#planDeclineAll').onclick = () => decide(planRows().map(c => c.id), 'declined');
  $('#planReset').onclick = () => decide(planRows().map(c => c.id), 'pending');
  ['#planStatus','#planType'].forEach(s => $(s).onchange = drawPlanner);
  function messageFor(d){
    const list = CH.filter(c => c.doc === d && status(c) === 'approved').sort((x,y) => x.toH - y.toH);
    const lines = list.map(c => c.type === 'move' ? `• Move ${slotLabel(c.slots)} from ${hourText(c.fromH)} to ${hourText(c.toH)}`
                                                 : `• Add ${slotLabel(c.slots)} on ${hourText(c.toH)} (bonus pay ${money(c.cost)})`);
    const pend = CH.filter(c => c.doc === d && status(c) === 'pending').length;
    return `Hi,\n\nTo better match when patients are booking, we'd like to propose the following schedule changes for next week. All times are Pacific; each slot is 15 minutes.\n\n${lines.length ? lines.join('\n') : '(No changes approved yet.)'}\n\nCould you confirm whether these hours work for you?\n\nThank you,\nProsper Medical Operations${pend ? `\n\n[Internal note: ${pend} change${pend===1?'':'s'} for this physician still undecided. Physician ID ${d}]` : `\n\n[Internal: physician ID ${d}]`}`;
  }
  function copyMessage(d, btn){
    const text = messageFor(d);
    const done = () => { const t = btn.textContent; btn.textContent = 'Copied ✓'; setTimeout(() => btn.textContent = t, 1500); };
    const fallback = () => { const box = $('#copyBox'); box.querySelector('textarea').value = text; box.querySelector('h3').textContent = `Message for ${docLabel(d)}`; box.style.display = 'flex'; box.querySelector('textarea').select(); };
    try { navigator.clipboard.writeText(text).then(done, fallback); } catch (e) { fallback(); }
  }
  $('#copyBox').addEventListener('click', e => { if (e.target.id === 'copyBox' || e.target.dataset.close) $('#copyBox').style.display = 'none'; });
  $('#planExport').onclick = () => {
    const q = v => `"${String(v ?? '').replace(/"/g,'""')}"`;
    const head = ['physician','doctor_id','change_type','from_day','from_time','to_day','to_time','slots','minutes','weekly_bonus_pay','decision'];
    const rows = CH.filter(c => status(c) === 'approved').map(c => [docLabel(c.doc), c.doc, c.type === 'move' ? 'move' : 'add',
      c.fromH == null ? '' : DAYS[Math.floor(c.fromH/24)], c.fromH == null ? '' : String(c.fromH%24).padStart(2,'0')+':00',
      DAYS[Math.floor(c.toH/24)], String(c.toH%24).padStart(2,'0')+':00', c.slots, c.slots*15, c.cost, 'approved']);
    if (!rows.length) { alertBox('No changes are approved yet. Approve some changes first, then export.'); return; }
    const csv = [head, ...rows].map(r => r.map(q).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], {type:'text/csv'}));
    const a = document.createElement('a'); a.href = url; a.download = 'approved_schedule_changes.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  function alertBox(msg){ const box = $('#copyBox'); box.querySelector('h3').textContent = 'Nothing to export'; box.querySelector('textarea').value = msg; box.style.display = 'flex'; }

  function hoursSel(){ const d = $('#schDay').value; return d === 'all' ? [...Array(168).keys()] : [...Array(24).keys()].map(h => +d*24 + h); }
  function docsSel(){ const d = $('#schDoc').value; return d === 'all' ? docs : [d]; }

  function drawAll(){ drawKpis(); drawPlanner(); drawCap(); drawHeat(); drawUtil(); }

  function drawKpis(){
    const ds = docsSel(), hs = hoursSel();
    const b = hs.reduce((a,h) => a + sum('baseline', ds, h), 0), o = hs.reduce((a,h) => a + sum('optimized', ds, h), 0), bk = hs.reduce((a,h) => a + sum('booked', ds, h), 0);
    const full = hs.filter(h => { const c = sum('optimized', ds, h); return c > 0 && sum('booked', ds, h) >= c; }).length;
    const moved = T.shift_reallocation_plan.filter(m => ds.includes(m.doctor_id) && ($('#schDay').value === 'all' || DAYS.indexOf(m.from_day) == $('#schDay').value || DAYS.indexOf(m.to_day) == $('#schDay').value)).reduce((a,m) => a + m.moved_slots, 0);
    const k = [['Previous slots', b], ['Recommended slots', `${o} <span class="sub ${o>=b?'up':'down'}">${o-b>=0?'+':''}${o-b}</span>`], ['Booked (recommended)', `${bk} <span class="sub">(${pct(o ? bk/o : null)})</span>`], ['Slots moved (in/out)', moved], ['Fully-booked hours', full]];
    $('#schKpis').innerHTML = k.map(([l,v]) => `<div class="kpi"><div class="lab">${l}</div><div class="val">${v}</div></div>`).join('');
  }

  function drawCap(){
    const ds = docsSel(), hs = hoursSel(), week = hs.length === 168;
    chart('capChart', { type:'line', data:{ labels:hs.map(h => week ? hourLabel(h) : String(h%24).padStart(2,'0')+':00'), datasets:[
      {label:'Previous schedule', data:hs.map(h => sum('baseline', ds, h)), borderColor:C.s2, backgroundColor:C.s2, borderWidth:2, pointRadius:0, tension:0, stepped:false},
      {label:'Recommended schedule', data:hs.map(h => sum('optimized', ds, h)), borderColor:C.s1, backgroundColor:C.s1, borderWidth:2, pointRadius:0, tension:0},
      {label:'Booked (recommended)', data:hs.map(h => sum('booked', ds, h)), borderColor:C.s3, backgroundColor:'rgba(60,165,184,.13)', borderWidth:1.5, pointRadius:0, fill:true, borderDash:[4,3]},
      ...(Object.values(DEC).includes('approved') ? [{label:'My approved changes', data:hs.map(h => sum('approved', ds, h)), borderColor:'#7a4fa3', backgroundColor:'#7a4fa3', borderWidth:2, borderDash:[2,2], pointRadius:0}] : []),
    ]}, options:{ maintainAspectRatio:false, interaction:{mode:'index', intersect:false},
      plugins:{ legend:{position:'top', align:'start'}, tooltip:{callbacks:{title:c => hourLabel(hs[c[0].dataIndex]) + ' PT', label:c => `${c.dataset.label}: ${c.raw} slots`}} },
      scales:{ y:scaleY(v => v, {title:{display:true, text:'15-min slots in hour'}}), x:{grid:{display:false}, ticks:{autoSkip:false, maxRotation:0, callback:(v,i) => week ? (i%24===0 ? DAY3[i/24] : (i%24===12 ? '12:00' : '')) : (i%3===0 ? String(hs[i]%24).padStart(2,'0') : '')}} } } });
  }

  function heatSvg(view, ds, hs, outline, cmp){
    const cw = hs.length === 168 ? 6 : 36, ch = 24, left = 92, top = 20, W = left + hs.length*cw + 4, H = top + ds.length*ch + 4;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="${Math.max(W,900)}" height="${H}" xmlns="http://www.w3.org/2000/svg" font-size="11" fill="#6b6f73">`;
    hs.forEach((h,i) => { if (hs.length === 168 ? h%24 === 0 : i%3 === 0) s += `<text x="${left+i*cw+2}" y="13">${hs.length===168 ? DAY3[h/24] : String(h%24).padStart(2,'0')+':00'}</text><line x1="${left+i*cw}" x2="${left+i*cw}" y1="15" y2="${H}" stroke="#ddd5c9"/>`; });
    ds.forEach((d,r) => {
      s += `<text x="${left-8}" y="${top + r*ch + ch/2 + 4}" text-anchor="end" fill="#2d3238">${docLabel(d)}</text>`;
      hs.forEach((h,i) => { const v = S[view][d][h], dlt = S[cmp][d][h] - S.baseline[d][h], lower = view !== 'baseline';
        const stroke = outline && dlt !== 0 && (lower ? dlt > 0 : dlt < 0) ? ` stroke="${lower ? '#0aac23' : '#dc3c3d'}" stroke-width="1.6"` : '';
        s += `<rect class="cell" data-d="${d}" data-h="${h}" x="${left+i*cw+.5}" y="${top+r*ch+1}" width="${cw-1}" height="${ch-2}" rx="1.5" fill="${v ? rampColor(BLUE.slice(3), (v-1)/3) : '#f1ece4'}"${stroke}/>`; });
    });
    return s + '</svg>';
  }
  function drawHeat(){
    const ds = docsSel(), hs = hoursSel(), outline = $('#heatChanges').checked;
    const mode = $('#heatMode').value;
    $('#heatRecTitle').textContent = mode === 'approved' ? 'Previous schedule + only my approved changes' : 'Recommended schedule (all changes)';
    $('#heatPrev').innerHTML = heatSvg('baseline', ds, hs, outline, mode);
    $('#heatRec').innerHTML = heatSvg(mode, ds, hs, outline, mode);
    document.querySelectorAll('#heatPrev rect.cell, #heatRec rect.cell').forEach(rc => {
      rc.onmousemove = e => { const d = rc.dataset.d, h = +rc.dataset.h, o = S.optimized[d][h], b = S.baseline[d][h], bk = S.booked[d][h];
        const st = S.states[d][h] ? Object.entries(S.states[d][h]).sort((a,b) => b[1]-a[1]).slice(0,5).map(([k,v]) => `${k} ${Math.round(v/15)}`).join(', ') : '';
        const ap = S.approved[d][h]; showTip(e, `<b>${docLabel(d)}</b> · ${hourLabel(h)} PT<br>Previous: ${b} slots · Recommended: ${o} slots${o-b ? ` (${o-b>0?'+':''}${o-b})` : ''}<br>With my approved changes: ${ap} slots<br>Booked (recommended): ${bk}/${o}${st ? `<br>Patients by state (slots): ${st}` : ''}`); };
      rc.onmouseleave = hideTip;
    });
    const ramp = `<span class="ramp">${BLUE.slice(3).map(x => `<span style="background:${x}"></span>`).join('')}</span>`;
    $('#heatLegend').innerHTML = `Open 15-min slots in the hour: 1 ${ramp} 4 &nbsp; <span class="sw" style="background:#f1ece4;margin:0"></span> off shift` +
      (outline ? ` &nbsp; <span class="sw" style="background:#fff;border:2px solid #dc3c3d;margin:0"></span> hours cut &nbsp; <span class="sw" style="background:#fff;border:2px solid #0aac23;margin:0"></span> hours added or moved in` : '');
  }

  function drawUtil(){
    const U = T.physician_utilization.slice().sort((a,b) => b.utilization - a.utilization);
    const sel = $('#schDoc').value;
    chart('utilChart', { type:'bar', data:{ labels:U.map(u => docLabel(u.doctor_id)), datasets:[
      {label:'Utilization', data:U.map(u => u.utilization), backgroundColor:U.map(u => sel === 'all' || sel === u.doctor_id ? C.s1 : '#cfdcef'), borderRadius:4, borderSkipped:'bottom', maxBarThickness:46},
      {label:'85% target', type:'line', data:U.map(() => .85), borderColor:C.crit, borderDash:[6,4], borderWidth:1.5, pointRadius:0}]},
      options:{ maintainAspectRatio:false, plugins:{ legend:{position:'top', align:'start'}, tooltip:{callbacks:{label:c => { if (c.datasetIndex) return '85% target'; const u = U[c.dataIndex]; return [`Utilization ${pct(u.utilization)}`, `${u.total_used_slots} booked of ${u.total_capacity_slots} slots`, `Added slots ${u.added_slots}`]; }}} },
        scales:{ y:scaleY(v => Math.round(v*100)+'%', {min:0, max:1}), x:{grid:{display:false}} } } });
  }

  ['#schDoc','#schDay'].forEach(s => $(s).onchange = drawAll);
  $('#heatChanges').onchange = drawHeat; $('#heatMode').onchange = drawHeat;
  drawAll();
}

/* ================= SENSITIVITY ================= */
function sensitivity(){
  function draw(){
    const type = $('#sensType').value, m = $('#sensMetric').value, f = metricFmt(m);
    const rows = type === 'demand' ? T.demand_sensitivity : T.capacity_sensitivity;
    const lab = r => type === 'demand' ? `Demand ${r.sensitivity_value}` : `Capacity ×${r.sensitivity_value}`;
    chart('sensChart', { type:'bar', data:{ labels:rows.map(lab), datasets:[{ label:metricName[m], data:rows.map(r => r[m]),
      backgroundColor:rows.map(r => r.solution_status === 'Optimal' ? C.s1 : '#ddd'), borderRadius:4, borderSkipped:'bottom', maxBarThickness:80 }]},
      options:{ maintainAspectRatio:false, plugins:{ legend:{display:false}, tooltip:{callbacks:{label:c => rows[c.dataIndex].solution_status !== 'Optimal' ? 'Infeasible — no solution' : `${metricName[m]}: ${f(c.raw)}`}} },
        scales:{ y:scaleY(f), x:{grid:{display:false}} } } });
    table('#sensTable', rows, [
      {key:'sensitivity_value', label:'Case', fmt:(v,r) => lab(r)},
      {key:'solution_status', label:'Status', fmt:v => `<span class="pill ${v==='Optimal'?'good':'bad'}">${v==='Optimal'?'Optimal':'Infeasible'}</span>`},
      {key:'forecast_demand', label:'Demand', num:1}, {key:'served_demand', label:'Served', num:1},
      {key:'demand_coverage', label:'Coverage', num:1, fmt:pct}, {key:'adjusted_revenue', label:'Adj. revenue', num:1, fmt:money},
      {key:'new_licenses', label:'Licenses', num:1}, {key:'added_slots', label:'Added slots', num:1}, {key:'added_cost', label:'Added cost', num:1, fmt:money},
      {key:'minimum_physician_utilization', label:'Min util.', num:1, fmt:pct},
      {key:'meets_85_percent_target', label:'85% target', fmt:(v,r) => r.solution_status !== 'Optimal' ? '–' : `<span class="pill ${v?'good':'bad'}">${v?'✓ met':'✗ missed'}</span>`},
    ]);
  }
  ['#sensType','#sensMetric'].forEach(s => $(s).onchange = draw); draw();
  T.demand_sensitivity.forEach(r => { const e = document.getElementById(r.sensitivity_value + 'v'); if (e) e.innerHTML = `<b>${r.forecast_demand}</b> appointment requests / wk · ${pct(r.demand_coverage)} met`; });
}

showTab();
})();
