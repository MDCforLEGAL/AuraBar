// 7. Live Search — Smoked Glass Magnifier Lens -> Expanding Search Bar + Optical Result Bud
// Starts as a circular smoked optical magnifier orb (58x58px) -> expands into a sleek dark glass
// search capsule typing "Liquid glass" with a luminous teal caret -> buds a floating refractive
// "3 matches" droplet DOWN below the bottom-right ridge -> absorbs cleanly to Smoked Teal 3 found.

import {
  GooStageBase,
  glassShellMarkup,
  CX,
  CY,
  clamp,
  lerp,
  seg,
  ease,
  smoothstep,
  sdCapsuleH,
  sdRoundBox,
  smin,
  Spring,
  foley,
  sparklesMarkup,
  animateSparkles,
} from './goo-engine.js';

const PILL_Y = CY - 4;
const ORB_W = 58;
const OPEN_W = 258;
const DONE_W = 136;
const QUERY = 'Liquid glass';

export class PillSearch extends GooStageBase {
  constructor() {
    super('Click lens orb to search');
    this.mode = 'idle';
    this.t = 0;
    this.doneT = 0;
    this.wSpr = new Spring(ORB_W, 240, 21);
    this.hSpr = new Spring(ORB_W, 240, 21);
    this.scaleSpr = new Spring(1, 340, 24);
    this.budSpr = new Spring(0, 210, 19);
    this.flags = {};
    this._lastCharCount = 0;
  }

  defs(u) {
    return `
      <clipPath id="${u}-done-clip"><rect class="done-clip-rect" x="0" y="${PILL_Y - 35}" width="0" height="70"/></clipPath>
      <linearGradient id="${u}-teal-wipe" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#2DD4BF" stop-opacity="0"/>
        <stop offset="12%" stop-color="#0D9488" stop-opacity="0.84"/>
        <stop offset="100%" stop-color="#115E59" stop-opacity="0.92"/>
      </linearGradient>
      <radialGradient id="${u}-teal-caustic" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#5EEAD4" stop-opacity="0.48"/>
        <stop offset="60%" stop-color="#14B8A6" stop-opacity="0.14"/>
        <stop offset="100%" stop-color="#14B8A6" stop-opacity="0"/>
      </radialGradient>
    `;
  }

  markup(u) {
    const inner = `
      <!-- Subtle teal internal caustic riding right into the budding results neck -->
      <ellipse class="bud-caustic" cx="${CX + 54}" cy="${PILL_Y + 34}" rx="42" ry="26" fill="url(#${u}-teal-caustic)" opacity="0" pointer-events="none"/>

      <!-- Magnifier lens icon -->
      <g class="mag-ic" transform="translate(${CX}, ${PILL_Y})" fill="none" stroke="#E2E8F0" stroke-width="1.8" stroke-linecap="round">
        <circle cx="-1.5" cy="-1.5" r="6.5"/>
        <line x1="3.4" y1="3.4" x2="8.2" y2="8.2"/>
      </g>

      <!-- Live typed query + luminous teal caret -->
      <g class="query-g" opacity="0">
        <text class="t-main query-txt" x="${CX - 76}" y="${PILL_Y + 5}" text-anchor="start"></text>
        <rect class="caret" x="${CX - 74}" y="${PILL_Y - 9}" width="1.8" height="18" rx="0.9" fill="#2DD4BF" filter="url(#${u}-bloom)"/>
        <g class="clear-ic" transform="translate(${CX + 102}, ${PILL_Y})" opacity="0">
          <circle cx="0" cy="0" r="8.5" fill="#FFFFFF" fill-opacity="0.1"/>
          <path d="M-2.8 -2.8 L2.8 2.8 M2.8 -2.8 L-2.8 2.8" stroke="#94A3B8" stroke-width="1.4" stroke-linecap="round"/>
        </g>
      </g>

      <!-- Result droplet content inside the upper optical bud -->
      <g class="bud-inner" opacity="0">
        <circle cx="${CX + 22}" cy="0" r="3.4" fill="#2DD4BF"/>
        <circle cx="${CX + 21}" cy="-1" r="1.1" fill="#FFFFFF" fill-opacity="0.8"/>
        <text x="${CX + 32}" y="3.8" font-size="11.5" font-weight="550" fill="#CCFBF1" letter-spacing="-0.012em">3 matches</text>
      </g>

      <rect class="wipe-rect" x="50" y="${PILL_Y - 36}" width="320" height="72" fill="url(#${u}-teal-wipe)" opacity="0" pointer-events="none"/>

      <g class="done-icon" transform="translate(${CX - 38}, ${PILL_Y})" opacity="0">
        <path class="chk" d="M-6.5 0.4 L-2 4.9 L7 -4.6" fill="none" stroke="#FFFFFF" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      <g clip-path="url(#${u}-done-clip)">
        <text class="t-done lbl-done" x="${CX - 20}" y="${PILL_Y + 5}" text-anchor="start" opacity="0">3 found</text>
      </g>
    `;

    return `
      <g class="scale-wrap" transform="translate(${CX},${PILL_Y})">
        <g transform="translate(${-CX},${-PILL_Y})">
          ${glassShellMarkup(u, inner)}
        </g>
      </g>
      <g class="sparkles">${sparklesMarkup('#2DD4BF', '#99F6E4', 3)}</g>
    `;
  }

  setup() {
    this.sparks = this.qa('.glass-spark');
    const hit = this.glassEls.body;
    hit.addEventListener('pointerdown', () => {
      if (this.mode === 'idle') { this.scaleSpr.target = 0.955; this.kick(); }
    });
    hit.addEventListener('pointerup', () => {
      this.scaleSpr.target = 1;
      if (this.mode === 'idle') this.play();
      else if (this.mode === 'done') this.reset();
      else if (this.mode === 'searching' && this.t > 1.35) this._complete();
      this.kick();
    });
  }

  _complete() {
    if (this.mode === 'done') return;
    this.mode = 'done';
    this.doneT = 0;
    this.budSpr.target = 0;
    foley.chime(659.25);
    this.setHint('Click to search again', true);
    this.kick();
  }

  play() {
    if (this.mode === 'searching') return;
    if (this.mode === 'done') { this.reset(); setTimeout(() => this.play(), 240); return; }
    this.mode = 'searching';
    this.t = 0;
    this.flags = {};
    this._lastCharCount = 0;
    this.wSpr.target = OPEN_W;
    this.hSpr.target = 52;
    this.budSpr.target = 0;
    foley.pop(520, 0.085, 0.045);
    this.setHint(null, false);
    this.kick();
  }

  reset() {
    this.mode = 'idle';
    this.t = 0;
    this.doneT = 0;
    this._lastCharCount = 0;
    this.wSpr.target = ORB_W;
    this.hSpr.target = ORB_W;
    this.scaleSpr.target = 1;
    this.budSpr.target = 0;
    this.q('.mag-ic').setAttribute('opacity', '1');
    this.q('.mag-ic').setAttribute('transform', `translate(${CX}, ${PILL_Y})`);
    this.q('.query-g').setAttribute('opacity', '0');
    this.q('.query-txt').textContent = '';
    this.q('.bud-inner').setAttribute('opacity', '0');
    this.q('.bud-caustic').setAttribute('opacity', '0');
    this.q('.wipe-rect').setAttribute('opacity', '0');
    this.q('.done-icon').setAttribute('opacity', '0');
    this.q('.lbl-done').setAttribute('opacity', '0');
    this.q('.done-clip-rect').setAttribute('width', '0');
    this.sparks.forEach((b) => b.setAttribute('opacity', '0'));
    this.setHint('Click lens orb to search', true);
    this.kick();
  }

  stepFrame(dt) {
    if (this.mode === 'searching') {
      this.t += dt;
      if (this.t >= 2.38) this._complete();
    } else if (this.mode === 'done') {
      this.doneT += dt;
    }

    const w = this.wSpr.step(dt);
    const h = this.hSpr.step(dt);
    const sc = this.scaleSpr.step(dt);
    this.q('.scale-wrap').setAttribute('transform', `translate(${CX},${PILL_Y}) scale(${sc.toFixed(4)})`);

    const openFrac = clamp((w - ORB_W) / (OPEN_W - ORB_W));
    const magX = lerp(CX, CX - 102, openFrac);
    this.q('.mag-ic').setAttribute('transform', `translate(${magX.toFixed(2)}, ${PILL_Y})`);

    if (this.mode === 'searching') {
      const t = this.t;
      this.q('.query-g').setAttribute('opacity', ease.outCubic(seg(t, 0.16, 0.34)).toFixed(3));

      const typeP = seg(t, 0.28, 1.18);
      const count = Math.floor(typeP * QUERY.length + 0.001);
      const txtEl = this.q('.query-txt');
      txtEl.textContent = QUERY.slice(0, count);
      if (count > this._lastCharCount) {
        this._lastCharCount = count;
        foley.click(1800 + (count % 4) * 140, 0.018);
      }

      let tw = count * 7.6;
      try { const m = txtEl.getComputedTextLength(); if (m > 0) tw = m; } catch {}
      const caretX = CX - 74 + tw;
      const blink = Math.sin(t * 9) > -0.25 ? 1 : 0;
      const caretFade = 1 - seg(t, 1.75, 2.0);
      this.q('.caret').setAttribute('x', caretX.toFixed(2));
      this.q('.caret').setAttribute('opacity', (blink * caretFade).toFixed(3));
      this.q('.clear-ic').setAttribute('opacity', ease.outCubic(seg(t, 0.45, 0.7)).toFixed(3));

      if (t >= 1.12) {
        this.budSpr.target = 1;
        if (!this.flags.bud) { this.flags.bud = true; foley.pop(620, 0.09, 0.05); }
      }
    }

    const bud = clamp(this.budSpr.step(dt), 0, 1.15);
    const budCx = CX + 54;
    // The results bud drops below the bottom ridge instead of leaving the screen.
    const budY = lerp(PILL_Y + 12, PILL_Y + 66, bud);
    const budHW = lerp(24, 52, clamp(bud));
    const budHH = lerp(12, 16.5, clamp(bud));
    const budK = lerp(34, 24, smoothstep(bud));

    this.q('.bud-inner').setAttribute('opacity', ease.outCubic(seg(bud, 0.45, 0.85)).toFixed(3));
    this.q('.bud-inner').setAttribute('transform', `translate(0, ${budY.toFixed(2)})`);
    this.q('.bud-caustic').setAttribute('opacity', (clamp(bud) * 0.72).toFixed(3));
    this.q('.bud-caustic').setAttribute('cy', ((PILL_Y + budY) * 0.5).toFixed(1));

    if (this.mode === 'done') {
      const dtDone = this.doneT;
      this.q('.query-g').setAttribute('opacity', (1 - ease.outCubic(seg(dtDone, 0, 0.2))).toFixed(3));
      this.q('.mag-ic').setAttribute('opacity', (1 - ease.outCubic(seg(dtDone, 0, 0.24))).toFixed(3));

      const wipeP = ease.inOutCubic(seg(dtDone, 0, 0.42));
      const wr = this.q('.wipe-rect');
      wr.setAttribute('opacity', '1');
      wr.setAttribute('x', lerp(CX + 135, CX - 165, wipeP).toFixed(2));

      const lbl = this.q('.lbl-done');
      let tw = 52;
      try { const m = lbl.getComputedTextLength(); if (m > 4) tw = m; } catch {}
      const total = 15 + 7 + tw;
      const startX = CX - total * 0.5;
      const iconX = startX + 7.5;
      const textX = startX + 22;

      if (dtDone >= 0.14) this.wSpr.target = Math.max(DONE_W, Math.round(total + 46));

      const dIcon = this.q('.done-icon');
      dIcon.setAttribute('opacity', ease.outCubic(seg(dtDone, 0.20, 0.38)).toFixed(3));
      dIcon.setAttribute('transform', `translate(${iconX.toFixed(2)}, ${PILL_Y}) scale(${lerp(0.75, 1, ease.outBack(seg(dtDone, 0.20, 0.50), 1.5)).toFixed(3)})`);
      const chk = this.q('.chk');
      chk.setAttribute('stroke-dasharray', '25');
      chk.setAttribute('stroke-dashoffset', (25 * (1 - ease.outCubic(seg(dtDone, 0.20, 0.50)))).toFixed(2));

      const tp = ease.outQuart(seg(dtDone, 0.28, 0.66));
      this.q('.done-clip-rect').setAttribute('x', (textX - 2).toFixed(2));
      this.q('.done-clip-rect').setAttribute('width', (tp * (tw + 14)).toFixed(2));
      lbl.setAttribute('x', textX.toFixed(2));
      lbl.setAttribute('opacity', clamp(tp * 1.4).toFixed(3));
      const blur = (1 - tp) * 2;
      lbl.style.filter = blur > 0.15 ? `blur(${blur.toFixed(2)}px)` : 'none';

      animateSparkles(this.sparks, dtDone - 0.36, CX + DONE_W * 0.5 - 8, PILL_Y + 26 - 2);
    }

    const sdf = (px, py) => {
      let d = sdCapsuleH(px, py, CX, PILL_Y, w, h);
      if (bud > 0.03) d = smin(d, sdRoundBox(px, py, budCx, budY, budHW, budHH, budHH), budK);
      return d;
    };
    this.applyGlass(
      sdf,
      {
        x0: CX - Math.max(w * 0.5, 136) - 24,
        x1: CX + Math.max(w * 0.5, 136) + 24,
        y0: PILL_Y - 42,
        y1: Math.max(PILL_Y + 46, budY + 36)
      }
    );

    return (
      this.mode === 'searching' ||
      (this.mode === 'done' && this.doneT < 1.9) ||
      !this.wSpr.settled() ||
      !this.hSpr.settled() ||
      !this.budSpr.settled(0.004) ||
      !this.scaleSpr.settled(0.002)
    );
  }
}

customElements.define('pill-search', PillSearch);
