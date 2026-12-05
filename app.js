/* Prosper Medical dashboard — plain JS, no build step. Data comes from data/data.js (window.DATA). */
(function () {
'use strict';
const D = window.DATA, T = D.t;
const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const DAY3 = DAYS.map(d => d.slice(0,3));
const C = { s1:'#257de0', s2:'#f47230', s3:'#00b894', good:'#0aac23', crit:'#dc3c3d', ink2:'#5f6470', grid:'#e7e7e7', axis:'#c2c2c2' };
const BLUE = ['#f2f7fe','#cce3fd','#b6d5f8','#9dc8f7','#84b9f3','#6aabf1','#519ced','#338ced','#257de0','#2370cd','#1b64be','#1757ac','#0f4a96','#0e3d7e'];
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
const textOn = hex => { const n = parseInt(hex.slice(1),16); const l = (0.299*(n>>16) + 0.587*((n>>8)&255) + 0.114*(n&255)); return l > 150 ? '#191919' : '#ffffff'; };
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

Chart.defaults.font.family = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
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
  const id = (location.hash || '#overview').slice(1).split('?')[0];
  const tab = document.getElementById(id) ? id : 'overview';
  document.querySelectorAll('.tab').forEach(s => s.classList.toggle('active', s.id === tab));
  document.querySelectorAll('#tabs a').forEach(a => a.classList.toggle('active', a.dataset.tab === tab));
  if (!rendered[tab]) { rendered[tab] = true; ({overview, licensing, scheduling, sensitivity, data})[tab](); }
  window.scrollTo(0,0);
}
addEventListener('hashchange', showTab);

/* ================= OVERVIEW ================= */
function overview(){
  const S = T.scenario_summary, base = S.find(s => s.scenario === 'Baseline'), integ = S.find(s => s.scenario === 'Integrated');
  const delta = (a,b,fmt,goodUp=true) => { const d = b - a; const good = goodUp ? d >= 0 : d <= 0; return `<span class="${good?'up':'down'}">${d>=0?'+':'−'}${fmt(Math.abs(d))}</span>`; };
  const k = [
    ['Demand coverage', pct(integ.demand_coverage), `${delta(base.demand_coverage, integ.demand_coverage, v => (v*100).toFixed(1)+' pts')} vs baseline ${pct(base.demand_coverage)}`],
    ['Unmet appointments / wk', integ.unmet_demand, `${delta(base.unmet_demand, integ.unmet_demand, num, false)} vs baseline ${base.unmet_demand}`],
    ['Adjusted revenue / wk', money(integ.adjusted_revenue), `${delta(base.adjusted_revenue, integ.adjusted_revenue, money)} vs baseline`],
    ['Min physician utilization', pct(integ.minimum_physician_utilization), `85% target <span class="pill ${integ.meets_85_percent_target?'good':'bad'}">${integ.meets_85_percent_target?'✓ met':'✗ missed'}</span>`],
    ['Plan levers', `${integ.new_licenses} licenses`, `${integ.shifted_slots} slots moved · ${integ.added_slots} added · ${money(integ.license_cost)} licenses + ${money(integ.added_cost)}/wk`],
  ];
  $('#kpis').innerHTML = k.map(([l,v,s]) => `<div class="kpi"><div class="lab">${l}</div><div class="val">${v}</div><div class="sub">${s}</div></div>`).join('');

  const draw = () => {
    const m = $('#scenMetric').value, f = metricFmt(m);
    chart('scenChart', { type:'bar', data:{ labels:S.map(s => s.scenario), datasets:[{ label:metricName[m], data:S.map(s => s[m]),
      backgroundColor:S.map(s => s.scenario === 'Integrated' ? C.s1 : s.scenario === 'Baseline' ? '#9aa3b2' : '#9dc8f7'), borderRadius:4, borderSkipped:'bottom', maxBarThickness:70 }]},
      options:{ maintainAspectRatio:false, plugins:{ legend:{display:false}, tooltip:{callbacks:{label:c => `${metricName[m]}: ${f(c.raw)}`}} },
        scales:{ y:scaleY(f), x:{grid:{display:false}} } } });
  };
  $('#scenMetric').onchange = draw; draw();
  table('#scenTable', S, [
    {key:'scenario', label:'Scenario', fmt:v => `<b>${v}</b>`},
    {key:'served_demand', label:'Served', num:1},
    {key:'unmet_demand', label:'Unmet', num:1},
    {key:'demand_coverage', label:'Coverage', num:1, fmt:pct},
    {key:'adjusted_revenue', label:'Adj. revenue', num:1, fmt:money},
    {key:'new_licenses', label:'New licenses', num:1},
    {key:'license_cost', label:'License cost', num:1, fmt:money},
    {key:'shifted_slots', label:'Moved slots', num:1},
    {key:'added_slots', label:'Added slots', num:1},
    {key:'minimum_physician_utilization', label:'Min util.', num:1, fmt:pct},
    {key:'meets_85_percent_target', label:'85% target', fmt:v => `<span class="pill ${v?'good':'bad'}">${v?'✓ met':'✗ missed'}</span>`},
  ], { rowClass: r => r.scenario === 'Integrated' ? 'hl' : '' });
}

/* ================= LICENSING ================= */
function licensing(){
  const dec = T.license_decisions, states = [...new Set(dec.map(d => d.state))].sort();
  const SR = Object.fromEntries(T.state_results.map(s => [s.state, s]));
  const has = {}; dec.forEach(d => { (has[d.state] ||= []).push(d); });
  const nLic = st => has[st].filter(d => d.decision !== 'DO_NOT_BUY').length;
  const mv = Object.fromEntries(T.license_marginal_value.map(m => [m.doctor_id+m.state, m]));

  // recommendation cards
  $('#recCards').innerHTML = T.selected_licenses.map(s => {
    const m = mv[s.doctor_id+s.state] || {}, st = SR[s.state] || {};
    const wk = s.license_cost/104, loss = m.adjusted_revenue_loss_without_license;
    const payback = loss > 0 ? `${Math.ceil(s.license_cost/loss)} weeks` : 'not measurable';
    const flag = !(loss > 0) ? `<div class="flag">⚠ Removing this license changed neither appointments nor revenue in the marginal-value test, so its return is unproven. Re-test before buying.</div>`
      : m.incremental_appointments < 0 ? `<div class="flag">⚠ Marginal test shows ${m.incremental_appointments} incremental appointments but $${loss}/wk revenue protected. The gain is in shorter waits, not volume.</div>` : '';
    return `<div class="rec"><div class="eyebrow" style="color:var(--good-ink)">✓ Recommended buy</div>
      <div class="big">${s.state} license · ${docLabel(s.doctor_id)}</div>
      <dl><dt>One-time cost</dt><dd>${money(s.license_cost)} (${money(wk)}/wk over 104 wks)</dd>
      <dt>Appointments assigned via license</dt><dd>${s.assigned_appointments} / wk</dd>
      <dt>Incremental appointments</dt><dd>${m.incremental_appointments ?? '–'}</dd>
      <dt>Revenue lost without it</dt><dd>${loss != null ? money(loss)+'/wk' : '–'}</dd>
      <dt>Simple payback</dt><dd>${payback}</dd>
      <dt>${s.state} demand / unmet</dt><dd>${st.forecast_demand} / ${st.unmet_demand} (coverage ${pct(st.demand_coverage)})</dd></dl>${flag}</div>`;
  }).join('');

  // tile map
  const TILE = {AK:[0,0],ME:[11,0],VT:[10,1],NH:[11,1],WA:[1,2],ID:[2,2],MT:[3,2],ND:[4,2],MN:[5,2],IL:[6,2],WI:[7,2],MI:[8,2],NY:[9,2],RI:[10,2],MA:[11,2],
    OR:[1,3],NV:[2,3],WY:[3,3],SD:[4,3],IA:[5,3],IN:[6,3],OH:[7,3],PA:[8,3],NJ:[9,3],CT:[10,3],CA:[1,4],UT:[2,4],CO:[3,4],NE:[4,4],MO:[5,4],KY:[6,4],WV:[7,4],VA:[8,4],MD:[9,4],DE:[10,4],
    AZ:[2,5],NM:[3,5],KS:[4,5],AR:[5,5],TN:[6,5],NC:[7,5],SC:[8,5],DC:[9,5],OK:[4,6],LA:[5,6],MS:[6,6],AL:[7,6],GA:[8,6],HI:[0,7],TX:[4,7],FL:[9,7]};
  let selState = null;
  const mapEl = $('#tileMap');
  function drawMap(){
    const m = $('#mapMetric').value;
    const val = st => m === 'licensed' ? nLic(st) : SR[st]?.[m];
    const vals = states.map(val).filter(v => v != null);
    const max = Math.max(...vals), min = m === 'demand_coverage' ? Math.min(...vals) : 0;
    const fmt = m === 'demand_coverage' ? v => v == null ? 'n/a' : Math.round(v*100)+'%' : v => v;
    // coverage: low coverage = dark (problem); others: high = dark
    const t = v => m === 'demand_coverage' ? (1 - (v - min)/(1 - min || 1)) : (v - min)/(max - min || 1);
    mapEl.innerHTML = '';
    mapEl.style.gridTemplateRows = 'repeat(8, auto)';
    states.forEach(st => {
      const [c,r] = TILE[st]; const v = val(st);
      const bg = v == null ? '#f0f0f0' : rampColor(BLUE.slice(1), t(v));
      const d = el('div', {class:'tile' + (st === selState ? ' sel' : ''), style:`grid-column:${c+1};grid-row:${r+1};background:${bg};color:${textOn(bg)}`}, `${st}<small>${fmt(v)}</small>`);
      d.onmousemove = e => { const s = SR[st]; showTip(e, `<b>${st}</b><br>Demand ${s.forecast_demand} · served ${s.served_demand} · unmet ${s.unmet_demand}<br>Coverage ${pct(s.demand_coverage)}<br>${nLic(st)} of ${docs.length} physicians licensed`); };
      d.onmouseleave = hideTip; d.onclick = () => { selState = st; drawMap(); statePanel(st); };
      mapEl.appendChild(d);
    });
    const lo = m === 'demand_coverage' ? 'high coverage' : 'low', hi = m === 'demand_coverage' ? 'low coverage' : 'high';
    $('#mapLegend').innerHTML = `${lo} <span class="ramp">${BLUE.slice(1).map(c => `<span style="background:${c}"></span>`).join('')}</span> ${hi} &nbsp;·&nbsp; darker = more attention needed`;
  }
  function statePanel(st){
    const s = SR[st], rows = has[st];
    const lic = rows.filter(r => r.decision === 'EXISTING').map(r => docLabel(r.doctor_id));
    const buy = rows.filter(r => r.decision === 'BUY');
    const cand = rows.filter(r => r.decision === 'DO_NOT_BUY').sort((a,b) => a.cost - b.cost);
    $('#statePanel').innerHTML = `<h3>${st}</h3>
      <div>Forecast <b>${s.forecast_demand}</b> · served <b>${s.served_demand}</b> · unmet <b>${s.unmet_demand}</b> · coverage <b>${pct(s.demand_coverage)}</b></div>
      <p style="margin:8px 0 2px"><b>Licensed (${lic.length + buy.length}/${docs.length})</b></p><div class="muted">${lic.join(', ') || 'none'}</div>
      ${buy.length ? `<p style="margin:8px 0 2px"><b>Recommended buy</b></p><ul>${buy.map(b => `<li>${docLabel(b.doctor_id)} · ${money(b.cost)}</li>`).join('')}</ul>` : ''}
      <p style="margin:8px 0 2px"><b>Could still license</b></p>${cand.length ? `<ul>${cand.map(c => `<li>${docLabel(c.doctor_id)} · ${money(c.cost)}</li>`).join('')}</ul>` : '<div class="muted">Every physician is already licensed here.</div>'}`;
  }
  $('#mapMetric').onchange = drawMap; drawMap();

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

  function drawAll(){ drawKpis(); drawCap(); drawHeat(); drawMoves(); drawAdd(); drawPressure(); drawUtil(); }

  function drawKpis(){
    const ds = docsSel(), hs = hoursSel();
    const b = hs.reduce((a,h) => a + sum('baseline', ds, h), 0), o = hs.reduce((a,h) => a + sum('optimized', ds, h), 0), bk = hs.reduce((a,h) => a + sum('booked', ds, h), 0);
    const full = hs.filter(h => { const c = sum('optimized', ds, h); return c > 0 && sum('booked', ds, h) >= c; }).length;
    const moved = T.shift_reallocation_plan.filter(m => ds.includes(m.doctor_id) && ($('#schDay').value === 'all' || DAYS.indexOf(m.from_day) == $('#schDay').value || DAYS.indexOf(m.to_day) == $('#schDay').value)).reduce((a,m) => a + m.moved_slots, 0);
    const k = [['Slots before', b], ['Slots after', `${o} <span class="sub ${o>=b?'up':'down'}">${o-b>=0?'+':''}${o-b}</span>`], ['Booked after', `${bk} <span class="sub">(${pct(o ? bk/o : null)})</span>`], ['Slots moved (in/out)', moved], ['Fully-booked hours', full]];
    $('#schKpis').innerHTML = k.map(([l,v]) => `<div class="kpi"><div class="lab">${l}</div><div class="val">${v}</div></div>`).join('');
  }

  function drawCap(){
    const ds = docsSel(), hs = hoursSel(), week = hs.length === 168;
    chart('capChart', { type:'line', data:{ labels:hs.map(h => week ? hourLabel(h) : String(h%24).padStart(2,'0')+':00'), datasets:[
      {label:'Before (current)', data:hs.map(h => sum('baseline', ds, h)), borderColor:C.s2, backgroundColor:C.s2, borderWidth:2, pointRadius:0, tension:0, stepped:false},
      {label:'After (optimized)', data:hs.map(h => sum('optimized', ds, h)), borderColor:C.s1, backgroundColor:C.s1, borderWidth:2, pointRadius:0, tension:0},
      {label:'Booked after', data:hs.map(h => sum('booked', ds, h)), borderColor:C.s3, backgroundColor:'rgba(0,184,148,.12)', borderWidth:1.5, pointRadius:0, fill:true, borderDash:[4,3]},
    ]}, options:{ maintainAspectRatio:false, interaction:{mode:'index', intersect:false},
      plugins:{ legend:{position:'top', align:'start'}, tooltip:{callbacks:{title:c => hourLabel(hs[c[0].dataIndex]) + ' PT', label:c => `${c.dataset.label}: ${c.raw} slots`}} },
      scales:{ y:scaleY(v => v, {title:{display:true, text:'15-min slots in hour'}}), x:{grid:{display:false}, ticks:{autoSkip:false, maxRotation:0, callback:(v,i) => week ? (i%24===0 ? DAY3[i/24] : (i%24===12 ? '12:00' : '')) : (i%3===0 ? String(hs[i]%24).padStart(2,'0') : '')}} } } });
  }

  function drawHeat(){
    const view = $('#heatView').value, ds = docsSel(), hs = hoursSel();
    const cw = hs.length === 168 ? 6 : 36, ch = 26, left = 92, top = 22, W = left + hs.length*cw + 4, H = top + ds.length*ch + 4;
    const colorFor = (d,h) => {
      const o = S.optimized[d][h], b = S.baseline[d][h], bk = S.booked[d][h];
      if (view === 'optimized') return o ? rampColor(BLUE, o/4) : '#f4f5f7';
      if (view === 'baseline') return b ? rampColor(BLUE, b/4) : '#f4f5f7';
      if (view === 'util') return o ? (bk >= o ? '#c03434' : rampColor(BLUE, bk/o)) : '#f4f5f7';
      const dlt = o - b; return dlt > 0 ? rampColor(BLUE.slice(4), dlt/4) : dlt < 0 ? rampColor(RED, -dlt/4) : (o ? '#e9ebef' : '#f8f8f9');
    };
    let s = `<svg viewBox="0 0 ${W} ${H}" width="${Math.max(W,900)}" height="${H}" xmlns="http://www.w3.org/2000/svg" font-size="11" fill="#5f6470">`;
    hs.forEach((h,i) => { if (hs.length === 168 ? h%24 === 0 : i%3 === 0) s += `<text x="${left+i*cw+2}" y="14">${hs.length===168 ? DAY3[h/24] : String(h%24).padStart(2,'0')+':00'}</text><line x1="${left+i*cw}" x2="${left+i*cw}" y1="16" y2="${H}" stroke="#d8dbe0"/>`; });
    ds.forEach((d,r) => {
      s += `<text x="${left-8}" y="${top + r*ch + ch/2 + 4}" text-anchor="end" fill="#191919">${docLabel(d)}</text>`;
      hs.forEach((h,i) => s += `<rect class="cell" data-d="${d}" data-h="${h}" x="${left+i*cw+.5}" y="${top+r*ch+1}" width="${cw-1}" height="${ch-2}" rx="1.5" fill="${colorFor(d,h)}"/>`);
    });
    $('#heatmap').innerHTML = s + '</svg>';
    $('#heatmap').querySelectorAll('rect.cell').forEach(rc => {
      rc.onmousemove = e => { const d = rc.dataset.d, h = +rc.dataset.h, o = S.optimized[d][h], b = S.baseline[d][h], bk = S.booked[d][h];
        const st = S.states[d][h] ? Object.entries(S.states[d][h]).sort((a,b) => b[1]-a[1]).slice(0,5).map(([k,v]) => `${k} ${Math.round(v/15)}`).join(', ') : '';
        const add = T.added_capacity_plan.find(a => a.doctor_id === d && DAYS.indexOf(a.day)*24 + parseInt(a.time) === h);
        showTip(e, `<b>${docLabel(d)}</b> · ${hourLabel(h)} PT<br>Before ${b} slots → after ${o} (${o-b>=0?'+':''}${o-b})<br>Booked ${bk}/${o}${o && bk>=o ? ' · <b style="color:#ff8a8a">fully booked</b>' : ''}${add ? `<br><b style="color:#7fc0ff">+${add.added_slots} paid surge slots ($${add.weekly_cost})</b>` : ''}${st ? `<br>Patients by state (slots): ${st}` : ''}`); };
      rc.onmouseleave = hideTip;
    });
    const ramp = c => `<span class="ramp">${c.map(x => `<span style="background:${x}"></span>`).join('')}</span>`;
    $('#heatLegend').innerHTML = view === 'change' ? `${ramp(RED.slice().reverse())} slots removed &nbsp; <span class="sw" style="background:#e9ebef;margin:0"></span> unchanged &nbsp; ${ramp(BLUE.slice(4))} slots added or moved in`
      : view === 'util' ? `0% booked ${ramp(BLUE)} 99% &nbsp; <span class="sw" style="background:#c03434;margin:0"></span> 100% booked (stock-out) &nbsp; <span class="sw" style="background:#f4f5f7;margin:0"></span> off shift`
      : `1 slot ${ramp(BLUE.slice(3))} 4 slots (full hour) &nbsp; <span class="sw" style="background:#f4f5f7;margin:0"></span> off shift`;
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

  function drawAdd(){
    const ds = docsSel(), day = $('#schDay').value;
    const rows = T.added_capacity_plan.filter(a => ds.includes(a.doctor_id) && (day === 'all' || DAYS.indexOf(a.day) == day)).map(a => {
      const h = DAYS.indexOf(a.day)*24 + parseInt(a.time), c = sum('optimized', docs, h), bk = sum('booked', docs, h);
      return {...a, h, net:`${bk}/${c}`, netu: c ? bk/c : null}; });
    table('#addTable', rows, [
      {key:'doctor_id', label:'Physician', fmt:docLabel},
      {key:'h', label:'When (PT)', fmt:(v,a) => `${a.day} ${a.time}`},
      {key:'added_slots', label:'Slots', num:1},
      {key:'added_physician_hours', label:'Hours', num:1},
      {key:'weekly_cost', label:'Cost / wk', num:1, fmt:money},
      {key:'netu', label:'Network booked in hour', num:1, fmt:(v,a) => `${a.net} (${pct(v)})`},
    ], { sort:'h', asc:true });
  }

  function drawPressure(){
    const ds = docsSel(), hs = hoursSel();
    const rows = hs.map(h => { const c = sum('optimized', ds, h), b = sum('baseline', ds, h), bk = sum('booked', ds, h); return {h, c, b, bk, u: c ? bk/c : null, open: c - bk}; }).filter(r => r.c > 0);
    table('#pressureTable', rows, [
      {key:'h', label:'Hour (PT)', fmt:hourLabel},
      {key:'b', label:'Slots before', num:1}, {key:'c', label:'Slots after', num:1},
      {key:'bk', label:'Booked', num:1}, {key:'open', label:'Open', num:1},
      {key:'u', label:'Booked share', num:1, get:r => r.u == null ? null : r.u*1000 + r.bk, fmt:(v,r) => r.u >= 1 ? `<span class="pill bad">100% · stock-out</span>` : pct(r.u)},
    ], { sort:'u' });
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
  $('#heatView').onchange = drawHeat;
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
      {key:'solution_status', label:'Status', fmt:v => `<span class="pill ${v==='Optimal'?'good':'bad'}">${v}</span>`},
      {key:'forecast_demand', label:'Demand', num:1}, {key:'served_demand', label:'Served', num:1},
      {key:'demand_coverage', label:'Coverage', num:1, fmt:pct}, {key:'adjusted_revenue', label:'Adj. revenue', num:1, fmt:money},
      {key:'new_licenses', label:'Licenses', num:1}, {key:'added_slots', label:'Added slots', num:1}, {key:'added_cost', label:'Added cost', num:1, fmt:money},
      {key:'minimum_physician_utilization', label:'Min util.', num:1, fmt:pct},
      {key:'meets_85_percent_target', label:'85% target', fmt:(v,r) => r.solution_status !== 'Optimal' ? '–' : `<span class="pill ${v?'good':'bad'}">${v?'✓ met':'✗ missed'}</span>`},
    ]);
  }
  ['#sensType','#sensMetric'].forEach(s => $(s).onchange = draw); draw();
  $('#sensNotes').innerHTML = [
    ['info','Demand drives the extra-capacity decision', 'At p90 demand the model adds 171 slots (about $4,275/wk) and still leaves 222 appointments unmet; at p10 it adds none and buys no licenses. Surge pay is the lever that flexes with demand. Licenses barely change across cases.'],
    ['', 'The 85% utilization floor is fragile', 'The p50 / ×1.0 sensitivity run misses the 85% target (min 72.9%), while the headline Integrated scenario meets it at exactly 85.0%. See “Data & notes”: these two p50 runs disagree.'],
    ['', 'Capacity ×1.2 is infeasible', 'With 20% more physician time the model finds no solution. The most likely cause is that the 85% minimum-utilization rule can’t be met with that much supply. Worth checking whether the floor should be a soft target.'],
  ].map(([c,h,p]) => `<div class="callout ${c}"><h3>${h}</h3><p>${p}</p></div>`).join('');
}

/* ================= DATA ================= */
function data(){
  $('#caveats').innerHTML = [
    ['', 'Two different p50 / ×1.0 Integrated runs', 'The scenario summary (and the license, shift and added-capacity plans in this dashboard) show 2 licenses ($2,928), 12 added slots, 882 served, min utilization 85.0%. The p50 / ×1.0 row of both sensitivity files shows 3 licenses ($3,261), 13 added slots, 883 served, min utilization 72.9%. Confirm which run is the recommendation of record.'],
    ['', 'NY license shows no measurable marginal value', 'In license_marginal_value.csv, dropping the NY license for P1 changes neither appointments nor adjusted revenue. The FL license for P4 shows −2 appointments but protects $20/wk of revenue (≈33-week payback on $643).'],
    ['', '“Licensing Only” serves fewer patients than Baseline', '799 vs 806 served, while adjusted revenue is $30 higher. The objective trades volume for lower wait penalties, so check that this is intended.'],
    ['info', 'How “before” schedules were rebuilt', 'The minute-level schedule is the optimized one (slot totals match physician_utilization.csv). Before = optimized − added slots − slots moved in + slots moved out. The rebuilt hourly totals match the model’s demand-vs-capacity figure.'],
    ['info', 'Units & conventions', 'Slots are 15 minutes. Times are Pacific. License cost is amortized over 104 weeks for the weekly figure. Physicians are labelled P1–P8 by sorted ID; the 6 characters after “doc_” identify them.'],
  ].map(([c,h,p]) => `<div class="callout ${c}"><h3>${h}</h3><p>${p}</p></div>`).join('');
  table('#rosterTable', T.roster_audit, [
    {key:'doctor_id', label:'Physician', fmt:v => docs.includes(v) ? docLabel(v) : v.slice(0,14)+'…'},
    {key:'doctor_id', label:'Full ID', fmt:v => `<code>${v}</code>`},
    {key:'active_licenses', label:'Active licenses', num:1},
    {key:'included', label:'Included', fmt:v => `<span class="pill ${v?'good':'warn'}">${v?'yes':'no'}</span>`},
    {key:'reason', label:'Reason'},
  ]);
  const files = ['scenario_summary','state_results','selected_licenses','license_decisions','license_marginal_value','shift_reallocation_plan','added_capacity_plan','physician_utilization','demand_sensitivity','capacity_sensitivity','roster_audit'];
  $('#downloads').innerHTML = files.map(f => `<li><a href="data/${f}.csv" download>${f}.csv</a></li>`).join('');
}

showTab();
})();
