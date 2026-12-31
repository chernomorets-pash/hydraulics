import { Bench, SENSORS, checks, procedure, opposite, defaultControls, defaultSettings, PILOT_RANGE } from './engine.js';
import { TYPES, FIELDS, STARTERS, DANFOSS, DECODE, CONDITION } from './units.js';
import { init as init3d, CAMS } from './bench3d.js';
import { build, update, VIEWS, ITEMS, key } from './schematic.js';

import markup from './simulator.html?raw';
import css from './simulator.css?raw';
import { LOGO } from './logo.js';

// The hub's database also holds work orders, so the bench keeps to names of its own.
const COL = { units: 'benchUnits', tests: 'benchTests' };

/**
 * Builds the simulator inside `host`, which must already be on the page.
 * One per page: schematic.js keeps its drawing in module variables.
 */
export function createSimulator(host, { claude, workOrders = () => [], carried } = {}) {
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<style>${css}</style>${markup.replace('%LOGO%', LOGO)}`;

  const $ = i => root.getElementById(i), esc = s => String(s ?? '').replace(/[&<>"']/g, m => '&#' + m.charCodeAt(0) + ';'), copy = o => JSON.parse(JSON.stringify(o));
  // ---- units of measure: everything inside the engine is imperial
  let metric = false; try { metric = localStorage.benchMetric === '1'; } catch { }
  const K = { psi: ['psi', 'bar', .0689476, 0, 0], gpm: ['gpm', 'L/min', 3.78541, 1, 1], lbft: ['lb-ft', 'N·m', 1.35582, 0, 0], hp: ['HP', 'kW', .7457, 1, 1], temp: ['°F', '°C', 0, 0, 0], rpm: ['rpm', 'rpm', 1, 0, 0], cc: ['cc/rev', 'cc/rev', 1, 1, 1], pct: ['%', '%', 1, 1, 1], '': ['', '', 1, 0, 0] };
  const conv = (v, k) => !metric ? v : k === 'temp' ? (v - 32) / 1.8 : v * K[k][2], back = (v, k) => !metric ? v : k === 'temp' ? v * 1.8 + 32 : v / K[k][2];
  const unitOf = k => K[k][metric ? 1 : 0];
  const num = (v, k) => { let x = conv(v, k), d = K[k][3]; if (k === 'gpm') d = Math.abs(x) < 1 ? 2 : 1; if (k === 'psi' && !metric && Math.abs(x) < 20) d = 1; if (k === 'psi' && metric) d = Math.abs(x) < 20 ? 1 : 0; if (Math.abs(x) < 0.005) x = 0; return x.toFixed(x === 0 ? 0 : d); };
  const fmt = (v, k, bare) => num(v, k) + (bare ? '' : ' ' + unitOf(k));

  // ---- state
  let saved = [], tests = [], db = null, dbState = 'wait', tab = 'Controls', view = 'auto', hidden = null, latched = {}, hold = {}, points = [], meta = { wo: '', serial: '', note: '' }, hist = [];
  const b = new Bench(copy(DANFOSS[0]));
  const demo = { cl: { power: 1, vfd: 1, speed: 1800, clOn: 1, clP: 2500, cmd: 70, flush: 1 }, ol: { power: 1, vfd: 1, speed: 1800, olOn: 1, olP: 1500 }, mot: { power: 1, mode: 'motor', vfd: 1, motorSel: 'A', maxMotorP: 4000, motorSpeed: 45, motorLoad: 80 }, pvg: { power: 1, valveOn: 1, lsP: 3500, p120: 'A', f120: 40, pve: 25, workPort: 'load', olOn: 1, olP: 1000 } };
  function ready(kind) { if (kind === 'demo') hist = []; // demo = running, start = everything on and loads at zero
    const t = b.u.type, d = demo[t]; Object.assign(b.c, defaultControls());
    const truthy = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === 1 ? true : v]));
    if (t !== 'pvg') b.c.dir = opposite(b.u.rotation); if (t === 'mot') b.c.mode = 'motor';
    if (kind === 'demo') Object.assign(b.c, truthy(d));
    if (kind === 'demo' && t === 'cl' && b.u.control === 'hydraulic') { b.c.pil[0] = { on: true, p: Math.min(250, .7 * (b.u.ctlEnd - b.u.ctlStart) + b.u.ctlStart) }; }
    if (kind === 'start') { b.c.power = true; if (t === 'cl') b.c.clOn = true; if (t === 'ol') b.c.olOn = true; if (t === 'mot') b.c.maxMotorP = 1000; if (t === 'pvg') b.c.valveOn = true; }
    b.reset(); if (kind === 'demo') for (let i = 0; i < 300; i++) { b.step(.05); if (i % 5 === 0 && i > 60) hist.push(TR().map(f => f ? f[1](b) : 0)); }
  }
  function pilots(d) { const u = b.u, p = Math.min(250, Math.round(u.ctlStart + (u.ctlEnd - u.ctlStart) * Math.abs(d) + (Math.abs(d) === 1 ? 10 : 0))); b.c.pil[0] = { on: d > 0, p: d > 0 ? p : 25 }; b.c.pil[1] = { on: d < 0, p: d < 0 ? p : 25 }; }
  function loadUnit(u, keep) { b.setUnit(copy(u)); latched = {}; hold = {}; points = []; hidden = null; hist = []; if (!keep) ready('demo'); view = 'auto'; renderAll(); }

  // ---- controls
  const run = (o, p) => p.split('.').reduce((a, k) => a[k], o);
  const setP = (root, p, v) => { const a = p.split('.'), l = a.pop(); (a.length ? run(root, a.join('.')) : root)[l] = v; };
  const lit = (p, t, c, cls) => ({ k: 'lit', p, t, c, cls }), seg = (p, t, o) => ({ k: 'seg', p, t, o }), pot = (p, t, kind, lo, hi, st, h) => ({ k: 'pot', p, t, kind, lo, hi, st, h });
  const pilot = i => [lit(`pil.${i}.on`, `Pilot ${i + 1} enable`), pot(`pil.${i}.p`, `Pilot ${i + 1} pressure`, 'psi', ...PILOT_RANGE[i], 5)];
  function layout() {
    const t = b.u.type, hy = b.u.control === 'hydraulic', dir = seg('dir', 'Unit direction (VFD turns opposite)', [['CCW', 'CW'], ['CW', 'CCW']]), G = [];
    G.push(['', [lit('power', 'On / off'), lit('estop', 'E-stop', '', 'es'), ...(t === 'pvg' ? [lit('valveOn', 'Valve enable')] : [lit('vfd', 'VFD enable')]), lit('plate', 'Plate enable')]]);
    if (t === 'cl' || t === 'ol') G.push(['Drive', [seg('mode', 'Mode selector', [['motor', 'Motor'], ['pump', 'Pump']]), dir, pot('speed', 'Drive speed', 'rpm', 0, 2300, 10)]]);
    if (t === 'cl') {
      G.push(['Pump command', hy ? [...pilot(0), ...pilot(1), ...[['Neutral', 0], ['Half A', .5], ['Full A', 1], ['Half B', -.5], ['Full B', -1]].map(([t, d]) => ({ k: 'act', t, f: () => pilots(d) }))] : [pot('cmd', 'Control signal, B − / A +', 'pct', -100, 100, 1), { k: 'act', t: 'Neutral', f: () => b.c.cmd = 0 }]]);
      G.push(['Closed loop load', [lit('clOn', 'Closed loop load enable'), lit('flush', 'Flushing on'), pot('clP', 'Closed loop pressure', 'psi', 0, 5400, 50)]]);
    }
    if (t === 'ol') G.push(['Open loop load', [lit('olOn', 'Open loop load enable'), seg('lsLine', 'Pump LS line', [[true, 'Load'], [false, 'Vented']]), pot('olP', 'Open loop pressure', 'psi', 0, 5400, 50)]]);
    if (t === 'mot') {
      G.push(['Oil to the motor', [seg('mode', 'Mode selector', [['motor', 'Motor'], ['pump', 'Pump']]), seg('motorSel', 'Motor enable', [['A', 'A'], ['off', 'Off'], ['B', 'B']]), pot('motorSpeed', 'Motor speed (PVG stroke)', 'pct', 0, 100, 1), pot('maxMotorP', 'Max motor pressure', 'psi', 0, 5000, 50), pot('s:backP', 'Back pressure valve (51)', 'psi', 0, 500, 5)]]);
      G.push(['Load on the shaft', [dir, pot('motorLoad', 'Motor load (VFD holdback)', 'lbft', 0, 420, 5), ...(b.u.dispMin < b.u.disp ? [pot('cmd', 'Displacement command, 0 = max', 'pct', 0, 100, 1)] : [])]]);
    }
    if (t === 'pvg') {
      G.push(['Supply from the bench valve', [seg('p120', 'PVG120', [['A', 'A'], ['off', 'Off'], ['B', 'B']]), pot('f120', 'PVG120 flow', 'pct', 0, 100, 1), seg('p32', 'PVG32', [['A', 'A'], ['off', 'Off'], ['B', 'B']]), pot('f32', 'PVG32 flow', 'pct', 0, 100, 1), pot('lsP', 'Pressure control', 'psi', 0, 5000, 50)]]);
      G.push(['Valve on test', [pot('pve', 'PVE signal, share of supply', 'pct', 25, 75, .5), { k: 'act', t: 'Neutral, 50%', f: () => b.c.pve = 50 }, { k: 'act', t: 'Full A, 25%', f: () => b.c.pve = 25 }, { k: 'act', t: 'Full B, 75%', f: () => b.c.pve = 75 }, seg('workPort', 'Work port goes to', [['blocked', 'Plug'], ['load', 'Load valve']]), ...(b.c.workPort === 'load' ? [lit('olOn', 'Open loop load enable'), pot('olP', 'Open loop pressure', 'psi', 0, 5400, 50)] : [])]]);
    }
    if (t !== 'pvg') G.push(['Mounting plate', [seg('slide', 'Slide lever', [[1, 'In'], [0, 'Out']]), seg('cover', 'Cover lever', [[1, 'Up'], [0, 'Down']])]]);
    G.push(['Hoses and valves', [...(b.u.model === 's90' ? [seg('servoPort', 'Servo gauge hose', [['M4', 'M4'], ['M5', 'M5']]), seg('deHose', 'Charge filter, D to E', [[true, 'Joined'], [false, 'Off']])] : []), ...(t !== 'pvg' ? [seg('caseHose', 'Case drain hose', [[1, 'CD1'], [2, 'CD2']])] : []), ...(t === 'cl' || t === 'ol' ? [seg('suction', 'Suction valve handle', [[true, 'Level, open'], [false, 'Up, closed']]), seg('tankValve', 'Tank suction valve', [[true, 'Open'], [false, 'Closed']])] : [seg('lindeSuction', 'Linde suction valve', [[true, 'Open'], [false, 'Closed']])]), seg('t:', 'Clock for oil heating', [[1, '1×'], [10, '10×'], [60, '60×']])]]);
    const used = t === 'cl' && hy ? [2, 3, 4] : [0, 1, 2, 3, 4];
    G.push(['Spare pilot stations', used.flatMap(pilot)]);
    return G;
  }
  const path = p => p.startsWith('f:') ? [b.f, p.slice(2)] : p === 't:' ? [b, 'thermal'] : p.startsWith('s:') ? [b.s, p.slice(2)] : [b.c, p], getv = p => run(...path(p)), setv = (p, v) => setP(...path(p), v);
  let reg = [];
  let pre = 'c-'; const id = p => pre + p.replace(/\W+/g, '-');
  function ctlHTML(c) {
    if (c.k === 'pot') return `<div class="pot"><label for="${id(c.p)}">${c.t} <span class="mut">${unitOf(c.kind)}</span></label><input type="number" id="${id(c.p)}-n" aria-label="${c.t}, exact" step="any" inputmode="decimal"><input type="range" id="${id(c.p)}" min="${c.lo}" max="${c.hi}" step="${c.st}"></div>`;
    if (c.k === 'seg') return `<div class="sg"><span id="${id(c.p)}-l">${c.t}</span><div role="group" aria-labelledby="${id(c.p)}-l">${c.o.map(([v, t], i) => `<button data-p="${c.p}" data-i="${i}">${t}</button>`).join('')}</div></div>`;
    return '';
  }
  function mount(el, groups, px = 'c-') { pre = px; try { mountIn(el, groups); } finally { pre = 'c-'; } }
  function mountIn(el, groups) {
    el.innerHTML = groups.map(([h, cs], gi) => { const L = cs.filter(c => c.k === 'lit'), A = cs.filter(c => c.k === 'act'); return `<section class="gp">${h ? `<h3>${h}</h3>` : ''}${L.length ? `<div class="lit">${L.map(c => `<button data-l="${c.p}" class="${c.cls || ''}">${c.t}</button>`).join('')}</div>` : ''}${cs.map(ctlHTML).join('')}${A.length ? `<div class="row">${A.map(c => `<button data-a="${gi}.${cs.indexOf(c)}">${c.t}</button>`).join('')}</div>` : ''}</section>`; }).join('');
    const flat = groups.flatMap(g => g[1]); reg = reg.filter(r => r.el.isConnected);
    flat.forEach(c => {
      if (c.k === 'pot') {
        const r = el.querySelector('#' + id(c.p)), n = el.querySelector('#' + id(c.p) + '-n');
        r.oninput = () => { setv(c.p, +r.value); sync(); }; const go = () => { if (n.value !== '') setv(c.p, Math.min(c.hi, Math.max(c.lo, back(+n.value, c.kind)))); sync(); }; n.onchange = go; n.onkeydown = e => { if (e.key === 'Enter') { go(); n.select(); } };
        reg.push({ el: r, f: () => { const v = getv(c.p); if (+r.value !== v) r.value = v; if (root.activeElement !== n) { const s = String(+conv(v, c.kind).toFixed(metric && c.kind === 'psi' ? 0 : c.st < 1 || metric ? 1 : 0)); if (n.value !== s) n.value = s; } } });
      }
      if (c.k === 'seg') el.querySelectorAll(`[data-p="${c.p}"]`).forEach(x => { const v = c.o[+x.dataset.i][0]; x.onclick = () => { setv(c.p, v); if (c.p === 'workPort') renderPane(); sync(); }; reg.push({ el: x, f: () => x.setAttribute('aria-pressed', getv(c.p) === v) }); });
      if (c.k === 'lit') { const x = el.querySelector(`[data-l="${c.p}"]`); x.onclick = () => { setv(c.p, !getv(c.p)); if (c.p === 'vfd' && !b.c.vfd || c.p === 'estop') b.reset(); sync(); }; reg.push({ el: x, f: () => x.setAttribute('aria-pressed', !!getv(c.p)) }); }
    });
    el.querySelectorAll('[data-a]').forEach(x => { const [g, i] = x.dataset.a.split('.'); x.onclick = () => { groups[g][1][i].f(); sync(); }; });
  }
  // 3D bench: same control definitions, looked up by path
  const DEF = {}; function defs() { const t = b.u, all = []; for (const type of ['cl', 'ol', 'mot', 'pvg']) { b.u = { ...STARTERS.find(x => x.type === type), control: type === 'cl' ? 'electric' : 'fixed displacement', dispMin: 1 }; const w = b.c.workPort; b.c.workPort = 'load'; layout().flatMap(g => g[1]).forEach(c => { if (c.k === 'pot') DEF[type === 'mot' && c.p === 'cmd' ? 'mcmd' : c.p] = c; }); b.c.workPort = w; } b.u = t; }
  let v3 = null, cam3 = 'Bench', stage = 'Both', inside = true, names = true;
  function card(c) {
    const el = $('k3b'), d = c.d; if (c.k === 'pot' || c.k === 'joy') { const acts = c.path === 'cmd' && b.u.type === 'cl' ? [{ k: 'act', t: 'Neutral', f: () => b.c.cmd = 0 }, { k: 'act', t: 'Full A', f: () => b.c.cmd = 100 }, { k: 'act', t: 'Full B', f: () => b.c.cmd = -100 }] : c.path === 'pve' ? [{ k: 'act', t: 'Neutral', f: () => b.c.pve = 50 }, { k: 'act', t: 'Full A', f: () => b.c.pve = 25 }, { k: 'act', t: 'Full B', f: () => b.c.pve = 75 }] : []; mount(el, [['', [d, ...acts]]], 'k-'); sync(); $('k3').hidden = false; }
    else if ($('k3b').dataset.say !== '1') $('k3').hidden = true;
  }
  let sayT; const say3 = s => { const el = $('k3b'); el.innerHTML = `<p>${esc(s)}</p>`; el.dataset.say = '1'; $('k3').hidden = false; clearTimeout(sayT); sayT = setTimeout(() => { if (el.dataset.say === '1') { $('k3').hidden = true; } el.dataset.say = ''; }, 5000); };
  const js = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = no; document.head.append(s); });
  async function start3d() {
    $('k3x').onclick = () => $('k3').hidden = true;
    try {
      await js('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'); await js('https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js'); try { await Promise.race([document.fonts.load('600 40px Barlow'), new Promise(r => setTimeout(r, 1500))]); } catch { } defs();
      v3 = init3d($('d3'), { b, def: DEF, fmt, tip: $('tip3'), still: () => slow.matches, pick, card, say: say3, show: (d, v) => fmt(v, d.kind), get: getv, set: (p, v) => { setv(p, v); if (p === 'vfd' && !v || p === 'estop') b.reset(); sync(); } });
      $('ld').hidden = true; drawCams();
    } catch (e) { console.error(e); $('ld').textContent = 'The 3D bench could not start in this browser. The schematic and the control panel still work.'; if (stage === 'Both') { stage = 'Schematic'; drawMode(); } }
  }
  function drawCams() { $('cams').innerHTML = Object.keys(CAMS).map(n => `<button aria-pressed="${n === cam3}" data-n="${n}">${n}</button>`).join('') + `<button aria-pressed="${inside}" data-x="1">See inside</button>` + (b.u.model === 's90' ? `<button aria-pressed="${names}" data-y="1">Port names</button>` : ''); [...$('cams').children].forEach(x => x.onclick = () => { if (x.dataset.y) { names = !names; v3.names(names); } else if (x.dataset.x) { inside = !inside; v3.xray(inside); } else { cam3 = x.dataset.n; v3.view(cam3); } drawCams(); }); }
  function drawMode() { $('stg').dataset.m = stage; $('mode').innerHTML = ['3D bench', 'Schematic', 'Both'].map(m => `<button aria-pressed="${m === stage}">${m}</button>`).join(''); [...$('mode').children].forEach((x, i) => x.onclick = () => { stage = ['3D bench', 'Schematic', 'Both'][i]; drawMode(); }); setTimeout(setView, 0); }
  $('side').onclick = () => { const open = $('app').classList.toggle('noside'); $('side').setAttribute('aria-expanded', !open); $('side').textContent = open ? 'Test sheet and settings' : 'Close side panel'; setTimeout(setView, 0); };
  function sync() { reg.forEach(r => r.el.isConnected && r.f()); }

  // ---- wrench settings
  const SET = {
    kidneyRelief: pot('s:kidneyRelief', 'Kidney relief (20)', 'psi', 20, 200, 5), pilotRelief: pot('s:pilotRelief', 'Pilot relief (25)', 'psi', 100, 1000, 10), flushRelief: pot('s:flushRelief', 'Flushing relief (58)', 'psi', 100, 500, 5), backP: pot('s:backP', 'Motor back pressure (51)', 'psi', 0, 500, 5),
    pvgMain: pot('s:pvgMain', 'Bench PVG main relief (53)', 'psi', 1000, 6000, 50), lindeLS: pot('s:lindeLS', 'Linde LS margin (38)', 'psi', 150, 500, 10), lindeHP: pot('s:lindeHP', 'Linde horsepower limit (38)', 'hp', 20, 125, 5), loadSafety: pot('s:loadSafety', 'Load valve safety relief', 'psi', 2000, 5400, 50), standby: pot('s:standby', 'Load valve standby pressure', 'psi', 40, 300, 10),
    oil: seg('s:oil', 'Oil grade', [[32, 'AW32'], [46, 'AW46']]),
    ambient: pot('s:ambient', 'Shop temperature', 'temp', 32, 110, 1), cooler: seg('s:cooler', 'Cooler fan (8)', [[true, 'On'], [false, 'Off']]), clogCL: pot('s:clogCL', 'Closed loop filter dirt (64)', 'pct', 0, 100, 5), clogOL: pot('s:clogOL', 'Open loop filter dirt (44)', 'pct', 0, 100, 5), clogCase: pot('s:clogCase', 'Case filter dirt (65)', 'pct', 0, 100, 5), clogLinde: pot('s:clogLinde', 'Linde filter dirt (40)', 'pct', 0, 100, 5)
  };
  const PAPERS = [['Pilot 1 and 2 range', 'Drawing and parts list: 25 to 250 psi. Manual text: 50 to 485.', '25 to 250'], ['Kidney relief', 'Manual text 100 psi, as-built drawing 90.', '100'], ['Flushing relief', 'Manual 250 psi, function list about 285, as-built drawing 230.', '250'], ['Linde LS margin', 'Manual text 300 psi, as-built drawing 250.', '300'], ['Open loop load safety', 'Manual text 5000 psi, as-built drawing 5400.', '5000'], ['Open loop flow meter FM5', 'Sensor list says 6000 psi. Webtec rates the CT800-F-S-3 body at 3000 psi.', 'After the load valve, low pressure'], ['Unit direction', 'The screen shows the unit turning opposite to the VFD (VFD CW, PMP/MTR CCW).', 'Same as the screen'], ['Motor speed flow reading', 'Function list says it reads on the open loop meter. Wire list has a Linde meter in that line.', 'Linde meter FM4']];

  // ---- right hand tabs
  const TABS = ['Controls', 'Unit', 'Test sheet', 'Bench'];
  function renderPane() {
    $('tabs').innerHTML = TABS.map(t => `<button role="tab" aria-selected="${t === tab}">${t}</button>`).join('');
    [...$('tabs').children].forEach((x, i) => x.onclick = () => { tab = TABS[i]; renderPane(); });
    const p = $('pane');
    if (tab === 'Controls') { p.innerHTML = `<section class="gp row"><button id="pStart">Ready to start, loads at zero</button><button id="pDemo">Running example</button></section><div id="cc"></div>`; $('pStart').onclick = () => { ready('start'); renderPane(); }; $('pDemo').onclick = () => { ready('demo'); renderPane(); }; mount($('cc'), layout()); }
    if (tab === 'Unit') unitTab(p);
    if (tab === 'Test sheet') testTab(p);
    if (tab === 'Bench') {
      p.innerHTML = `<div id="bs"></div><section class="gp"><h3>Where the bench papers disagree</h3><p class="mut">Check these on the real bench. The simulator starts with the value on the right, and most can be changed above.</p><div class="scroll"><table><tbody>${PAPERS.map(x => `<tr><td style="white-space:normal;text-align:left"><b>${x[0]}</b><br>${x[1]}</td><td style="white-space:normal;min-width:96px">${x[2]}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="gp"><h3>What is calculated, what is assumed</h3><p>Flow, torque, leakage, load and relief behaviour are calculated from the unit profile and the bench manual. Oil is AW32, as on your tank, with viscosity from the Webtec table, so leakage changes with temperature.</p><p>These are my estimates, because the papers give no number: load valve standby, line and filter pressure drop, relief slopes, cooler capacity, servo pressure, loop temperature and how fast wear raises leakage. Do not set a real unit from them.</p></section>`;
      mount($('bs'), [['Relief and pump settings', ['flushRelief', 'backP', 'loadSafety', 'standby', 'lindeLS', 'lindeHP', 'pvgMain', 'pilotRelief', 'kidneyRelief'].map(k => SET[k])], ['Filters and cooling', ['clogCL', 'clogOL', 'clogCase', 'clogLinde', 'cooler', 'oil', 'ambient'].map(k => SET[k]).concat([{ k: 'act', t: 'Back to manual settings', f: () => Object.assign(b.s, defaultSettings()) }])]]);
    }
    sync();
  }
  // ---- unit profile
  function unitTab(p) {
    const u = b.u, mine = saved.some(x => x.id === u.id), F = FIELDS[u.type];
    const cond = hidden ? `<p>One fault is hidden in this unit. Run the test, then pick what you think it is.</p><div class="row" id="guess">${CONDITION[u.type].map(([k, t]) => `<button data-g="${k}">${t}</button>`).join('')}</div><p id="gOut" aria-live="polite"></p>` : `<div id="cond"></div>`;
    p.innerHTML = `<section class="gp"><h3>Condition of the unit</h3>${cond}<div class="row"><button id="hide">${hidden ? 'Hide another fault' : 'Hide a fault for me to find'}</button><button id="good">Like new</button></div></section>
    <section class="gp"><h3>Unit profile</h3><p class="mut">${mine ? 'Your saved profile.' : DANFOSS.some(x => x.id === u.id) ? 'Built from Danfoss documents. Save it as your own to change the numbers.' : 'Starter with made-up typical numbers, not factory data. Type in the numbers from the unit\'s service manual and save it as your own.'}</p>${DECODE[u.code] ? `<details open><summary><b>${esc(u.code)}</b></summary><table><tbody>${DECODE[u.code].map(([c, t]) => `<tr><td><b>${c}</b></td><td style="white-space:normal;text-align:left">${t}</td></tr>`).join('')}</tbody></table></details>` : ''}
    <form id="uf" class="fg"><label class="w">Name<input id="f-name" value="${esc(u.name)}" maxlength="80"></label><label class="w">Type<select id="f-type">${Object.entries(TYPES).map(([k, t]) => `<option value="${k}"${k === u.type ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
    ${F.map(([k, t, kind, lo, hi]) => `<label>${t}${Array.isArray(kind) ? `<select id="f-${k}">${kind.map(o => `<option${o === u[k] ? ' selected' : ''}>${o}</option>`).join('')}</select>` : ` <span><span class="mut">${unitOf(kind)}</span><input id="f-${k}" type="number" step="any" inputmode="decimal" value="${+conv(u[k] ?? STARTERS.find(x => x.type === u.type)[k], kind).toFixed(2)}"></span>`}</label>`).join('')}
    <label class="w">Source of these numbers<input id="f-src" value="${esc(u.src || '')}" placeholder="Manual number, page" maxlength="240"></label></form><p id="uOut" class="mut" aria-live="polite"></p>
    <div class="row"><button id="uTry">Try without saving</button><button id="uSave">${mine ? 'Save changes' : 'Save as my unit'}</button>${mine ? '<button id="uDel">Delete</button>' : ''}</div></section>
    <section class="gp"><h3>Move profiles in and out</h3><p class="mut">Copy this text to keep a profile elsewhere, or paste one here and load it.</p><textarea id="uj" rows="5" aria-label="Profile as text" spellcheck="false">${esc(JSON.stringify(u))}</textarea><div class="row" style="margin-top:8px"><button id="ujC">Copy</button><button id="ujL">Load pasted text</button></div><p id="ujO" class="mut" aria-live="polite"></p></section>`;
    if (!hidden) mount($('cond'), [['', CONDITION[u.type].map(([k, t]) => { if (b.f[k] === undefined) b.f[k] = 0; return { k: 'pot', p: 'f:' + k, t, kind: 'pct', lo: 0, hi: 100, st: 1 }; })]]);
    $('good').onclick = () => { b.f = {}; hidden = null; latched = {}; renderPane(); };
    $('hide').onclick = () => { const o = CONDITION[u.type].filter(([k]) => !(k === 'shockLeak' && !u.shockA && !u.shockB) && !(k === 'flushOpen' && !u.flushSet)); hidden = o[Math.floor(Math.random() * o.length)][0]; b.f = { [hidden]: 50 + Math.round(Math.random() * 35) }; latched = {}; renderPane(); };
    if (hidden) $('guess').onclick = e => { const g = e.target.dataset.g; if (!g) return; const t = CONDITION[u.type].find(x => x[0] === hidden); $('gOut').textContent = g === hidden ? `Right: ${t[1].toLowerCase()}, ${b.f[hidden]}%. Press Like new to clear it.` : 'Not that one. What do charge, case flow and efficiency do as you load it?'; if (u.type === 'pvg' && g !== hidden) $('gOut').textContent = 'Not that one. Compare both ports, blocked and flowing.'; };
    const read = () => { const o = { id: u.id, type: $('f-type').value, name: $('f-name').value.trim() || 'Unnamed unit', src: $('f-src').value.trim(), ...(u.model && $('f-type').value === u.type ? { model: u.model, code: u.code } : {}) }, bad = []; for (const [k, t, kind, lo, hi] of F) { if (Array.isArray(kind)) { o[k] = $('f-' + k).value; continue; } const v = back(parseFloat($('f-' + k).value), kind); if (!(v >= lo - 1e-6 && v <= hi + 1e-6)) bad.push(`${t}: use ${+conv(lo, kind).toFixed(1)} to ${+conv(hi, kind).toFixed(1)} ${unitOf(kind)}`); o[k] = v; } if (o.type === 'cl' && o.ctlEnd <= o.ctlStart) bad.push('Full stroke pressure must be above control start'); if (o.type === 'mot' && o.dispMin > o.disp) bad.push('Min displacement cannot be above max'); if (bad.length) { $('uOut').textContent = bad.join('. ') + '.'; return null; } return o; };
    $('f-type').onchange = () => { const s = STARTERS.find(x => x.type === $('f-type').value); loadUnit({ ...s, id: 'draft', name: 'New ' + TYPES[s.type].toLowerCase() }); };
    $('uf').onsubmit = e => { e.preventDefault(); $('uTry').click(); };
    $('uTry').onclick = () => { const o = read(); if (o) { b.u = o; latched = {}; renderUnits(); $('uOut').textContent = 'Running with these numbers. Not saved.'; } };
    $('uSave').onclick = async () => { const o = read(); if (!o) return; if (!mine) o.id = 'u' + Date.now().toString(36); $('uOut').textContent = 'Saving…'; const ok = await store('units', o.id, o); b.u = copy(o); const i = saved.findIndex(x => x.id === o.id); i < 0 ? saved.push(o) : saved[i] = o; renderUnits(); renderPane(); $('uOut').textContent = ok; };
    if (mine) { let sure = 0; $('uDel').onclick = async () => { if (!sure) { sure = 1; $('uDel').textContent = 'Press again to delete'; return; } await erase('units', u.id); saved = saved.filter(x => x.id !== u.id); loadUnit(STARTERS.find(x => x.type === u.type)); }; }
    $('ujC').onclick = async () => { try { await navigator.clipboard.writeText($('uj').value); $('ujO').textContent = 'Copied.'; } catch { $('uj').select(); $('ujO').textContent = 'Copy was refused. The text is selected, use your own copy command.'; } };
    $('ujL').onclick = () => { try { const o = JSON.parse($('uj').value); if (!TYPES[o.type]) throw 0; const base = STARTERS.find(x => x.type === o.type), n = { ...base }; for (const [k, , kind] of FIELDS[o.type]) if (Array.isArray(kind) ? kind.includes(o[k]) : Number.isFinite(o[k])) n[k] = o[k]; n.name = String(o.name || 'Pasted unit').slice(0, 80); n.src = String(o.src || '').slice(0, 160); n.id = 'draft'; if (o.model === 's90' && o.type === 'cl') { n.model = 's90'; n.code = String(o.code || '').slice(0, 60); } loadUnit(n); $('ujO').textContent = 'Loaded. Check the numbers, then save it.'; } catch { $('ujO').textContent = 'That text is not a unit profile. It needs at least a type: cl, ol, mot or pvg.'; } };
  }
  // ---- test sheet
  const COLS = { cl: [['rpm', 'rpm', 'Speed'], ['PT1', 'psi', 'A'], ['PT2', 'psi', 'B'], ['PT15', 'psi', 'Charge'], ['FM6', 'gpm', 'Loop flow'], ['caseQ', 'gpm', 'Case flow'], ['PT11', 'psi', 'Case'], ['disp', 'cc', 'Displ.'], ['ve', 'pct', 'Vol. eff.'], ['torque', 'lbft', 'Torque'], ['hp', 'hp', 'Power'], ['TT', 'temp', 'Oil']],
    ol: [['rpm', 'rpm', 'Speed'], ['PT3', 'psi', 'Pressure'], ['FM5', 'gpm', 'Flow'], ['caseQ', 'gpm', 'Case flow'], ['PT11', 'psi', 'Case'], ['disp', 'cc', 'Displ.'], ['ve', 'pct', 'Vol. eff.'], ['torque', 'lbft', 'Torque'], ['hp', 'hp', 'Power'], ['TT', 'temp', 'Oil']],
    mot: [['rpm', 'rpm', 'Speed'], ['PT4', 'psi', 'A'], ['PT5', 'psi', 'B'], ['FM4', 'gpm', 'Flow in'], ['caseQ', 'gpm', 'Case flow'], ['PT11', 'psi', 'Case'], ['disp', 'cc', 'Displ.'], ['ve', 'pct', 'Vol. eff.'], ['torque', 'lbft', 'Torque'], ['hp', 'hp', 'Power'], ['TT', 'temp', 'Oil']],
    pvg: [['pve', 'pct', 'Signal'], ['PT4', 'psi', 'P'], ['workP', 'psi', 'Work port'], ['FM5', 'gpm', 'Port flow'], ['FM4', 'gpm', 'Supply'], ['FM1', 'gpm', 'Leakage'], ['PT12', 'psi', 'Return'], ['TT', 'temp', 'Oil']] };
  const snap = () => { const r = { ...b.r, caseQ: b.c.caseHose === 1 ? b.r.FM2 : b.r.FM3, pve: b.c.pve }, o = {}; COLS[b.u.type].forEach(([k]) => o[k] = r[k] === null || r[k] === undefined ? null : +r[k].toFixed(3)); return o; };
  const cell = (v, k) => v === null || v === undefined ? '–' : num(v, k);
  const tableHTML = (type, pts) => `<div class="scroll"><table><thead><tr><th>#</th>${COLS[type].map(c => `<th>${c[2]}<br><span class="mut">${unitOf(c[1])}</span></th>`).join('')}</tr></thead><tbody>${pts.map((q, i) => `<tr><td>${i + 1}</td>${COLS[type].map(c => `<td>${cell(q[c[0]], c[1])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  function testTab(p) {
    p.innerHTML = `<section class="gp"><h3>Procedure</h3><ol class="st" id="steps"></ol></section><section class="gp"><h3>Checks against the profile</h3><p class="mut">Each result locks in when its test condition holds for two seconds.</p><ul class="ck" id="ck"></ul><button id="ckR">Clear results</button></section>
    <section class="gp"><h3>Test points</h3><div class="row"><button id="pt">Record point</button><button id="ptU"${points.length ? '' : ' disabled'}>Remove last</button></div><div id="pts">${points.length ? tableHTML(b.u.type, points) : '<p class="mut">No points yet. Settle the bench, then record.</p>'}</div>
    <div class="fg" style="margin-top:12px"><label>Work order<input id="m-wo" list="m-wos" value="${esc(meta.wo)}" maxlength="40"><datalist id="m-wos">${workOrders().map(o => `<option value="${esc(o.wo)}">${esc(o.client)}</option>`).join('')}</datalist></label><label>Serial number<input id="m-serial" value="${esc(meta.serial)}" maxlength="60"></label><label class="w">Note<input id="m-note" value="${esc(meta.note)}" maxlength="300"></label></div>
    <div class="row" style="margin-top:10px"><button id="tS">Save test</button><button id="tC">Copy as CSV</button><button id="tD" hidden>Download CSV</button></div><p id="tO" class="mut" aria-live="polite"></p></section>
    <section class="gp"><h3>Saved tests</h3><div id="tl"></div></section>`;
    for (const k of ['wo', 'serial', 'note']) $('m-' + k).oninput = e => meta[k] = e.target.value;
    $('ckR').onclick = () => { latched = {}; hold = {}; live(true); };
    $('pt').onclick = () => { points.push(snap()); renderPane(); }; $('ptU').onclick = () => { points.pop(); renderPane(); };
    const csv = () => { const q = s => `"${String(s ?? '').replace(/"/g, '""')}"`, C = COLS[b.u.type]; return [['Unit', b.u.name], ['Work order', meta.wo], ['Serial', meta.serial], ['Note', meta.note], ['Source', 'Simulated']].map(r => r.map(q).join(',')).concat('', ['Point', ...C.map(c => `${c[2]} (${unitOf(c[1])})`)].map(q).join(','), points.map((o, i) => [i + 1, ...C.map(c => o[c[0]] == null ? '' : num(o[c[0]], c[1]))].join(',')), '', 'Check,Result,Value', Object.entries(latched).map(([k, v]) => [q(k), v.ok ? 'Pass' : 'Fail', q(fmt(v.val, v.kind))].join(','))).flat().join('\r\n'); };
    $('tC').onclick = async () => { try { await navigator.clipboard.writeText(csv()); $('tO').textContent = 'Copied. Paste it into a sheet.'; } catch { $('tO').textContent = 'Copy was refused by the browser.'; } };
    claude?.use('downloads').then(d => { const x = $('tD'); if (!d || !x) return; x.hidden = false; x.onclick = async () => { try { await d.save({ filename: `bench-test-${(meta.wo || 'points').replace(/\W+/g, '-')}.csv`, data: csv() }); } catch { $('tO').textContent = 'The download was not saved.'; } }; }).catch(() => { });
    $('tS').onclick = async () => { if (!points.length && !Object.keys(latched).length) { $('tO').textContent = 'Record a point or finish a check first.'; return; } const o = { id: 't' + Date.now().toString(36), at: Date.now(), type: b.u.type, unit: b.u.name, ...meta, points, checks: Object.entries(latched).map(([name, v]) => ({ name, ...v })), simulated: true }; $('tO').textContent = 'Saving…'; const m = await store('tests', o.id, o); tests.unshift(copy(o)); drawTests(); if ($('tO')) $('tO').textContent = m; };
    drawTests(); live(true);
  }
  function drawTests() {
    const el = $('tl'); if (!el) return;
    el.innerHTML = tests.length ? tests.map((t, i) => `<details class="gp"><summary>${esc(t.unit)}${t.wo ? ', WO ' + esc(t.wo) : ''}<br><span class="mut">${new Date(+t.at).toLocaleString()}, ${(t.points || []).length} points, ${(t.checks || []).filter(c => !c.ok).length} failed checks</span></summary>${t.serial || t.note ? `<p>${esc([t.serial && 'Serial ' + t.serial, t.note].filter(Boolean).join('. '))}</p>` : ''}${(t.checks || []).map(c => `<p>${c.ok ? 'Pass' : 'Fail'}: ${esc(c.name)}, ${esc(fmt(+c.val || 0, K[c.kind] ? c.kind : ''))}</p>`).join('')}${COLS[t.type] && t.points?.length ? tableHTML(t.type, t.points.map(q => Object.fromEntries(Object.entries(q).map(([k, v]) => [k, v === null ? null : +v])))) : ''}<button data-d="${i}">Delete test</button></details>`).join('') : `<p class="mut">${dbState === 'wait' ? 'Loading…' : 'Nothing saved yet.'}</p>`;
    el.querySelectorAll('[data-d]').forEach(x => x.onclick = async () => { if (!x.dataset.s) { x.dataset.s = 1; x.textContent = 'Press again to delete'; return; } const t = tests[+x.dataset.d]; await erase('tests', t.id); tests = tests.filter(q => q !== t); drawTests(); });
  }
  function latch(dt) { for (const k of checks(b)) { if (k.ok === null) { hold[k.name] = 0; continue; } hold[k.name] = (hold[k.name] || 0) + dt; if (hold[k.name] > 2) latched[k.name] = { ok: k.ok, val: +k.val, kind: k.kind }; } }
  let sig = '';
  function live(force) {
    if (tab !== 'Test sheet' || !$('ck')) return;
    const s = procedure(b), nx = s.findIndex(x => !x[1]);
    const h = s.map(([t, d], i) => `<li class="${d ? 'd' : i === nx ? 'n' : ''}">${esc(t)}</li>`).join(''); if (force || $('steps').dataset.h !== h) { $('steps').innerHTML = h; $('steps').dataset.h = h; }
    const want = ([a, z], k) => a !== null && z !== null ? `${num(a, k)} to ${fmt(z, k)}` : a !== null ? `at least ${fmt(a, k)}` : `up to ${fmt(z, k)}`;
    const H = checks(b).map(k => { const l = latched[k.name]; return `<li><span class="s ${l ? l.ok ? 'ok' : 'no' : ''}">${l ? l.ok ? 'Pass' : 'Fail' : 'To do'}</span><span>${esc(k.name)}</span><span class="v">${l ? fmt(l.val, k.kind) : ''}</span><small>${want(k.want, k.kind)}. ${esc(k.how)}.</small></li>`; }).join('');
    if (force || sig !== H) $('ck').innerHTML = sig = H;
  }

  // ---- saving: the artifact's database, or this browser if there is none
  async function store(col, i, o) {
    if (db) try { await db.doc(`${COL[col]}/${i}`).set(copy(o)); return 'Saved to your page. It opens on any device you sign in on.'; } catch { return 'Could not save. Copy the text or CSV so nothing is lost, then try again.'; }
    try { const a = JSON.parse(localStorage['bench-' + col] || '{}'); a[i] = o; localStorage['bench-' + col] = JSON.stringify(a); return 'Saved in this browser only.'; } catch { return 'This view cannot save. Copy it instead.'; }
  }
  async function erase(col, i) { if (db) try { await db.doc(`${COL[col]}/${i}`).delete(); } catch { } try { const a = JSON.parse(localStorage['bench-' + col] || '{}'); delete a[i]; localStorage['bench-' + col] = JSON.stringify(a); } catch { } }
  async function load() {
    const loc = c => { try { return Object.values(JSON.parse(localStorage['bench-' + c] || '{}')); } catch { return []; } };
    saved = loc('units'); tests = loc('tests');
    try { db = await Promise.race([claude ? claude.use('db') : null, new Promise(r => setTimeout(r, 10000, null))]); } catch { db = null; }
    if (db) try { const [a, t] = await Promise.all([db.collection(COL.units).get(), db.collection(COL.tests).get()]); saved = [...a.docs.map(d => ({ ...d.data() })), ...saved.filter(x => !a.docs.some(d => d.data().id === x.id))]; tests = [...t.docs.map(d => ({ ...d.data() })), ...tests.filter(x => !t.docs.some(d => d.data().id === x.id))]; } catch { }
    saved = saved.filter(u => TYPES[u.type]); tests.sort((x, y) => y.at - x.at); dbState = 'ok'; renderUnits(); drawTests();
  }
  function renderUnits() {
    const cur = b.u.id, all = [...saved, ...DANFOSS, ...STARTERS], extra = all.some(x => x.id === cur) ? [] : [b.u], o = u => `<option value="${esc(u.id)}"${u.id === cur ? ' selected' : ''}>${esc(u.name)}</option>`;
    $('unit').innerHTML = extra.map(o).join('') + (saved.length ? `<optgroup label="My units">${saved.map(o).join('')}</optgroup>` : '') + `<optgroup label="Danfoss">${DANFOSS.map(o).join('')}</optgroup><optgroup label="Starters, sample numbers">${STARTERS.map(o).join('')}</optgroup>`;
  }
  $('unit').onchange = e => { const u = [...saved, ...DANFOSS, ...STARTERS].find(x => x.id === e.target.value); if (u) loadUnit(u); };

  // ---- schematic views, readings, trends
  const VNA = [['auto', 'Test circuit'], ['s90', 'Inside the pump'], ['pilot', 'Pilot and kidney'], ['all', 'Whole bench']];
  function setView() {
    const v = VIEWS[view === 'auto' ? key(b) + (key(b) === 'cl' && b.u.control === 'hydraulic' ? 'h' : '') : view]; $('sch').setAttribute('viewBox', v.join(' ')); $('sch').style.minWidth = v[2] < 450 ? '0' : v[2] > 1300 ? '1000px' : v[2] * .86 + 'px'; $('sch').style.aspectRatio = v[2] + '/' + v[3]; const sw = $('sw'); sw.scrollLeft = view === 'auto' ? sw.scrollWidth * (650 - v[0]) / v[2] - sw.clientWidth / 2 : 0;
    const VN = VNA.filter(([k]) => k !== 's90' || b.u.model === 's90'); $('views').innerHTML = VN.map(([k, t]) => `<button aria-pressed="${k === view}">${t}</button>`).join(''); [...$('views').children].forEach((x, i) => x.onclick = () => { view = VN[i][0]; setView(); });
  }
  const SCR = { cl: [['PT1', 'psi', 'A press'], ['PT2', 'psi', 'B press'], ['FM6', 'gpm', 'Loop flow'], ['PT15', 'psi', 'Charge'], ['rpm', 'rpm', 'Speed'], ['torque', 'lbft', 'Torque'], ['case', 'gpm', 'Case flow'], ['ve', 'pct', 'Vol. eff.'], ['dp', 'psi', 'Delta A–B'], ['disp', 'cc', 'Displacement'], ['PT11', 'psi', 'Case press'], ['hp', 'hp', 'Shaft power'], ['loopT', 'temp', 'Loop oil, calc.'], ['TT', 'temp', 'Tank oil']],
    ol: [['PT3', 'psi', 'Pressure'], ['FM5', 'gpm', 'Flow'], ['disp', 'cc', 'Displacement'], ['case', 'gpm', 'Case flow'], ['rpm', 'rpm', 'Speed'], ['torque', 'lbft', 'Torque'], ['ve', 'pct', 'Vol. eff.'], ['PT11', 'psi', 'Case press'], ['hp', 'hp', 'Shaft power'], ['TT', 'temp', 'Tank oil']],
    mot: [['PT4', 'psi', 'Motor A'], ['PT5', 'psi', 'Motor B'], ['FM4', 'gpm', 'Flow in'], ['rpm', 'rpm', 'Speed'], ['torque', 'lbft', 'Torque'], ['case', 'gpm', 'Case flow'], ['disp', 'cc', 'Displacement'], ['ve', 'pct', 'Vol. eff.'], ['PT11', 'psi', 'Case press'], ['PT14', 'psi', 'Linde'], ['hp', 'hp', 'Shaft power'], ['TT', 'temp', 'Tank oil']],
    pvg: [['PT4', 'psi', 'P port'], ['workP', 'psi', 'Work port'], ['FM5', 'gpm', 'Port flow'], ['FM1', 'gpm', 'Leakage'], ['FM4', 'gpm', 'Supply flow'], ['PT14', 'psi', 'Linde'], ['PT12', 'psi', 'Return'], ['Pp', 'psi', 'Pilot supply'], ['limit', '', 'Pressure set by'], ['TT', 'temp', 'Tank oil']] };
  const val = k => k === 'case' ? (b.c.caseHose === 1 ? b.r.FM2 : b.r.FM3) : k === 'dp' ? Math.abs(b.r.PT1 - b.r.PT2) : k === 'Pp' ? b.x.Pp : b.r[k];
  const rangeKey = k => k === 'case' ? (b.c.caseHose === 1 ? 'FM2' : 'FM3') : k;
  function renderScr() { $('scr').innerHTML = SCR[b.u.type].map(([k, , t]) => `<div id="r-${k}"><span>${t}</span><b></b> <small></small><em hidden></em></div>`).join(''); }
  function readings() {
    for (const [k, kind] of SCR[b.u.type]) { const el = $('r-' + k), v = val(k), B = el.children[1], S = el.children[2], E = el.children[3]; const s = k === 'limit' ? b.x.limitBy || '–' : v === null || v === undefined ? '–' : num(v, kind); if (B.textContent !== s) B.textContent = s; if (k === 'limit') B.style.fontSize = '16px'; const u = unitOf(kind); if (S.textContent !== u) S.textContent = u;
      const m = SENSORS[rangeKey(k)], fl = m && m[1] === 'gpm'; const o = fl && v > .02 && v < m[2] ? 'below meter range' : fl && v > m[3] ? 'over meter range' : ''; if (E.textContent !== o) { E.textContent = o; E.hidden = !o; el.className = o ? 'out' : ''; } }
    const h = b.alarms.map(a => `<li class="${a.lv}">${esc(a.tx)}${a.id === 'trip' ? '<button id="rst">Reset drive</button>' : ''}</li>`).join(''); if ($('al').dataset.h !== h) { $('al').innerHTML = $('al').dataset.h = h; const r = $('rst'); if (r) r.onclick = () => { b.c.vfd = false; b.reset(); sync(); }; }
  }
  const TR = () => ({ cl: [['High side', b => Math.max(b.r.PT1, b.r.PT2)], ['Charge', b => b.r.PT15], ['Loop flow', b => b.r.FM6], ['Case flow', () => val('case')]], ol: [['Pump pressure', b => b.r.PT3], null, ['Pump flow', b => b.r.FM5], ['Case flow', () => val('case')]], mot: [['Inlet', b => Math.max(b.r.PT4, b.r.PT5)], ['Outlet', b => Math.min(b.r.PT4, b.r.PT5)], ['Flow in', b => b.r.FM4], ['Case flow', () => val('case')]], pvg: [['P port', b => b.r.PT4], ['Work port', b => b.r.workP], ['Port flow', b => b.r.FM5], ['Supply flow', b => b.r.FM4]] }[b.u.type]);
  const N = 240, CH = [['Pressure, last 60 seconds', 'psi', 0, ['--hp', '--ch']], ['Flow, last 60 seconds', 'gpm', 2, ['--hp', '--rt']]];
  function renderTr() { const T = TR(); $('tr').innerHTML = CH.map(([t, k, o, c], i) => `<figure><figcaption><b>${t}</b>${[0, 1].map(j => T[o + j] ? `<span><i class="${j ? 'd' : ''}" style="--c:var(${c[j]})"></i>${T[o + j][0]}</span>` : '').join('')}</figcaption><svg id="tr${i}" role="img" aria-label="${t}"></svg><div class="tip" hidden></div></figure>`).join(''); CH.forEach((_, i) => { const s = $('tr' + i), tip = s.nextElementSibling; s.onpointermove = e => { s.dataset.x = e.offsetX; trends(); }; s.onpointerleave = () => { delete s.dataset.x; tip.hidden = true; trends(); }; }); }
  function trends() {
    const T = TR();
    CH.forEach(([, k, o, c], i) => {
      const s = $('tr' + i), w = s.clientWidth, h = 150; if (!w) return; const L = 46, B = h - 20, vs = hist.flatMap(q => [q[o], q[o + 1]]).map(v => conv(v || 0, k)), mx = Math.max(k === 'psi' ? (metric ? 40 : 500) : (metric ? 20 : 5), ...vs), st = [1, 2, 2.5, 5, 10].map(m => m * 10 ** Math.floor(Math.log10(mx / 3))).find(m => m * 3.2 >= mx), top = Math.max(mx * 1.05, st);
      const X = j => L + (w - L - 6) * (j + N - hist.length) / (N - 1), Y = v => B - (B - 10) * conv(v || 0, k) / top; let g = '';
      for (let v = 0; v <= top; v += st) { const y = B - (B - 10) * v / top; g += `<path d="M${L},${y}H${w - 6}" stroke="var(--line)"/><text x="${L - 6}" y="${y + 4}" text-anchor="end">${+v.toFixed(1)}</text>`; }
      g += `<text x="${L}" y="${h - 3}">60 s ago</text><text x="${w - 6}" y="${h - 3}" text-anchor="end">now, ${unitOf(k)}</text>`;
      for (const j of [1, 0]) if (T[o + j] && hist.length > 1) g += `<path d="M${hist.map((q, n) => X(n).toFixed(1) + ',' + Y(q[o + j]).toFixed(1)).join('L')}" fill="none" stroke="var(${c[j]})" stroke-width="2"${j ? ' stroke-dasharray="6 4"' : ''}/>`;
      if (s.dataset.x && hist.length) { const n = Math.max(0, Math.min(hist.length - 1, Math.round((s.dataset.x - L) / (w - L - 6) * (N - 1) - N + hist.length))), tip = s.nextElementSibling, x = X(n); g += `<path d="M${x},8V${B}" stroke="var(--mut)"/>`; tip.hidden = false; tip.textContent = [0, 1].filter(j => T[o + j]).map(j => `${T[o + j][0]} ${fmt(hist[n][o + j] || 0, k)}`).join(', '); tip.style.left = Math.min(w - tip.offsetWidth, Math.max(0, x - 60)) + 'px'; }
      s.innerHTML = g;
    });
  }
  function pick(i) {
    if (i === 'uut') { tab = 'Unit'; if ($('app').classList.contains('noside') && innerWidth >= 1144) $('side').click(); renderPane(); if (innerWidth < 1144) $('pane').scrollIntoView(); return; }
    const m = ITEMS[i]; $('dlgT').textContent = m.n; $('dlgB').innerHTML = `${m.p ? `<p class="mut">${isNaN(i) ? '' : 'Item ' + i + '. '}${esc(m.p)}</p>` : ''}<p>${esc(m.t)}</p><div id="dlgC"></div>`; if (m.set) { mount($('dlgC'), [['', m.set.map(k => SET[k])]]); sync(); } $('dlg').showModal();
  }
  $('dlgX').onclick = () => $('dlg').close(); $('dlg').onclick = e => { if (e.target === $('dlg')) $('dlg').close(); }; $('dlg').onclose = () => sync();
  $('units').onclick = () => { metric = !metric; try { localStorage.benchMetric = metric ? '1' : '0'; } catch { } renderAll(); };
  function renderAll() { if (v3) drawCams(); $('units').textContent = metric ? 'Units: bar, L/min' : 'Units: psi, gpm'; renderUnits(); setView(); renderScr(); renderTr(); renderPane(); }

  // ---- run
  const slow = matchMedia('(prefers-reduced-motion: reduce)'); let going = false, last = 0, acc = 0, tick = 0, lv = '';
  function frame(t) {
    const dt = Math.min(.1, (t - last) / 1000 || 0); last = t; acc += dt; while (acc >= .025) { b.step(.025); acc -= .025; }
    if (stage !== '3D bench') update(b, dt, fmt, slow.matches, view === 's90' ? 's90' : view !== 'auto'); if (v3 && stage !== 'Schematic') v3.update(dt); tick += dt; if (view === 'auto' && lv !== key(b) + b.u.control) { lv = key(b) + b.u.control; setView(); }
    if (tick > .25) { latch(tick); tick = 0; readings(); const T = TR(); hist.push(T.map(f => f ? f[1](b) : 0)); if (hist.length > N) hist.shift(); trends(); live(); }
    if (host.isConnected) requestAnimationFrame(frame); else going = false;
  }
  /** The clock stops while the simulator is off screen and carries on from the same state. */
  function resume() { if (!going) { going = true; last = performance.now(); requestAnimationFrame(frame); } setTimeout(setView, 0); }
  function boot(d) {
    if (d && d.u && TYPES[d.u.type]) { b.setUnit(d.u); Object.assign(b.c, d.c); Object.assign(b.s, d.s); b.f = d.f || {}; hidden = d.hidden || null; points = d.points || []; meta = d.meta || meta; latched = d.latched || {}; tab = d.tab || tab; b.temp = d.temp || 100; for (let i = 0; i < 200; i++) b.step(.05); } else ready('demo');
    build($('sch'), pick); drawMode(); renderAll(); load(); start3d(); resume();
  }
  boot(carried);
  return {
    resume,
    state: () => copy({ u: b.u, c: b.c, s: b.s, f: b.f, hidden, points, meta, latched, tab, temp: b.temp }),
    // Handles for tests and debugging in the browser console.
    bench: b, view3d: () => v3,
  };
}
