import {
  Spring,
  sdCircle,
  sdRoundBox,
  smin,
  clamp,
  lerp,
  ease,
  evaluateField,
  traceContourPath,
  foley,
} from './goo-engine.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const WINDOW_W = 420;
const IDLE_WINDOW_H = 150;
const OPEN_WINDOW_H = 290;

const SIZES = {
  compact: { w: 232, h: 48 },
  normal: { w: 264, h: 54 },
  wide: { w: 292, h: 58 },
};

const PANEL = { w: 380, h: 234, cy: 132 };
const TOPS = { notch: 9, island: 16 };

const ACCENTS = {
  cyber: '#5BE7FF',
  amber: '#F2A65A',
  deepseek: '#5B7CFA',
  emerald: '#3DDC97',
  stealth: '#C9CED8',
};

const SAT_OFFSETS = [
  { x: -96, y: 52, tab: 'ai' },
  { x: -34, y: 60, tab: 'files' },
  { x: 34, y: 60, tab: 'clips' },
  { x: 96, y: 52, tab: 'settings' },
];

const HOLD_SECONDS = 1.18;

// ---------------------------------------------------------------------------
// DOM
// ---------------------------------------------------------------------------
const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const el = {
  app: $('#app'),
  body: document.body,
  bodyPath: $('#body'),
  caustic: $('#caustic'),
  bevel: $('#bevel'),
  clip: $('#clipPath'),
  crown: $('#crown'),
  bounce: $('#bounce'),
  accentWash: $('#accentWash'),
  eq: $('#eq'),
  mascot: $('#mascot'),
  eyes: $('#eyesGroup'),
  squint: $('#squintEyes'),
  mouth: $('#mouth'),
  rings: $('#streamRings'),
  pupils: $$('#mascot .pupil'),
  copyChip: $('#copyChip'),
  chipRect: $('#chipRect'),
  chipText: $('#chipText'),
  rubyFill: $('#rubyFill'),
  rubyEdge: $('#rubyEdge'),
  volumeFill: $('#volumeFluid'),
  volumeEdge: $('#volumeMeniscus'),
  shake: $('#shake'),
  satLayer: $('#satLayer'),
  sats: $$('.sat'),
  idleTitle: $('#idleTitle'),
  idleSub: $('#idleSub'),
  bubble: $('#bubble'),
  providerDot: $('#providerDot'),
  providerName: $('#providerName'),
  headDot: $('#headDot'),
  headProvider: $('#headProvider'),
  headStatus: $('#headStatus'),
  panel: $('#panel'),
  tabs: $$('#tabs .tab'),
  panes: $$('.pane'),
  capturePreview: $('#capturePreview'),
  response: $('#responseText'),
  aiStatus: $('#aiStatus'),
  stopBtn: $('#stopBtn'),
  askForm: $('#askForm'),
  promptInput: $('#promptInput'),
  providerRow: $('#providerRow'),
  providerChips: $$('#providerRow .pchip'),
  filesList: $('#filesList'),
  filesSummary: $('#filesSummary'),
  clipsList: $('#clipsList'),
  clipsSummary: $('#clipsSummary'),
  mediaTitle: $('#mediaTitle'),
  mediaArtist: $('#mediaArtist'),
  playBtn: $('#playBtn'),
  volumeTrack: $('#volumeTrack'),
  volumePct: $('#volumePct'),
  volumeFillHtml: $('#volumeFill'),
  volumeKnob: $('#volumeKnob'),
  profileSelect: $('#profileSelect'),
  profName: $('#profName'),
  profBase: $('#profBase'),
  profModel: $('#profModel'),
  profKey: $('#profKey'),
  profKind: $('#profKind'),
  shapeSeg: $('#shapeSeg'),
  sizeSeg: $('#sizeSeg'),
  personalitySeg: $('#personalitySeg'),
  accentRow: $('#accentRow'),
  opacityRange: $('#opacityRange'),
  opacityVal: $('#opacityVal'),
  glassBtn: $('#glassBtn'),
  foleyBtn: $('#foleyBtn'),
  clipBtn: $('#clipBtn'),
  mascotBtn: $('#mascotBtn'),
  versionLabel: $('#versionLabel'),
  updateStatus: $('#updateStatus'),
  updateToast: $('#updateToast'),
  toastTitle: $('#toastTitle'),
  toastBody: $('#toastBody'),
};

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const DEFAULT_STATE = {
  version: 'v1.0.0',
  status: 'Ready',
  ai: { streaming: false, response: '', captured: '', prompt: '' },
  media: { available: false, playing: false, title: 'Nothing playing', artist: '' },
  provider: { name: 'No provider', detail: 'add a profile', configured: false, id: '', preset: 'custom' },
  activeTab: 'ai',
  profiles: [],
  files: [],
  clips: [],
  clipboardEnabled: true,
  appearance: {
    shape: 'notch',
    size: 'normal',
    accent: 'cyber',
    opacity: 0.92,
    mascot: true,
    personality: 'playful',
    glass: 'dark',
    foley: true,
  },
  update: { available: false, visible: false, version: '', status: 'Not checked yet', busy: false },
  volume: { value: 50, muted: false, available: true },
  dragging: false,
};

let S = JSON.parse(JSON.stringify(DEFAULT_STATE));

let expanded = false;
let activeTab = 'ai';
let bloomWanted = false;
let tabIntentAt = 0;
let lastSettingsSignature = '';
let filesSignature = '';
let clipsSignature = '';
let profilesSignature = '';
let initialized = false;
let lastIdleKey = '';

const motion = {
  w: new Spring(SIZES.normal.w, 300, 30),
  h: new Spring(SIZES.normal.h, 300, 30),
  y: new Spring(TOPS.notch + SIZES.normal.h / 2, 330, 30),
  morph: new Spring(0, 320, 32),
  bloom: new Spring(0, 250, 25),
  over: new Spring(0, 260, 24),
};

const satSprings = SAT_OFFSETS.map(() => new Spring(0, 320, 26));
const bounce = new Spring(0, 420, 17);

let copyFx = { active: false, t: 0, rise: 0, y: 0, label: 'Copied' };
let holdFx = { active: false, t: 0, kind: null, index: -1, button: null };
let volumeDragging = false;
let lastVolumeSent = 0;
let lastVolumeValue = -1;

const mascot = {
  nextBlink: 2200,
  blinkUntil: 0,
  squintUntil: 0,
  lookX: 0,
  lookY: 0,
  pointerX: 210,
  pointerY: 40,
};

let lastFrame = performance.now();
let elapsed = 0;

// ---------------------------------------------------------------------------
// Bridge
// ---------------------------------------------------------------------------
const webview = window.chrome?.webview;

function post(type, payload = {}) {
  webview?.postMessage({ type, payload });
}

webview?.addEventListener('message', (event) => {
  const data = event.data;

  if (!data || !data.type) {
    return;
  }

  if (data.type === 'state') {
    applyState(data.payload || {});
  } else if (data.type === 'open') {
    openPanel(data.payload?.tab || 'ai');
  } else if (data.type === 'collapse') {
    closePanel();
  }
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function idleGeometry() {
  const notch = S.appearance.shape !== 'island';
  const size = SIZES[S.appearance.size] || SIZES.normal;
  const top = notch ? TOPS.notch : TOPS.island;
  return { notch, size, top, cy: top + size.h / 2 };
}

function sendResize() {
  post('resize', {
    width: WINDOW_W,
    height: expanded ? OPEN_WINDOW_H : IDLE_WINDOW_H,
    expanded,
  });
}

// ---------------------------------------------------------------------------
// State application
// ---------------------------------------------------------------------------
function applyState(next) {
  const previous = S;

  S = {
    ...S,
    ...next,
    ai: { ...S.ai, ...(next.ai || {}) },
    media: { ...S.media, ...(next.media || {}) },
    provider: { ...S.provider, ...(next.provider || {}) },
    appearance: { ...S.appearance, ...(next.appearance || {}) },
    update: { ...S.update, ...(next.update || {}) },
    volume: { ...S.volume, ...(next.volume || {}) },
    profiles: Array.isArray(next.profiles) ? next.profiles : S.profiles,
    files: Array.isArray(next.files) ? next.files : S.files,
    clips: Array.isArray(next.clips) ? next.clips : S.clips,
  };

  window.__GOO_SOUND__ = S.appearance.foley === true;

  applyAppearance(S.appearance);
  syncProvider();
  syncIdle();
  syncAi(previous);
  syncFiles(previous);
  syncClips(previous);
  syncMedia(previous);
  syncSettings(previous);
  syncUpdate(previous);

  const tabFromHost = S.activeTab === 'shelf' ? 'files'
    : S.activeTab === 'clipboard' ? 'clips'
      : S.activeTab;

  if (expanded && tabFromHost !== activeTab && performance.now() - tabIntentAt > 500) {
    selectTab(tabFromHost, false);
  }

  if (S.update.visible && !previous.update.visible) {
    setTimeout(() => openPanel('settings'), 520);
  }

  if (!initialized) {
    initialized = true;
    sendResize();
  }
}

function syncProvider() {
  const name = S.provider.name || 'Provider';
  const configured = S.provider.configured === true;
  const streaming = S.ai.streaming === true;

  el.providerName.textContent = name;
  el.headProvider.textContent = name;
  el.headStatus.textContent = S.provider.detail || S.status;
  el.headDot.className = 'dot' + (streaming ? ' busy' : configured ? '' : ' warn');
  el.providerDot.className = 'dot' + (streaming ? ' busy' : configured ? '' : ' warn');

  const preset = (S.provider.preset || '').toLowerCase();
  for (const chip of el.providerChips) {
    chip.classList.toggle('active', chip.dataset.preset === preset);
  }
}

function syncIdle() {
  let title = 'Coucou';
  let sub = S.provider.configured ? S.provider.name + ' · ready' : 'add an API key';

  if (S.dragging) {
    title = 'Drop to shelve';
    sub = 'release anywhere on the bar';
  } else if (S.ai.streaming) {
    title = 'Thinking…';
    sub = 'with ' + S.provider.name;
  } else if (S.media.playing) {
    title = S.media.title || 'Playing';
    sub = S.media.artist || 'now playing';
  } else if (S.ai.response) {
    title = 'Answer ready';
    sub = 'open the AI lens';
  }

  el.idleTitle.textContent = title;
  el.idleSub.textContent = sub;
  el.providerName.textContent = S.provider.name || 'Provider';
}

function syncAi(previous) {
  const captured = (S.ai.captured || '').trim();
  el.capturePreview.textContent = captured ? captured.replace(/\s+/g, ' ').slice(0, 110) : 'No selection captured';
  el.capturePreview.classList.toggle('has', Boolean(captured));

  if (el.response.textContent !== S.ai.response && document.activeElement !== el.response) {
    const atBottom = el.response.scrollTop + el.response.clientHeight >= el.response.scrollHeight - 24;
    el.response.textContent = S.ai.response || 'Select text and press Alt + Space, or ask below.';
    if (S.ai.streaming || atBottom) {
      el.response.scrollTop = el.response.scrollHeight;
    }
  }

  el.response.classList.toggle('streaming', S.ai.streaming === true);
  el.aiStatus.textContent = S.status || (S.ai.streaming ? 'Streaming…' : 'Ready');
  el.stopBtn.style.opacity = S.ai.streaming ? '1' : '0.5';

  if (S.ai.streaming && !previous.ai.streaming) {
    foley.pop(620, 0.1, 0.04);
  }

  if (!S.ai.streaming && previous.ai.streaming) {
    foley.chime(587.33);
  }
}

function syncFiles(previous) {
  el.filesSummary.textContent = S.files.length === 0
    ? 'No files held'
    : S.files.length + (S.files.length === 1 ? ' file held' : ' files held');

  const signature = JSON.stringify(S.files);
  if (signature !== filesSignature) {
    filesSignature = signature;
    renderFiles();
  }

  if (S.files.length > previous.files.length) {
    foley.pop(500, 0.09, 0.045);
  }
}

function syncClips(previous) {
  el.clipsSummary.textContent = S.clipboardEnabled
    ? (S.clips.length === 0 ? 'Waiting for a copy' : S.clips.length + ' of 10 kept')
    : 'Tracking paused';

  const signature = JSON.stringify(S.clips) + '|' + S.clipboardEnabled;
  if (signature !== clipsSignature) {
    clipsSignature = signature;
    renderClips();
  }

  if (S.clips.length > previous.clips.length) {
    foley.click(1800, 0.025);
  }
}

function syncMedia(previous) {
  el.mediaTitle.textContent = S.media.available ? (S.media.title || 'Playing') : 'Nothing playing';
  el.mediaArtist.textContent = S.media.available
    ? (S.media.artist || 'Windows media session')
    : 'Start something in Spotify, Chrome or Groove';
  el.playBtn.textContent = S.media.playing ? '❚❚' : '▶';

  if (S.media.playing !== previous.media.playing) {
    foley.pop(S.media.playing ? 520 : 380, 0.08, 0.035);
  }

  if (document.activeElement !== el.volumeTrack) {
    setVolumeVisual(S.volume.value / 100);
  }
}

function syncUpdate(previous) {
  const update = S.update;
  el.updateStatus.textContent = update.status || 'Not checked yet';
  el.versionLabel.textContent = S.version;

  const visible = update.visible === true;
  el.updateToast.classList.toggle('hidden', !visible);

  if (visible) {
    el.toastTitle.textContent = update.version ? 'Update ' + update.version + ' available' : 'Update available';
    el.toastBody.textContent = update.busy ? update.status : 'Download, install and restart automatically.';
  }

  if (visible && !previous.update.visible) {
    foley.chime(523.25);
  }
}

// ---------------------------------------------------------------------------
// Appearance
// ---------------------------------------------------------------------------
function applyAppearance(appearance) {
  const accent = ACCENTS[appearance.accent] || ACCENTS.cyber;
  const light = appearance.glass === 'light';

  document.documentElement.style.setProperty('--accent', accent);
  document.documentElement.style.setProperty('--accent-soft', hexToRgba(accent, 0.3));

  el.body.classList.toggle('light', light);

  el.bodyPath.setAttribute('fill', light ? 'url(#nb-body-light)' : 'url(#nb-body-dark)');
  el.bodyPath.setAttribute('opacity', String(0.55 + (appearance.opacity ?? 0.92) * 0.45));
  el.crown.setAttribute('fill', light ? 'url(#nb-crown-light)' : 'url(#nb-crown-dark)');
  el.bevel.setAttribute('stroke', light ? 'url(#nb-specular-light)' : 'url(#nb-specular-dark)');

  const mascotBody = $('#mascotBodyPath');
  if (mascotBody) {
    mascotBody.setAttribute('fill', light ? 'url(#nb-mascot-body-light)' : 'url(#nb-mascot-body)');
  }

  const stopA = $('#accentStopA');
  const stopB = $('#accentStopB');
  if (stopA) stopA.setAttribute('stop-color', accent);
  if (stopB) stopB.setAttribute('stop-color', accent);

  for (const bar of $$('#eq rect')) {
    bar.setAttribute('fill', accent);
  }

  const { notch, size, cy } = idleGeometry();
  const pillX = 210 - size.w / 2;

  el.app.style.setProperty('--pill-x', pillX + 'px');
  el.app.style.setProperty('--pill-y', (cy - size.h / 2) + 'px');
  el.app.style.setProperty('--pill-w', size.w + 'px');
  el.app.style.setProperty('--pill-h', size.h + 'px');

  motion.w.target = expanded ? PANEL.w : size.w;
  motion.h.target = expanded ? PANEL.h : size.h;
  motion.y.target = expanded ? PANEL.cy : cy;
  motion.morph.target = expanded ? 1 : 0;

  el.shapeSeg.classList.toggle('active', false);
  for (const button of $$('#shapeSeg button')) {
    button.classList.toggle('active', button.dataset.shape === appearance.shape);
  }
  for (const button of $$('#sizeSeg button')) {
    button.classList.toggle('active', button.dataset.size === appearance.size);
  }
  for (const button of $$('#personalitySeg button')) {
    button.classList.toggle('active', button.dataset.personality === appearance.personality);
  }
  for (const button of $$('#accentRow button')) {
    button.classList.toggle('active', button.dataset.accent === appearance.accent);
  }

  el.glassBtn.textContent = light ? 'Light quartz glass' : 'Dark smoked glass';
  el.foleyBtn.textContent = appearance.foley ? 'Foley on' : 'Foley off';
  el.foleyBtn.classList.toggle('on', appearance.foley);
  el.clipBtn.textContent = S.clipboardEnabled ? 'Clipboard on' : 'Clipboard off';
  el.clipBtn.classList.toggle('on', S.clipboardEnabled);
  el.mascotBtn.textContent = appearance.mascot ? 'Coucou on' : 'Coucou off';
  el.mascotBtn.classList.toggle('on', appearance.mascot);

  const opacity = Math.round((appearance.opacity ?? 0.92) * 100);
  el.opacityRange.value = String(opacity);
  el.opacityVal.textContent = opacity + '%';

  el.mascot.style.opacity = appearance.mascot ? '1' : '0';
  el.mascot.style.pointerEvents = appearance.mascot ? 'auto' : 'none';

  const idleKey = `${size.w}x${size.h}x${appearance.shape}`;
  if (!expanded && idleKey !== lastIdleKey) {
    // Keep the native window in sync with compact/wide idle shapes.
    lastIdleKey = idleKey;
    sendResize();
  }
}

function hexToRgba(hex, alpha) {
  const value = hex.replace('#', '');
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------
function openPanel(tab = 'ai') {
  if (!expanded) {
    expanded = true;
    bloomWanted = false;
    document.body.classList.add('open');
    el.panel.setAttribute('aria-hidden', 'false');
    motion.w.target = PANEL.w;
    motion.h.target = PANEL.h;
    motion.y.target = PANEL.cy;
    motion.morph.target = 1;
    sendResize();
    foley.pop(520, 0.1, 0.05);
  }

  selectTab(tab, true);
  hideBubble();
}

function closePanel() {
  if (!expanded) {
    return;
  }

  expanded = false;
  document.body.classList.remove('open');
  el.panel.setAttribute('aria-hidden', 'true');

  const { size, cy } = idleGeometry();
  motion.w.target = size.w;
  motion.h.target = size.h;
  motion.y.target = cy;
  motion.morph.target = 0;

  cancelHold();
  copyFx.active = false;
  el.copyChip.setAttribute('opacity', '0');

  sendResize();
  foley.click(1400, 0.03);
}

function selectTab(tab, notify = true) {
  activeTab = tab;
  tabIntentAt = performance.now();

  for (const button of el.tabs) {
    button.classList.toggle('active', button.dataset.tab === tab);
  }
  for (const pane of el.panes) {
    pane.classList.toggle('active', pane.dataset.pane === tab);
  }

  if (tab === 'settings') {
    syncProfileSelect(true);
    syncProfileFields();
    syncSettingsUi();
  }

  if (tab === 'ai' && expanded) {
    requestAnimationFrame(() => el.promptInput.focus());
  }

  if (notify) {
    post('tab', { tab });
  }
}

function hideBubble() {
  el.bubble.classList.remove('show');
}

function showBubble(text) {
  el.bubble.textContent = text;
  el.bubble.classList.add('show');
  clearTimeout(showBubble._timer);
  showBubble._timer = setTimeout(hideBubble, 3000);
}

// ---------------------------------------------------------------------------
// Rendering: files and clipboard
// ---------------------------------------------------------------------------
function renderFiles() {
  if (S.files.length === 0) {
    el.filesList.innerHTML = '<div class="empty">Nothing on the shelf yet.<br>Drag files from Explorer onto the bar.</div>';
    return;
  }

  el.filesList.innerHTML = S.files.map((file, index) => `
    <div class="item">
      <div class="item-body">
        <div class="item-name" data-drag="${index}" title="${esc(file.path)}">${esc(file.name)}</div>
        <div class="item-meta">${esc(file.detail)}</div>
      </div>
      <button class="mini" data-action="files-ask" data-index="${index}">Ask AI</button>
      <button class="mini danger hold-btn" data-hold="file" data-index="${index}"><span>Hold ✕</span></button>
    </div>`).join('');
}

function renderClips() {
  if (!S.clipboardEnabled) {
    el.clipsList.innerHTML = '<div class="empty">Clipboard tracking is paused.</div>';
    return;
  }

  if (S.clips.length === 0) {
    el.clipsList.innerHTML = '<div class="empty">Copy some text and it lands here.<br>Last 10 snippets are kept in memory.</div>';
    return;
  }

  el.clipsList.innerHTML = S.clips.map((clip, index) => `
    <div class="item">
      <div class="item-body">
        <div class="clip-text">${esc(clip.preview)}</div>
        <div class="item-meta">${esc(clip.meta)}</div>
      </div>
      <button class="mini" data-action="clips-copy" data-index="${index}">Copy</button>
      <button class="mini" data-action="clips-ask" data-index="${index}">Ask</button>
      <button class="mini danger hold-btn" data-hold="clip" data-index="${index}"><span>Hold ✕</span></button>
    </div>`).join('');
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
function selectedProfile() {
  const id = el.profileSelect.value || S.provider.id;
  return S.profiles.find((profile) => profile.id === id) || S.profiles[0] || null;
}

function syncProfileSelect(force = false) {
  const signature = S.profiles.map((profile) => profile.id + ':' + profile.name).join('|');
  if (!force && signature === profilesSignature) {
    return;
  }
  profilesSignature = signature;

  const previous = el.profileSelect.value;
  el.profileSelect.innerHTML = S.profiles.map((profile) =>
    `<option value="${esc(profile.id)}">${esc(profile.name)}${profile.configured ? '' : ' · no key'}</option>`).join('');

  const preferred = previous && S.profiles.some((profile) => profile.id === previous)
    ? previous
    : S.provider.id;

  if (preferred) {
    el.profileSelect.value = preferred;
  }
}

function syncProfileFields() {
  const profile = selectedProfile();
  if (!profile) {
    return;
  }

  setField(el.profName, profile.name);
  setField(el.profBase, profile.baseUrl);
  setField(el.profModel, profile.model);
  setField(el.profKey, profile.apiKey);
  setField(el.profKind, profile.kind === 'anthropic' ? 'anthropic' : 'openai');
}

function setField(input, value) {
  if (document.activeElement === input) {
    return;
  }
  input.value = value ?? '';
}

function syncSettings(previous) {
  syncProfileSelect();

  if (activeTab !== 'settings') {
    return;
  }

  syncProfileFields();
  syncSettingsUi();
  el.updateStatus.textContent = S.update.status || 'Not checked yet';
}

function syncSettingsUi() {
  for (const button of $$('#shapeSeg button')) {
    button.classList.toggle('active', button.dataset.shape === S.appearance.shape);
  }
  for (const button of $$('#sizeSeg button')) {
    button.classList.toggle('active', button.dataset.size === S.appearance.size);
  }
  for (const button of $$('#personalitySeg button')) {
    button.classList.toggle('active', button.dataset.personality === S.appearance.personality);
  }
  for (const button of $$('#accentRow button')) {
    button.classList.toggle('active', button.dataset.accent === S.appearance.accent);
  }

  const opacity = Math.round((S.appearance.opacity ?? 0.92) * 100);
  el.opacityRange.value = String(opacity);
  el.opacityVal.textContent = opacity + '%';

  if (document.activeElement !== el.profileSelect) {
    el.profileSelect.value = S.provider.id || el.profileSelect.value;
  }
}

// ---------------------------------------------------------------------------
// Appearance changes
// ---------------------------------------------------------------------------
function patchAppearance(patch) {
  const appearance = { ...S.appearance, ...patch };
  S.appearance = appearance;

  post('appearance', {
    shape: appearance.shape,
    size: appearance.size,
    accent: appearance.accent,
    opacity: appearance.opacity,
    mascot: appearance.mascot,
    personality: appearance.personality,
    glass: appearance.glass,
    foley: appearance.foley,
    clipboard: S.clipboardEnabled,
  });

  applyAppearance(appearance);
  syncSettingsUi();
  foley.click(1500, 0.03);
}

function cycleProvider() {
  if (!S.profiles.length) {
    openPanel('settings');
    return;
  }

  const index = S.profiles.findIndex((profile) => profile.id === S.provider.id);
  const next = S.profiles[(index + 1) % S.profiles.length];
  if (next) {
    post('profile-activate', { id: next.id });
    showBubble('Switched to ' + next.name);
    foley.pop(560, 0.08, 0.04);
  }
}

// ---------------------------------------------------------------------------
// Copy + hold
// ---------------------------------------------------------------------------
function triggerCopy(action, payload, label = 'Copied') {
  if (action) {
    post(action, payload);
  }
  copyFx = {
    active: true,
    t: 0,
    rise: 0,
    y: 0,
    label,
  };
  el.chipText.textContent = label;
  el.chipRect.setAttribute('fill', label === 'Deleted' ? 'url(#nb-ruby)' : 'url(#nb-violet)');
  foley.pop(label === 'Deleted' ? 360 : 660, 0.09, 0.045);
}

function startHold(kind, index, button) {
  cancelHold();

  holdFx.active = true;
  holdFx.t = 0;
  holdFx.kind = kind;
  holdFx.index = index;
  holdFx.button = button;

  button.classList.add('holding');
  if (!button.querySelector('.hold-fill')) {
    const fill = document.createElement('span');
    fill.className = 'hold-fill';
    button.prepend(fill);
  }

  foley.click(900, 0.03);
}

function cancelHold() {
  if (holdFx.button) {
    holdFx.button.classList.remove('holding');
    const fill = holdFx.button.querySelector('.hold-fill');
    if (fill) {
      fill.remove();
    }
  }

  holdFx.active = false;
  holdFx.t = 0;
  holdFx.kind = null;
  holdFx.index = -1;
  holdFx.button = null;
}

function completeHold() {
  const kind = holdFx.kind;
  const index = holdFx.index;
  cancelHold();

  let removed = null;

  if (kind === 'file' && S.files[index]) {
    removed = S.files[index];
    post('files-remove', { path: removed.path });
  } else if (kind === 'clip' && S.clips[index]) {
    removed = S.clips[index];
    post('clips-remove', { text: removed.text });
  }

  if (removed) {
    triggerCopy(null, {}, 'Deleted');
    showBubble('Removed');
  }
}

// ---------------------------------------------------------------------------
// Volume
// ---------------------------------------------------------------------------
function setVolumeVisual(fraction) {
  const value = clamp(fraction, 0, 1);
  el.volumeFillHtml.style.width = (value * 100) + '%';
  el.volumeKnob.style.left = (value * 100) + '%';
  el.volumePct.textContent = Math.round(value * 100) + '%';
}

function handleVolumePointer(event) {
  const rect = el.volumeTrack.getBoundingClientRect();
  const raw = (event.clientX - rect.left) / Math.max(1, rect.width);
  const value = clamp(raw, 0, 1);
  const over = raw < 0 ? raw : raw > 1 ? raw - 1 : 0;

  motion.over.target = Math.tanh(over * 2.2);
  setVolumeVisual(value);

  const percent = Math.round(value * 100);
  const now = performance.now();
  if (percent !== lastVolumeValue && now - lastVolumeSent > 30) {
    lastVolumeSent = now;
    lastVolumeValue = percent;
    post('volume', { value: percent });
  }
}

// ---------------------------------------------------------------------------
// Frame loop
// ---------------------------------------------------------------------------
function sdVariableBox(px, py, cx, cy, hw, hh, rTop, rBottom) {
  const r = py < cy ? rTop : rBottom;
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  return Math.min(Math.max(qx, qy), 0) + Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
}

function frame(now) {
  const dt = Math.min(0.033, Math.max(0.001, (now - lastFrame) / 1000));
  lastFrame = now;
  elapsed += dt;

  const w = motion.w.step(dt);
  const h = motion.h.step(dt);
  const y = motion.y.step(dt);
  const morph = clamp(motion.morph.step(dt));
  const bloom = clamp(motion.bloom.step(dt));
  const over = motion.over.step(dt);
  const bounceY = clamp(bounce.step(dt), -7, 7);

  const { notch, size, cy: idleCy } = idleGeometry();
  const mEase = ease.inOutCubic(morph);

  motion.bloom.target = bloomWanted && !expanded ? 1 : 0;

  const satP = SAT_OFFSETS.map((offset, index) => {
    satSprings[index].target = !expanded && morph < 0.2 && bloomWanted ? 1 : 0;
    return clamp(satSprings[index].step(dt));
  });

  const overAbs = Math.abs(over);
  const wVis = w + overAbs * 30;
  const hVis = h - overAbs * 9.5;
  const cxVis = 210 + over * 18;

  const rTopIdle = notch ? 0 : h / 2;
  const rBottomIdle = notch ? Math.min(20, h / 2) : h / 2;
  const rTop = lerp(rTopIdle, 24, mEase);
  const rBottom = lerp(rBottomIdle, 24, mEase);

  const playing = S.media.playing === true;
  const pulseAmount = playing && !expanded ? 0.5 + 0.5 * Math.sin(elapsed * 2.6) : 0;

  const pinch = copyFx.active ? Math.sin(clamp(copyFx.t / 0.32) * Math.PI) * 4.5 : 0;

  const sdf = (px, py) => {
    let d = sdVariableBox(px, py, cxVis, y, wVis / 2, hVis / 2 - pinch * 0.5, rTop, rBottom);

    if (!expanded && morph < 0.12 && bloom > 0.01) {
      for (let i = 0; i < SAT_OFFSETS.length; i++) {
        const p = satP[i];
        if (p < 0.02) {
          continue;
        }
        const offset = SAT_OFFSETS[i];
        const radius = lerp(7, 22, p);
        d = smin(d,
          sdCircle(px, py, 210 + offset.x, idleCy + offset.y, radius),
          lerp(30, 15, p));
      }
    }

    if (pulseAmount > 0.01) {
      // voice.js breathing: a small inaudible pulse orb smin-ed into the body,
      // so the glass swells with the music instead of sprouting a bubble.
      d = smin(d,
        sdCircle(px, py, 210 + Math.sin(elapsed * 0.9) * 38, y + h / 2 - 8, 8 + pulseAmount * 2),
        28);
    }

    if (copyFx.active) {
      d = smin(d, sdRoundBox(px, py, 210, copyFx.y, 40, 15, 15), lerp(28, 9, copyFx.rise));
    }

    return d;
  };

  const bounds = { x0: 8, x1: 412, y0: 4, y1: 252 };
  const box = evaluateField(sdf, bounds);
  const bodyD = traceContourPath(0, box);
  const causticD = traceContourPath(-1.8, box);

  el.bodyPath.setAttribute('d', bodyD);
  el.clip.setAttribute('d', bodyD);
  el.crown.setAttribute('d', bodyD);
  el.bounce.setAttribute('d', bodyD);
  el.bevel.setAttribute('d', bodyD);
  el.caustic.setAttribute('d', causticD);

  // Satellites -------------------------------------------------------------
  let satelliteVisible = false;

  for (let i = 0; i < SAT_OFFSETS.length; i++) {
    const p = satP[i];
    const offset = SAT_OFFSETS[i];
    const sx = 210 + offset.x;
    const sy = idleCy + offset.y;
    const group = el.sats[i];

    group.setAttribute('transform', `translate(${sx.toFixed(2)},${sy.toFixed(2)}) scale(${(0.55 + p * 0.45).toFixed(3)})`);
    group.style.opacity = String(p);
    group.style.pointerEvents = p > 0.35 ? 'auto' : 'none';
    satelliteVisible = satelliteVisible || p > 0.02;
  }

  el.satLayer.style.display = satelliteVisible ? '' : 'none';

  // Mascot -----------------------------------------------------------------
  const mascotX = 210 - size.w / 2 + 30;
  const mascotY = idleCy + bounceY;
  const mascotVisible = S.appearance.mascot && morph < 0.35;

  el.mascot.setAttribute('transform', `translate(${mascotX.toFixed(2)},${mascotY.toFixed(2)})`);
  el.mascot.style.opacity = mascotVisible ? '1' : '0';
  el.mascot.style.pointerEvents = mascotVisible ? 'auto' : 'none';

  animateMascot(now, mascotX, mascotY);

  // Equalizer filaments ----------------------------------------------------
  renderEqualizer(playing && !expanded, y, h, bloom);

  // Volume fluid -----------------------------------------------------------
  const volumeVisible = expanded && activeTab === 'media' && S.volume.available !== false;
  const fillFraction = clamp((S.volume.value ?? 0) / 100, 0, 1);
  const fluidWidth = Math.max(0, (w - 44) * fillFraction);

  el.volumeFill.setAttribute('x', '22');
  el.volumeFill.setAttribute('y', String((y + h / 2 - 27).toFixed(2)));
  el.volumeFill.setAttribute('width', String(fluidWidth.toFixed(2)));
  el.volumeFill.setAttribute('height', '24');
  el.volumeFill.setAttribute('opacity', volumeVisible ? '0.85' : '0');

  el.volumeEdge.setAttribute('x1', String(22 + fluidWidth));
  el.volumeEdge.setAttribute('x2', String(22 + fluidWidth));
  el.volumeEdge.setAttribute('y1', String(y + h / 2 - 27));
  el.volumeEdge.setAttribute('y2', String(y + h / 2 - 3));
  el.volumeEdge.setAttribute('opacity', volumeVisible ? '0.7' : '0');

  // Hold-to-delete flood ---------------------------------------------------
  if (holdFx.active) {
    holdFx.t += dt;
    const progress = clamp(holdFx.t / HOLD_SECONDS);

    if (holdFx.button) {
      const fill = holdFx.button.querySelector('.hold-fill');
      if (fill) {
        fill.style.transform = `scaleX(${progress.toFixed(3)})`;
      }
    }

    const tremble = Math.sin(now * 0.055) * 2.4 * progress;
    el.shake.setAttribute('transform', `translate(${tremble.toFixed(2)},0)`);

    const floodWidth = (w * progress);
    el.rubyFill.setAttribute('x', String((210 - w / 2).toFixed(2)));
    el.rubyFill.setAttribute('y', String((y - h / 2).toFixed(2)));
    el.rubyFill.setAttribute('height', String(h.toFixed(2)));
    el.rubyFill.setAttribute('width', String(floodWidth.toFixed(2)));
    el.rubyFill.setAttribute('opacity', String((0.35 + progress * 0.5).toFixed(3)));

    el.rubyEdge.setAttribute('x1', String(210 - w / 2 + floodWidth));
    el.rubyEdge.setAttribute('x2', String(210 - w / 2 + floodWidth));
    el.rubyEdge.setAttribute('y1', String(y - h / 2));
    el.rubyEdge.setAttribute('y2', String(y + h / 2));
    el.rubyEdge.setAttribute('opacity', '0.8');

    if (progress >= 1) {
      completeHold();
    }
  } else {
    el.shake.removeAttribute('transform');
    el.rubyFill.setAttribute('opacity', '0');
    el.rubyEdge.setAttribute('opacity', '0');
  }

  // Copy mitosis -----------------------------------------------------------
  if (copyFx.active) {
    copyFx.t += dt;
    const cycle = copyFx.t;

    if (cycle > 1.45) {
      copyFx.active = false;
      el.copyChip.setAttribute('opacity', '0');
      el.chipText.textContent = 'Copied';
    } else {
      copyFx.rise = ease.outCubic(clamp(cycle / 0.5));
      const start = y - h / 2 + 6;
      copyFx.y = Math.max(24, start - copyFx.rise * 48);

      const alpha = cycle < 0.12 ? cycle / 0.12 : clamp(1 - (cycle - 1.05) / 0.4);
      const width = copyFx.label === 'Deleted' ? 88 : 80;
      const chipY = copyFx.y;

      el.copyChip.setAttribute('opacity', String(alpha.toFixed(3)));
      el.chipRect.setAttribute('x', String(210 - width / 2));
      el.chipRect.setAttribute('y', String(chipY - 15));
      el.chipRect.setAttribute('width', String(width));
      el.chipText.setAttribute('x', '210');
      el.chipText.setAttribute('y', String(chipY));
      el.chipText.textContent = copyFx.label;
    }
  }

  // Accent wash follows the idle/panel glow --------------------------------
  el.accentWash.setAttribute('opacity', expanded ? '0.5' : '0.62');

  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Mascot animation
// ---------------------------------------------------------------------------
function animateMascot(now, mascotX, mascotY) {
  const squinting = now < mascot.squintUntil;
  const blinking = now < mascot.blinkUntil;

  if (now > mascot.nextBlink) {
    mascot.blinkUntil = now + 150;
    mascot.nextBlink = now + 2800 + Math.random() * 3800;
  }

  el.eyes.setAttribute('opacity', squinting ? '0' : '1');
  el.squint.setAttribute('opacity', squinting ? '1' : '0');

  const blinkScale = blinking ? 0.12 : 1;
  el.eyes.setAttribute('transform', blinking ? `translate(0,1) scale(1,${blinkScale})` : 'scale(1,1)');

  const dx = clamp((mascot.pointerX - mascotX) / 90, -1, 1);
  const dy = clamp((mascot.pointerY - mascotY) / 90, -1, 1);

  const wide = S.dragging ? 1.25 : 1;
  const eyeScale = (S.ai.streaming ? 0.94 : 1) * wide;

  for (const pupil of el.pupils) {
    const base = Number(pupil.dataset.base || 0);
    pupil.setAttribute('cx', (base + dx * 1.5).toFixed(2));
    pupil.setAttribute('cy', (dy * 1.5).toFixed(2));
    pupil.setAttribute('r', S.dragging ? '1.35' : '1.7');
  }

  for (const eye of $$('#eyesGroup .eye')) {
    eye.setAttribute('transform', `scale(${eyeScale.toFixed(3)})`);
  }

  el.mouth.setAttribute('d', squinting ? 'M-3 8 q3 1 6 0' : 'M-3 7 q3 2.6 6 0');

  if (S.ai.streaming) {
    el.rings.setAttribute('opacity', '0.9');
    el.rings.setAttribute('transform', `rotate(${(now * 0.06) % 360})`);
  } else {
    el.rings.setAttribute('opacity', '0');
  }

  if (S.dragging) {
    el.mascot.style.filter = 'drop-shadow(0 0 8px ' + (ACCENTS[S.appearance.accent] || ACCENTS.cyber) + ')';
  } else {
    el.mascot.style.filter = '';
  }
}

// ---------------------------------------------------------------------------
// Equalizer filaments
// ---------------------------------------------------------------------------
const eqBars = [];

function ensureEqBars() {
  if (eqBars.length) {
    return;
  }

  for (let i = 0; i < 13; i++) {
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('width', '2.1');
    rect.setAttribute('rx', '1.05');
    rect.setAttribute('fill', ACCENTS.cyber);
    rect.setAttribute('opacity', '0.85');
    el.eq.appendChild(rect);
    eqBars.push(rect);
  }
}

function renderEqualizer(visible, y, h, bloom) {
  ensureEqBars();

  if (!visible) {
    el.eq.setAttribute('opacity', '0');
    return;
  }

  el.eq.setAttribute('opacity', String(0.55 + bloom * 0.35));

  const baseY = y + h / 2 - 3;
  const startX = 210 - 32;

  for (let i = 0; i < eqBars.length; i++) {
    const wave = Math.sin(elapsed * 4.2 + i * 0.62);
    const secondary = Math.sin(elapsed * 2.1 + i * 1.1) * 0.4;
    const height = 2.2 + Math.abs(wave + secondary) * 5.2;

    eqBars[i].setAttribute('x', String(startX + i * 5.3));
    eqBars[i].setAttribute('y', String(baseY - height));
    eqBars[i].setAttribute('height', String(height));
  }
}

// ---------------------------------------------------------------------------
// UI events
// ---------------------------------------------------------------------------
document.addEventListener('pointermove', (event) => {
  mascot.pointerX = event.clientX;
  mascot.pointerY = event.clientY;
});

el.app.addEventListener('pointerenter', () => {
  if (!expanded) {
    bloomWanted = true;
    foley.click(2100, 0.018);
  }
});

el.app.addEventListener('pointerleave', () => {
  if (!expanded) {
    bloomWanted = false;
  }
});

el.mascot.addEventListener('click', () => {
  const lines = {
    calm: 'Hello. Drop files or press Alt + Space.',
    playful: 'Coucou! Need a summary, or shall I hold some files?',
    chatty: 'Hi! I keep files, remember clips and read code. Try me.',
  };

  if (!expanded) {
    bloomWanted = true;
  }

  mascot.squintUntil = performance.now() + 850;
  bounce.bump(-95);
  showBubble(lines[S.appearance.personality] || lines.playful);
  foley.pop(560, 0.09, 0.05);
});

for (const sat of el.sats) {
  sat.addEventListener('click', (event) => {
    event.stopPropagation();
    openPanel(sat.dataset.tab || 'ai');
  });
}

for (const tab of el.tabs) {
  tab.addEventListener('click', () => {
    selectTab(tab.dataset.tab, true);
    foley.click(1700, 0.025);
  });
}

el.askForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const prompt = el.promptInput.value.trim();
  if (!prompt) {
    foley.click(900, 0.02);
    return;
  }

  post('ask', { prompt });
  el.promptInput.value = '';
  foley.pop(700, 0.08, 0.04);
});

el.providerRow.addEventListener('click', (event) => {
  const chip = event.target.closest('.pchip');
  if (!chip) {
    return;
  }

  const preset = (chip.dataset.preset || '').toLowerCase();
  const existing = S.profiles.find((profile) =>
    (profile.preset || '').toLowerCase() === preset ||
    (profile.name || '').toLowerCase() === preset);

  if (existing) {
    post('profile-activate', { id: existing.id });
  } else {
    post('profile-add', { preset });
  }

  foley.click(1600, 0.025);
});

el.profileSelect.addEventListener('change', () => {
  syncProfileFields();
  foley.click(1600, 0.02);
});

el.opacityRange.addEventListener('input', () => {
  const value = Number(el.opacityRange.value) / 100;
  el.opacityVal.textContent = el.opacityRange.value + '%';
  patchAppearance({ opacity: value });
});

el.volumeTrack.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  volumeDragging = true;
  el.volumeTrack.setPointerCapture?.(event.pointerId);
  handleVolumePointer(event);
});

window.addEventListener('pointermove', (event) => {
  if (volumeDragging) {
    handleVolumePointer(event);
  }
});

window.addEventListener('pointerup', () => {
  if (volumeDragging) {
    volumeDragging = false;
    motion.over.target = 0;
    lastVolumeValue = -1;
    foley.click(1400, 0.03);
  }
});

// External drag of shelf rows: hand off to WPF so files can leave the app.
let rowDragStart = null;

el.filesList.addEventListener('pointerdown', (event) => {
  const name = event.target.closest('.item-name');
  if (!name) {
    return;
  }

  const file = S.files[Number(name.dataset.drag)];
  if (file) {
    rowDragStart = { x: event.clientX, y: event.clientY, path: file.path, fired: false };
  }
});

el.filesList.addEventListener('pointermove', (event) => {
  if (!rowDragStart || rowDragStart.fired) {
    return;
  }

  if (Math.abs(event.clientX - rowDragStart.x) > 7 || Math.abs(event.clientY - rowDragStart.y) > 7) {
    rowDragStart.fired = true;
    post('file-drag', { path: rowDragStart.path });
  }
});

window.addEventListener('pointerup', () => {
  rowDragStart = null;
});

// Hold-to-delete -----------------------------------------------------------
document.addEventListener('pointerdown', (event) => {
  const button = event.target.closest('[data-hold]');
  if (!button) {
    return;
  }

  event.preventDefault();
  startHold(button.dataset.hold, Number(button.dataset.index), button);
});

window.addEventListener('pointerup', cancelHold);
window.addEventListener('pointercancel', cancelHold);

// Action dispatch ----------------------------------------------------------
document.addEventListener('click', (event) => {
  const target = event.target.closest('[data-action]');
  if (!target) {
    return;
  }

  const action = target.dataset.action;
  const index = Number(target.dataset.index ?? -1);

  switch (action) {
    case 'close':
      closePanel();
      break;

    case 'capture':
      post('capture');
      showBubble('Capturing the selection…');
      break;

    case 'clear-selection':
      post('clear-selection');
      break;

    case 'stop':
      post('stop');
      break;

    case 'copy-response':
      if (S.ai.response) {
        triggerCopy('copy', { text: S.ai.response });
      }
      break;

    case 'quick':
      post('quick', { action: target.dataset.quick });
      foley.pop(720, 0.07, 0.035);
      break;

    case 'screenshot':
      post('media', { action: 'screenshot' });
      break;

    case 'playpause':
      post('media', { action: 'playpause' });
      break;

    case 'next':
      post('media', { action: 'next' });
      break;

    case 'prev':
      post('media', { action: 'previous' });
      break;

    case 'files-ask':
      if (S.files[index]) {
        post('files-ask', { path: S.files[index].path });
        selectTab('ai', true);
      }
      break;

    case 'files-clear':
      post('files-clear');
      break;

    case 'clips-copy':
      if (S.clips[index]) {
        triggerCopy('clips-copy', { text: S.clips[index].text });
      }
      break;

    case 'clips-ask':
      if (S.clips[index]) {
        post('clips-ask', { text: S.clips[index].text });
        selectTab('ai', true);
      }
      break;

    case 'clips-clear':
      post('clips-clear');
      break;

    case 'toggle-clipboard':
      post('clipboard-toggle', { enabled: !S.clipboardEnabled });
      foley.click(1500, 0.025);
      break;

    case 'profile-activate':
      if (el.profileSelect.value) {
        post('profile-activate', { id: el.profileSelect.value });
      }
      break;

    case 'profile-remove':
      if (el.profileSelect.value) {
        post('profile-remove', { id: el.profileSelect.value });
      }
      break;

    case 'profile-save':
      post('profile-save', {
        id: el.profileSelect.value,
        name: el.profName.value.trim(),
        baseUrl: el.profBase.value.trim(),
        model: el.profModel.value.trim(),
        apiKey: el.profKey.value,
        kind: el.profKind.value,
      });
      showBubble('Profile saved');
      break;

    case 'profile-add':
      post('profile-add', { preset: target.dataset.preset || 'custom' });
      break;

    case 'shape':
      patchAppearance({ shape: target.dataset.shape });
      break;

    case 'size':
      patchAppearance({ size: target.dataset.size });
      break;

    case 'accent':
      patchAppearance({ accent: target.dataset.accent });
      break;

    case 'glass':
      patchAppearance({ glass: S.appearance.glass === 'light' ? 'dark' : 'light' });
      break;

    case 'toggle-foley':
      patchAppearance({ foley: !S.appearance.foley });
      break;

    case 'toggle-mascot':
      patchAppearance({ mascot: !S.appearance.mascot });
      break;

    case 'personality':
      patchAppearance({ personality: target.dataset.personality });
      break;

    case 'update-check':
      post('update-check');
      break;

    case 'update-install':
      post('update-install');
      break;

    case 'update-dismiss':
      post('update-dismiss');
      break;

    case 'provider-cycle':
      cycleProvider();
      break;

    case 'exit':
      post('exit');
      break;
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (expanded) {
      closePanel();
      event.preventDefault();
    }
    return;
  }

  if (!expanded) {
    return;
  }

  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c' &&
      document.activeElement === el.response) {
    if (S.ai.response) {
      triggerCopy('copy', { text: S.ai.response });
    }
  }
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
applyAppearance(S.appearance);
syncProvider();
syncIdle();
syncSettingsUi();
selectTab('ai', false);
ensureEqBars();
sendResize();
requestAnimationFrame(frame);
post('ready');
