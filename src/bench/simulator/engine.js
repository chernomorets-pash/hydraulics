// Flodraulic 200 HP test bench simulation. No DOM in here: import it into any app.
//   const b = new Bench(unit); b.c.power = true; b.step(0.05); b.r.PT1
// Units inside: psi, US gpm, rpm, lb-ft, HP, deg F, cc/rev.
// b.r uses the bench's own wire labels (PT1..PT15, FM1..FM6, TT), so live sensor
// data can replace the simulated values one for one later.

export const SENSORS = {
  PT1: ['Closed loop A', 'psi', 10000], PT2: ['Closed loop B', 'psi', 10000], PT3: ['Open loop', 'psi', 10000],
  PT4: ['Motor A', 'psi', 10000], PT5: ['Motor B', 'psi', 10000],
  PT6: ['Pilot 1', 'psi', 1450], PT7: ['Pilot 2', 'psi', 1450], PT8: ['Pilot 3', 'psi', 1450], PT9: ['Pilot 4', 'psi', 1450], PT10: ['Pilot 5', 'psi', 1450],
  PT11: ['Case', 'psi', 145], PT12: ['Return', 'psi', 435], PT13: ['Kidney', 'psi', 1450], PT14: ['Linde', 'psi', 10000], PT15: ['Charge', 'psi', 1450],
  FM1: ['Fine flow', 'gpm', 0.25, 4], FM2: ['Case 1', 'gpm', 0.8, 16], FM3: ['Case 2', 'gpm', 2.5, 100],
  FM4: ['Linde', 'gpm', 2.5, 100], FM5: ['Open loop', 'gpm', 5, 210], FM6: ['Closed loop', 'gpm', 12.5, 400],
  TT: ['Tank oil', 'temp', 300]
};
const GPM = 3785.41, IN3 = 16.3871, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const over = (p, set, k) => p > set ? (p - set) / k : 0;      // relief flow above cracking
const root = (f, a, b) => { for (let i = 0; i < 42; i++) { const m = (a + b) / 2; f(m) > 0 ? a = m : b = m; } return (a + b) / 2; };

// Viscosity by oil grade and temperature, from the table in the Webtec manual (cSt at 0, 10 ... 100 deg C)
const VT = { 32: [309.3, 150.8, 82.2, 48.8, 31, 20.8, 14.7, 10.9, 8.4, 6.6, 5.5], 46: [527.6, 244.9, 127.9, 73.1, 44.9, 29.4, 20.2, 14.6, 11.1, 8.7, 7.1] };
export function viscosity(F, grade = 32) {
  const v = VT[grade] || VT[32], C = clamp((F - 32) / 1.8, 0, 100), i = Math.min(9, Math.floor(C / 10)), t = C / 10 - i;
  return Math.exp(Math.log(v[i]) * (1 - t) + Math.log(v[i + 1]) * t);
}
// The coupling faces the drive, so the unit turns opposite to the VFD motor (bench screen: VFD CW, PMP/MTR CCW)
export const opposite = d => d === 'CW' ? 'CCW' : 'CW';

export const defaultControls = () => ({
  power: false, estop: false, plate: false, mode: 'pump',
  vfd: false, speed: 0, dir: 'CW', tankValve: true, suction: true, lindeSuction: true,
  olOn: false, olP: 0, clOn: false, clP: 0, flush: false,
  motorSel: 'off', motorLoad: 0, maxMotorP: 0, motorSpeed: 0,
  pil: [0, 0, 0, 0, 0].map(() => ({ on: false, p: 50 })),
  valveOn: false, lsP: 0, p120: 'off', f120: 0, p32: 'off', f32: 0,
  cmd: 0, deHose: true, servoPort: 'M5', slide: 1, cover: 1, lsLine: true, caseHose: 2, pve: 50, workPort: 'blocked'
});
// Settings made with a wrench. Values are from the manual text unless noted in the page.
export const defaultSettings = () => ({
  kidneyRelief: 100, pilotRelief: 800, flushRelief: 250, backP: 300,
  pvgMain: 5500, lindeLS: 300, lindeHP: 100, loadSafety: 5000, standby: 100,
  oil: 32, ambient: 70, cooler: true, clogCL: 0, clogOL: 0, clogCase: 0, clogLinde: 0
});
export const PILOT_RANGE = [[25, 250], [25, 250], [50, 485], [50, 485], [50, 485]];

export class Bench {
  constructor(unit) {
    this.c = defaultControls(); this.s = defaultSettings(); this.f = {}; this.setUnit(unit);
    this.temp = 100; this.loopT = 100; this.dirt = 15.4; this.t = 0; this.thermal = 1;
    this.rpm = 0; this.stroke = 0; this.lowP = 0; this.trip = null; this.sr = 0; this.slide = 1; this.cover = 1;
    this.r = {}; this.q = {}; this.x = {}; this.alarms = [];
    this.step(0.01);
  }
  setUnit(u) { this.u = u; this.stroke = 0; this.lowP = 0; this.f = {}; this.trip = null; this.rpm = 0; this.slide = this.cover = 1; }
  cond(k) { return (this.f[k] || 0) / 100; }
  reset() { this.trip = null; }

  // laminar leakage coefficient, gpm per psi
  kLeak() { const u = this.u, w = this.cond('wear'); return u.disp * u.ratedRpm / GPM * (1 - u.ve / 100) / u.ratedP * (1 + 9 * w * w + 3 * w) * this.vf; }
  mechEff() { return this.u.me / 100; }

  // ---- closed loop pump at a given speed: returns the steady state for the present stroke
  solveCL(rpm) {
    const { u, c, s } = this, right = opposite(c.dir) === u.rotation && this.oilIn, st = this.stroke, as = Math.abs(st);
    const joined = u.model !== 's90' || c.deHose, Qc = right && joined ? u.chargeDisp * rpm / GPM * (0.95 - 0.85 * this.cond('chargeWear')) : 0;
    const Qmax = right ? u.disp * rpm / GPM : 0, k = this.kLeak(), low = this.lowP;
    const hpSet = u.hpRelief * (st > 0 ? 1 - 0.9 * this.cond('hpDrift') : 1);
    const cf = this.filterK(s.clogCL), r = 0.35 + cf + 0.25;               // psi/gpm in series with the load valve
    const pv = Math.max(low + s.standby, c.clOn ? Math.min(c.clP, s.loadSafety) : 0);
    const eff = P => u.limiter > 0 ? as * clamp(1 - (P - low - u.limiter) / 150, 0, 1) : as;
    const flows = P => ({ th: Qmax * eff(P), leak: k * (P - low), rel: over(P - low, hpSet, 3), load: over(P, pv, r) });
    const P = Qmax * as < 1e-4 ? low : root(p => { const q = flows(p); return q.th - q.leak - q.rel - q.load; }, low, 12000);
    const q = flows(P), dP = P - low, D = u.disp * eff(P) / IN3;
    const T = dP * D / 75.4 / this.mechEff() + low * u.chargeDisp / IN3 / 75.4 / 0.85 + this.noLoad(rpm);
    return { P, dP, Qc, T, ...q, disp: u.disp * eff(P), filt: q.load * cf };
  }
  noLoad(rpm) { return rpm > 1 ? (this.u.disp / IN3) * 0.9 * (0.6 + rpm / 4000) : 0; }
  filterK(clog) { return 0.25 * Math.sqrt(this.vf2) * (1 + 14 * (clog / 100) ** 2); }

  solveOL(rpm) {
    const { u, c, s } = this, right = opposite(c.dir) === u.rotation && this.oilIn, Qmax = right ? u.disp * rpm / GPM : 0, k = this.kLeak();
    const comp = u.control !== 'fixed displacement', set = comp ? (c.lsLine ? u.pcSet * (1 - 0.6 * this.cond('pcDrift')) : u.lsMargin) : 1e9;
    const cap = 1 - 0.75 * this.cond('stuck'), cf = this.filterK(s.clogOL), r = 0.5 + cf;
    const pv = Math.max(s.standby, c.olOn ? Math.min(c.olP, s.loadSafety) : 0);
    const D = u.disp / IN3;
    const st = P => { let x = clamp((set - P) / (0.02 * set + 5), 0, 1); if (comp && u.torqueLim > 0) x = Math.min(x, u.torqueLim * 75.4 / Math.max(P * D, 1)); return comp ? Math.min(x, cap) : 1; };
    const flows = P => ({ th: Qmax * st(P), leak: k * P, load: over(P, pv, r) });
    const P = Qmax < 1e-4 ? 0 : root(p => { const q = flows(p); return q.th - q.leak - q.load; }, 0, 12000);
    const q = flows(P);
    return { P, dP: P, ...q, rel: 0, disp: u.disp * st(P), stroke: st(P), T: P * D * st(P) / 75.4 / this.mechEff() + this.noLoad(rpm), filt: q.load * cf };
  }

  torqueLimit(rpm) { return rpm <= 2499 ? 420 : 420 * 2499 / rpm; }

  step(dt) {
    const { u, c, s, r, q, x } = this; this.t += dt;
    const live = c.power && !c.estop, A = [], al = (lv, id, tx) => A.push({ lv, id, tx });
    for (const k in q) q[k] = 0;
    this.nu = viscosity(this.temp, s.oil); this.vf = clamp(29.4 / viscosity((this.temp + this.loopT) / 2, s.oil), 0.25, 3); this.udir = opposite(c.dir); this.vf2 = this.nu / 29.4;
    this.oilIn = c.tankValve && c.suction;
    const raw = {}; for (const k in SENSORS) raw[k] = 0;
    raw.TT = this.temp; let shaftHP = 0, heat = 0, lindeHP = 0, T = 0, caseQ = 0, loop = 0;
    x.motorIn = 0;

    // ---- kidney and pilot circuits
    const kid = live && !this.nokid;
    if (kid) { q.kidney = 24; raw.PT13 = Math.min(s.kidneyRelief, 28 + 14 * Math.sqrt(this.vf2)); q.pilot = 3.34; }
    x.pilotSupply = kid ? s.pilotRelief : 0;
    c.pil.forEach((p, i) => { raw['PT' + (6 + i)] = p.on && kid ? Math.min(clamp(p.p, ...PILOT_RANGE[i]), x.pilotSupply) : 0; });

    const type = u.type, pumpUut = type === 'cl' || type === 'ol';
    const mv = live && c.plate && !this.nokid ? dt / 2.5 : 0;           // plate valve only has pressure with plate enable on
    this.slide += clamp(c.slide - this.slide, -mv, mv); this.cover += clamp(c.cover - this.cover, -mv, mv);
    const seated = type === 'pvg' || this.slide > 0.98, driveOK = live && c.vfd && !c.plate && !this.trip && seated;
    if (!seated && c.vfd) al('warn', 'slide', 'The slide is out, so the unit is not on the coupling. Turn plate enable on and send the slide in.');
    x.driveOK = driveOK;

    // ---- VFD drives a pump
    if (pumpUut) {
      if (type === 'cl') {
        let want = c.cmd / 100;
        if (u.control === 'hydraulic') { const d = raw.PT6 - raw.PT7, a = Math.abs(d); want = Math.sign(d) * (u.rotation === 'CCW' ? -1 : 1) * clamp((a - u.ctlStart) / Math.max(5, u.ctlEnd - u.ctlStart), 0, 1); }
        else { const a = Math.abs(want), db = u.deadband / 100; want = Math.sign(want) * clamp((a - db) / (1 - db), 0, 1); }
        want = clamp(want + 0.15 * this.cond('nullOff'), -1, 1);
        const lim = ((want > 0 ? u.limA : u.limB) || u.disp) / u.disp; this.smax = Math.min(1, lim); this.want = want; want = clamp(want, -this.smax, this.smax); const power = clamp((this.lowP - 0.25 * u.chargeSet) / (0.35 * u.chargeSet), 0, 1);          // weak charge = weak servo
        const st = this.cond('stuck'), target = want * power * (1 - 0.6 * st), was = this.stroke;
        x.mv = (target - was) * (Math.abs(target - was) > 0.004 ? 1 : 0); this.stroke += (target - this.stroke) * (1 - Math.exp(-dt / (0.35 + 3 * st)));
        if (Math.abs(this.stroke) < 1e-4) this.stroke = 0;
      }
      const solve = n => type === 'cl' ? this.solveCL(n) : this.solveOL(n);
      let tgt = driveOK && c.mode === 'pump' ? c.speed : 0, limited = false;
      if (tgt > 0) { const f = n => this.torqueLimit(n) - solve(n).T; if (f(tgt) < 0) { limited = true; tgt = root(f, 0, tgt); } }
      this.rpm += clamp(tgt - this.rpm, -900 * dt, 350 * dt); if (this.rpm < 0.5 && !tgt) this.rpm = 0;
      if (limited) al('bad', 'ovl', 'Drive overload. 420 lb-ft reached, the VFD is pulling speed down.');
      const o = solve(this.rpm); T = Math.min(o.T, this.torqueLimit(this.rpm)); shaftHP = T * this.rpm / 5252; heat = shaftHP; x.disp = o.disp; x.o = o;

      if (type === 'cl') {
        // low side: charge flow = leakage + charge relief + bench flushing
        const set = u.chargeSet * (1 - 0.7 * this.cond('reliefDrift')) - 3 * u.chargeDisp * 1800 / GPM * 0.9, base = 0.06 * u.chargeDisp * u.ratedRpm / GPM / u.chargeSet * this.vf;
        const avail = o.Qc - o.leak, fl = p => c.flush && live ? over(p, s.flushRelief, 2.2) : 0;
        const p = avail > 0 ? root(z => avail - base * z - over(z, set, 3) - fl(z), 0, 1500) : 0;
        this.lowP += (p - this.lowP) * (1 - Math.exp(-dt / 0.12));
        q.flush = Math.min(fl(this.lowP), Math.max(0, avail)); q.charge = o.Qc; caseQ = Math.max(0, o.Qc - q.flush);
        const hi = o.P, lo = this.lowP; raw.PT1 = this.stroke >= 0 ? hi : lo; raw.PT2 = this.stroke >= 0 ? lo : hi; raw.PT15 = lo;
        loop = o.load; raw.FM6 = loop; x.filtCL = o.filt; x.high = this.stroke > 0 ? 'A' : this.stroke < 0 ? 'B' : '';
        x.servo = this.lowP > 5 ? Math.min(lo, 25 + 140 * Math.abs(this.stroke) + 0.018 * o.dP) : 0;
        if (u.model === 's90') {
          const eq = o.disp / u.disp, sg = this.stroke > 0 ? 1 : -1, low = Math.min(lo, r.PT11 || 0) + 2, side = u.rotation === 'CCW' ? -sg : sg, act = this.stroke ? x.servo : low;
          x.s90 = { deg: sg * eq * 17, M5: lo > 5 ? (side > 0 ? act : low) : 0, M4: lo > 5 ? (side > 0 ? low : act) : 0, make: o.leak + (q.flush || 0), hprv: o.rel, crv: over(lo, set, 3), pl: eq < Math.abs(this.stroke) - 0.01, mv: x.mv * (u.rotation === 'CCW' ? -1 : 1) };
          x.servo = x.s90[c.servoPort];
          if (!c.deHose && this.rpm > 50) al('bad', 'de', 'Ports D and E are open. The charge pump has nowhere to push its oil: no charge pressure, and the pump can be damaged. Join D to E through a filter.');
          if (c.clOn && c.clP > 4900) al('info', 'lim', 'This pump limits at 5075 psi above charge, about 5420 psi on the gauge. The bench closed loop stops at 5100 psi, so the limiter cannot be proven here at its full setting.');
        }
        if (this.rpm > 300 && this.udir !== u.rotation) al('bad', 'rot', `Wrong rotation. This pump is ${u.rotation} and is being turned ${this.udir}; the charge pump cannot prime.`);
        else if (this.rpm > 600 && this.t > 1 && this.lowP < 0.6 * u.chargeSet && !(c.flush && s.flushRelief < 0.6 * u.chargeSet)) al(this.lowP < 0.35 * u.chargeSet ? 'bad' : 'warn', 'chg', 'Low charge pressure. Bring stroke and load down before the loop cavitates.');
        if (o.rel > 1) al('warn', 'hpr', 'Flow is crossing the pump\'s own high pressure relief. Expect fast heating.');
        if (hi > 5100) al('bad', 'mawp', 'Closed loop circuit is above its 5100 psi limit.');
        if (x.filtCL > 73 && loop > 5) al('bad', 'fcl', 'Closed loop filter indicator tripped (73 psi). This filter has no bypass.');
        x.ideal = u.disp * this.rpm / GPM * Math.abs(this.stroke); x.meas = o.load;
      } else {
        raw.PT3 = o.P; raw.FM5 = o.load; caseQ = o.leak; x.filtOL = o.filt; this.stroke = o.stroke; this.lowP = 0;
        x.ideal = u.disp * this.rpm / GPM; x.meas = o.load; x.servo = 0;
        if (this.rpm > 300 && this.udir !== u.rotation) al('bad', 'rot', `Wrong rotation. This pump is ${u.rotation} and is being turned ${this.udir}.`);
        if (o.P > 5100) al('bad', 'mawp', 'Open loop circuit is above its 5100 psi limit.');
        if (x.filtOL > 73 && o.load > 5) al('warn', 'fol', 'Open loop filter indicator tripped (73 psi).');
      }
      if (this.rpm > 100 && !this.oilIn) al('bad', 'suc', 'Suction ball valve is closed. The pump is cavitating.');
      if (driveOK && c.mode !== 'pump') al('warn', 'mode', 'Mode selector is on Motor. Turn it to Pump to drive a pump.');
      if (o.dP > u.ratedP * 1.05) al('warn', 'rated', 'Above the rated pressure entered for this unit.');
    }

    // ---- Linde supply (100 HP, 1750 rpm)
    const lindeWant = live && ((c.mode === 'motor' && type === 'mot') || c.valveOn), linde = lindeWant && c.lindeSuction;
    x.linde = linde; if (lindeWant && !c.lindeSuction) al('bad', 'lsu', 'Linde pump suction valve is closed.');
    const hpMax = P => s.lindeHP * 1714 * 0.9 / Math.max(P, 100);
    let lp = linde ? s.lindeLS : 0, lq = 0;

    // ---- motor on test
    if (type === 'mot') {
      const sel = c.motorSel, run = linde && sel !== 'off' && c.mode === 'motor' && !this.trip && !c.plate;
      const span = u.disp - Math.min(u.dispMin, u.disp), D = u.disp - span * Math.abs(c.cmd) / 100, d3 = D / IN3, k = this.kLeak();
      const rot = sel === 'B' ? (u.rotation === 'CW' ? 'CCW' : 'CW') : u.rotation;
      const Qcmd = run ? Math.min(64, 0.64 * c.motorSpeed) : 0, back = s.backP + 30;
      const Tl = driveOK && c.mode === 'motor' ? c.motorLoad : 0;
      const drag = u.disp / IN3 * (1.1 + 16 * this.cond('drag')) + 0.02 * u.ratedP * d3 / 75.4;
      const need = (Tl + drag) * 75.4 / d3 / Math.pow(this.mechEff(), 0.5) + 0, pMax = Math.min(c.maxMotorP, s.pvgMain, s.loadSafety);
      let tgt = 0, Pin = 0, Q = 0, dP = 0; x.stall = false;
      if (run && driveOK && this.udir !== rot && Qcmd > 1) { this.trip = `The drive was set to turn the unit ${this.udir} but the motor turns ${rot}. The drive spun the motor up and tripped. Turn the VFD off, spin the motor, read the direction, then set it.`; }
      if (run && Qcmd > 0.05) {
        Pin = back + need; const lim = Math.max(pMax, 0);
        if (Pin <= lim) { const leak = k * Pin; Q = Math.min(Qcmd, hpMax(Pin + 200)); tgt = Math.max(0, (Q - leak) * GPM / D); if (!tgt) Pin = Math.min(lim, Q / k); }
        else { Pin = lim; Q = Math.min(Qcmd, k * Pin); x.stall = true; }
        dP = Math.max(0, Pin - back);
      }
      this.rpm += clamp(tgt - this.rpm, -700 * dt, 500 * dt); if (this.rpm < 0.5 && !tgt) this.rpm = 0;
      const turning = this.rpm > 1, leak = k * Pin; Q = turning ? this.rpm * D / GPM + leak : Q;
      const out = turning ? back + 0.4 * Q : (run ? 0 : 0);
      const fs = u.flushSet * (1 - this.cond('flushOpen')), Qfl = u.flushSet > 0 && turning && dP > 60 ? clamp(over(out, fs, 12), 0, u.flushMax * (1 + this.cond('flushOpen'))) : 0;
      caseQ = Pin > 0 ? leak + Qfl : 0; q.motorFlush = Qfl; q.motIn = Q; q.motOut = Math.max(0, Q - caseQ);
      if (sel === 'B') { raw.PT5 = Pin; raw.PT4 = out; } else { raw.PT4 = Pin; raw.PT5 = out; }
      if (sel === 'off') raw.PT4 = raw.PT5 = 0;
      lq = Q; if (Pin) lp = Pin + 200; T = turning ? Tl : 0; shaftHP = T * this.rpm / 5252; heat = -shaftHP;
      x.rot = rot; x.disp = turning ? Q * GPM / this.rpm : 0; x.dispCmd = D; x.dP = Pin ? Pin - out : 0; x.ideal = turning ? this.rpm * D / GPM : 0; x.meas = Q;
      if (x.stall) al('warn', 'stall', 'Motor stalled. Load needs more than the max motor pressure setting.');
      if (Pin > 0 && Qcmd > Q + 1 && turning) al('info', 'hpl', 'Linde pump is on its horsepower limit, so flow is cut back.');
      if (c.mode !== 'motor' && sel !== 'off') al('warn', 'mode', 'Mode selector is on Pump. Turn it to Motor.');
      if (this.rpm > u.ratedRpm * 1.05) al('bad', 'osp', 'Motor is over the rated speed entered for this unit.');
      this.stroke = D / u.disp;
    }

    // ---- PVG on test, fed from bench PVG120 A or PVG32 A
    if (type === 'pvg') {
      this.rpm = Math.max(0, this.rpm - 900 * dt);
      const a = c.p120 === 'A', b3 = c.p32 === 'A', on = linde && (a || b3), Qs = on ? Math.max(a ? 0.64 * c.f120 : 0, b3 ? 0.26 * c.f32 : 0) : 0;
      if (c.p120 === 'B' || c.p32 === 'B') al('info', 'pb', 'The supply hose is on port A of the bench valve. Port B feeds nothing.');
      const bench = Math.min(c.lsP, s.pvgMain), sig = (50 - c.pve) / 25, ok = on && !(this.cond('pveDead') > 0.4);
      const want = ok ? clamp(sig, -1, 1) : 0; this.sr += (want - this.sr) * (1 - Math.exp(-dt / 0.12));
      const db = u.deadband / 100, ax = Math.abs(this.sr), open = ax > db ? (ax - db) / (1 - db) : 0, side = this.sr > 0 ? 'A' : 'B';
      const main = u.mainRelief * (1 - 0.6 * this.cond('mainDrift')), oc = u.center === 'open center', mg = 100;
      const ls = side === 'A' ? u.lsA : u.lsB, shock = side === 'A' ? u.shockA : u.shockB, sh = shock > 0 ? shock * (1 - 0.6 * this.cond('shockLeak')) : 1e9;
      let P = 0, Pw = 0, Qp = 0, Qt = 0, lim = '';
      const kl = u.leak / 3000 * (1 + 60 * this.cond('wear') ** 2) * this.vf;
      if (Qs > 0.05) {
        if (!open) { if (oc) { P = Math.min(bench, 110 + 2.2 * Qs); Qt = Qs; lim = 'open center bypass'; } else { P = Math.min(bench, main); if (bench > main) { Qt = Qs; lim = 'main relief'; } else lim = 'deadhead'; } }
        else {
          const caps = [[ls > 0 ? ls : 1e9, 'LS relief ' + side], [sh, 'shock valve ' + side], [main - mg, 'main relief'], [bench - mg, 'bench pressure control']].sort((m, n) => m[0] - n[0])[0];
          const Qspool = Math.min((side === 'A' ? u.flowA : u.flowB) * open, Qs), load = c.workPort === 'load' ? Math.max(s.standby, c.olOn ? Math.min(c.olP, s.loadSafety) : 0) + 0.6 * Qspool : 1e9;
          if (load < caps[0]) { Pw = load; Qp = Math.min(Qspool, hpMax(load + 300)); P = Pw + mg; Qt = oc ? Qs - Qp : 0; lim = 'load valve'; }
          else { Pw = Math.max(0, caps[0]); P = Pw + mg; lim = caps[1]; Qt = lim === 'main relief' ? Qs : lim.startsWith('shock') ? Qspool : oc && !lim.startsWith('bench') ? Qs : 0.15; if (lim.startsWith('shock') && oc) Qt = Qs; }
        }
        Qt = Math.min(Qt, hpMax(P + 200));
      }
      const leak = kl * P; q.uutP = Qp + Qt + leak; q.uutT = Qt; q.uutW = Qp; lq = Qp + Qt + leak; if (P) lp = P + 200; raw.FM1 = leak;
      raw.PT4 = P; if (c.workPort === 'load') { raw.PT3 = Pw; raw.FM5 = Qp; }
      x.workP = Pw; x.workSide = open ? side : ''; x.limitBy = lim; x.Pp = P > 60 ? Math.min(u.pilotP, P * 0.9) : 0; x.pveErr = on && Math.abs(sig) > db && this.cond('pveDead') > 0.4; x.spool = this.sr; x.Qs = Qs;
      if (x.pveErr) al('bad', 'pve', 'PVE LED is red: spool position does not follow the signal.');
      this.stroke = 0; x.disp = 0; heat = 0; x.ideal = 0;
      if (c.vfd) al('info', 'vfdpvg', 'The VFD is not needed for a valve test.');
    }

    // ---- shared returns
    raw.PT14 = linde ? lp : 0; raw.FM4 = lq; q.linde = lq; lindeHP = linde ? 4 + lp * lq / 1714 / 0.88 : 0;
    x.filtL = lq * this.filterK(s.clogLinde) * 0.8; if (x.filtL > 73) al('warn', 'fl', 'Linde pressure filter indicator tripped.');
    const cr = c.caseHose === 1 ? 0.55 : 0.09, cf = Math.min(caseQ * 0.22 * Math.sqrt(this.vf2) * (1 + 20 * (s.clogCase / 100) ** 2), 14.5 + 0.12 * caseQ);
    raw.PT11 = caseQ > 0.01 ? 0.8 + caseQ * cr * Math.sqrt(this.vf2) + cf : 0; raw[c.caseHose === 1 ? 'FM2' : 'FM3'] = caseQ; q.case = caseQ; x.filtCase = cf;
    raw.PT12 = (q.uutT || q.motOut || 0) * 0.35;
    if (cf > 9.5) al('warn', 'fc', 'Case drain filter indicator tripped (9.5 psi).');
    if (u.caseMaxP && raw.PT11 > u.caseMaxP) al('bad', 'case', 'Case pressure is over the limit for this unit. Shaft seal at risk.');
    if (c.caseHose === 1 && caseQ > 16) al('bad', 'cd1', 'Case flow is over the 16 gpm range of meter 1. Move the hose to case drain 2.');
    if (c.plate && c.vfd) al('info', 'plate', 'Plate enable is on, so the drive is locked out.');
    if (this.trip) al('bad', 'trip', this.trip);

    // ---- heat: tank 200 gal, loop about 10 gal
    const h = dt * this.thermal, over100 = this.temp - s.ambient;
    const total = Math.max(0, heat + lindeHP) + (kid ? 3 : 0), cool = kid && s.cooler && this.temp > 105 ? 0.9 * over100 : 0.02 * over100;
    const loopHeat = type === 'cl' ? loop * (x.o ? x.o.dP : 0) / 1714 : 0;
    const ex = (type === 'cl' ? 0.6 * (q.flush || 0) + (x.o ? x.o.leak : 0) + 0.15 : 200) * 3.4;
    this.loopT += (loopHeat * 42.4 / 34 - ex / 34 * (this.loopT - this.temp)) * h / 60;
    if (type !== 'cl') this.loopT = this.temp; this.loopT = clamp(this.loopT, 30, 330);
    this.temp = clamp(this.temp + (total - cool) * 42.4 / 677 * h / 60, 30, 300);
    x.coolHP = cool; x.heatHP = total;
    if (this.temp > 160) al('bad', 'hot', 'Tank oil is over 160 °F.'); if (this.loopT > 200) al('bad', 'lhot', 'Loop oil is very hot. Turn flushing on or drop the load.');
    const wearDirt = this.cond('wear') * (this.rpm > 50 ? 1 : 0);
    if (kid) this.dirt = clamp(this.dirt + (wearDirt * 0.6 - (this.dirt - 13.5) * 0.05) * h / 60, 12, 23);
    x.iso = [this.dirt, this.dirt - 2, this.dirt - 5].map(v => Math.round(v)).join('/');
    if (x.iso.split('/')[0] > 17) al('warn', 'iso', 'Oil is dirtier than the 17/15/12 target.');

    // ---- sensor lag
    const g = 1 - Math.exp(-dt / 0.18);
    for (const k in raw) r[k] = r[k] === undefined ? raw[k] : Math.abs(raw[k] - r[k]) < 1e-3 ? raw[k] : r[k] + (raw[k] - r[k]) * g;
    r.TT = this.temp; r.rpm = this.rpm; r.torque = (r.torque || 0) + (T - (r.torque || 0)) * g; r.hp = (r.hp || 0) + (shaftHP - (r.hp || 0)) * g;
    r.servo = (r.servo || 0) + ((x.servo || 0) - (r.servo || 0)) * g; r.loopT = this.loopT; r.disp = (r.disp || 0) + ((x.disp || 0) - (r.disp || 0)) * g;
    r.workP = (r.workP || 0) + ((x.workP || 0) - (r.workP || 0)) * g;
    r.ve = this.ve(); this.alarms = A.filter(a => a.tx);
    q.caseHose = c.caseHose;
  }

  // Volumetric efficiency from bench readings, only when the test condition allows it
  ve() {
    const { u, x, c, rpm } = this;
    if (rpm < 200) return null;
    if (u.type === 'cl') return Math.abs(this.stroke) > 0.985 * (this.smax || 1) && x.meas > 0 ? 100 * x.meas / x.ideal : null;
    if (u.type === 'ol') return x.o.stroke > 0.99 ? 100 * x.meas / x.ideal : null;
    if (u.type === 'mot') return x.meas > 0 ? 100 * x.ideal / x.meas : null;
    return null;
  }
}

// ---- pass/fail against the unit profile. ok: true, false, or null when conditions are not met
export function checks(b) {
  const { u, r, c, x } = b, out = [], add = (name, val, kind, want, ready, ok, how) => out.push({ name, val: ready ? val : null, kind, want, ok: ready ? ok : null, how });
  const near = (v, t, tol) => Math.abs(v - t) <= tol, load = 0.9 * u.ratedP, spd = r.rpm > 0.9 * Math.min(u.ratedRpm || 0, 2300);
  if (u.type === 'cl') {
    add('Charge pressure', r.PT15, 'psi', [u.chargeMin, u.chargeMax], r.rpm > 1400 && !c.flush && Math.abs(b.stroke) < 0.03, r.PT15 >= u.chargeMin && r.PT15 <= u.chargeMax, 'Neutral, flushing off, over 1400 rpm');
    add('Neutral: A to B difference', Math.abs(r.PT1 - r.PT2), 'psi', [0, 100], r.rpm > 1000 && (u.control === 'electric' ? Math.abs(c.cmd) < 1 : r.PT6 < 5 && r.PT7 < 5), Math.abs(r.PT1 - r.PT2) <= 100, 'Zero command, over 1000 rpm');
    const cf = c.caseHose === 1 ? r.FM2 : r.FM3, full = Math.abs(b.stroke) > 0.985 * (b.smax || 1), dp = Math.abs(r.PT1 - r.PT2);
    add('Reaches full stroke', Math.abs(b.stroke) * 100, 'pct', [95 * (b.smax || 1), null], r.rpm > 1000 && Math.abs(b.want) > 0.99, Math.abs(b.stroke) >= 0.95 * (b.smax || 1), 'Full command, over 1000 rpm');
    if (u.control === 'hydraulic') add('Stroke follows the pilot signal', Math.abs(b.stroke) * 100, 'pct', [Math.abs(b.want) * 100 - 6, Math.abs(b.want) * 100 + 6], r.rpm > 1000 && Math.abs(b.want) > 0.15 && Math.abs(b.want) < 0.9, Math.abs(Math.abs(b.stroke) - Math.abs(b.want)) <= 0.06, 'Pilot between start and full stroke, over 1000 rpm');
    add('Volumetric efficiency', r.ve, 'pct', [u.veMin, null], r.ve !== null && full && r.rpm > 1000 && dp > Math.min(0.55 * u.ratedP, 2700), r.ve >= u.veMin, 'Full stroke, loaded over 55% of rated pressure');
    for (const sd of ['A', 'B']) { const hi = sd === 'A' ? r.PT1 : r.PT2, tg = Math.min(c.clP, b.s.loadSafety); add('Holds load pressure on ' + sd, hi, 'psi', [0.93 * tg, null], c.clOn && r.rpm > 1000 && tg >= 0.5 * u.ratedP && tg < 0.95 * Math.min(u.hpRelief, u.limiter || 1e9) && (sd === 'A' ? 1 : -1) * b.stroke > 0.985 * (b.smax || 1), hi >= 0.93 * tg, 'Full stroke, load pot from half rated pressure up. A weak relief shows as you go higher'); }
    add('Case flow, flushing on', cf, 'gpm', [null, u.caseMaxQ], r.rpm > 1000 && c.flush && b.q.flush > 0.5 && dp > Math.min(0.55 * u.ratedP, 2700), cf <= u.caseMaxQ, 'Loaded, flushing on: the charge surplus leaves through the bench, so case flow is leakage');
    const qc = u.chargeDisp * r.rpm / GPM; add('Charge pump flow', cf, 'gpm', [0.85 * qc, null], r.rpm > 1400 && !c.flush && Math.abs(b.stroke) < 0.03, cf >= 0.85 * qc, 'Neutral, flushing off: the whole charge flow leaves through the case');
    add('Charge holds under load', r.PT15, 'psi', [0.85 * u.chargeMin, null], full && r.rpm > 1000 && !c.flush && dp > Math.min(0.55 * u.ratedP, 2700), r.PT15 >= 0.85 * u.chargeMin, 'Full stroke, loaded, flushing off');
  }
  if (u.type === 'ol') {
    const comp = u.control !== 'fixed displacement', dead = comp && c.olOn && c.lsLine && r.rpm > 600 && x.o.stroke < 0.75;
    if (comp) {
      add('LS standby margin', r.PT3, 'psi', [u.lsMargin - 50, u.lsMargin + 50], !c.lsLine && r.rpm > 600 && c.olOn && c.olP > u.lsMargin + 100, near(r.PT3, u.lsMargin, 50), 'LS line vented, load valve set above the margin');
      add('Compensator setting', r.PT3, 'psi', [u.pcSet - u.pcTol, u.pcSet + u.pcTol], dead, near(r.PT3, u.pcSet, u.pcTol), 'Raise the load until flow drops off');
    }
    const lim = 0.6 * Math.min(u.ratedP, comp ? u.pcSet : 1e9);
    add('Volumetric efficiency', r.ve, 'pct', [u.veMin, null], r.ve !== null && r.PT3 > lim && r.rpm > 1000, r.ve >= u.veMin, 'Full flow, loaded over 60%');
    add('Full displacement', r.disp, 'cc', [0.97 * u.disp, null], r.rpm > 600 && c.lsLine && r.PT3 > 100 && r.PT3 < 0.5 * lim + 300, r.disp >= 0.97 * u.disp, 'Light load, LS connected');
    add('Case flow', c.caseHose === 1 ? r.FM2 : r.FM3, 'gpm', [null, u.caseMaxQ], r.rpm > 1000 && r.PT3 > lim, (c.caseHose === 1 ? r.FM2 : r.FM3) <= u.caseMaxQ, 'Loaded over 60%');
  }
  if (u.type === 'mot') {
    const run = r.rpm > 200, loaded = Math.max(r.PT4, r.PT5) > 0.45 * u.ratedP;
    add('Volumetric efficiency', r.ve, 'pct', [u.veMin, null], r.ve !== null && run && loaded, r.ve >= u.veMin, 'Turning, inlet over 45% of rated');
    add('Case flow, no flushing', c.caseHose === 1 ? r.FM2 : r.FM3, 'gpm', [null, u.caseMaxQ], run && loaded && (!u.flushSet || b.s.backP + 30 < u.flushSet - 15), (c.caseHose === 1 ? r.FM2 : r.FM3) <= u.caseMaxQ, 'Back pressure below the flushing setting');
    if (u.flushSet) add('Flushing opens', b.q.motorFlush, 'gpm', [0.8, null], run && b.s.backP > u.flushSet + 20, b.q.motorFlush >= 0.8, 'Back pressure above the flushing setting');
    add('Free running pressure', x.dP, 'psi', [null, 450], run && c.motorLoad === 0, x.dP <= 450, 'No load on the shaft');
  }
  if (u.type === 'pvg') {
    const blk = c.workPort === 'blocked' && x.workSide && x.Qs > 0.5;
    const rel = (nm, set, by, val) => set > 0 && add(nm, val, 'psi', [set - u.relTol, set + u.relTol], blk && !x.limitBy.startsWith('bench') && by, near(val, set, u.relTol), 'Port blocked, bench pressure set well above');
    rel('LS relief A', u.lsA, x.workSide === 'A', r.workP); rel('LS relief B', u.lsB, x.workSide === 'B', r.workP);
    if (!u.lsA || u.lsA > u.shockA) rel('Shock valve A', u.shockA, x.workSide === 'A', r.workP); if (!u.lsB || u.lsB > u.shockB) rel('Shock valve B', u.shockB, x.workSide === 'B', r.workP);
    const free = s => !(u['ls' + s] > 0 && u['ls' + s] < u.mainRelief) && !(u['shock' + s] > 0 && u['shock' + s] < u.mainRelief);
    if (u.center === 'closed center' || free('A') || free('B')) add('Main relief', r.PT4, 'psi', [u.mainRelief - u.relTol, u.mainRelief + u.relTol], x.limitBy === 'main relief', near(r.PT4, u.mainRelief, u.relTol), 'Blocked, bench pressure above the relief');
    for (const s of ['A', 'B']) { const f = u['flow' + s], t = u.flowTol / 100 * f; add('Full flow ' + s, r.FM5, 'gpm', [f - t, f + t], c.workPort === 'load' && x.workSide === s && Math.abs(x.spool) > 0.97 && x.Qs >= f, near(r.FM5, f, t), `Signal at ${s === 'A' ? 25 : 75}%, port to load valve, supply over ${Math.round(f)} gpm`); }
    add('Spool leakage', r.FM1, 'gpm', [null, u.leakMax], r.PT4 > 1000 && c.workPort === 'blocked', r.FM1 <= u.leakMax, 'Port plugged, over 1000 psi on P');
    const sg = Math.abs(50 - c.pve) / 25; add('Spool follows the signal', Math.abs(x.spool) * 100, 'pct', [sg * 90, null], x.Qs > 0.5 && sg > u.deadband / 100 + 0.05, Math.abs(x.spool) >= sg * 0.9, 'Signal outside the deadband');
    add('Pilot supply', x.Pp, 'psi', [u.pilotP - 30, u.pilotP + 30], r.PT4 > u.pilotP + 60, near(x.Pp, u.pilotP, 30), 'P port loaded');
  }
  return out;
}

// ---- step by step procedure, each step ticks itself off
export function procedure(b) {
  const { u, c, r, s, x } = b, on = ['Turn the panel on, E-stop out', c.power && !c.estop], up = ['Suction valves open: tank and header', c.tankValve && c.suction];
  if (u.type === 'cl') return [...(u.model === 's90' ? [['Charge filter joined between D and E, housing filled with oil', c.deHose]] : []), on, up, ['Mode selector on Pump, plate enable off', c.mode === 'pump' && !c.plate], [`Unit direction ${u.rotation} on the screen (VFD ${opposite(u.rotation)})`, b.udir === u.rotation],
    ['Flushing off, load pressure at minimum, zero command', !c.flush && c.clP <= 200 && Math.abs(c.cmd) < 1 || r.rpm > 500], ['Enable the VFD and bring speed to 600 rpm, watch charge come up', r.rpm > 550 && r.PT15 > 100],
    ['Go to 1500 rpm or more and read charge pressure', r.rpm > 1450], ['Enable the closed loop load and stroke the pump to full A' + (u.control === 'hydraulic' ? ' with pilot 1' : ''), c.clOn && b.stroke > 0.98 * (b.smax || 1)], ['Turn flushing on to carry heat out of the loop', c.flush],
    ['Raise load in steps to rated pressure or the drive limit, record a point at each', Math.max(r.PT1, r.PT2) > Math.min(0.9 * u.ratedP, 4400) || Math.max(r.PT1, r.PT2) > 2700 && r.torque > 380], ['Read case flow with flushing on, then charge under load with flushing off', !c.flush && Math.max(r.PT1, r.PT2) > 2700], ['Repeat on side B' + (u.control === 'hydraulic' ? ' with pilot 2' : ''), b.stroke < -0.98 * (b.smax || 1) && r.PT2 > 2700]];
  if (u.type === 'ol') return [on, up, ['Mode selector on Pump, plate enable off', c.mode === 'pump' && !c.plate], [`Unit direction ${u.rotation} on the screen (VFD ${opposite(u.rotation)})`, b.udir === u.rotation], ['Open loop load enabled, pressure at minimum', c.olOn],
    ['Enable the VFD and bring speed to 600 rpm', r.rpm > 550], ['Go to test speed and check full flow at light load', r.rpm > 1400], ['Load the pump in steps, record a point at each', r.PT3 > 1500], ['Raise the load until flow drops off: that is the compensator', x.o && x.o.stroke < 0.75 && c.lsLine && r.rpm > 500], ['Vent the LS line and read standby margin', !c.lsLine && r.rpm > 500]];
  if (u.type === 'mot') return [on, ['Linde suction valve open', c.lindeSuction], ['Mode selector on Motor, load at zero', c.mode === 'motor'], ['Set max motor pressure', c.maxMotorP >= 500], ['VFD off: select A, add motor speed, read shaft direction', c.motorSel !== 'off' && r.rpm > 50], ['Set VFD direction to match the shaft', x.rot === b.udir],
    ['Enable the VFD: now the motor load pot works', c.vfd && c.mode === 'motor'], ['Load the shaft in steps, record a point at each', c.motorLoad > 50 && r.rpm > 50], ['Lower back pressure under the flushing setting and read case flow', s.backP + 30 < (u.flushSet || 999)], ['Repeat with flow into B', c.motorSel === 'B' && r.rpm > 50]];
  return [on, ['Linde suction valve open', c.lindeSuction], ['Pressure control at minimum, then valve enable on', c.valveOn], ['Bench PVG120 A or PVG32 A on, flow about 5 gpm', x.Qs > 1], ['Signal at 50%: neutral, check bypass or leakage', Math.abs(c.pve - 50) < 3 && x.Qs > 1], ['Raise pressure control above the relief you are checking', c.lsP > 1000],
    ['Port blocked, signal to A: read the relief', x.workSide === 'A' && c.workPort === 'blocked'], ['Signal to B: read the relief', x.workSide === 'B' && c.workPort === 'blocked'], ['Port to the load valve, supply above spool flow, read flow both ways', c.workPort === 'load' && r.FM5 > 5]];
}
