import { S90_LINES, S90_TAGS, S90_VIEW, s90Drawing, s90Update } from './s90.js';

// Live schematic of the bench, redrawn from drawing TB-FD200-2018 (the as-built sheet in the
// manual) with its item numbers. build(svg, onPick) once, then update(bench, dt, fmt) per frame.

// Component notes shown when a symbol is tapped. set = bench settings adjustable from there.
export const ITEMS = {
  1: { n: '200 HP VFD motor', p: 'Baldor F36-A000-0057', t: '200 HP, 575 V, 420 lb-ft from 0 to 2499 rpm. Speed pot covers 0 to 2300 rpm. In motor mode it holds the shaft back instead of driving it.' },
  uut: { n: 'Unit on test', p: '', t: 'Change its numbers and its condition in the Unit tab.' },
  8: { n: 'Cooler', p: 'Thermal Transfer BOL-400-2-6-LN', t: 'Cools the kidney flow before it goes back to tank.', set: ['cooler', 'ambient'] },
  9: { n: 'Suction ball valves', p: 'ASA SDA0125, 5 in butterfly', t: 'Two in series: one under the tank, one at the suction header on the left side of the bench. The tank valve stays open except for service.' },
  18: { n: 'Kidney return filter', p: 'Stauff RF130, element RE130G10B', t: 'Does most of the filtering on this bench, so it gets changed most often.' },
  19: { n: 'Contamination sensor', p: 'Hydac CS1000', t: 'Keep the oil cleaner than 17/15/12. On a flow rate error, turn its needle valve in.' },
  20: { n: 'Kidney pump relief', p: 'Sun RPGC-LEN', t: 'Manual text says 100 psi, the as-built drawing says 90 psi.', set: ['kidneyRelief'] },
  23: { n: 'Kidney and pilot pump', p: 'Permco tandem vane, 10 HP at 1200 rpm', t: 'Kidney section 24 gpm, pilot section 3.34 gpm. Runs whenever the panel is on.' },
  25: { n: 'Pilot pump relief', p: 'Sun RPGC-LDN', t: 'Sets the supply to the pilot manifold.', set: ['pilotRelief'] },
  38: { n: 'Linde pump', p: 'HPR135 with TL2 control, 100 HP at 1750 rpm', t: 'Supplies the bench PVG for motor and valve tests. Load sensing with a horsepower limit. LS margin is 300 psi in the manual text, 250 psi on the as-built drawing.', set: ['lindeLS', 'lindeHP'] },
  40: { n: 'Linde pressure filter', p: 'Stauff SF160, element SE160G10B', t: 'Protects the PVG and the unit on test. 87 psi bypass.', set: ['clogLinde'] },
  42: { n: 'LS relief', p: 'Atos RZME-A-010/350', t: 'Proportional relief on the Linde load sense line. This is what the Max motor pressure and Pressure control pots move. It limits, it does not make pressure: you only see it when the load asks for that much.' },
  43: { n: 'Closed loop flow meter', p: 'Webtec CT1500-5V-F-S-6', t: 'Range 12.5 to 400 gpm. Below that the turbine is under-ranged, so small loop flows cannot be trusted. Accuracy is 1% of reading above 15% of range.' },
  44: { n: 'Open loop pressure filter', p: 'Stauff SF300, element SE300G10B', t: 'Protects the load valve from a failing pump. 87 psi bypass, indicator at 73 psi.', set: ['clogOL'] },
  45: { n: 'Closed loop load valve', p: 'Atos SCLI-40313 with LIMZO-A-4/350', t: 'Loads the loop after the rectifier. The mechanical safety behind the proportional valve is 5000 psi in the manual, because the Atos relief is a 350 bar valve.', set: ['loadSafety', 'standby'] },
  rect: { n: 'Rectifier', p: '4 × Atos SCLI-40331 in Lynch FD-M-17007', t: 'Four check cartridges. Whichever side is high, oil crosses the filter, meter and load valve in the same direction and goes back to the low side.' },
  47: { n: 'Open loop flow meter', p: 'Webtec CT800-5V-F-S-3', t: 'Range 5 to 210 gpm. The -3 body is a code 61 flange rated 3000 psi in the Webtec data sheet, although the bench sensor list says 6000. It sits after the load valve, so it normally sees only return pressure.' },
  48: { n: 'Open loop load valve', p: 'Atos SCLI-32313 with LIMZO-A-3/350', t: 'Pressure pot moves the pilot. The safety is 5000 psi in the manual text and 5400 psi on the as-built drawing.', set: ['loadSafety', 'standby'] },
  16: { n: 'Tank top return filters', p: 'Stauff RF130, element RE130G10B', t: 'Bypass is in the element.' },
  65: { n: 'Case drain filter', p: 'Stauff RF130, element RE130G10B/4-B1.0', t: 'Must be the 1 bar bypass element. Any other element here can blow shaft seals. Indicator at 9.5 psi.', set: ['clogCase'] },
  3: { n: 'Case drain 1 meter', p: 'Webtec CT60-5V-S-S-6', t: '3/4 in coupler, range 0.8 to 16 gpm. Best for pumps with small charge flow and for motors.' },
  41: { n: 'Case drain 2 meter', p: 'Webtec CT400-5V-S-S-6', t: '1 in coupler, range 2.5 to 100 gpm. The same model reads Linde flow.' },
  51: { n: 'Motor back pressure valve', p: '2 × Sun RVIS-LCN, remote Sun RBAA-LDN', t: 'Loads the oil leaving the motor so you can test a built in flushing shuttle and relief.', set: ['backP'] },
  53: { n: 'Bench PVG', p: 'Danfoss PVG 120 / 32', t: 'Two proportional sections: PVG120 up to 64 gpm, PVG32 up to 26 gpm. Main relief 5500 psi in the manual text.', set: ['pvgMain'] },
  54: { n: 'Fine flow meter', p: 'Webtec CT15-5V-S-S-6', t: 'Range 0.25 to 4 gpm to tank. Use it for spool and relief leakage.' },
  55: { n: 'Pilot manifold', p: 'Sun custom FW-M-17014', t: 'Five stations, each with a vent valve and a proportional reducing valve. 1 and 2 are the 25 to 250 psi valves (PRDL-MEN), 3 to 5 are 50 to 485 psi (PRDL-MDN).' },
  56: { n: 'Flushing valve', p: 'Atos DHE-0613 with Sun RVCA-LDN', t: 'On: bleeds the low side of the loop to tank to carry out heat. Turn it off to read or set charge pressure. Setting is 250 psi here; the manual also says 285 and the drawing 230.', set: ['flushRelief'] },
  64: { n: 'Closed loop filter', p: 'Hydac DFBH/HC1320, high collapse', t: 'No bypass. Only the BH high collapse element: a BN element fits and folds at 300 psi. Indicator at 73 psi.', set: ['clogCL'] },
  gauge: { n: 'Panel gauges', p: '', t: 'Charge 0 to 1500, servo 0 to 1500, case 0 to 160, aux 0 to 10 000 psi. The charge transducer is on the charge gauge fitting. Servo pressure here is an estimate, the bench has no servo transducer.' },
  tank: { n: 'Tank', p: 'About 200 gal usable', t: 'Temperature sensor sits under the kidney relief.' },
  plate: { n: 'Mounting plate slide', p: 'Station 6', t: 'Plate enable feeds the slide valve and locks out the drive.' }
};

const T = 780;
// id, points, class, [unit types it shows for], values: b => [pressure, flow]
const P = (k) => b => b.r[k];
const hiA = b => b.stroke >= 0, lo = b => b.lowP;
// 'pi' lines are dashed: pilot, load sense and drain lines.
const L = [
  // suction
  ['s1', '650,780 650,520', 'su', 'cl ol', b => [b.oilIn ? 1 : 0, -0 + (b.x.o ? (b.u.type === 'ol' ? b.x.o.th : b.x.o.Qc) : 0)]],
  // closed loop hoses and bridge
  ['clA', '610,360 610,130 890,130', 'hp hose', 'cl', b => [b.r.PT1, (hiA(b) ? 1 : -1) * b.r.FM6]],
  ['clB', '690,360 690,270 890,270', 'hp hose', 'cl', b => [b.r.PT2, (hiA(b) ? -1 : 1) * b.r.FM6]],
  ['ac', '890,130 960,200', 'hp', 'cl', b => [b.r.PT1, hiA(b) ? b.r.FM6 : 0]],
  ['bc', '890,270 960,200', 'hp', 'cl', b => [b.r.PT2, hiA(b) ? 0 : b.r.FM6]],
  ['ea', '820,200 890,130', 'hp', 'cl', b => [lo(b), hiA(b) ? 0 : b.r.FM6]],
  ['eb', '820,200 890,270', 'hp', 'cl', b => [lo(b), hiA(b) ? b.r.FM6 : 0]],
  ['c1', '960,200 1100,200 1100,243', 'hp', 'cl', b => [Math.max(b.r.PT1, b.r.PT2), b.r.FM6]],
  ['c2', '1100,277 1100,312 820,312 820,278 A8 820,262 820,200', 'hp', 'cl', b => [lo(b), b.r.FM6 - (b.q.flush || 0) * (b.r.FM6 > 1 ? 1 : -1) * 0]],
  ['fl', '870,312 870,332', 'hp', 'cl', b => [lo(b), b.q.flush || 0]],
  ['fl2', '870,366 870,386', 'rt', 'cl', b => [b.q.flush ? 2 : 0, b.q.flush || 0]],
  ['chg', '560,385 527,385', 'hp', 'cl', b => [b.r.PT15, 0]],
  // open loop
  ['ol1', '650,360 650,24 1250,24 1250,113', 'hp hose', 'ol pvgload', b => [b.r.PT3, b.r.FM5]],
  ['ol2', '1250,147 1250,203', 'hp', 'ol pvgload', b => [b.r.PT3, b.r.FM5]],
  ['ol3', '1250,237 1250,285', 'rt', 'ol pvgload', b => [b.r.FM5 > .1 ? 2 : 0, b.r.FM5]],
  ['ol4', '1250,315 1250,345 1372,345 1372,683', 'rt', 'ol pvgload', b => [b.r.FM5 > .1 ? 2 : 0, b.r.FM5]],
  ['ol5', '1372,717 1372,780', 'rt', 'ol pvgload', b => [b.r.FM5 > .1 ? 2 : 0, b.r.FM5]],
  ['ols', '1250,178 1320,178 1320,8 560,8 560,360', 'ls', 'ol', b => [b.c.lsLine && b.r.PT3 > 5 ? b.r.PT3 : 0, 0]],
  // case drains
  ['cd1', '740,470 770,470 770,545', 'rt hose pi', 'cl ol mot', b => [b.c.caseHose === 1 && b.r.FM2 > .02 ? 2 : 0, b.c.caseHose === 1 ? b.r.FM2 : 0], b => b.c.caseHose === 1],
  ['cd1b', '770,575 770,683', 'rt pi', 'cl ol mot', b => [b.q.case > .02 ? 2 : 0, b.q.case]],
  ['cd2', '740,470 822,470 822,545', 'rt hose pi', 'cl ol mot', b => [b.c.caseHose === 2 && b.r.FM3 > .02 ? 2 : 0, b.c.caseHose === 2 ? b.r.FM3 : 0], b => b.c.caseHose === 2],
  ['cd2b', '822,575 822,640 770,640', 'rt pi', 'cl ol mot', b => [b.c.caseHose === 2 && b.r.FM3 > .02 ? 2 : 0, b.c.caseHose === 2 ? b.r.FM3 : 0]],
  ['cd3', '770,717 770,780', 'rt pi', 'cl ol mot', b => [b.q.case > .02 ? 2 : 0, b.q.case]],
  // pilots to the unit
  ['p1', '60,86 60,24 395,24 395,490 560,490', 'ch hose pi', 'cl', b => [b.r.PT6, 0], b => b.u.control === 'hydraulic'],
  ['p2', '115,86 115,36 380,36 380,505 560,505', 'ch hose pi', 'cl', b => [b.r.PT7, 0], b => b.u.control === 'hydraulic'],
  // kidney and pilot
  ['k0', '130,780 130,680', 'su', '*', b => [b.q.kidney ? 1 : 0, b.q.kidney]],
  ['k00', '290,680 290,725 130,725', 'su', '*', b => [b.q.pilot ? 1 : 0, -b.q.pilot]],
  ['k1', '130,640 130,547', 'rt', '*', b => [b.r.PT13, b.q.kidney]],
  ['k2', '130,513 130,480 60,480 60,583', 'rt', '*', b => [b.r.PT13, b.q.kidney]],
  ['k3', '60,617 60,780', 'rt', '*', b => [b.q.kidney ? 1 : 0, b.q.kidney]],
  ['k4', '130,588 180,588 180,593', 'rt', '*', b => [b.r.PT13, 0]],
  ['pp1', '290,640 290,537', 'ch', '*', b => [b.x.pilotSupply, b.q.pilot]],
  ['pp2', '290,503 290,240', 'ch', '*', b => [b.x.pilotSupply, 1]],
  ['pp3', '290,588 334,588 334,593', 'ch', '*', b => [b.x.pilotSupply, b.q.pilot * .7]],
  ['pp4', '290,575 243,575', 'ch', '*', b => [b.x.pilotSupply, 1]],
  ['pp5', '210,575 175,575 175,440 60,440 60,480', 'rt', '*', b => [b.q.pilot ? 1 : 0, b.q.pilot]],
  // Linde and bench PVG
  ['l0', '1000,780 1000,710', 'su', 'mot pvg pvgload', b => [b.x.linde ? 1 : 0, b.r.FM4]],
  ['l1', '1000,670 1000,647', 'hp', 'mot pvg pvgload', b => [b.r.PT14, b.r.FM4]],
  ['l2', '1000,613 1000,590', 'hp', 'mot pvg pvgload', b => [b.r.PT14, b.r.FM4]],
  ['l3', '1000,560 1000,540', 'hp', 'mot pvg pvgload', b => [b.r.PT14, b.r.FM4]],
  ['ls', '940,515 930,515 930,652 986,652 986,676', 'ls', 'mot pvg pvgload', b => [b.x.linde ? Math.max(60, b.r.PT14 - b.s.lindeLS) : 0, 0]],
  ['lst', '1180,540 1180,683', 'rt', 'mot pvg pvgload', b => { const f = b.u.type === 'mot' ? b.q.motOut || 0 : 0; return [f ? b.r.PT12 : 0, f]; }],
  ['lst2', '1180,717 1180,780', 'rt', 'mot pvg pvgload', b => { const f = b.u.type === 'mot' ? b.q.motOut || 0 : 0; return [f ? 1 : 0, f]; }],
  ['mA', '990,430 990,415 740,415', 'hp hose', 'mot', b => [b.r.PT4, b.c.motorSel === 'B' ? -b.q.motOut : b.q.motIn]],
  ['mB', '1050,430 1050,393 740,393', 'hp hose', 'mot', b => [b.r.PT5, b.c.motorSel === 'B' ? b.q.motIn : -b.q.motOut]],
  // PVG on test
  ['v1', '990,430 990,415 740,415', 'hp hose', 'pvg pvgload', b => [b.r.PT4, b.q.uutP]],
  ['v2', '740,440 860,440 860,683', 'rt hose', 'pvg pvgload', b => [b.q.uutT > .05 ? b.r.PT12 : 0, b.q.uutT]],
  ['v3', '860,717 860,780', 'rt', 'pvg pvgload', b => [b.q.uutT > .05 ? 1 : 0, b.q.uutT]],
  ['v4', '600,520 600,560 530,560 530,605', 'rt hose pi', 'pvg pvgload', b => [b.r.FM1 > .005 ? 1 : 0, b.r.FM1]],
  ['v5', '530,635 530,780', 'rt pi', 'pvg pvgload', b => [b.r.FM1 > .005 ? 1 : 0, b.r.FM1]],
  ...S90_LINES
];
// value tags: x, y, label, kind, getter, shows for
const TAGS = [
  [700, 100, 'PT1 loop A', 'psi', P('PT1'), 'cl'], [700, 240, 'PT2 loop B', 'psi', P('PT2'), 'cl'], [430, 350, 'PT15 charge', 'psi', P('PT15'), 'cl', 'gauge'],
  [430, 305, 'Servo gauge', 'psi', P('servo'), 'cl', 'gauge'], [1010, 142, 'FM6 loop flow', 'gpm', P('FM6'), 'cl', 43],
  [912, 344, 'Flushing', 'gpm', b => b.q.flush || 0, 'cl', 56],
  [1130, 60, 'PT3 open loop', 'psi', P('PT3'), 'ol pvgload'], [1274, 282, 'FM5 flow', 'gpm', P('FM5'), 'ol pvgload', 47],
  [782, 654, 'PT11 case', 'psi', P('PT11'), 'cl ol mot'], [662, 540, 'FM2 case 1', 'gpm', P('FM2'), 'cl ol mot', 3], [842, 542, 'FM3 case 2', 'gpm', P('FM3'), 'cl ol mot', 41],
  [398, 500, 'Speed', 'rpm', P('rpm'), 'cl ol mot', 1], [398, 548, 'Torque', 'lbft', P('torque'), 'cl ol mot', 1],
  [1024, 556, 'FM4 Linde', 'gpm', P('FM4'), 'mot pvg pvgload', 41], [1024, 604, 'PT14 Linde', 'psi', P('PT14'), 'mot pvg pvgload', 38],
  [760, 344, 'PT5 motor B', 'psi', P('PT5'), 'mot'], [760, 424, 'PT4 motor A', 'psi', P('PT4'), 'mot'],
  [760, 366, 'PT4 supply P', 'psi', P('PT4'), 'pvg pvgload'], [742, 452, 'PT12 return', 'psi', P('PT12'), 'pvg pvgload'], [548, 600, 'FM1 leakage', 'gpm', P('FM1'), 'pvg pvgload', 54], [662, 306, 'Work port', 'psi', P('workP'), 'pvg pvgload'],
  [180, 432, 'PT13 kidney', 'psi', P('PT13'), '*'], [180, 388, 'TT tank oil', 'temp', P('TT'), '*'], [180, 476, 'ISO code', 'text', b => b.q.kidney ? b.x.iso : 'off', '*', 19],
  ...S90_TAGS.map(t => [...t, 's90'])
];
const f = n => +n.toFixed(1), W = 'stroke="var(--ink)" stroke-width="2" fill="var(--sheet)"';
const diamond = (x, y, r = 17) => `<path d="M${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}Z" ${W}/>`;
const filt = (x, y, h) => diamond(x, y) + `<path d="${h ? `M${x},${y - 17}V${y + 17}` : `M${x - 17},${y}H${x + 17}`}" stroke="var(--ink)" stroke-width="2" stroke-dasharray="4 3"/>`;
const meter = (x, y, h) => `<circle cx="${x}" cy="${y}" r="15" ${W}/><path d="${h ? `M${x - 10},${y - 11}Q${x},${y} ${x + 10},${y - 11}M${x - 10},${y + 11}Q${x},${y} ${x + 10},${y + 11}` : `M${x - 11},${y - 10}Q${x},${y} ${x - 11},${y + 10}M${x + 11},${y - 10}Q${x},${y} ${x + 11},${y + 10}`}" fill="none" stroke="var(--ink)" stroke-width="2"/>`;
// Symbols follow ISO 1219-1. Flow runs top to bottom unless `up` is set.
const ink = (d, w = 2, more = '') => `<path d="${d}" fill="none" stroke="var(--ink)" stroke-width="${w}"${more}/>`;
const head = (x, y, a, s = 1) => `<path transform="translate(${x},${y}) rotate(${a}) scale(${s})" d="M0,0L-9,-4V4Z" fill="var(--ink)"/>`;
const DASH = ' stroke-dasharray="4 3"';
// Spring, and for a proportional valve the solenoid behind it, starting at the valve's right side.
const zig = (x, y) => `M${x},${y}l2,-5 3,10 3,-10 3,10 3,-10`;
const propSol = (x, y, w = 12, h = 16) => `<rect x="${x}" y="${y - h / 2}" width="${w}" height="${h}" ${W}/>${ink(`M${x},${y + h / 2}L${x + w},${y - h / 2}`, 1.5)}${ink(`M${x - 2},${y + h / 2 + 4}L${x + w + 1},${y - h / 2 - 4}`, 1.3)}${head(x + w + 2, y - h / 2 - 6, -58, .75)}`;
// Normally closed: the arrow sits beside the ports and inlet pressure opens it against the spring.
const relief = (x, y, prop, up, r = 0, s = 1) => `<g transform="translate(${x},${y})${r ? ` rotate(${r})` : ''} scale(${s},${up ? -s : s})"><rect x="-17" y="-17" width="34" height="34" ${W}/>${ink('M-6,-17V8')}${head(-6, 17, 90)}${ink('M0,-24H-25V4H-17', 1.6, DASH)}${ink(zig(17, 4), 1.8)}${prop ? propSol(31, 4) : ink('M18,16L32,-10', 1.4) + head(34, -13, -62, .75)}</g>`;
// Normally open: the arrow lines up with the ports and outlet pressure closes it. Flow runs upward.
const reducer = (x, y) => `<rect x="${x - 12}" y="${y - 12}" width="24" height="24" ${W}/>${ink(`M${x},${y + 12}V${y - 5}`)}${head(x, y - 12, -90, .85)}${ink(`M${x},${y - 20}H${x - 19}V${y}H${x - 12}`, 1.5, DASH)}${ink(`M${x + 12},${y}l1.5,-4 2.5,8 2.5,-8 2.5,8 1.5,-4`, 1.5)}${propSol(x + 23, y, 10, 14)}`;
const ball = (x, y, id) => `<g id="${id}"><path d="M${x - 11},${y - 12}H${x + 11}L${x - 11},${y + 12}H${x + 11}Z" ${W}/></g>`;
const shaft = (x1, x2, y, w = 9) => ink(`M${x1},${y}H${x2}`, w) + `<path d="M${x1},${y}H${x2}" stroke="var(--sheet)" stroke-width="${w - 4}"/>`;
const motorE = (x, y, r = 20) => `<circle cx="${x}" cy="${y}" r="${r}" ${W}/><text x="${x}" y="${y + r * .42}" class="E" font-size="${r * 1.2}">M</text>`;
const pump = (x, y, r = 20) => `<circle cx="${x}" cy="${y}" r="${r}" ${W}/><path d="M${x},${y - r}l${r * .38},${r * .6}h${-r * .76}Z" fill="var(--ink)"/>`;
// Diagonal arrow through a pump or motor: variable displacement.
const vary = (x, y, r) => ink(`M${x - r},${y + r}L${x + r - 4},${y - r + 4}`, 2.4) + head(x + r, y - r, -45, 1.2);
// Free flow runs along +x before rotation: from the point of the V, past the ball.
const check = (x, y, a, id, s = 1) => `<g id="${id}" transform="translate(${x},${y}) rotate(${a}) scale(${s})"><circle r="13" fill="var(--sheet)"/>${ink('M-13,0H-3M8,-9L-3,0L8,9', 2.2)}<circle class="ball" cx="4.8" r="5" fill="var(--sheet)" stroke="var(--ink)" stroke-width="2"/></g>`;
const lab = (x, y, t, a = 'start') => `<text x="${x}" y="${y}" class="lb" text-anchor="${a}">${t}</text>`;
const num = (x, y, n) => `<g class="no"><rect x="${x - 13}" y="${y - 9}" width="26" height="18" rx="9"/><text x="${x}" y="${y + 4.5}">${n}</text></g>`;
const box = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="enc"/>`;
const port = (x, y) => `<circle cx="${x}" cy="${y}" r="5" fill="var(--sheet)" stroke="var(--ink)" stroke-width="2"/>`;
const tank = (x, y) => `<path d="M${x - 12},${y - 7}v7h24v-7" fill="none" stroke="var(--ink)" stroke-width="2"/>`;
const hot = (id, x, y, w, h) => `<rect class="hot" data-i="${id}" x="${x}" y="${y}" width="${w}" height="${h}" rx="4" tabindex="0" role="button" aria-label="${ITEMS[id].n}"/>`;


let svg, els = {}, tagEls = [], conf = '';
export const VIEWS = {
  s90: S90_VIEW,
  cl: [388, 60, 772, 740], clh: [14, -6, 1146, 806], ol: [388, -6, 1012, 806], mot: [388, 320, 900, 480], pvg: [480, 280, 780, 520], pvgload: [480, -6, 920, 806],
  pilot: [10, 0, 380, 850], all: [10, -6, 1390, 856]
};
export function key(b) { return b.u.type === 'pvg' && b.c.workPort === 'load' ? 'pvgload' : b.u.type; }

export function build(node, onPick) {
  svg = node;
  const vis = t => `data-t="${t}"`;
  svg.innerHTML = `
  <rect x="24" y="${T}" width="1366" height="62" class="tank"/><rect x="26" y="${T + 14}" width="1362" height="46" class="oil"/>${lab(1230, 818, 'Tank, 200 gal')}
  <g data-t="pil">${box(35, 86, 330, 154)}${lab(64, 236, 'Pilot manifold')}</g>
  <g ${vis('cl')}>${box(784, 100, 374, 292)}${lab(1150, 384, 'Closed loop load', 'end')}</g>
  <g ${vis('ol pvgload')}>${box(1185, 86, 175, 240)}${lab(1266, 104, 'Open loop load')}</g>
  <g id="wires"></g>
  <g data-t="pil">${[0, 1, 2, 3, 4].map(i => { const x = 60 + 55 * i; return `${port(x, 86)}${ink(`M${x},91V168M${x},192V222`)}${reducer(x, 180)}<text x="${x + 6}" y="128" class="lb">${i + 1}</text><text x="${x + 6}" y="146" class="pv" id="pv${i}"></text>`; }).join('')}${ink('M60,222H290V240')}
   <text x="335" y="134" class="lb" text-anchor="middle">Plate</text><circle id="plateL" cx="335" cy="180" r="10" ${W}/>${num(335, 218, 55)}</g>
  <g data-t="*">${shaft(150, 191, 660)}${shaft(229, 270, 660)}${motorE(210, 660, 19)}${pump(130, 660)}${pump(290, 660)}${num(210, 700, 23)}
   ${relief(180, 610)}${tank(180, 638)}${num(218, 633, 20)}${relief(334, 610)}${tank(334, 638)}${num(376, 632, 25)}${filt(290, 520)}${num(322, 520, 63)}
   <circle cx="227" cy="575" r="16" ${W}/><text x="227" y="580" class="lb" text-anchor="middle">ISO</text>${diamond(130, 530)}${ink('M106,530H154')}${head(101, 530, 180)}${head(159, 530, 0)}${num(100, 556, 8)}
   ${filt(60, 600)}${num(28, 600, 18)}${ball(130, 752, 'v24')}</g>
  <g ${vis('cl ol mot')}>${box(706, 520, 214, 210)}${lab(842, 724, 'Case', 'middle')}${meter(770, 560)}${num(796, 590, 3)}${meter(822, 560)}${num(850, 606, 41)}${filt(770, 700)}${num(738, 700, 65)}${port(770, 520)}${port(822, 520)}</g>
  <g ${vis('cl')}>${port(784, 130)}${port(784, 270)}
   ${check(925, 165, 45, 'kac')}${check(925, 235, -45, 'kbc')}${check(855, 165, -45, 'kea')}${check(855, 235, 45, 'keb')}
   ${filt(1000, 200, 1)}${num(1000, 230, 64)}${meter(1055, 200, 1)}${num(1055, 230, 43)}${relief(1100, 260, 1)}${num(1056, 262, 45)}
   ${relief(870, 349)}${num(828, 349, 56)}${tank(870, 392)}</g>
  <g ${vis('ol pvgload')}>${port(1250, 86)}${filt(1250, 130)}${num(1284, 130, 44)}${relief(1250, 220, 1)}${num(1204, 224, 48)}${meter(1250, 300)}${num(1216, 300, 47)}${filt(1372, 700)}${num(1340, 700, 16)}</g>
  <g ${vis('mot pvg pvgload')}>${box(940, 430, 300, 110)}${lab(1232, 534, 'Bench PVG', 'end')}${num(960, 446, 53)}
   ${[[958, 'PVG120', 'b1'], [1102, 'PVG32', 'b2']].map(([x, n, id]) => `<g id="${id}">${spool(x + 21, 462, 28, 46)}</g>${ends(x + 20, 462, 86, 46)}${lab(x + 63, 451, n, 'middle')}`).join('')}
   ${shaft(940, 980, 690)}${motorE(920, 690, 20)}${pump(1000, 690)}${vary(1000, 690, 23)}${num(1044, 690, 38)}${lab(1061, 695, 'Linde')}
   ${ball(1000, 748, 'v39')}${filt(1000, 630)}${num(966, 630, 40)}${meter(1000, 575)}${num(966, 575, 41)}${relief(893, 508, 1, 1)}${ink('M930,545H893V525', 2, ' stroke-dasharray="7 5"')}${ink('M893,491V470H908V476')}${tank(908, 479)}${num(908, 452, 42)}${filt(1180, 700)}${num(1214, 700, 16)}
   ${port(990, 430)}${port(1050, 430)}${port(1140, 430)}${port(1200, 430)}${lab(1140, 418, 'A', 'middle')}${lab(1200, 418, 'B', 'middle')}</g>
  <g ${vis('mot')}>${relief(912, 393, 0, 0, -90, .6)}${relief(884, 415, 0, 1, 90, .6)}${num(946, 376, 51)}</g>
  <g ${vis('pvg pvgload')}>${filt(860, 700)}${num(828, 700, 16)}${meter(530, 620)}${num(502, 620, 54)}${lab(868, 590, '')}</g>
  <g ${vis('cl ol mot')}>${lab(412, 404, 'VFD')}${shaft(494, 526, 440, 11)}${shaft(538, 560, 440, 11)}${motorE(458, 440, 36)}
   ${ink('M526,426v28M538,426v28', 4)}
   <path id="dirA" d="M520,412q12,-14 24,0m-1,-9 1,9 -9,0" fill="none" stroke="var(--ink)" stroke-width="2.2"/></g>
  <g ${vis('cl ol')}>${ball(650, 590, 'v9')}${ball(650, 725, 'v9t')}${box(588, 634, 100, 34)}${lab(638, 655, 'Suction', 'middle')}${num(676, 612, 9)}</g>
  <rect x="560" y="360" width="180" height="160" rx="3" class="uut"/><g id="uutS"></g>
  <text x="650" y="511" class="lb" text-anchor="middle" id="uutN"></text>
  <g ${vis('cl')}>${lab(618, 376, 'A')}${lab(698, 376, 'B')}</g><g ${vis('mot')}>${lab(734, 420, 'A', 'end')}${lab(734, 398, 'B', 'end')}</g><g ${vis('pvg pvgload')}>${lab(734, 420, 'P', 'end')}${lab(734, 445, 'T', 'end')}</g>
  <g ${vis('pvg')}><path d="M650,360V338" stroke="var(--ink)" stroke-width="3"/><path d="M643,331l14,14m0,-14 -14,14" stroke="var(--ink)" stroke-width="2.5"/>${lab(636, 344, 'Blocked', 'end')}</g>
  <g ${vis('s90')}>${s90Drawing({ W, relief, check, filt, lab, num, port, tank, ink, head, shaft, vary, zig })}</g>
  <g id="tags"></g><g id="hots">
  <g data-t="*">${hot(55, 35, 86, 270, 154)}${hot('plate', 308, 120, 55, 80)}${hot(23, 105, 638, 210, 46)}${hot(20, 160, 590, 44, 40)}${hot(25, 314, 590, 48, 40)}${hot(19, 208, 556, 38, 38)}${hot(8, 108, 510, 44, 40)}${hot(18, 40, 580, 40, 40)}</g>${hot('tank', 24, 780, 1366, 62)}
  <g ${vis('cl ol mot')}>${hot(3, 750, 540, 40, 40)}${hot(41, 802, 540, 40, 40)}${hot(65, 750, 680, 40, 40)}${hot(1, 412, 396, 92, 88)}</g><g ${vis('cl ol')}>${hot(9, 630, 572, 40, 36)}</g>
  <g ${vis('cl')}>${hot('rect', 826, 136, 128, 128)}${hot(64, 980, 180, 40, 40)}${hot(43, 1036, 180, 40, 40)}${hot(45, 1080, 236, 56, 44)}${hot(56, 850, 328, 50, 42)}${hot('gauge', 428, 310, 100, 98)}</g>
  <g ${vis('ol pvgload')}>${hot(44, 1230, 110, 40, 40)}${hot(48, 1230, 200, 60, 40)}${hot(47, 1232, 282, 36, 36)}${hot(16, 1352, 680, 40, 40)}</g>
  <g ${vis('mot pvg pvgload')}>${hot(53, 940, 430, 300, 110)}${hot(38, 976, 666, 90, 48)}${hot(40, 980, 610, 40, 40)}${hot(42, 876, 486, 52, 40)}</g>
  <g ${vis('mot')}>${hot(51, 866, 366, 68, 78)}</g><g ${vis('pvg pvgload')}>${hot(54, 512, 602, 36, 36)}</g>${hot('uut', 560, 360, 180, 160)}</g>`;
  const w = svg.querySelector('#wires');
  w.innerHTML = L.map(([id, pts, cls, t]) => { const d = wire(pts), h = cls.includes('hose'); return `<g data-t="${t}" id="w-${id}">${h ? `<path d="${d}" class="ho"/>` : ''}<path d="${d}" class="ln${cls.startsWith('ls') ? ' ls' : cls.includes(' pi') ? ' pi' : ''}"/><path d="${d}" class="fw"/></g>`; }).join('');
  L.forEach(([id]) => { const g = svg.querySelector('#w-' + id); els[id] = { g, ln: g.querySelector('.ln'), fw: g.querySelector('.fw'), off: 0 }; });
  svg.querySelector('#tags').innerHTML = TAGS.map(([x, y, n, , , t], i) => `<g data-t="${t}" transform="translate(${x},${y})"><rect width="${n.startsWith('FM2') || n.startsWith('FM3') ? 86 : 98}" height="40" rx="4" class="tg"/><text x="7" y="14" class="tl">${n}</text><text x="7" y="33" class="tv" id="tg${i}"></text></g>`).join('');
  tagEls = TAGS.map((_, i) => svg.querySelector('#tg' + i));
  for (const h of svg.querySelectorAll('.hot')) { h.onclick = () => onPick(h.dataset.i); h.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(h.dataset.i); } }; }
  conf = '';
}
function wire(s) { // "x,y x,y A8 x,y" where A8 marks a hop over a crossing line
  const p = s.split(' '); let d = 'M' + p[0];
  for (let i = 1; i < p.length; i++) { if (p[i][0] === 'A') { d += ` A8,8 0 0 1 ${p[++i]}`; } else d += ' L' + p[i]; }
  return d;
}
// 4/3 spool with P and T below, A and B above. `open` joins P to T in neutral.
function spool(x, y, w, h, open) {
  const X = i => x + i * w, a = X(0) + 7, b = X(0) + w - 7, B = y + h;
  const stop = (u, v, s) => `M${u},${v}v${7 * s}m-4,0h8`;
  return [0, 1, 2].map(i => `<rect x="${X(i)}" y="${y}" width="${w}" height="${h}" ${W}/>`).join('')
    + ink(`M${a},${B}V${y + 7}M${b},${y}V${B - 7}`) + head(a, y, -90, .85) + head(b, B, 90, .85)
    + ink(stop(a + w, y, 1) + stop(b + w, y, 1) + (open ? `M${a + w},${B}v-12H${b + w}v12` : stop(a + w, B, -1) + stop(b + w, B, -1)))
    + ink(`M${a + 2 * w},${B}L${b + 2 * w},${y}M${a + 2 * w},${y}L${b + 2 * w},${B}`)
    + [-1, 1].map(s => head(b + 2 * w, s < 0 ? y : B, s * Math.atan2(h, b - a) * 180 / Math.PI, .85)).join('');
}
// ISO draws the spool at rest, so the position in use is shaded instead of moved.
export const shade = (g, v) => { const at = v > .04 ? 0 : v < -.04 ? 2 : 1; g.querySelectorAll(':scope > rect').forEach((r, i) => r.style.fill = i === at ? 'var(--act)' : ''); };
// Ends of a proportional valve: a solenoid each side, and the two lines that mean it can stop anywhere.
const ends = (x, y, w, h) => ink(`M${x - 2},${y - 4}h${w + 4}M${x - 2},${y + h + 4}h${w + 4}`, 1.5) + [x - 13, x + w].map((u, i) => `<rect x="${u}" y="${y + h / 2 - 10}" width="13" height="20" ${W}/>` + ink(i ? `M${u},${y + h / 2 - 10}l13,20` : `M${u},${y + h / 2 + 10}l13,-20`, 1.5) + ink(`M${u + 1},${y + h / 2 + 14}l10,-24`, 1.3) + head(u + 12, y + h / 2 - 14, -67, .75)).join('');
function uutSymbol(b) {
  const { type } = b.u, c = `<circle cx="650" cy="440" r="46" ${W}/>`, tri = (y, s) => `<path d="M650,${y}l14,${22 * s}h-28Z" fill="var(--ink)"/>`;
  if (type === 'pvg') return `<g id="usp">${spool(608, 410, 28, 54, b.u.center === 'open center')}</g>${ends(607, 410, 86, 54)}<circle id="led" cx="580" cy="486" r="7" stroke="var(--ink)" stroke-width="1.5"/>${lab(592, 491, 'PVE')}`;
  const variable = type === 'cl' || type === 'ol' && b.u.control !== 'fixed displacement' || b.u.dispMin < b.u.disp;
  return c + (type === 'mot' ? tri(416, -1) + tri(464, 1) : tri(394, 1) + (type === 'cl' ? tri(486, -1) : '')) + (type === 'cl' ? `<circle cx="588" cy="478" r="15" ${W}/><path d="M588,463l6,9h-12Z" fill="var(--ink)"/>` : '') + (variable ? vary(650, 440, 46) : '');
}
const COL = { su: 'var(--su)', rt: 'var(--rt)', ch: 'var(--ch)', ls: 'var(--ch)' };
export function update(b, dt, fmt, still, full) {
  const k = key(b), pil = full || (k === 'cl' && b.u.control === 'hydraulic'), ins = full === 's90', sig = full + k + JSON.stringify(b.u);
  if (sig !== conf) {
    conf = sig;
    for (const g of svg.querySelectorAll('[data-t]')) g.style.display = (g.dataset.t === '*' ? full : g.dataset.t === 'pil' ? pil : g.dataset.t === 's90' ? ins : ins ? false : g.dataset.t.split(' ').includes(k)) ? '' : 'none';
    svg.querySelector('#uutS').innerHTML = uutSymbol(b);
    const nm = svg.querySelector('#uutN'); nm.textContent = b.u.name.length > 22 ? b.u.name.slice(0, 21) + '…' : b.u.name;
  }
  for (const [id, , cls, t, get, show] of L) {
    const e = els[id]; if (e.g.style.display === 'none' && !(!ins && show && t.split(' ').includes(k))) continue;
    if (show && !ins) { const v = show(b); e.g.style.display = v ? '' : 'none'; if (!v) continue; }
    const [p, q] = get(b), kind = cls.slice(0, 2), live = p > 0.5 || Math.abs(q) > 0.03;
    const col = !live ? 'var(--off)' : kind === 'hp' ? (p > 600 ? 'var(--hp)' : 'var(--ch)') : COL[kind];
    if (e.col !== col) e.ln.style.stroke = e.col = col;
    const moving = Math.abs(q) > 0.03;
    if (moving !== e.mv) e.fw.style.display = (e.mv = moving) ? '' : 'none';
    if (moving && !still) { e.off = (e.off - Math.sign(q) * dt * (12 + 16 * Math.sqrt(Math.abs(q)))) % 1000; e.fw.style.strokeDashoffset = f(e.off); }
  }
  TAGS.forEach(([, , , kind, get, t], i) => { if (t !== '*' && !(t === 's90' ? ins : t.split(' ').includes(k))) return; const v = get(b), s = kind === 'text' ? v : fmt(v || 0, kind); if (tagEls[i].textContent !== s) tagEls[i].textContent = s; });
  const $ = i => svg.querySelector('#' + i); if (ins) s90Update(b, $, shade);
  b.c.pil.forEach((p, i) => { $('pv' + i).textContent = b.r['PT' + (6 + i)] > 1 ? fmt(b.r['PT' + (6 + i)], 'psi', 1) : 'off'; });
  const fill = (id, open) => { const g = $(id); if (g) g.firstChild.style.fill = open ? 'var(--sheet)' : 'var(--ink)'; };
  fill('v9', b.c.suction); fill('v9t', b.c.tankValve); fill('v39', b.c.lindeSuction); $('plateL').style.fill = b.c.plate ? '#1fa04b' : 'var(--sheet)';
  const dir = b.u.type === 'mot' && b.x.rot ? b.x.rot : b.udir; $('dirA').setAttribute('transform', dir === 'CW' ? '' : 'translate(1064,0) scale(-1,1)');
  const st = b.stroke, hi = b.x.high; for (const [id, on] of [['kac', st > 0], ['keb', st > 0], ['kbc', st < 0], ['kea', st < 0]]) $(id).querySelector('.ball').setAttribute('cx', on && b.r.FM6 > 0.3 ? 9 : 4.8);
  const us = $('usp'); if (us) { shade(us, b.sr); $('led').style.fill = !b.x.Qs && !b.c.valveOn ? 'var(--off)' : b.x.pveErr ? '#d9261c' : '#1fa04b'; }
  const sec = (sel, pct) => sel === 'off' ? 0 : (sel === 'A' ? 1 : -1) * Math.min(1, .35 + pct / 150);
  const m = b.u.type === 'mot' && b.c.mode === 'motor';
  shade($('b1'), m ? sec(b.c.motorSel, b.c.motorSpeed) : sec(b.c.p120, b.c.f120));
  shade($('b2'), sec(b.c.p32, b.c.f32));
}
