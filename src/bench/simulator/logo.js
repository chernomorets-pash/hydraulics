// PavDraulic mark: PD on a hex nut. Drawn for this app; the 3D bench uses the same paths.
export const BRAND = '#961b30';
export const HEX = 'M50,3 91,26.5V73.5L50,97 9,73.5V26.5Z';
export const PD = 'M26,69V32h9.5a10,10 0 0 1 0,20H26M54,32v37h5a18.5,18.5 0 0 0 0,-37Z';
export const LOGO = `<span class="logo" role="img" aria-label="PavDraulic"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="${HEX}" fill="var(--brand)"/><path d="${PD}" fill="none" stroke="#fff" stroke-width="8"/></svg><b aria-hidden="true">PavDraulic</b></span>`;

/** Draws the mark and name on a canvas, `h` high, with its left edge at x. */
export function drawLogo(g, x, y, h, ink) {
  g.save(); g.translate(x, y); g.scale(h / 100, h / 100);
  g.fillStyle = BRAND; g.fill(new Path2D(HEX)); g.strokeStyle = '#fff'; g.lineWidth = 8; g.stroke(new Path2D(PD));
  g.fillStyle = ink; g.font = '600 74px "Barlow Condensed",Barlow,Arial,sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('PavDraulic', 108, 54); g.restore();
}
