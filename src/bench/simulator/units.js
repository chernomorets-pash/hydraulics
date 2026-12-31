// Unit-under-test profiles. Flows in US gpm, pressures in psi, displacement in cc/rev.
// These four are generic starters, NOT factory specs. Copy one and type in the numbers
// from the service manual of the unit on the bench.
export const TYPES = {
  cl: 'Closed loop pump', ol: 'Open loop pump', mot: 'Motor', pvg: 'PVG valve'
};

// [key, label, kind, min, max, help]
const SHARED = [
  ['ratedRpm', 'Rated speed', 'rpm', 300, 4000],
  ['ratedP', 'Rated pressure (delta)', 'psi', 500, 7000],
  ['ve', 'Volumetric efficiency at rated', 'pct', 60, 99.5],
  ['me', 'Mechanical efficiency at rated', 'pct', 60, 99],
  ['caseMaxP', 'Max case pressure', 'psi', 5, 150],
];
export const FIELDS = {
  cl: [
    ['disp', 'Max displacement', 'cc', 10, 300],
    ...SHARED,
    ['limA', 'Displacement limiter, side A', 'cc', 5, 300],
    ['limB', 'Displacement limiter, side B', 'cc', 5, 300],
    ['chargeDisp', 'Charge pump displacement', 'cc', 2, 80],
    ['chargeSet', 'Charge relief setting', 'psi', 150, 600],
    ['hpRelief', 'High pressure relief A/B (above charge)', 'psi', 1000, 7000],
    ['limiter', 'Pressure limiter (above charge, 0 = none)', 'psi', 0, 7000],
    ['control', 'Control', ['electric', 'hydraulic']],
    ['ctlStart', 'Hydraulic control start', 'psi', 0, 400],
    ['ctlEnd', 'Hydraulic control full stroke', 'psi', 50, 485],
    ['deadband', 'Electric control deadband', 'pct', 0, 40],
    ['rotation', 'Shaft rotation', ['CW', 'CCW']],
    ['chargeMin', 'Pass: charge pressure from', 'psi', 0, 700],
    ['chargeMax', 'Pass: charge pressure to', 'psi', 0, 700],
    ['caseMaxQ', 'Pass: case flow with bench flushing on, up to', 'gpm', 0, 60],
    ['veMin', 'Pass: volumetric efficiency from', 'pct', 50, 99],
  ],
  ol: [
    ['disp', 'Max displacement', 'cc', 5, 300],
    ...SHARED,
    ['control', 'Control', ['pressure comp + LS', 'fixed displacement']],
    ['pcSet', 'Pressure compensator', 'psi', 300, 6500],
    ['lsMargin', 'LS margin', 'psi', 100, 700],
    ['torqueLim', 'Torque limiter (0 = none)', 'lbft', 0, 600],
    ['rotation', 'Shaft rotation', ['CW', 'CCW']],
    ['pcTol', 'Pass: compensator within ±', 'psi', 20, 400],
    ['caseMaxQ', 'Pass: case flow at rated, up to', 'gpm', 0, 60],
    ['veMin', 'Pass: volumetric efficiency from', 'pct', 50, 99],
  ],
  mot: [
    ['disp', 'Max displacement', 'cc', 5, 500],
    ['dispMin', 'Min displacement (same as max = fixed)', 'cc', 5, 500],
    ...SHARED,
    ['flushSet', 'Loop flushing relief (0 = none)', 'psi', 0, 500],
    ['flushMax', 'Max flushing flow', 'gpm', 0, 15],
    ['rotation', 'Shaft rotation with flow into A', ['CW', 'CCW']],
    ['caseMaxQ', 'Pass: case flow without flushing, up to', 'gpm', 0, 40],
    ['veMin', 'Pass: volumetric efficiency from', 'pct', 50, 99],
  ],
  pvg: [
    ['center', 'Pump side module', ['open center', 'closed center']],
    ['mainRelief', 'Main relief (PVP)', 'psi', 500, 6000],
    ['flowA', 'Spool flow, port A', 'gpm', 1, 64],
    ['flowB', 'Spool flow, port B', 'gpm', 1, 64],
    ['lsA', 'LS relief A (0 = none)', 'psi', 0, 5500],
    ['lsB', 'LS relief B (0 = none)', 'psi', 0, 5500],
    ['shockA', 'Shock valve A (0 = none)', 'psi', 0, 6000],
    ['shockB', 'Shock valve B (0 = none)', 'psi', 0, 6000],
    ['pilotP', 'Pilot supply (PVP reducing valve)', 'psi', 100, 400],
    ['deadband', 'Spool deadband, share of stroke', 'pct', 0, 40],
    ['leak', 'Spool leakage at 3000 psi', 'gpm', 0, 2],
    ['leakMax', 'Pass: spool leakage up to', 'gpm', 0, 4],
    ['relTol', 'Pass: relief settings within ±', 'psi', 20, 400],
    ['flowTol', 'Pass: flow within ±', 'pct', 2, 30],
  ]
};
export const STARTERS = [
  { id: 'gen-cl75', type: 'cl', name: 'Generic 75 cc closed loop pump', disp: 75, limA: 75, limB: 75, ratedRpm: 2200, ratedP: 5000, ve: 95, me: 95, caseMaxP: 45,
    chargeDisp: 17, chargeSet: 350, hpRelief: 5500, limiter: 0, control: 'electric', ctlStart: 45, ctlEnd: 220, deadband: 15, rotation: 'CW',
    chargeMin: 330, chargeMax: 390, caseMaxQ: 5.5, veMin: 90 },
  { id: 'gen-ol60', type: 'ol', name: 'Generic 60 cc LS/PC piston pump', disp: 60, ratedRpm: 1800, ratedP: 3600, ve: 95, me: 92, caseMaxP: 25,
    control: 'pressure comp + LS', pcSet: 3000, lsMargin: 300, torqueLim: 0, rotation: 'CW', pcTol: 75, caseMaxQ: 2.5, veMin: 92 },
  { id: 'gen-mot60', type: 'mot', name: 'Generic 60 cc piston motor with loop flushing', disp: 60, dispMin: 60, ratedRpm: 2500, ratedP: 5000, ve: 95, me: 93, caseMaxP: 45,
    flushSet: 230, flushMax: 4, rotation: 'CW', caseMaxQ: 3, veMin: 92 },
  { id: 'gen-pvg', type: 'pvg', name: 'Generic PVG 32 section, open center', center: 'open center', mainRelief: 3000, flowA: 17, flowB: 17, lsA: 2200, lsB: 0,
    shockA: 0, shockB: 2500, pilotP: 200, deadband: 21, leak: 0.03, leakMax: 0.25, relTol: 75, flowTol: 10 }
];

// ---- Danfoss units from the shop. Numbers from Danfoss documents; what Danfoss does not publish is named in src.
export const DANFOSS = [
  { id: 'dan-90r075hf', type: 'cl', model: 's90', code: '90R075HF1BC80R4S1C03GBA353524', name: '90R075 HF, 350/350/24 bar', disp: 75, limA: 75, limB: 75, ratedRpm: 3600, ratedP: 5075, ve: 97, me: 95, caseMaxP: 44,
    chargeDisp: 14, chargeSet: 348, hpRelief: 5510, limiter: 5075, control: 'hydraulic', ctlStart: 44, ctlEnd: 160, deadband: 0, rotation: 'CW',
    chargeMin: 325, chargeMax: 385, caseMaxQ: 5, veMin: 90,
    src: 'Danfoss BC152886483413 and AX152886483063. Efficiency and pass limits are estimates.' }
];
export const DECODE = { '90R075HF1BC80R4S1C03GBA353524': [
  ['90', 'Series 90 pump'], ['R', 'Clockwise rotation, seen on the shaft'], ['075', '75 cc/rev, 500 to 3600 rpm rated'], ['HF', 'Hydraulic displacement control (HDC), pilot 3 to 11 bar, 44 to 160 psi'],
  ['1', 'Pressure limiter on A and B, relief valve sequenced 30 bar above it'], ['BC', 'Auxiliary pad SAE-B, sealed cover, 13 tooth coupling'], ['80', 'Twin port end cap: A, S and B on one side'], ['R', 'Remote charge filter: ports D and E must be joined through a filter'],
  ['4', 'Displacement limiters on both sides, about 5.1 cc per turn'], ['S1', 'Splined shaft, 14 teeth, 12/24 pitch'], ['C', 'Charge pump 14 cc/rev'], ['03', 'Control orifices: P 0.81 mm, tank 1.3 mm'], ['GBA', 'Valve plate CP15, +0.5°'],
  ['35', 'Limiter A 350 bar, 5075 psi above charge'], ['35', 'Limiter B 350 bar, 5075 psi above charge'], ['24', 'Charge relief 24 bar, 348 psi, in neutral at 1800 rpm']] };

// Condition of the unit. 0 = like new, 100 = done.
export const CONDITION = {
  cl: [['wear', 'Rotating group wear'], ['chargeWear', 'Charge pump wear'], ['reliefDrift', 'Charge relief lost setting'], ['hpDrift', 'High pressure relief A leaking'], ['stuck', 'Servo control sticking'], ['nullOff', 'Neutral offset (creep)']],
  ol: [['wear', 'Rotating group wear'], ['pcDrift', 'Compensator spring lost setting'], ['stuck', 'Control stuck toward low stroke']],
  mot: [['wear', 'Rotating group wear'], ['drag', 'Bearing or block drag'], ['flushOpen', 'Flushing valve stuck open']],
  pvg: [['wear', 'Spool leakage'], ['mainDrift', 'Main relief lost setting'], ['shockLeak', 'Shock valve not seating'], ['pveDead', 'PVE not moving the spool']]
};
