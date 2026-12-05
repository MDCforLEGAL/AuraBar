// 9. Theme Switch — Smoked Optical Prism Toggle + Velocity-Stretched Liquid Crystal Orb
// Click or drag to glide between Solar Quartz (warm glowing sunlit glass) and Eclipse Obsidian
// (cool moonlit glass with pinpoint constellations). The floating crystal orb stretches horizontally
// with velocity like liquid mercury while morphing a radiant amber Sun into a silver Crescent Moon!

import {
  GooStageBase,
  glassShellMarkup,
  CX,
  CY,
  clamp,
  lerp,
  seg,
  ease,
  sdCapsuleH,
  Spring,
  lerpColor,
  foley,
} from './goo-engine.js';

const TRACK_W = 166;
const TRACK_H = 68;
const THUMB_MIN = CX - 48;
const THUMB_MAX = CX + 48;

export class PillMode extends GooStageBase {
  constructor() {
    super('Click or drag optical switch');
    this.isDark = false;
    this.posSpr = new Spring(0, 260, 21);
    this.scaleSpr = new Spring(1, 340, 24);
    this.autoPlaying = false;
    this.autoT = 0;
    this.flags = {};
    this._pid = null;
    this._startX = 0;
    this._startPos = 0;
    this._moved = false;
  }

  defs(u) {
    return `
      <mask id="${u}-moon-mask">
        <rect x="-24" y="-24" width="48" height="48" fill="#FFFFFF"/>
        <circle class="moon-cut" cx="17" cy="-14" r="5" fill="#000000"/>
      </mask>
      <radialGradient id="${u}-solar-caustic" cx="30%" cy="50%" r="65%">
        <stop offset="0%" stop-color="#F59E0B" stop-opacity="0.34"/>
        <stop offset="55%" stop-color="#D97706" stop-opacity="0.12"/>
        <stop offset="100%" stop-color="#0D0F16" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${u}-lunar-caustic" cx="72%" cy="50%" r="65%">
        <stop offset="0%" stop-color="#60A5FA" stop-opacity="0.28"/>
        <stop offset="55%" stop-color="#3B82F6" stop-opacity="0.09"/>
        <stop offset="100%" stop-color="#0D0F16" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${u}-orb-rim" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.65"/>
        <stop offset="48%" stop-color="#CBD5E1" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#93C5FD" stop-opacity="0.35"/>
      </linearGradient>
    `;
  }

  markup(u) {
    let rays = '';
    for (let i = 0; i < 8; i++) {
      const ang = (i * 45 * Math.PI) / 180;
      const x1 = Math.cos(ang) * 11.2, y1 = Math.sin(ang) * 11.2;
      const x2 = Math.cos(ang) * 14.2, y2 = Math.sin(ang) * 14.2;
      rays += `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}"/>`;
    }

    const inner = `
      <!-- Warm solar quartz glow vs cool lunar indigo caustic inside the smoked prism -->
      <rect class="solar-bg" x="${CX - 95}" y="${CY - 40}" width="190" height="80" fill="url(#${u}-solar-caustic)" opacity="1"/>
      <rect class="lunar-bg" x="${CX - 95}" y="${CY - 40}" width="190" height="80" fill="url(#${u}-lunar-caustic)" opacity="0"/>

      <!-- Solar mode details -->
      <g class="light-details" opacity="1">
        <text class="t-meta" x="${CX + 35}" y="${CY + 4}" style="font-size:11.5px; fill:#FDE68A; letter-spacing:0.015em">Solar</text>
      </g>

      <!-- Lunar mode constellations -->
      <g class="dark-details" opacity="0">
        <circle cx="${CX - 48}" cy="${CY - 13}" r="1.35" fill="#E0F2FE"/>
        <circle cx="${CX - 28}" cy="${CY - 16}" r="1.05" fill="#BAE6FD"/>
        <circle cx="${CX - 54}" cy="${CY + 10}" r="1.15" fill="#93C5FD"/>
        <path d="M${CX - 20} ${CY + 9} l1.1 2.2 l2.2 1.1 l-2.2 1.1 l-1.1 2.2 l-1.1 -2.2 l-2.2 -1.1 l2.2 -1.1 Z" fill="#E0F2FE" opacity="0.88"/>
        <text class="t-meta" x="${CX - 34}" y="${CY + 4}" style="font-size:11.5px; fill:#BFDBFE; letter-spacing:0.015em">Lunar</text>
      </g>

      <!-- Velocity-stretched Liquid Crystal Orb Puck -->
      <g class="thumb-g" filter="url(#${u}-lens-shadow)">
        <rect class="thumb-body" x="${THUMB_MIN - 26}" y="${CY - 26}" width="52" height="52" rx="26" fill="#29241E" stroke="url(#${u}-orb-rim)" stroke-width="1.2"/>
        <g class="celestial" transform="translate(${THUMB_MIN}, ${CY})">
          <g class="sun-rays" stroke="#FBBF24" stroke-width="1.8" stroke-linecap="round">${rays}</g>
          <circle class="cel-disc" cx="0" cy="0" r="8.2" fill="#FCD34D" mask="url(#${u}-moon-mask)"/>
        </g>
      </g>
    `;

    return `
      <g class="scale-wrap clickable" transform="translate(${CX},${CY})">
        <g transform="translate(${-CX},${-CY})">
          ${glassShellMarkup(u, inner)}
        </g>
      </g>
      <text class="t-meta tel" x="${CX}" y="${CY - 52}" opacity="0">Lunar Eclipse</text>
    `;
  }

  setup() {
    this.hit = this.q('.scale-wrap');

    this.hit.addEventListener('pointerdown', (e) => {
      this.autoPlaying = false;
      const pt = this.svgPoint(e);
      this._pid = e.pointerId;
      this._startX = pt.x;
      this._startPos = this.posSpr.v;
      this._moved = false;
      this.hit.setPointerCapture(e.pointerId);
      this.scaleSpr.target = 0.965;
      this.kick();
    });

    this.hit.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this._pid) return;
      const pt = this.svgPoint(e);
      const dx = pt.x - this._startX;
      if (Math.abs(dx) > 6) this._moved = true;
      if (this._moved) {
        this.posSpr.target = clamp(this._startPos + dx / (THUMB_MAX - THUMB_MIN));
        this.kick();
      }
    });

    const endPtr = (e) => {
      if (e.pointerId !== this._pid) return;
      try { this.hit.releasePointerCapture(e.pointerId); } catch {}
      this._pid = null;
      this.scaleSpr.target = 1;
      if (!this._moved) this._setDark(!this.isDark);
      else this._setDark(this.posSpr.target >= 0.5);
      this.kick();
    };
    this.hit.addEventListener('pointerup', endPtr);
    this.hit.addEventListener('pointercancel', endPtr);
  }

  _setDark(dark) {
    this.isDark = dark;
    this.posSpr.target = dark ? 1 : 0;
    foley.pop(dark ? 420 : 620, 0.085, 0.045);
    this.kick();
  }

  play() {
    if (this.autoPlaying) return;
    this.autoPlaying = true;
    this.autoT = 0;
    this.flags = {};
    this.setHint(null, false);
    this.kick();
  }

  reset() {
    this.autoPlaying = false;
    this.isDark = false;
    this.posSpr.target = 0;
    this.scaleSpr.target = 1;
    this.q('.tel').setAttribute('opacity', '0');
    this.setHint('Click or drag optical switch', true);
    this.kick();
  }

  stepFrame(dt) {
    if (this.autoPlaying) {
      this.autoT += dt;
      const t = this.autoT;
      if (t >= 0.08 && !this.flags.f1) { this.flags.f1 = true; this._setDark(!this.isDark); }
      if (t >= 1.45 && !this.flags.f2) { this.flags.f2 = true; this._setDark(!this.isDark); }
      if (t >= 2.75 && !this.flags.f3) { this.flags.f3 = true; this._setDark(true); }
      if (t >= 3.35) { this.autoPlaying = false; this.setHint('Click or drag optical switch', true); }
    }

    const p = clamp(this.posSpr.step(dt));
    const vel = Math.abs(this.posSpr.vel);
    const sc = this.scaleSpr.step(dt);
    this.q('.scale-wrap').setAttribute('transform', `translate(${CX},${CY}) scale(${sc.toFixed(4)})`);

    const speedStretch = clamp(vel * 0.65, 0, 5.5);
    const sdf = (px, py) => sdCapsuleH(px, py, CX, CY, TRACK_W + speedStretch * 0.7, TRACK_H - speedStretch * 0.2);
    this.applyGlass(sdf, { x0: CX - 110, x1: CX + 110, y0: CY - 52, y1: CY + 52 });

    // Crossfade internal solar amber caustic <-> lunar cobalt caustic
    this.q('.solar-bg').setAttribute('opacity', (1 - p).toFixed(3));
    this.q('.lunar-bg').setAttribute('opacity', p.toFixed(3));

    const thumbCx = lerp(THUMB_MIN, THUMB_MAX, p);
    const mercuryW = 52 + clamp(vel * 3.4, 0, 22);
    const mercuryH = 52 - clamp(vel * 0.65, 0, 4.5);
    const thumbBody = this.q('.thumb-body');
    thumbBody.setAttribute('x', (thumbCx - mercuryW * 0.5).toFixed(2));
    thumbBody.setAttribute('y', (CY - mercuryH * 0.5).toFixed(2));
    thumbBody.setAttribute('width', mercuryW.toFixed(2));
    thumbBody.setAttribute('height', mercuryH.toFixed(2));
    thumbBody.setAttribute('rx', (mercuryH * 0.5).toFixed(2));
    thumbBody.setAttribute('fill', lerpColor('#2B251D', '#1E2538', p));

    const cel = this.q('.celestial');
    cel.setAttribute('transform', `translate(${thumbCx.toFixed(2)}, ${CY}) rotate(${lerp(0, -135, p).toFixed(1)})`);

    const raysEl = this.q('.sun-rays');
    raysEl.setAttribute('opacity', (1 - ease.outCubic(clamp(p * 1.6))).toFixed(3));
    raysEl.setAttribute('transform', `scale(${lerp(1, 0.35, ease.inCubic(clamp(p * 1.4))).toFixed(3)})`);

    const cut = this.q('.moon-cut');
    cut.setAttribute('cx', lerp(17, 4.2, ease.inOutCubic(p)).toFixed(2));
    cut.setAttribute('cy', lerp(-14, -3.2, ease.inOutCubic(p)).toFixed(2));
    cut.setAttribute('r', lerp(5, 8.8, ease.inOutCubic(p)).toFixed(2));

    const disc = this.q('.cel-disc');
    disc.setAttribute('fill', lerpColor('#FCD34D', '#E2ECFF', p));
    disc.setAttribute('r', lerp(8.2, 9.8, p).toFixed(2));

    this.q('.light-details').setAttribute('opacity', (1 - ease.outCubic(seg(p, 0.1, 0.55))).toFixed(3));
    this.q('.dark-details').setAttribute('opacity', ease.outCubic(seg(p, 0.45, 0.92)).toFixed(3));

    const tel = this.q('.tel');
    const moving = vel > 0.12 || this.autoPlaying;
    tel.setAttribute('opacity', moving ? '0.9' : '0');
    tel.textContent = p >= 0.5 ? 'Lunar Eclipse' : 'Solar Quartz';
    tel.setAttribute('fill', p >= 0.5 ? '#93C5FD' : '#FCD34D');

    return (
      this.autoPlaying ||
      this._pid !== null ||
      !this.posSpr.settled(0.002) ||
      !this.scaleSpr.settled(0.002)
    );
  }
}

customElements.define('pill-mode', PillMode);
