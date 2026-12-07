// 2. Liquid Copy — Smoked Optical Glass Mitosis Split (downward pass)
// AuraBar sits at the top of the screen, so the clone stretches straight DOWN into the open
// desktop: a refractive hourglass neck with a glowing prism pinch snaps off a floating optical
// chip below the parent lens (cloned URL crystal + smoked-blue Copied lens).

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
  lerpColor,
  foley,
  sparklesMarkup,
  animateSparkles,
} from './goo-engine.js';

const BASE_W = 240;
const BASE_H = 54;
const DONE_W = 130;
const PILL_Y = CY - 20;

export class PillCopy extends GooStageBase {
  constructor() {
    super('Click to split & copy');
    this.mode = 'idle';
    this.t = 0;
    this.wSpr = new Spring(BASE_W, 250, 22);
    this.scaleSpr = new Spring(1, 340, 24);
    this.flags = {};
  }

  defs(u) {
    return `
      <clipPath id="${u}-done-clip"><rect class="done-clip-rect" x="0" y="${PILL_Y - 35}" width="0" height="70"/></clipPath>
      <linearGradient id="${u}-violet-wipe" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stop-color="#6366F1" stop-opacity="0"/>
        <stop offset="12%" stop-color="#6366F1" stop-opacity="0.82"/>
        <stop offset="100%" stop-color="#4338CA" stop-opacity="0.9"/>
      </linearGradient>
      <radialGradient id="${u}-pinch-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#A5B4FC" stop-opacity="0.72"/>
        <stop offset="55%" stop-color="#6366F1" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="#6366F1" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${u}-chip-glint" x1="0" y1="0" x2="1" y2="0.4">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0"/>
        <stop offset="50%" stop-color="#FFFFFF" stop-opacity="0.45"/>
        <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
      </linearGradient>
    `;
  }

  markup(u) {
    const inner = `
      <line class="seam" x1="144" y1="${PILL_Y - 16}" x2="144" y2="${PILL_Y + 16}" stroke="#FFFFFF" stroke-opacity="0.11" stroke-width="1"/>
      <text class="t-main lbl-main" x="228" y="${PILL_Y + 5}" text-anchor="middle">zerowing.in/v2</text>

      <!-- Internal glowing prism caustic right inside the stretching liquid glass neck! -->
      <ellipse class="pinch-caustic" cx="${CX}" cy="${PILL_Y - 40}" rx="34" ry="26" fill="url(#${u}-pinch-glow)" opacity="0" pointer-events="none"/>

      <!-- Cloned upper optical chip interior -->
      <g class="chip-inner" opacity="0">
        <circle cx="${CX - 43}" cy="0" r="3.6" fill="#818CF8"/>
        <circle cx="${CX - 44.1}" cy="-1.1" r="1.2" fill="#FFFFFF" fill-opacity="0.85"/>
        <text x="${CX - 33}" y="3.8" font-size="11.5" font-weight="540" fill="#E8ECF5" letter-spacing="-0.012em">zerowing.in/v2</text>
        <rect class="chip-glint" x="${CX - 92}" y="-20" width="38" height="40" fill="url(#${u}-chip-glint)" opacity="0"/>
      </g>

      <!-- Feathered smoked-indigo fluid wipe (parent lens band only) -->
      <rect class="wipe-rect" x="50" y="${PILL_Y - 36}" width="340" height="72" fill="url(#${u}-violet-wipe)" opacity="0" pointer-events="none"/>

      <!-- Copy -> Checkmark icon -->
      <g class="icon-g" transform="translate(116, ${PILL_Y})">
        <g class="copy-ic" fill="none" stroke="#9BA3B5" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
          <rect x="-2.2" y="-2.2" width="9.2" height="9.2" rx="2"/>
          <path d="M-4.6 3.6 H-5.4 a2 2 0 0 1 -2 -2 V-5.4 a2 2 0 0 1 2 -2 H1.6 a2 2 0 0 1 2 2 V-4.6"/>
        </g>
        <g class="done-ic" opacity="0">
          <path class="chk" d="M-6.8 0.4 L-2.1 5.1 L7.2 -4.8" fill="none" stroke="#FFFFFF" stroke-width="2.0" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
      </g>

      <g clip-path="url(#${u}-done-clip)">
        <text class="t-done lbl-done" x="${CX}" y="${PILL_Y + 5}" text-anchor="start" opacity="0">Copied</text>
      </g>
    `;

    return `
      <g class="scale-wrap" transform="translate(${CX},${PILL_Y})">
        <g transform="translate(${-CX},${-PILL_Y})">
          ${glassShellMarkup(u, inner)}
        </g>
      </g>
      <text class="t-meta tel" x="${CX}" y="44" opacity="0" style="fill:#A5B4FC">Clipboard ready</text>
      <g class="sparkles">${sparklesMarkup('#818CF8', '#C7D2FE', 3)}</g>
    `;
  }

  setup() {
    this.sparks = this.qa('.glass-spark');
    const hit = this.glassEls.body;
    hit.addEventListener('pointerdown', () => {
      if (this.mode === 'idle') { this.scaleSpr.target = 0.965; this.kick(); }
    });
    hit.addEventListener('pointerup', () => {
      this.scaleSpr.target = 1;
      if (this.mode === 'idle') this.play();
      else if (this.mode === 'done') this.reset();
      this.kick();
    });
  }

  play() {
    if (this.mode === 'running') return;
    if (this.mode === 'done') { this.reset(); setTimeout(() => this.play(), 240); return; }
    this.mode = 'running';
    this.t = 0;
    this.flags = {};
    this.scaleSpr.target = 1;
    foley.pop(480, 0.08, 0.045);
    this.setHint(null, false);
    this.kick();
  }

  reset() {
    this.mode = 'idle';
    this.t = 0;
    this.wSpr.target = BASE_W;
    this.scaleSpr.target = 1;
    this.flags = {};
    this.q('.seam').setAttribute('opacity', '1');
    this.q('.lbl-main').setAttribute('opacity', '1');
    this.q('.chip-inner').setAttribute('opacity', '0');
    this.q('.pinch-caustic').setAttribute('opacity', '0');
    this.q('.wipe-rect').setAttribute('opacity', '0');
    this.q('.icon-g').setAttribute('transform', `translate(116, ${PILL_Y})`);
    this.q('.copy-ic').setAttribute('opacity', '1');
    this.q('.copy-ic').setAttribute('transform', 'translate(0,0)');
    this.q('.copy-ic').setAttribute('stroke', '#9BA3B5');
    this.q('.done-ic').setAttribute('opacity', '0');
    this.q('.done-clip-rect').setAttribute('width', '0');
    this.q('.lbl-done').setAttribute('opacity', '0');
    this.q('.tel').setAttribute('opacity', '0');
    this.sparks.forEach((b) => b.setAttribute('opacity', '0'));
    this.setHint('Click to split & copy', true);
    this.kick();
  }

  stepFrame(dt) {
    if (this.mode === 'running' || this.mode === 'done') this.t += dt;

    const w = this.wSpr.step(dt);
    const sc = this.scaleSpr.step(dt);
    this.q('.scale-wrap').setAttribute('transform', `translate(${CX},${PILL_Y}) scale(${sc.toFixed(4)})`);

    const t = this.t;
    let chipAlpha = 0, chipY = PILL_Y, chipHW = 54, chipHH = 16, k = 38, parentH = BASE_H;

    if (this.mode !== 'idle') {
      this.q('.seam').setAttribute('opacity', (1 - ease.outCubic(seg(t, 0, 0.2))).toFixed(3));
      this.q('.lbl-main').setAttribute('opacity', (1 - ease.outCubic(seg(t, 0.96, 1.24))).toFixed(3));

      chipAlpha = ease.outCubic(seg(t, 0.03, 0.32));
      const pullP = ease.inOutCubic(seg(t, 0.05, 0.70));
      const snapP = ease.outBack(seg(t, 0.52, 1.16), 1.45);
      const floatY = t > 1.12 ? Math.sin((t - 1.12) * 2.3) * 2.0 : 0;
      chipY = lerp(PILL_Y, PILL_Y + 54, pullP) + 34 * snapP + floatY;
      chipHW = lerp(42, 66, chipAlpha);
      chipHH = lerp(14, 18.5, chipAlpha);
      k = lerp(40, 9, smoothstep(seg(t, 0.42, 0.78)));
      parentH = BASE_H - Math.sin(seg(t, 0.58, 0.86) * Math.PI) * 3.5;

      // Glowing caustic energy right inside the stretching liquid glass neck!
      const neckGlow = Math.sin(seg(t, 0.12, 0.86) * Math.PI);
      const pc = this.q('.pinch-caustic');
      pc.setAttribute('opacity', (neckGlow * 0.85).toFixed(3));
      pc.setAttribute('cy', ((PILL_Y + chipY) * 0.5).toFixed(1));

      if (t > 0.62 && !this.flags.snap) {
        this.flags.snap = true;
        foley.pop(660, 0.095, 0.055);
      }

      const chipEl = this.q('.chip-inner');
      chipEl.setAttribute('opacity', ease.outCubic(seg(t, 0.42, 0.72)).toFixed(3));
      chipEl.setAttribute('transform', `translate(0, ${chipY.toFixed(2)})`);

      const glintP = seg(t, 0.74, 1.32);
      const glintEl = this.q('.chip-glint');
      if (glintP > 0 && glintP < 1) {
        glintEl.setAttribute('opacity', Math.sin(glintP * Math.PI).toFixed(3));
        glintEl.setAttribute('x', lerp(CX - 94, CX + 72, ease.inOutCubic(glintP)).toFixed(1));
      } else {
        glintEl.setAttribute('opacity', '0');
      }

      const tel = this.q('.tel');
      tel.setAttribute('opacity', (ease.outCubic(seg(t, 0.68, 0.92)) * (1 - ease.outCubic(seg(t, 1.65, 2.05)))).toFixed(3));
      tel.setAttribute('y', (chipY + 30).toFixed(2));

      const ct = t - 1.06;
      if (ct > 0) {
        const wipeP = ease.inOutCubic(seg(ct, 0, 0.48));
        const wr = this.q('.wipe-rect');
        wr.setAttribute('opacity', '1');
        wr.setAttribute('x', lerp(CX + 135, CX - 165, wipeP).toFixed(2));

        const lbl = this.q('.lbl-done');
        let tw = 49;
        try { const m = lbl.getComputedTextLength(); if (m > 4) tw = m; } catch {}
        const total = 15 + 7 + tw;
        const startX = CX - total * 0.5;
        const finalIconX = startX + 7.5;
        const finalTextX = startX + 22;

        const ix = lerp(lerp(116, CX, ease.inOutCubic(seg(ct, 0.16, 0.58))), finalIconX, ease.outCubic(seg(ct, 0.86, 1.24)));
        this.q('.icon-g').setAttribute('transform', `translate(${ix.toFixed(2)}, ${PILL_Y})`);

        const whiteP = seg(ct, 0.18, 0.36);
        const copyIc = this.q('.copy-ic');
        copyIc.setAttribute('stroke', lerpColor('#9BA3B5', '#FFFFFF', whiteP));
        copyIc.setAttribute('opacity', (1 - ease.outCubic(seg(ct, 0.56, 0.72))).toFixed(3));
        copyIc.setAttribute('transform', `translate(0, ${(ease.inCubic(seg(ct, 0.54, 0.72)) * -6).toFixed(2)})`);

        const doneIc = this.q('.done-ic');
        doneIc.setAttribute('opacity', ease.outCubic(seg(ct, 0.64, 0.84)).toFixed(3));
        doneIc.setAttribute('transform', `scale(${lerp(0.8, 1, ease.outBack(seg(ct, 0.64, 0.94), 1.4)).toFixed(3)})`);
        const chk = this.q('.chk');
        chk.setAttribute('stroke-dasharray', '25');
        chk.setAttribute('stroke-dashoffset', (25 * (1 - ease.outCubic(seg(ct, 0.64, 0.94)))).toFixed(2));

        if (ct >= 0.84) {
          this.wSpr.target = Math.max(DONE_W, Math.round(total + 46));
          if (!this.flags.chime) { this.flags.chime = true; foley.chime(659.25); }
        }

        const tp = ease.outQuart(seg(ct, 0.88, 1.28));
        this.q('.done-clip-rect').setAttribute('x', (finalTextX - 2).toFixed(2));
        this.q('.done-clip-rect').setAttribute('width', (tp * (tw + 14)).toFixed(2));
        lbl.setAttribute('x', finalTextX.toFixed(2));
        lbl.setAttribute('opacity', clamp(tp * 1.4).toFixed(3));
        const blur = (1 - tp) * 2.1;
        lbl.style.filter = blur > 0.15 ? `blur(${blur.toFixed(2)}px)` : 'none';

        animateSparkles(this.sparks, ct - 1.06, CX + DONE_W * 0.5 - 8, PILL_Y + BASE_H * 0.5 - 2);

        if (ct >= 1.45 && this.mode === 'running') {
          this.mode = 'done';
          this.setHint('Click to replay', true);
        }
      }
    }

    const sdf = (px, py) => {
      let d = sdCapsuleH(px, py, CX, PILL_Y, w, parentH);
      if (chipAlpha > 0.01) d = smin(d, sdRoundBox(px, py, CX, chipY, chipHW, chipHH, chipHH), k);
      return d;
    };
    this.applyGlass(
      sdf,
      {
        x0: CX - Math.max(w * 0.5, chipHW) - 24,
        x1: CX + Math.max(w * 0.5, chipHW) + 24,
        y0: PILL_Y - 40,
        y1: Math.max(PILL_Y + 46, chipY + 40)
      }
    );

    return (
      this.mode === 'running' ||
      (this.mode === 'done' && this.t < 4.5) ||
      !this.wSpr.settled() ||
      !this.scaleSpr.settled(0.002)
    );
  }
}

customElements.define('pill-copy', PillCopy);
