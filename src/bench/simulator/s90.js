// Danfoss Series 90, 075 frame, twin port end cap, HDC control, remote charge filtration.
// Shape and port positions: Technical Information BC152886483413 rev 0912, pages 54, 55, 80, 83.
// Internals: page 7 (pictorial and schematic) and page 33 (HDC schematic).
// Local axes in metres: z = 0 is the mounting face, +z toward the end cap, y up. Seen from the end cap the ports are on the right (+x).
export function buildS90(T, h) {
  const { V, box, cyl, add, M, ghost, mats, g } = h, { chrome, zinc, gold, black } = mats, iron = M('#33373a', .6, .5), body = ghost('#3a3f43', .55, .5), P = {}, mm = v => v / 1000;
  const bx = (x0, x1, y0, y1, z0, z1, m = body) => box(mm(x1 - x0), mm(y1 - y0), mm(z1 - z0), m, mm(x0 + x1) / 2, mm(y0 + y1) / 2, mm(z0 + z1) / 2, g);
  const cy = (r, l, m, x, y, z, ax, seg = 32, r2) => cyl(mm(r), mm(l), m, mm(x), mm(y), mm(z), ax, g, mm(r2 === undefined ? r : r2), seg), hex = (r, l, x, y, z, ax, m = zinc) => cy(r, l, m, x, y, z, ax, 6);
  // flange: 127 pilot, four 14.27 holes on 114.5 square; shaft S1, 14 tooth 12/24
  { const s = new T.Shape(), a = .0725, c = .016; s.moveTo(-a + c, -a); s.lineTo(a - c, -a); s.lineTo(a, -a + c); s.lineTo(a, a - c); s.lineTo(a - c, a); s.lineTo(-a + c, a); s.lineTo(-a, a - c); s.lineTo(-a, -a + c); s.closePath(); for (const x of [-1, 1]) for (const y of [-1, 1]) { const p = new T.Path(); p.absarc(x * .05725, y * .05725, .0071, 0, 7, false); s.holes.push(p); hex(10, 9, x * 57.25, y * 57.25, 19, 'z'); } add(new T.ExtrudeGeometry(s, { depth: .0142, bevelEnabled: false }), iron, 0, 0, 0, g); }
  cy(63.5, 12.4, iron, 0, 0, -6.2, 'z', 48);
  // housing: tapered nose, square centre section, servo bore across the top, end cap
  cy(86, 78, body, 0, -2, 53, 'z', 40, 70); bx(-86, 86, -93.7, 92, 84, 205); bx(-88, 88, 60, 122, 160, 214);
  bx(-94, 92, -99, 118, 206, 290, ghost('#30353a', .55, .5));
  for (const x of [-1, 1]) { cy(31, 12, iron, x * 94, 86, 188, 'x', 32); for (let i = 0; i < 3; i++) hex(5, 5, x * 102, 86 + 23 * Math.cos(i * 2.094), 188 + 23 * Math.sin(i * 2.094), 'x'); hex(9, 7, x * 103, 86, 188, 'x'); cy(3.6, 16, zinc, x * 110, 86, 188, 'x', 12); }   // servo covers with displacement limiters, option 4
  for (const x of [-60, -20, 20, 60]) hex(7, 6, x, -96, 110 + (x < 0 ? 20 : 60), 'y');
  // auxiliary pad BC: SAE-B with sealed cover
  cy(62, 9, iron, 0, 0, 294, 'z', 40); cy(50.8, 8, M('#25292c', .5, .5), 0, 0, 302, 'z', 40); for (let i = 0; i < 6; i++) hex(7, 6, 55 * Math.cos(i * 1.047 + .5), 55 * Math.sin(i * 1.047 + .5), 301, 'z');
  for (const x of [-78, 78]) for (const y of [-34, 34]) hex(11, 8, x, y, 294, 'z');
  const port = (k, x, y, z, r, d, len = 12, m = zinc) => { const D = V(...d); hex(r * 1.25, len, x + d[0] * len / 2, y + d[1] * len / 2, z + d[2] * len / 2, d[0] ? 'x' : d[1] ? 'y' : 'z', m); P[k] = [g, V(mm(x), mm(y), mm(z)).addScaledVector(D, mm(len)), D]; };
  // twin ports, 1 in code 62 split flange, 61 mm above and below the suction port
  for (const [k, y] of [['A', -61], ['B', 61]]) { box(.004, .052, .082, iron, .0935, mm(y), .248, g); for (const a of [-1, 1]) for (const c of [-1, 1]) hex(7.5, 7, 100, y + a * 13.9, 248 + c * 28.6, 'x', gold); cy(24, 14, zinc, 101, y, 248, 'x'); P[k] = [g, V(.108, mm(y), .248), V(1, 0, 0)]; }
  port('S', 92, 0, 242.3, 17, [1, 0, 0], 16); port('C', 0, 122, 172.2, 14, [0, 1, 0]); hex(17, 5, -40.6, -94, 141.7, 'y');
  port('M4', -73, 122, 190, 7, [0, 1, 0], 9); port('M5', 73, 122, 190, 7, [0, 1, 0], 9); hex(10, 7, 0, 0, 0, 'y'); g.children[g.children.length - 1].visible = false;
  hex(9, 8, 40, 121, 262, 'y'); hex(9, 8, 40, -102, 248, 'y');                                  // M2 and M1 plugs
  hex(16, 13, 0, 124, 258, 'y'); cy(5, 8, zinc, 0, 134, 258, 'y', 12);                           // charge relief valve
  for (const y of [-54, 54]) { hex(19, 11, -99, y, 250, 'x'); hex(11, 7, -108, y, 250, 'x'); cy(4, 7, zinc, -114, y, 250, 'x', 12); }   // multi-function valves
  // remote filter manifold: E 119 and D 159 mm out, M3 on its back
  bx(-174, -94, -22, 22, 238, 267, iron); port('E', -119, -5.6, 267, 11, [0, 0, 1], 9); port('D', -159, 5.6, 267, 11, [0, 0, 1], 9); port('G', -122, 4, 238, 7, [0, 0, -1], 9);
  // HDC on top: X1 139.0 high, 68.2 off centre; X2 148.9 high on centre
  bx(-78, 78, 92, 118, 68, 158, M('#3d4347', .55, .5)); cy(17, 120, iron, 6, 122, 108, 'x'); bx(-86, -48, 116, 131, 104, 142, iron); bx(-20, 20, 116, 140, 107, 145, iron); port('X', -68.2, 131, 121.8, 8, [0, 1, 0], 8); port('Y', -1.2, 140, 125.3, 8, [0, 1, 0], 9); hex(9, 9, 70, 122, 108, 'x');
  for (const [x, z] of [[-70, 76], [-70, 150], [70, 150], [66, 80]]) hex(5.5, 6, x, 121, z, 'y');
  // ---- rotating group and servo, seen through the housing
  const barrel = new T.Group(); g.add(barrel); barrel.add(new T.Object3D()); const cb = (r, l, m, x, y, z, ax, par, r2, seg) => cyl(mm(r), mm(l), m, mm(x), mm(y), mm(z), ax, par, mm(r2 === undefined ? r : r2), seg || 28);
  cb(17.5, 300, chrome, 0, 0, 145, 'z', barrel); cb(15.6, 45, zinc, 0, 0, -30, 'z', barrel, 15.6, 14); cb(56, 84, M('#c79a4b', .35, .8, { transparent: true, opacity: .55 }), 0, 0, 158, 'z', barrel);
  const pist = []; for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, q = new T.Group(); q.position.set(.041 * Math.cos(a), .041 * Math.sin(a), 0); barrel.add(q); cb(10.2, 58, chrome, 0, 0, 34, 'z', q); add(new T.SphereGeometry(.0085, 16, 12), gold, 0, 0, 0, q); cb(12.5, 5, gold, 0, 0, -7, 'z', q); pist.push([q, a]); }
  cy(56, 5, M('#a8703a', .35, .8), 0, 0, 203, 'z', 40);                                            // valve plate
  const swash = new T.Group(); swash.position.z = .078; g.add(swash); const blue = M('#4d7fb8', .35, .7); cb(58, 11, blue, 0, 0, -5, 'z', swash); const cr = add(new T.CylinderGeometry(.058, .058, .1, 32, 1, false, Math.PI / 2, Math.PI), M('#3c648f', .4, .7), 0, 0, 0, swash); cr.scale.set(1, 1, .55); cr.position.z = -.008; cr.rotation.y = Math.PI / 2 * 0;
  box(.012, .04, .016, blue, 0, .066, 0, swash); box(.012, .014, .118, blue, 0, .085, .052, swash);     // arm to the servo piston
  const servo = new T.Group(); servo.position.set(0, .086, .188); g.add(servo); for (const x of [-1, 1]) cb(24, 22, M('#b9bec1', .3, .8), x * 34, 0, 0, 'x', servo); cb(9, 60, zinc, 0, 0, 0, 'x', servo);
  const cg = new T.Group(); cg.position.z = .262; barrel.add(cg); cb(23, 20, gold, 0, 0, 0, 'z', cg, 23, 9);      // charge pump, 14 cc
  const names = { A: 'A', B: 'B', S: 'S', C: 'L1', X: 'X1', Y: 'X2', M4: 'M4', M5: 'M5', G: 'M3', D: 'D', E: 'E' }, off = { G: [-.03, .035, -.012], X: [-.03, .02, 0], Y: [.03, .02, 0], C: [.03, .02, 0], D: [-.03, -.02, 0], E: [.004, -.034, 0] };
  const tags = new T.Group(); g.add(tags); for (const k in names) { const c = document.createElement('canvas'); c.width = 128; c.height = 72; const q = c.getContext('2d'); q.fillStyle = '#ffc61a'; q.fillRect(0, 0, 128, 72); q.fillStyle = '#191919'; q.font = '700 54px Barlow,Arial'; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(names[k], 64, 40); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; const s = new T.Sprite(new T.SpriteMaterial({ map: t, toneMapped: false })); s.scale.set(.032, .018, 1); const [, p, d] = P[k]; s.position.copy(p).add(off[k] ? V(...off[k]) : d.x ? V(-.004, 0, .062) : V(.012, .012, 0)); tags.add(s); }
  // external charge filter between D and E
  const f = new T.Group(); g.add(f); f.position.set(-.25, .02, .36); cyl(.034, .03, black, 0, .05, 0, 'y', f); cyl(.04, .13, M('#e9ebea', .4), 0, -.03, 0, 'y', f); P.fi = [g, V(-.285, .07, .36), V(-1, 0, 0)]; P.fo = [g, V(-.215, .07, .36), V(1, 0, 0)];
  return { P, barrel, pist, swash, servo, tags, filter: f,
    // k = signed swashplate angle in radians, + sends oil out of A with CW rotation
    move(k, ang) { barrel.rotation.z = ang; swash.rotation.y = -k; servo.position.x = -Math.tan(k) * .11; pist.forEach(([q, a]) => { q.position.z = .088 + Math.tan(k) * .041 * Math.cos(a + ang); }); } };
}

// ---- circuit inside the pump, drawn at x 1500 to 2400 on the same sheet as the bench schematic
const Q = b => b.x.s90 || {}, hiA = b => b.stroke >= 0;
export const S90_VIEW = [1500, -10, 900, 730];
export const S90_LINES = [
  ['zA', '1640,306 1640,180 2360,180', 'hp', 's90', b => [b.r.PT1, (hiA(b) ? 1 : -1) * b.r.FM6]],
  ['zB', '1640,394 1640,520 2360,520', 'hp', 's90', b => [b.r.PT2, (hiA(b) ? -1 : 1) * b.r.FM6]],
  ['zS', '1760,680 1760,376', 'su', 's90', b => [b.rpm > 5 && b.oilIn ? 1 : 0, b.q.charge || 0]],
  ['zD', '1786,350 1853,350', 'ch', 's90', b => [b.q.charge ? 5 : 0, b.q.charge || 0]],
  ['zE', '1887,350 2030,350', 'ch', 's90', b => [b.r.PT15, b.q.charge || 0]],
  ['zG', '2030,350 2130,350 2130,282', 'ch', 's90', b => [b.r.PT15, hiA(b) ? 0 : Q(b).make || 0]],
  ['zg', '2130,350 2130,418', 'ch', 's90', b => [b.r.PT15, hiA(b) ? Q(b).make || 0 : 0]],
  ['zca', '2130,248 2130,180', 'hp', 's90', b => [b.r.PT1, hiA(b) ? 0 : Q(b).make || 0]],
  ['zcb', '2130,452 2130,520', 'hp', 's90', b => [b.r.PT2, hiA(b) ? Q(b).make || 0 : 0]],
  ['zha', '2210,180 2210,248', 'hp', 's90', b => [b.r.PT1, hiA(b) ? Q(b).hprv || 0 : 0]],
  ['zha2', '2210,282 2210,350 2130,350', 'ch', 's90', b => [b.r.PT15, hiA(b) ? Q(b).hprv || 0 : 0]],
  ['zhb', '2210,520 2210,452', 'hp', 's90', b => [b.r.PT2, hiA(b) ? 0 : Q(b).hprv || 0]],
  ['zhb2', '2210,418 2210,350', 'ch', 's90', b => [b.r.PT15, hiA(b) ? 0 : Q(b).hprv || 0]],
  ['zla', '2290,180 2290,248', 'hp', 's90', b => [b.r.PT1, 0]], ['zlb', '2290,520 2290,452', 'hp', 's90', b => [b.r.PT2, 0]],
  ['zr', '2030,350 2030,413', 'ch', 's90', b => [b.r.PT15, Q(b).crv || 0]], ['zr2', '2030,447 2030,470', 'rt', 's90', b => [Q(b).crv > .03 ? 2 : 0, Q(b).crv || 0]],
  ['zP', '1960,350 1960,36 1744,36 1744,60', 'ch', 's90', b => [b.r.PT15, Math.abs(Q(b).mv || 0) > .02 ? 1 : 0]],
  ['zM5', '1744,108 1744,130 1712,130 1712,236', 'ch', 's90', b => [Q(b).M5 || 0, Q(b).mv > .02 ? 2 : Q(b).mv < -.02 ? -2 : 0]],
  ['zM4', '1784,108 1784,130 1816,130 1816,236', 'ch', 's90', b => [Q(b).M4 || 0, Q(b).mv < -.02 ? 2 : Q(b).mv > .02 ? -2 : 0]],
  ['zX2', '1590,84 1660,84', 'ch', 's90', b => [b.r.PT7, 0]], ['zX1', '1935,84 1868,84', 'ch', 's90', b => [b.r.PT6, 0]],
  ['zL', '1600,374 1560,374 1560,680', 'rt', 's90', b => [b.q.case > .02 ? 2 : 0, b.q.case]]
];
export const S90_TAGS = [
  [1506, 24, 'X2, pilot 2', 'psi', b => b.r.PT7], [1975, 64, 'X1, pilot 1', 'psi', b => b.r.PT6], [1604, 160, 'M5 servo', 'psi', b => Q(b).M5], [1826, 160, 'M4 servo', 'psi', b => Q(b).M4],
  [2262, 120, 'M1, side A', 'psi', b => b.r.PT1], [2262, 536, 'M2, side B', 'psi', b => b.r.PT2], [1972, 290, 'M3 charge', 'psi', b => b.r.PT15], [1772, 392, 'Charge flow', 'gpm', b => b.q.charge || 0],
  [1912, 446, 'Over relief', 'gpm', b => Q(b).crv], [1506, 226, 'Swashplate', 'text', b => (Q(b).deg || 0).toFixed(1) + '°'], [1572, 560, 'Case out', 'gpm', b => b.q.case]
];
export function s90Drawing({ W, relief, check, filt, lab, num, port, tank }) {
  const chk = (y, a, id) => `<g id="${id}" transform="translate(2130,${y}) rotate(${a})"><circle r="17" fill="var(--sheet)"/><path d="M-3,-12 L10,0 L-3,12" fill="none" stroke="var(--ink)" stroke-width="2.5"/><circle class="ball" cx="-3" r="7" fill="var(--ink)"/></g>`;
  const enc = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" class="enc"/>`;
  return `${enc(1536, 0, 800, 640)}${enc(2100, 206, 226, 118)}${enc(2100, 376, 226, 118)}${lab(2320, 224, 'Multi-function valve A', 'end')}${lab(2320, 488, 'Multi-function valve B', 'end')}
  <path d="M1500,350H1596M1684,350H1734" stroke="var(--ink)" stroke-width="7"/><circle cx="1640" cy="350" r="44" ${W}/><path d="M1640,306l13,21h-26ZM1640,394l13,-21h-26Z" fill="var(--ink)"/><g id="zsw"><path d="M1592,350H1688m-12,-7 12,7 -12,7" fill="none" stroke="var(--ink)" stroke-width="3"/></g>
  <circle cx="1760" cy="350" r="26" ${W}/><path d="M1786,350l-15,-9v18Z" fill="var(--ink)"/>${lab(1690, 398, '75 cc')}${lab(1768, 318, '14 cc')}
  <g><rect x="1660" y="62" width="24" height="44" ${W}/><path d="M1660,92l12,-8 -12,-8Z" fill="var(--ink)"/><rect x="1844" y="62" width="24" height="44" ${W}/><path d="M1868,92l-12,-8 12,-8Z" fill="var(--ink)"/><clipPath id="zc"><rect x="1684" y="58" width="160" height="54"/></clipPath><g clip-path="url(#zc)"><g id="zsp"><rect x="1664" y="60" width="66" height="48" ${W}/><rect x="1730" y="60" width="66" height="48" ${W}/><rect x="1796" y="60" width="66" height="48" ${W}/><path d="M1682,64V104m-5,-8 5,8 5,-8M1712,104V64m-5,8 5,-8 5,8M1744,60v10m-6,0h12M1744,108v-14M1784,108V60M1744,94H1784M1810,64L1844,104m-10,-3 10,3 -2,-10M1844,64L1810,104m2,-10 -2,10 10,-3" fill="none" stroke="var(--ink)" stroke-width="2"/></g></g></g>${lab(1764, 20, 'HF control, 3 to 11 bar', 'middle')}
  <path d="M1784,60V48H1800" fill="none" stroke="var(--ink)" stroke-width="2"/>${tank(1812, 52)}
  <rect x="1696" y="236" width="136" height="40" ${W}/><g id="zpi"><path d="M1744,238v36M1784,238v36" stroke="var(--ink)" stroke-width="9"/><path d="M1744,256H1784M1764,256V290" stroke="var(--ink)" stroke-width="4"/></g><path d="M1764,290L1672,326" stroke="var(--ink)" stroke-width="2" stroke-dasharray="6 5"/>${lab(1842, 262, 'Servo piston')}
  ${filt(1870, 350, 1)}${lab(1870, 326, 'Filter, D to E', 'middle')}${relief(2030, 430)}${lab(2008, 420, 'Charge relief', 'end')}${tank(2030, 477)}
  ${chk(265, -90, 'zka')}${chk(435, 90, 'zkb')}${relief(2210, 265)}${relief(2210, 435)}${relief(2290, 265)}${relief(2290, 435)}${lab(2210, 316, 'HPRV', 'middle')}${lab(2210, 396, 'HPRV', 'middle')}<text x="2290" y="316" class="lb" text-anchor="middle" id="zlA">Limiter</text><text x="2290" y="396" class="lb" text-anchor="middle" id="zlB">Limiter</text>
  ${[[1590, 84], [1935, 84], [2360, 180], [2360, 520], [1760, 640], [1560, 640]].map(p => port(...p)).join('')}${lab(2372, 186, 'A')}${lab(2372, 526, 'B')}${lab(1772, 668, 'S, suction')}${lab(1550, 700, 'L1, case', 'start')}${lab(1575, 112, 'X2')}${lab(1935, 112, 'X1')}`;
}
export function s90Update(b, $) {
  const q = Q(b), f = n => (+n || 0).toFixed(1);
  $('zsw').setAttribute('transform', `rotate(${f(-50 * (q.deg || 0) / 17)},1640,350)`); $('zpi').setAttribute('transform', `translate(${f(-14 * (q.deg || 0) / 17)},0)`); $('zsp').setAttribute('transform', `translate(${f(Math.max(-1, Math.min(1, (q.mv || 0) * 4)) * 54)},0)`);
  $('zka').querySelector('.ball').setAttribute('cx', b.stroke < 0 && q.make > .1 ? -11 : -1); $('zkb').querySelector('.ball').setAttribute('cx', b.stroke >= 0 && q.make > .1 ? -11 : -1);
  for (const [i, on] of [['zlA', q.pl && b.stroke > 0], ['zlB', q.pl && b.stroke < 0]]) { const e = $(i), t = on ? 'Limiting' : 'Limiter'; if (e.textContent !== t) { e.textContent = t; e.style.fill = on ? 'var(--hp)' : ''; } }
}
