/* AuraBar Linux foundation UI.
   The Tauri bridge is optional so this page can also run in a plain browser
   for layout work. Browser values are clearly marked. */

const nativeInvoke = window.__TAURI__?.core?.invoke;

const mockPlatform = {
  os: "linux",
  session: "browser preview",
  window_backend: "browser mock",
  shortcut: "Ctrl+Alt+Space",
  layer_shell: false,
};

async function invoke(command, args = {}) {
  if (nativeInvoke) {
    return nativeInvoke(command, args);
  }

  switch (command) {
    case "platform_info":
      return mockPlatform;
    case "media_now":
    case "clipboard_read":
      return null;
    case "set_expanded":
      return null;
    case "ai_chat":
      throw new Error("The BYOK client runs only inside the Tauri app.");
    default:
      throw new Error(`Unknown command: ${command}`);
  }
}

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const card = $("#card");
const expandButton = $("#expandButton");
const closeButton = $("#closeButton");
const mediaButton = $("#mediaButton");
const status = $("#status");
const chatLog = $("#chatLog");
const chatForm = $("#chatForm");
const prompt = $("#prompt");
const endpoint = $("#endpoint");
const model = $("#model");
const apiKey = $("#apiKey");
const clipButton = $("#clipButton");
const clipPreview = $("#clipPreview");
const clipList = $("#clipList");

let expanded = false;
let clips = [];

const fields = { endpoint, model, apiKey };

Object.keys(fields).forEach((key) => {
  const saved = sessionStorage.getItem(`aurabar.${key}`);

  if (saved) {
    fields[key].value = saved;
  }

  fields[key].addEventListener("input", () => {
    sessionStorage.setItem(`aurabar.${key}`, fields[key].value);
  });
});

function setExpanded(next) {
  expanded = next;
  card.hidden = !next;
  document.body.classList.toggle("expanded", next);
  expandButton.setAttribute("aria-expanded", String(next));
  invoke("set_expanded", { expanded: next }).catch(() => {});

  if (next) {
    setTimeout(() => prompt.focus(), 60);
  }
}

$("#neoButton").addEventListener("click", () => setExpanded(!expanded));
expandButton.addEventListener("click", () => setExpanded(!expanded));
closeButton.addEventListener("click", () => setExpanded(false));

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && expanded) {
    setExpanded(false);
  }
});

$$(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    const name = tab.dataset.tab;

    $$(".tab").forEach((item) => item.classList.toggle("is-active", item === tab));
    $$(".panel").forEach((panel) => {
      panel.classList.toggle("is-active", panel.dataset.panel === name);
    });
  });
});

function addBubble(text, kind) {
  const bubble = document.createElement("p");
  bubble.className = `chat-bubble ${kind}`;
  bubble.textContent = text;
  chatLog.appendChild(bubble);
  chatLog.scrollTop = chatLog.scrollHeight;
  return bubble;
}

chatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = prompt.value.trim();

  if (!text) {
    return;
  }

  prompt.value = "";
  addBubble(text, "from-user");
  const pending = addBubble("Thinking...", "from-neo");

  try {
    const reply = await invoke("ai_chat", {
      request: {
        prompt: text,
        endpoint: endpoint.value.trim() || null,
        model: model.value.trim() || null,
        api_key: apiKey.value || null,
      },
    });

    pending.textContent = reply || "No answer.";
  } catch (error) {
    pending.className = "chat-bubble from-error";
    pending.textContent = String(error?.message || error);
  }
});

async function refreshMedia() {
  try {
    const media = await invoke("media_now");

    if (!media) {
      status.innerHTML = '<i class="live-dot"></i> Nothing playing';
      $("#platformMedia").textContent = "playerctl / MPRIS2 stub";
      return;
    }

    const label = [media.artist, media.title].filter(Boolean).join(" - ");
    status.innerHTML = `<i class="live-dot"></i> ${media.playing ? "Playing" : "Paused"}: ${label}`;
    $("#platformMedia").textContent = `${media.player || "MPRIS"} - ${label}`;
  } catch (error) {
    status.innerHTML = '<i class="live-dot"></i> Media is unavailable';
  }
}

mediaButton.addEventListener("click", refreshMedia);

async function readClipboard() {
  try {
    const text = await invoke("clipboard_read");

    if (!text) {
      clipPreview.textContent = "The clipboard is empty or no clipboard tool is installed.";
      return;
    }

    clipPreview.textContent = text.slice(0, 800);

    if (!clips.includes(text)) {
      clips = [text, ...clips].slice(0, 8);
      clipList.replaceChildren(
        ...clips.map((item) => {
          const row = document.createElement("li");
          row.textContent = item.length > 96 ? `${item.slice(0, 96)}...` : item;
          return row;
        }),
      );
    }
  } catch (error) {
    clipPreview.textContent = String(error?.message || error);
  }
}

clipButton.addEventListener("click", readClipboard);

async function loadPlatform() {
  try {
    const info = await invoke("platform_info");
    $("#platformWindow").textContent = info.window_backend;
    $("#platformSession").textContent = info.session;
    $("#platformShortcut").textContent = info.shortcut;

    if (!info.layer_shell) {
      $("#platformWindow").textContent += " (layer-shell next)";
    }
  } catch (error) {
    $("#platformWindow").textContent = "Unavailable";
  }
}

loadPlatform();
refreshMedia();
