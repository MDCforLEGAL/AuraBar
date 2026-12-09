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
const MIN_VISIBLE_W = 140;
const MIN_VISIBLE_H = 38;

const SIZES = {
  compact: { w: 232, h: 48 },
  normal: { w: 264, h: 54 },
  wide: { w: 292, h: 58 },
};

const PANEL = { w: 380, h: 234, cy: 132 };
const TOPS = { notch: 9, island: 16 };

const ACCENTS = {
  cyber: '#8FB2FF',
  amber: '#D9A169',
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
const QUICK_LABELS = {
  summarize: 'Summarize the selection',
  translate: 'Translate the selection',
  explain: 'Explain the selected code',
};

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
  neoEyes: $('#neoEyes'),
  neoEyesSquint: $('#squintEyes'),
  angryEyes: $('#angryEyes'),
  neoAura: $('#neoAura'),
  neoRipple: $('#neoRipple'),
  neoBody: $('#neoBody'),
  rings: $('#streamRings'),
  chatNeo: $('#chatNeo'),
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
  micBtn: $('#micBtn'),
  headProvider: $('#headProvider'),
  headStatus: $('#headStatus'),
  panel: $('#panel'),
  tabs: $$('#tabs .tab'),
  panes: $$('.pane'),
  capturePreview: $('#capturePreview'),
  chatLog: $('#chatLog'),
  chatSub: $('#chatSub'),
  historyDrawer: $('#historyDrawer'),
  historyList: $('#historyList'),
  historyBtn: $('#historyBtn'),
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
  version: 'v1.2.0',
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
  behavior: { autoHoverExpand: true, autoCollapseSeconds: 4, pureOled: false },
  voice: { enabled: false, listening: false, status: 'Voice is off' },
  pc: { status: 'Ready' },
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

const neo = {
  nextBlink: 2400,
  blinkUntil: 0,
  petUntil: 0,
  rippleAt: -10000,
  pointerX: 210,
  pointerY: 70,
};

// Anti-spam: five clicks inside two seconds wakes the angry Neo.
const spam = { clicks: [], raging: false, warnedAt: 0, timer: 0 };
let collapseTimer = 0;

// ---------------------------------------------------------------------------
// Conversation state
// ---------------------------------------------------------------------------
const chat = {
  id: null,
  title: '',
  provider: '',
  messages: [],
  sessions: [],
  streamingIndex: -1,
  awaiting: false,
  started: false,
  requestedAt: 0,
  historyOpen: false,
};

const codeStore = new Map();
let codeSeq = 0;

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
  } else if (data.type === 'chats') {
    chat.sessions = Array.isArray(data.payload?.sessions) ? data.payload.sessions : [];
    renderHistory();
  } else if (data.type === 'chat-saved') {
    if (data.payload?.id && data.payload.id === chat.id && data.payload.title) {
      chat.title = data.payload.title;
    }
  } else if (data.type === 'pc-action') {
    showBubble(data.payload?.label || 'Working on it…');
    foley.pop(640, 0.09, 0.045);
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
  // Never ask the native host for a zero or NaN window. Even when every optional
  // module hides, the idle pill and Neo must stay on screen.
  const width = Math.min(900, Math.max(MIN_VISIBLE_W, Number(WINDOW_W) || 420));
  const height = Math.min(900, Math.max(MIN_VISIBLE_H, expanded ? OPEN_WINDOW_H : IDLE_WINDOW_H));

  post('resize', {
    width,
    height,
    expanded,
  });
}

function nowIso() {
  return new Date().toISOString();
}

function clockLabel(iso) {
  const date = iso ? new Date(iso) : new Date();
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function timeAgo(iso) {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) {
    return 'just now';
  }

  const seconds = Math.max(0, Math.round((Date.now() - date.getTime()) / 1000));

  if (seconds < 45) return 'just now';
  if (seconds < 3600) return Math.round(seconds / 60) + 'm ago';
  if (seconds < 86400) return Math.round(seconds / 3600) + 'h ago';
  if (seconds < 604800) return Math.round(seconds / 86400) + 'd ago';
  return date.toLocaleDateString();
}

// ---------------------------------------------------------------------------
// Markdown (no dependency: fenced code, lists, headings, inline formatting)
// ---------------------------------------------------------------------------
function inlineMarkdown(text) {
  let out = esc(text);
  out = out.replace(/`([^`]+)`/g, (_, code) => '<code>' + code + '</code>');
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
  out = out.replace(/(^|[^_])_([^_\n]+)_/g, '$1<em>$2</em>');
  out = out.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g,
    '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  return out;
}

function codeBlockHtml(block) {
  return '<div class="code-block">' +
    '<div class="code-head"><span>' + esc(block.lang) + '</span>' +
    '<button type="button" class="code-copy" data-copy-code="' + block.token + '">Copy</button></div>' +
    '<pre><code>' + esc(block.code) + '</code></pre></div>';
}

function markdownToHtml(source) {
  const text = String(source ?? '');
  if (!text) {
    return '';
  }

  const blocks = [];

  const store = (lang, code) => {
    const token = 'CODEBLOCK' + (++codeSeq) + 'Z';
    const body = code.replace(/\n$/, '');
    codeStore.set(token, body);
    if (codeStore.size > 400) {
      const oldest = codeStore.keys().next().value;
      if (oldest) {
        codeStore.delete(oldest);
      }
    }
    blocks.push({ token, lang: (lang || 'code').toLowerCase(), code: body });
    return '\n' + token + '\n';
  };

  let working = text.replace(/```([a-zA-Z0-9+#._-]*)[ \t]*\n?([\s\S]*?)```/g,
    (_, lang, code) => store(lang, code));

  // While a reply is still streaming the closing fence may not exist yet.
  working = working.replace(/```([a-zA-Z0-9+#._-]*)[ \t]*\n?([\s\S]*)$/,
    (_, lang, code) => store(lang, code));

  const lines = working.split('\n');
  let html = '';
  let list = null;
  let paragraph = [];

  const flushParagraph = () => {
    if (paragraph.length) {
      html += '<p>' + inlineMarkdown(paragraph.join(' ')) + '</p>';
      paragraph = [];
    }
  };

  const closeList = () => {
    if (list) {
      html += '</' + list + '>';
      list = null;
    }
  };

  for (const raw of lines) {
    const trimmed = raw.trim();

    if (!trimmed) {
      flushParagraph();
      closeList();
      continue;
    }

    const block = blocks.find((item) => item.token === trimmed);
    if (block) {
      flushParagraph();
      closeList();
      html += codeBlockHtml(block);
      continue;
    }

    const heading = trimmed.match(/^#{1,4}\s+(.*)$/);
    if (heading) {
      flushParagraph();
      closeList();
      html += '<p><strong>' + inlineMarkdown(heading[1]) + '</strong></p>';
      continue;
    }

    const bullet = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bullet) {
      flushParagraph();
      if (list !== 'ul') {
        closeList();
        html += '<ul>';
        list = 'ul';
      }
      html += '<li>' + inlineMarkdown(bullet[1]) + '</li>';
      continue;
    }

    const ordered = trimmed.match(/^\d+[.)]\s+(.*)$/);
    if (ordered) {
      flushParagraph();
      if (list !== 'ol') {
        closeList();
        html += '<ol>';
        list = 'ol';
      }
      html += '<li>' + inlineMarkdown(ordered[1]) + '</li>';
      continue;
    }

    if (list) {
      closeList();
    }

    paragraph.push(trimmed);
  }

  flushParagraph();
  closeList();

  return html || '<p></p>';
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
    behavior: { ...S.behavior, ...(next.behavior || {}) },
    voice: { ...S.voice, ...(next.voice || {}) },
    pc: { ...S.pc, ...(next.pc || {}) },
    profiles: Array.isArray(next.profiles) ? next.profiles : S.profiles,
    files: Array.isArray(next.files) ? next.files : S.files,
    clips: Array.isArray(next.clips) ? next.clips : S.clips,
  };

  window.__GOO_SOUND__ = S.appearance.foley === true;

  applyAppearance(S.appearance);
  syncBehavior();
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

function syncBehavior() {
  document.body.classList.toggle('voice-listening', S.voice.listening === true);
  document.body.classList.toggle('pure-oled', S.appearance.glass === 'pureoled');

  if (S.voice.listening) {
    el.micBtn?.classList.add('active');
  } else {
    el.micBtn?.classList.remove('active');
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
  let title = 'Neo';
  let sub = S.provider.configured ? S.provider.name + ' · ready' : 'add an API key';

  if (S.dragging) {
    title = 'Drop to shelve';
    sub = S.dragging ? 'release anywhere on the bar' : sub;
  } else if (S.ai.streaming) {
    title = 'Thinking…';
    sub = 'with ' + S.provider.name;
  } else if (S.media.playing) {
    title = S.media.title || 'Playing';
    sub = S.media.artist || 'now playing';
  } else if (S.ai.response) {
    title = 'Answer ready';
    sub = 'open the AI lens';
  } else if (S.ai.captured) {
    title = 'Selection held';
    sub = 'pick a quick action';
  }

  el.idleTitle.textContent = title;
  el.idleSub.textContent = sub;

  // Empty shelf/clipboard keep their lenses hidden instead of padding the idle bar.
  document.body.classList.toggle('shelf-empty', !Array.isArray(S.files) || S.files.length === 0);
  document.body.classList.toggle('clips-empty', !Array.isArray(S.clips) || S.clips.length === 0);
}

// ---------------------------------------------------------------------------
// Chat workspace
// ---------------------------------------------------------------------------
function autoTitle() {
  const first = chat.messages.find((message) => message.role === 'user' && message.content.trim());
  const base = first ? first.content.replace(/\s+/g, ' ').trim() : '';
  if (!base) {
    return 'New chat';
  }
  return base.length > 48 ? base.slice(0, 48).trimEnd() + '…' : base;
}

function currentTurns(includeStreaming = false) {
  return chat.messages
    .filter((message) => message.content && (includeStreaming || !message.streaming))
    .map((message) => ({
      role: message.role === 'assistant' ? 'assistant' : 'user',
      content: message.content,
      at: message.at,
    }));
}

function saveChat() {
  if (!chat.messages.some((message) => message.content && !message.streaming)) {
    return;
  }

  if (!chat.title) {
    chat.title = autoTitle();
  }

  if (!chat.id) {
    // The web layer owns the id so a save that races a new chat cannot claim it.
    chat.id = 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  chat.provider = S.provider.name || '';

  post('chat-save', {
    id: chat.id,
    title: chat.title,
    provider: chat.provider,
    messages: currentTurns(),
  });
}

function scrollChat(force = false) {
  if (!el.chatLog) {
    return;
  }

  const distance = el.chatLog.scrollHeight - el.chatLog.scrollTop - el.chatLog.clientHeight;

  if (force || distance < 40) {
    el.chatLog.scrollTop = el.chatLog.scrollHeight;
  }
}

function messageMarkup(message, index) {
  if (message.role === 'user') {
    return '<div class="msg user" data-index="' + index + '">' +
      '<div class="bubble">' + esc(message.content) + '</div></div>';
  }

  const streaming = message.streaming === true;
  const body = streaming && !message.content
    ? '<div class="typing"><i></i><i></i><i></i></div>'
    : markdownToHtml(message.content || '');

  return '<div class="msg assistant" data-index="' + index + '"' + (streaming ? ' data-streaming="1"' : '') + '>' +
    '<div class="bubble">' + body + '</div>' +
    '<div class="msg-meta"><span>' + esc(clockLabel(message.at)) + '</span>' +
    '<div class="msg-actions">' +
    '<button type="button" class="mini" data-action="copy-message" data-index="' + index + '">Copy</button>' +
    '</div></div></div>';
}

function renderChat() {
  if (!el.chatLog) {
    return;
  }

  if (!chat.messages.length) {
    el.chatLog.innerHTML = '<div class="chat-empty"><b>Hi, I\'m Neo.</b>' +
      'Ask anything, paste code, or capture a selection with Alt + Space.</div>';
    return;
  }

  el.chatLog.innerHTML = chat.messages.map((message, index) => messageMarkup(message, index)).join('');
  scrollChat();
}

function updateStreamingMessage(index, text) {
  const bubble = el.chatLog?.querySelector('.msg[data-index="' + index + '"] .bubble');
  if (!bubble) {
    return;
  }

  const distance = el.chatLog.scrollHeight - el.chatLog.scrollTop - el.chatLog.clientHeight;
  bubble.innerHTML = text ? markdownToHtml(text) : '<div class="typing"><i></i><i></i><i></i></div>';

  if (distance < 48) {
    el.chatLog.scrollTop = el.chatLog.scrollHeight;
  }
}

function newChat(options = {}) {
  if (S.ai.streaming) {
    post('stop');
  }

  chat.id = null;
  chat.title = '';
  chat.provider = '';
  chat.messages = [];
  chat.streamingIndex = -1;
  chat.awaiting = false;
  chat.started = false;

  closeHistory();
  renderChat();

  if (!options.silent && el.promptInput) {
    el.promptInput.focus();
  }
}

function appendUserMessage(text) {
  chat.messages.push({
    role: 'user',
    content: String(text ?? '').trim(),
    at: nowIso(),
  });
}

function startReply(action, payload) {
  chat.awaiting = true;
  chat.started = false;
  chat.requestedAt = performance.now();
  chat.streamingIndex = chat.messages.length;

  chat.messages.push({
    role: 'assistant',
    content: '',
    at: nowIso(),
    streaming: true,
  });

  renderChat();
  scrollChat(true);

  if (action === 'ask') {
    post('ask', payload);
  } else if (action) {
    post(action, payload);
  }
}

function finalizeReply(fallback = '') {
  if (!chat.awaiting) {
    return;
  }

  const hadStream = chat.started;
  chat.awaiting = false;
  chat.started = false;

  const index = chat.streamingIndex;
  chat.streamingIndex = -1;

  const message = index >= 0 ? chat.messages[index] : null;

  if (message) {
    message.streaming = false;

    const text = hadStream ? String(S.ai.response || '').trim() : '';
    message.content = text || fallback || 'Neo did not answer. Check the provider in Gear.';
  }

  renderChat();
  scrollChat(true);
  saveChat();
}

function syncAi(previous) {
  const captured = String(S.ai.captured || '').trim();

  if (el.capturePreview) {
    if (captured) {
      el.capturePreview.textContent = captured.replace(/\s+/g, ' ').slice(0, 80);
      el.capturePreview.classList.remove('hidden');
      el.capturePreview.classList.add('has');
    } else {
      el.capturePreview.classList.add('hidden');
      el.capturePreview.classList.remove('has');
    }
  }

  const streaming = S.ai.streaming === true;

  if (streaming && chat.awaiting) {
    chat.started = true;
  }

  if (streaming && chat.streamingIndex >= 0) {
    const message = chat.messages[chat.streamingIndex];

    if (message && message.content !== S.ai.response) {
      message.content = S.ai.response || '';
      updateStreamingMessage(chat.streamingIndex, message.content);
    }
  }

  if (chat.awaiting && chat.started && previous.ai.streaming === true && !streaming) {
    finalizeReply();
  }

  if (el.chatSub) {
    el.chatSub.textContent = streaming
      ? (S.status || 'thinking…')
      : (S.provider.configured ? S.provider.name + ' · ready' : 'add an API key');
  }

  el.stopBtn.style.opacity = streaming ? '1' : '0.45';

  if (streaming && !previous.ai.streaming) {
    foley.pop(620, 0.1, 0.04);
  }

  if (!streaming && previous.ai.streaming) {
    foley.chime(587.33);
  }
}

// ---------------------------------------------------------------------------
// History drawer
// ---------------------------------------------------------------------------
function renderHistory() {
  if (!el.historyList) {
    return;
  }

  if (!chat.sessions.length) {
    el.historyList.innerHTML = '<div class="empty">No saved chats yet.<br>Replies are stored automatically.</div>';
    return;
  }

  el.historyList.innerHTML = chat.sessions.map((session, index) => {
    const count = Array.isArray(session.messages) ? session.messages.length : 0;
    return '<div class="history-item' + (session.id === chat.id ? ' active' : '') + '" data-chat="' + index + '" role="button" tabindex="0">' +
      '<div class="history-item-body">' +
      '<span class="history-title">' + esc(session.title || 'Untitled chat') + '</span>' +
      '<span class="history-meta">' + esc(session.provider || 'AI') + ' · ' + esc(timeAgo(session.updatedAt)) + ' · ' + count + ' msg</span>' +
      '</div>' +
      '<button type="button" class="mini danger hold-btn" data-hold="chat" data-index="' + index + '"><span>Hold ✕</span></button>' +
      '</div>';
  }).join('');
}

function toggleHistory() {
  chat.historyOpen = !chat.historyOpen;
  el.historyDrawer.classList.toggle('open', chat.historyOpen);
  el.historyDrawer.setAttribute('aria-hidden', chat.historyOpen ? 'false' : 'true');
  el.historyBtn.classList.toggle('active', chat.historyOpen);

  if (chat.historyOpen) {
    renderHistory();
    post('chats');
    foley.click(1500, 0.025);
  }
}

function closeHistory() {
  if (!chat.historyOpen) {
    return;
  }

  chat.historyOpen = false;
  el.historyDrawer.classList.remove('open');
  el.historyDrawer.setAttribute('aria-hidden', 'true');
  el.historyBtn.classList.remove('active');
}

function openSession(index) {
  const session = chat.sessions[index];
  if (!session) {
    return;
  }

  if (S.ai.streaming) {
    post('stop');
  }

  chat.id = session.id;
  chat.title = session.title || autoTitle();
  chat.provider = session.provider || '';
  chat.messages = (session.messages || []).map((message) => ({
    role: message.role === 'assistant' ? 'assistant' : 'user',
    content: message.content || '',
    at: message.at || nowIso(),
    streaming: false,
  }));
  chat.streamingIndex = -1;
  chat.awaiting = false;
  chat.started = false;

  closeHistory();
  renderChat();
  scrollChat(true);
  foley.pop(520, 0.08, 0.04);
}

function deleteSession(index) {
  const session = chat.sessions[index];
  if (!session) {
    return;
  }

  post('chat-delete', { id: session.id });

  if (chat.id === session.id) {
    newChat({ silent: true });
  } else {
    chat.sessions = chat.sessions.filter((item) => item.id !== session.id);
    renderHistory();
  }

  triggerCopy(null, {}, 'Deleted');
  showBubble('Chat removed');
}

function quickAction(kind) {
  const label = QUICK_LABELS[kind] || 'Ask Neo';

  if (S.ai.streaming) {
    post('stop');
  }

  if (chat.awaiting) {
    finalizeReply();
  }

  appendUserMessage(label);
  startReply('quick', { action: kind });
  selectTab('ai', true);
}

// ---------------------------------------------------------------------------
// Files, clips and settings rendering
// ---------------------------------------------------------------------------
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
    ? (S.media.artist || S.media.source || 'Windows media session')
    : 'Start something in Mochy Desktop Music, Spotify, Chrome or Groove';

  // Zero-clutter: the equalizer and media module vanish with no active session.
  document.body.classList.toggle('no-media', !S.media.available);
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
  const pure = appearance.glass === 'pureoled';
  const clean = appearance.glass === 'cleanliquid';
  const liquidPreset = appearance.liquidPreset || 'hydro';

  document.documentElement.style.setProperty('--accent', accent);
  document.documentElement.style.setProperty('--accent-soft', hexToRgba(accent, 0.26));

  el.body.classList.toggle('light', light);
  el.body.classList.toggle('pure-oled', pure);
  el.body.classList.toggle('clean-liquid', clean);
  el.body.dataset.liquid = liquidPreset;

  el.bodyPath.setAttribute('fill', pure ? '#000000' : clean ? '#0B1520' : light ? 'url(#nb-body-light)' : 'url(#nb-body-dark)');
  if (pure) {
    el.bodyPath.setAttribute('stroke', '#18181B');
    el.bodyPath.setAttribute('stroke-width', '1');
  } else {
    el.bodyPath.removeAttribute('stroke');
    el.bodyPath.removeAttribute('stroke-width');
  }
  el.bodyPath.setAttribute('opacity', pure ? '1' : clean ? '0.96' : String(0.62 + (appearance.opacity ?? 0.92) * 0.38));
  el.crown.setAttribute('fill', light ? 'url(#nb-crown-light)' : 'url(#nb-crown-dark)');
  el.bevel.setAttribute('stroke', light ? 'url(#nb-specular-light)' : 'url(#nb-specular-dark)');

  const stopA = $('#accentStopA');
  const stopB = $('#accentStopB');
  if (stopA) stopA.setAttribute('stop-color', accent);
  if (stopB) stopB.setAttribute('stop-color', accent);

  for (const bar of $$('#eq rect')) {
    bar.setAttribute('fill', accent);
  }

  const { size, cy } = idleGeometry();
  const pillX = 210 - size.w / 2;

  el.app.style.setProperty('--pill-x', pillX + 'px');
  el.app.style.setProperty('--pill-y', (cy - size.h / 2) + 'px');
  el.app.style.setProperty('--pill-w', size.w + 'px');
  el.app.style.setProperty('--pill-h', size.h + 'px');

  motion.w.target = expanded ? PANEL.w : size.w;
  motion.h.target = expanded ? PANEL.h : size.h;
  motion.y.target = expanded ? PANEL.cy : cy;
  motion.morph.target = expanded ? 1 : 0;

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

  el.glassBtn.textContent = light ? 'Light glass' : pure ? 'Pure OLED' : clean ? 'Clean liquid' : 'OLED black glass';
  el.foleyBtn.textContent = appearance.foley ? 'Foley on' : 'Foley off';
  el.foleyBtn.classList.toggle('on', appearance.foley);
  el.clipBtn.textContent = S.clipboardEnabled ? 'Clipboard on' : 'Clipboard off';
  el.clipBtn.classList.toggle('on', S.clipboardEnabled);
  el.mascotBtn.textContent = appearance.mascot ? 'Neo on' : 'Neo off';
  el.mascotBtn.classList.toggle('on', appearance.mascot);

  const opacity = Math.round((appearance.opacity ?? 0.92) * 100);
  el.opacityRange.value = String(opacity);
  el.opacityVal.textContent = opacity + '%';

  el.mascot.style.opacity = appearance.mascot ? '1' : '0';
  el.mascot.style.pointerEvents = appearance.mascot ? 'auto' : 'none';

  const idleKey = `${size.w}x${size.h}x${appearance.shape}`;
  if (!expanded && idleKey !== lastIdleKey) {
    lastIdleKey = idleKey;
    sendResize();
  }

  if (window.AuraBarCleanGlass) {
    window.AuraBarCleanGlass.apply({
      glass: appearance.glass,
      preset: liquidPreset,
    });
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
  if (tab === 'settings') {
    post('open-settings');
    return;
  }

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
  closeHistory();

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
  if (tab === 'settings') {
    post('open-settings');
    return;
  }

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

  if (tab !== 'ai') {
    closeHistory();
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
  } else if (kind === 'chat' && chat.sessions[index]) {
    deleteSession(index);
    return;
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
  const bounceY = clamp(bounce.step(dt), -8, 8);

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
      // Breathing orb that swells with the media session instead of sprouting a bubble.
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

  // Neo --------------------------------------------------------------------
  const mascotX = 210 - size.w / 2 + 30;
  const breathe = Math.sin(elapsed * 1.65) * 1.15 + Math.sin(elapsed * 0.72) * 0.45;
  const mascotY = idleCy + bounceY + (expanded ? 0 : breathe);
  const mascotVisible = S.appearance.mascot && morph < 0.35;

  const petScale = clamp(1 + bounceY * 0.012, 0.94, 1.08);

  el.mascot.setAttribute('transform',
    `translate(${mascotX.toFixed(2)},${mascotY.toFixed(2)}) scale(${petScale.toFixed(3)})`);
  el.mascot.style.opacity = mascotVisible ? '1' : '0';
  el.mascot.style.pointerEvents = mascotVisible ? 'auto' : 'none';

  animateNeo(now, mascotX, mascotY);

  if (chat.awaiting && !chat.started && now - chat.requestedAt > 2600) {
    const reason = S.status && S.status !== 'Ready' ? S.status : 'No answer came back from the provider.';
    finalizeReply(reason);
  }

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

  // Liquid copy: the chip now stretches DOWN from the bottom ridge ---------
  if (copyFx.active) {
    copyFx.t += dt;
    const cycle = copyFx.t;

    if (cycle > 1.45) {
      copyFx.active = false;
      el.copyChip.setAttribute('opacity', '0');
      el.chipText.textContent = 'Copied';
    } else {
      copyFx.rise = ease.outCubic(clamp(cycle / 0.5));
      const start = y + h / 2 - 4;
      copyFx.y = Math.min(250, start + copyFx.rise * 52);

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
  el.accentWash.setAttribute('opacity', expanded ? '0.38' : '0.5');

  requestAnimationFrame(frame);
}

// ---------------------------------------------------------------------------
// Neo animation (SVG companion + chat header orb)
// ---------------------------------------------------------------------------
function animateNeo(now, mascotX, mascotY) {
  const thinking = S.ai.streaming === true;
  const dragging = S.dragging === true;
  const petting = now < neo.petUntil;
  const blinking = now < neo.blinkUntil;

  if (now > neo.nextBlink) {
    neo.blinkUntil = now + 130;
    neo.nextBlink = now + 2500 + Math.random() * 3800;
  }

  const dx = clamp((neo.pointerX - mascotX) / 80, -1, 1);
  const dy = clamp((neo.pointerY - mascotY) / 80, -1, 1);

  let lookX = dx * 1.5;
  let lookY = dy * 1.15;
  let widen = 1;
  let tilt = dx * 4;

  if (dragging) {
    lookX = dx * 2.7;
    lookY = dy * 2.0;
    widen = 1.14;
    tilt = dx * 9;
  }

  if (thinking) {
    widen = 1.02 + Math.sin(now * 0.012) * 0.06;
    lookY += Math.sin(now * 0.005) * 0.8;
    tilt += Math.sin(now * 0.0022) * 5;
  }

  let blinkScale = blinking ? 0.1 : 1;

  if (petting) {
    blinkScale = 1;
  }

  const raging = spam.raging;

  el.neoEyes.setAttribute('opacity', raging || petting ? '0' : '1');
  el.neoEyesSquint.setAttribute('opacity', raging ? '0' : petting ? '1' : '0');
  el.angryEyes?.setAttribute('opacity', raging ? '1' : '0');
  el.neoEyes.setAttribute('transform',
    `translate(${lookX.toFixed(2)},${lookY.toFixed(2)}) rotate(${tilt.toFixed(2)}) ` +
    `scale(1,${(blinkScale * widen).toFixed(3)})`);

  // Ripple glow when Neo is petted.
  const rippleP = clamp((now - neo.rippleAt) / 700);
  if (rippleP > 0 && rippleP < 1) {
    el.neoRipple.setAttribute('opacity', (0.55 * (1 - rippleP)).toFixed(3));
    el.neoRipple.setAttribute('r', (14.4 + rippleP * 20).toFixed(2));
  } else {
    el.neoRipple.setAttribute('opacity', '0');
  }

  if (thinking) {
    el.neoAura.setAttribute('opacity', (0.4 + 0.22 * Math.sin(now * 0.0055)).toFixed(3));
    el.rings.setAttribute('opacity', '0.85');
    el.rings.setAttribute('transform', `rotate(${((now * 0.05) % 360).toFixed(1)})`);
  } else if (petting) {
    el.neoAura.setAttribute('opacity', (0.35 * (1 - rippleP)).toFixed(3));
    el.rings.setAttribute('opacity', '0');
  } else {
    el.neoAura.setAttribute('opacity', dragging ? '0.3' : '0');
    el.rings.setAttribute('opacity', '0');
  }

  el.neoBody.style.filter = raging
    ? 'drop-shadow(0 0 10px rgba(239, 68, 68, 0.85))'
    : thinking
      ? 'drop-shadow(0 0 6px rgba(96, 165, 250, 0.55))'
      : '';

  updateChatNeo(thinking, petting, blinking, dragging);
}

function updateChatNeo(thinking, petting, blinking, dragging) {
  const orb = el.chatNeo;
  if (!orb) {
    return;
  }

  orb.classList.toggle('thinking', thinking);
  orb.classList.toggle('blink', blinking && !thinking);
  orb.classList.toggle('bounce', petting);
  orb.classList.toggle('tilted', dragging);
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
  neo.pointerX = event.clientX;
  neo.pointerY = event.clientY;
});

el.app.addEventListener('pointerenter', () => {
  clearTimeout(collapseTimer);

  if (!expanded) {
    bloomWanted = true;
    foley.click(2100, 0.018);

    // Hover-to-open: no click required for the idle notch.
    if (S.behavior.autoHoverExpand !== false) {
      window.setTimeout(() => {
        if (!expanded) {
          openPanel('ai');
        }
      }, 150);
    }
  }
});

el.app.addEventListener('pointerleave', () => {
  if (!expanded) {
    bloomWanted = false;
    return;
  }

  scheduleAutoCollapse();
});

function scheduleAutoCollapse() {
  clearTimeout(collapseTimer);

  if (!expanded) {
    return;
  }

  const seconds = clamp(Number(S.behavior.autoCollapseSeconds) || 4, 2, 15);

  collapseTimer = window.setTimeout(() => {
    // AI streaming (or a detached conversation) keeps the notch open.
    if (expanded && S.ai.streaming !== true && !chat.awaiting && !chat.historyOpen) {
      closePanel();
    }
  }, seconds * 1000);
}

function enterRage() {
  spam.raging = true;
  spam.warnedAt = performance.now();
  document.body.classList.add('neo-rage');
  el.neoBody.setAttribute('fill', 'url(#nb-neo-rage)');
  neo.petUntil = 0;
  neo.rippleAt = performance.now();
  bounce.bump(-70);
  showBubble("Stop spamming me! Do it again and I'm closing the app!");
  foley.pop(260, 0.14, 0.06);

  clearTimeout(spam.timer);
  spam.timer = window.setTimeout(leaveRage, 7000);
}

function leaveRage() {
  if (!spam.raging) {
    return;
  }

  spam.raging = false;
  spam.clicks = [];
  document.body.classList.remove('neo-rage');
  el.neoBody.setAttribute('fill', 'url(#nb-neo-body)');
  hideBubble();
}

function petNeo() {
  const now = performance.now();

  spam.clicks = spam.clicks.filter((at) => now - at < 2000);
  spam.clicks.push(now);

  // The warning is the last chance: the next click closes AuraBar.
  if (spam.raging) {
    post('exit');
    return;
  }

  if (spam.clicks.length >= 5) {
    enterRage();
    return;
  }

  const lines = {
    calm: 'Hello. Drop files or press Alt + Space.',
    playful: 'Coucou! Ask me anything, or shall I hold some files?',
    chatty: 'Hi! I read code, remember clips and keep every chat.',
  };

  if (!expanded) {
    bloomWanted = true;
  }

  neo.petUntil = now + 800;
  neo.rippleAt = now;
  bounce.bump(-95);
  showBubble(lines[S.appearance.personality] || lines.playful);
  foley.pop(560, 0.09, 0.05);
}

el.mascot.addEventListener('click', petNeo);

el.chatNeo?.addEventListener('click', petNeo);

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

  // Text PC control: "!open Chrome" or a plain imperative like "open Chrome".
  const command = /^(?:\/cmd|!|cmd:)\s*(.+)$/i.exec(prompt);
  const imperative = !command && /^(open|launch|start|run|search files|find file|find|volume|mute|lock|sleep|play|pause|next track|previous track|çal|çalıştır|başlat|kilitle|uyku)/i.test(prompt);

  if (command || imperative) {
    appendUserMessage(prompt);
    post('pc-command', { text: command ? command[1] : prompt });
    el.promptInput.value = '';
    foley.pop(640, 0.09, 0.045);
    return;
  }

  if (chat.awaiting) {
    finalizeReply();
  }

  const captured = String(S.ai.captured || '').trim();
  const history = currentTurns();

  appendUserMessage(prompt);
  el.promptInput.value = '';

  startReply('ask', { prompt, text: captured, history });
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

// History drawer -----------------------------------------------------------
el.historyList?.addEventListener('click', (event) => {
  if (event.target.closest('[data-hold]')) {
    return;
  }

  const row = event.target.closest('[data-chat]');
  if (row) {
    openSession(Number(row.dataset.chat));
  }
});

el.historyList?.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') {
    return;
  }

  const row = event.target.closest('[data-chat]');
  if (row) {
    event.preventDefault();
    openSession(Number(row.dataset.chat));
  }
});

// Copy buttons inside AI replies -------------------------------------------
el.chatLog?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-copy-code]');
  if (!button) {
    return;
  }

  const code = codeStore.get(button.dataset.copyCode);
  if (typeof code === 'string') {
    triggerCopy('copy', { text: code }, 'Copied');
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

    case 'copy-message':
      if (chat.messages[index]?.content) {
        triggerCopy('copy', { text: chat.messages[index].content });
      }
      break;

    case 'copy-response':
      if (chat.messages.length) {
        const last = [...chat.messages].reverse().find((message) =>
          message.role === 'assistant' && message.content);
        if (last) {
          triggerCopy('copy', { text: last.content });
        }
      }
      break;

    case 'quick':
      quickAction(target.dataset.quick || 'summarize');
      break;

    case 'chat-new':
      newChat();
      foley.click(1500, 0.03);
      break;

    case 'chat-history':
      toggleHistory();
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
        appendUserMessage('Ask about ' + S.files[index].name);
        startReply(null);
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
        appendUserMessage('Ask about this clip');
        startReply(null);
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

    case 'glass': {
      const cycle = ['dark', 'light', 'prism', 'hydro', 'velvet'];
      const current = S.appearance.glass === 'cleanliquid' ? S.appearance.liquidPreset || 'hydro' : S.appearance.glass;
      const next = cycle[(cycle.indexOf(current) + 1) % cycle.length];
      const clean = next === 'hydro' || next === 'prism' || next === 'velvet';
      patchAppearance({
        glass: clean ? 'cleanliquid' : next,
        liquidPreset: clean ? next : S.appearance.liquidPreset,
      });
      break;
    }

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

    case 'voice-toggle':
      post('voice-toggle');
      showBubble(S.voice.listening ? 'Voice control stopping…' : 'Listening for a command…');
      break;

    case 'open-settings':
      post('open-settings');
      break;

    case 'chat-detach':
      post('chat-detach');
      closePanel();
      showBubble('Chat popped out');
      break;
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (chat.historyOpen) {
      closeHistory();
      event.preventDefault();
      return;
    }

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
      document.activeElement === el.chatLog) {
    const last = [...chat.messages].reverse().find((message) =>
      message.role === 'assistant' && message.content);
    if (last) {
      triggerCopy('copy', { text: last.content });
    }
  }
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
applyAppearance(S.appearance);
syncBehavior();
syncProvider();
syncIdle();
syncSettingsUi();
renderChat();
selectTab('ai', false);
ensureEqBars();
sendResize();
requestAnimationFrame(frame);
post('ready');
post('chats');
