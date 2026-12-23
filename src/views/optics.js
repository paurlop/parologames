// The lens: every aperture on the site (boot screen, sealed cartridges, error page) is drawn from the same geometry.
import { raw } from './_html.js';

const n2 = (v) => Math.round(v * 100) / 100;

/**
 * Iris blades as a self-similar pattern: each blade is the wedge between two consecutive edges of a regular polygon,
 * extended outwards. Scaling the whole group about the centre opens or closes the iris, so it animates with a single transform.
 */
function blades({ count = 9, apothem = 100, reach = 4200 } = {}) {
  const step = (Math.PI * 2) / count;
  const R = apothem / Math.cos(step / 2);
  const pt = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
  const tan = (a) => [-Math.sin(a), Math.cos(a)];
  let out = '';
  for (let i = 0; i < count; i++) {
    const a = i * step - Math.PI / 2;
    const v0 = pt(a - step / 2, R);
    const v1 = pt(a + step / 2, R);
    const t1 = tan(a);
    const t0 = tan(a - step);
    const f1 = [v1[0] + t1[0] * reach, v1[1] + t1[1] * reach];
    const f0 = [v0[0] + t0[0] * reach, v0[1] + t0[1] * reach];
    // Studio light from the top left: each blade gets one flat tone from its angle.
    const lit = (Math.cos(a - (-Math.PI * 0.72)) + 1) / 2;
    const c = (lo, hi) => Math.round(lo + (hi - lo) * lit ** 1.4);
    const fill = `rgb(${c(18, 66)} ${c(21, 73)} ${c(29, 90)})`;
    out += `<path d="M${[v0, v1, f1, f0].map((p) => p.map(n2).join(' ')).join('L')}Z" fill="${fill}"/>`;
  }
  return out;
}

export function irisSvg(className = 'iris-blades') {
  return raw(`<svg class="${className}" viewBox="-120 -120 240 240" aria-hidden="true" focusable="false"><g class="iris-set" stroke="#05060a" stroke-width="1">${blades()}</g></svg>`);
}

/** Engraved focal ring: real f-stops, one full stop every 24 degrees, with third-stop ticks in between. */
export function barrelSvg() {
  const stops = ['1.4', '2', '2.8', '4', '5.6', '8', '11', '16'];
  let ticks = '';
  let nums = '';
  for (let d = 0; d < 360; d += 4) {
    const major = d % 24 === 0;
    ticks += `<path d="M0 -${major ? 163 : 160}V-${major ? 154 : 156}" transform="rotate(${d})" stroke-width="${major ? 1.4 : 0.7}"/>`;
  }
  stops.forEach((s, i) => { nums += `<text transform="rotate(${i * 24}) translate(0 -143.5)" text-anchor="middle">${s}</text>`; });
  return raw(`<svg class="barrel-scale" viewBox="-200 -200 400 400" aria-hidden="true" focusable="false"><g class="barrel-turn"><g stroke="currentColor" fill="none">${ticks}</g><g class="barrel-num" fill="currentColor">${nums}</g></g></svg>`);
}

/** The engraving inside the front ring. */
export function engravingSvg() {
  return raw(`<svg class="barrel-type" viewBox="-200 -200 400 400" aria-hidden="true" focusable="false">
  <defs><path id="eng-top" d="M-126.5 0A126.5 126.5 0 0 1 126.5 0"/><path id="eng-bot" d="M-132 0A132 132 0 0 0 132 0"/></defs>
  <text><textPath href="#eng-top" startOffset="25%" text-anchor="middle">SYS.01.00 // READY</textPath></text>
  <text class="eng-open"><textPath href="#eng-top" startOffset="75%" text-anchor="middle">OPTICAL APERTURE // OPEN</textPath></text>
  <text class="eng-boot"><textPath href="#eng-bot" startOffset="50%" text-anchor="middle">INITIALIZING BOOT SEQUENCE</textPath></text>
</svg>`);
}
