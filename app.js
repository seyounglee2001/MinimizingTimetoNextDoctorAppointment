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
  if (!rendered[tab]) { rendered[tab] = true; ({licensing, scheduling, sensitivity, about})[tab](); }
  window.scrollTo(0,0); setTimeout(() => window.scrollTo(0,0), 0);
}
addEventListener('hashchange', showTab);

/* ================= ABOUT (README) ================= */
function about(){
  const body = $('#aboutBody');
  body.innerHTML = window.ABOUT_HTML || '<p class="muted">README content did not load. Make sure data/about.js is uploaded.</p>';
  // in-page links (table of contents) scroll instead of switching tabs
  body.addEventListener('click', e => { const a = e.target.closest('a[href^="#"]'); if (!a) return; const id = a.getAttribute('href').slice(1);
    if (['licensing','scheduling','sensitivity','about'].includes(id)) return; const t = document.getElementById(id); if (!t) return;
    e.preventDefault(); window.scrollTo({top: t.getBoundingClientRect().top + scrollY - 140, behavior:'smooth'}); });
}

/* ================= LICENSING ================= */
function licensing(){
  const dec = T.license_decisions, states = [...new Set(dec.map(d => d.state))].sort();
  const SR = Object.fromEntries(T.state_results.map(s => [s.state, s]));
  const has = {}; dec.forEach(d => { (has[d.state] ||= []).push(d); });
  const nLic = st => has[st].filter(d => d.decision !== 'DO_NOT_BUY').length;
  const mv = Object.fromEntries(T.license_marginal_value.map(m => [m.doctor_id+m.state, m]));

  // recommended buys table (click a row to focus its state)
  const recRows = T.selected_licenses.map(s => { const m = mv[s.doctor_id+s.state] || {}, loss = m.adjusted_revenue_loss_without_license || 0;
    return {...s, wk:s.license_cost/104, inc:m.incremental_appointments ?? null, loss, be: loss > 0 ? Math.ceil(s.license_cost/loss) : null, net:loss*104 - s.license_cost}; });
  table('#recTable', recRows, [
    {key:'state', label:'State', fmt:v => `<b>${v}</b>`},
    {key:'doctor_id', label:'Physician', fmt:docLabel},
    {key:'license_cost', label:'License cost', num:1, fmt:money},
    {key:'assigned_appointments', label:'Appts routed / wk', num:1},
    {key:'inc', label:'Network appts change / wk', num:1, fmt:v => v == null ? '–' : (v>0?'+':'')+v},
    {key:'loss', label:'Revenue protected / wk', num:1, fmt:money},
    {key:'be', label:'Break-even', num:1, fmt:v => v ? `week ${v}` : '<span class="pill warn">not reached</span>'},
    {key:'net', label:'2-yr net value', num:1, fmt:v => `<span class="${v>=0?'up':'down'}">${v>=0?'+':'−'}${money(Math.abs(v))}</span>`},
    {key:'go', label:'', fmt:() => '<span class="go">View on map →</span>'},
  ], { sort:'net', rowClass:() => 'clickable' });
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
      {key:'demand', label:'State demand', num:1}, {key:'unmet', label:'State unmet', num:1},
      {key:'cov', label:'Coverage', num:1, fmt:pct}, {key:'nlic', label:'Physicians licensed', num:1, fmt:v => `${v}/${docs.length}`},
      {key:'ratio', label:'Unmet per $1k', num:1, fmt:v => v == null ? '–' : v.toFixed(2)},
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

  function hoursSel(){ const d = $('#schDay').value; return d === 'all' ? [...Array(168).keys()] : [...Array(24).keys()].map(h => +d*24 + h); }
  function docsSel(){ const d = $('#schDoc').value; return d === 'all' ? docs : [d]; }

  function drawAll(){ drawKpis(); drawCap(); drawHeat(); drawMoves(); drawUtil(); }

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
    ]}, options:{ maintainAspectRatio:false, interaction:{mode:'index', intersect:false},
      plugins:{ legend:{position:'top', align:'start'}, tooltip:{callbacks:{title:c => hourLabel(hs[c[0].dataIndex]) + ' PT', label:c => `${c.dataset.label}: ${c.raw} slots`}} },
      scales:{ y:scaleY(v => v, {title:{display:true, text:'15-min slots in hour'}}), x:{grid:{display:false}, ticks:{autoSkip:false, maxRotation:0, callback:(v,i) => week ? (i%24===0 ? DAY3[i/24] : (i%24===12 ? '12:00' : '')) : (i%3===0 ? String(hs[i]%24).padStart(2,'0') : '')}} } } });
  }

  function heatSvg(view, ds, hs, outline){
    const cw = hs.length === 168 ? 6 : 36, ch = 24, left = 92, top = 20, W = left + hs.length*cw + 4, H = top + ds.length*ch + 4;
    let s = `<svg viewBox="0 0 ${W} ${H}" width="${Math.max(W,900)}" height="${H}" xmlns="http://www.w3.org/2000/svg" font-size="11" fill="#6b6f73">`;
    hs.forEach((h,i) => { if (hs.length === 168 ? h%24 === 0 : i%3 === 0) s += `<text x="${left+i*cw+2}" y="13">${hs.length===168 ? DAY3[h/24] : String(h%24).padStart(2,'0')+':00'}</text><line x1="${left+i*cw}" x2="${left+i*cw}" y1="15" y2="${H}" stroke="#ddd5c9"/>`; });
    ds.forEach((d,r) => {
      s += `<text x="${left-8}" y="${top + r*ch + ch/2 + 4}" text-anchor="end" fill="#2d3238">${docLabel(d)}</text>`;
      hs.forEach((h,i) => { const v = S[view][d][h], dlt = S.optimized[d][h] - S.baseline[d][h];
        const stroke = outline && dlt !== 0 && (view === 'optimized' ? dlt > 0 : dlt < 0) ? ` stroke="${view === 'optimized' ? '#0aac23' : '#dc3c3d'}" stroke-width="1.6"` : '';
        s += `<rect class="cell" data-d="${d}" data-h="${h}" x="${left+i*cw+.5}" y="${top+r*ch+1}" width="${cw-1}" height="${ch-2}" rx="1.5" fill="${v ? rampColor(BLUE.slice(3), (v-1)/3) : '#f1ece4'}"${stroke}/>`; });
    });
    return s + '</svg>';
  }
  function drawHeat(){
    const ds = docsSel(), hs = hoursSel(), outline = $('#heatChanges').checked;
    $('#heatPrev').innerHTML = heatSvg('baseline', ds, hs, outline);
    $('#heatRec').innerHTML = heatSvg('optimized', ds, hs, outline);
    document.querySelectorAll('#heatPrev rect.cell, #heatRec rect.cell').forEach(rc => {
      rc.onmousemove = e => { const d = rc.dataset.d, h = +rc.dataset.h, o = S.optimized[d][h], b = S.baseline[d][h], bk = S.booked[d][h];
        const st = S.states[d][h] ? Object.entries(S.states[d][h]).sort((a,b) => b[1]-a[1]).slice(0,5).map(([k,v]) => `${k} ${Math.round(v/15)}`).join(', ') : '';
        showTip(e, `<b>${docLabel(d)}</b> · ${hourLabel(h)} PT<br>Previous: ${b} slots · Recommended: ${o} slots${o-b ? ` (${o-b>0?'+':''}${o-b})` : ''}<br>Booked (recommended): ${bk}/${o}${st ? `<br>Patients by state (slots): ${st}` : ''}`); };
      rc.onmouseleave = hideTip;
    });
    const ramp = `<span class="ramp">${BLUE.slice(3).map(x => `<span style="background:${x}"></span>`).join('')}</span>`;
    $('#heatLegend').innerHTML = `Open 15-min slots in the hour: 1 ${ramp} 4 &nbsp; <span class="sw" style="background:#f1ece4;margin:0"></span> off shift` +
      (outline ? ` &nbsp; <span class="sw" style="background:#fff;border:2px solid #dc3c3d;margin:0"></span> hours cut in the recommended schedule &nbsp; <span class="sw" style="background:#fff;border:2px solid #0aac23;margin:0"></span> hours added or moved in` : '');
  }

  function drawMoves(){
    const ds = docsSel(), day = $('#schDay').value;
    const rows = T.shift_reallocation_plan.filter(m => ds.includes(m.doctor_id) && (day === 'all' || DAYS.indexOf(m.from_day) == day || DAYS.indexOf(m.to_day) == day));
    $('#moveCount').textContent = `${rows.length} moves · ${rows.reduce((a,m) => a + m.moved_slots, 0)} slots`;
    table('#moveTable', rows, [
      {key:'doctor_id', label:'Physician', fmt:docLabel},
      {key:'from', label:'From', get:m => DAYS.indexOf(m.from_day)*24 + parseInt(m.from_time), fmt:(v,m) => `${m.from_day} ${m.from_time}`},
      {key:'to', label:'To', get:m => DAYS.indexOf(m.to_day)*24 + parseInt(m.to_time), fmt:(v,m) => `${m.to_day} ${m.to_time}`},
      {key:'moved_slots', label:'Slots moved', num:1},
      {key:'mins', label:'Minutes', num:1, get:m => m.moved_slots*15},
    ], { sort:'from', asc:true });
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
  $('#heatChanges').onchange = drawHeat;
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
