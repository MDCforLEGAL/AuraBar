/* ===========================================================================
   AuraBar landing page — vanilla ES6+, no dependencies
   =========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------- config */
  var REPO_NAME = 'AuraBar';
  // Fallback owner. On *.github.io the owner is read from the hostname instead.
  var REPO_OWNER = 'MDCforLEGAL';
  var API_ROOT = 'https://api.github.com';
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function detectRepo() {
    var host = window.location.hostname || '';
    var pages = /^([a-z0-9-]+)\.github\.io$/i.exec(host);
    var owner = pages ? pages[1] : REPO_OWNER;
    return {
      owner: owner,
      name: REPO_NAME,
      url: 'https://github.com/' + owner + '/' + REPO_NAME
    };
  }

  var repo = detectRepo();

  /* --------------------------------------------------------------- dom */
  function $(selector, scope) {
    return (scope || document).querySelector(selector);
  }

  function $$(selector, scope) {
    return Array.prototype.slice.call((scope || document).querySelectorAll(selector));
  }

  function clamp(value, min, max) {
    return value < min ? min : value > max ? max : value;
  }

  /* -------------------------------------------------------------- links */
  function wireRepoLinks() {
    $$('[data-repo-link]').forEach(function (link) {
      link.href = repo.url;
    });

    $$('[data-releases-link]').forEach(function (link) {
      link.href = repo.url + '/releases';
    });

    $$('[data-changelog-link]').forEach(function (link) {
      link.href = repo.url + '/blob/main/CHANGELOG.md';
    });

    var releasesRepo = $('#releasesRepo');
    if (releasesRepo) {
      releasesRepo.textContent = repo.owner + ' / ' + repo.name;
    }

    var repoButton = $('#repoButton');
    if (repoButton) {
      repoButton.href = repo.url;
    }
  }

  /* ---------------------------------------------------------------- neo */
  var neos = $$('[data-neo]');
  var pointer = { x: window.innerWidth / 2, y: window.innerHeight * 0.3 };
  var neoFrame = 0;

  function updateNeoEyes() {
    neoFrame = 0;

    neos.forEach(function (neo) {
      var rect = neo.getBoundingClientRect();
      if (!rect.width) {
        return;
      }

      var cx = rect.left + rect.width / 2;
      var cy = rect.top + rect.height / 2;
      var dx = clamp((pointer.x - cx) / (window.innerWidth * 0.45), -1, 1);
      var dy = clamp((pointer.y - cy) / (window.innerHeight * 0.45), -1, 1);
      var max = rect.width * 0.055;
      var eyes = $('.neo-eyes', neo);

      if (eyes && !reduceMotion) {
        eyes.style.transform =
          'translate(' + (dx * max).toFixed(2) + 'px,' + (dy * max).toFixed(2) + 'px)';
      }
    });
  }

  function scheduleNeoEyes() {
    if (!neoFrame) {
      neoFrame = window.requestAnimationFrame(updateNeoEyes);
    }
  }

  if (!reduceMotion) {
    window.addEventListener('pointermove', function (event) {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      scheduleNeoEyes();
    }, { passive: true });

    window.addEventListener('scroll', scheduleNeoEyes, { passive: true });
    window.addEventListener('resize', scheduleNeoEyes);
    scheduleNeoEyes();
  }

  function blinkLoop() {
    if (reduceMotion) {
      return;
    }

    var delay = 2400 + Math.random() * 3200;

    window.setTimeout(function () {
      neos.forEach(function (neo) {
        neo.classList.add('is-blinking');
      });

      window.setTimeout(function () {
        neos.forEach(function (neo) {
          neo.classList.remove('is-blinking');
        });
      }, 150);

      blinkLoop();
    }, delay);
  }

  blinkLoop();

  function bounceNeo(neo) {
    if (!neo) {
      return;
    }

    neo.classList.remove('is-bouncing');
    // Force the animation to restart when it is already running.
    void neo.offsetWidth;
    neo.classList.add('is-bouncing');

    window.setTimeout(function () {
      neo.classList.remove('is-bouncing');
    }, 820);
  }

  var speechTimer = 0;

  function neoSpeech(text) {
    var stage = $('.hero-stage');
    if (!stage) {
      return;
    }

    var bubble = $('.neo-speech', stage);
    if (!bubble) {
      bubble = document.createElement('span');
      bubble.className = 'neo-speech';
      bubble.setAttribute('aria-live', 'polite');
      stage.appendChild(bubble);
    }

    bubble.textContent = text;
    bubble.classList.add('show');

    window.clearTimeout(speechTimer);
    speechTimer = window.setTimeout(function () {
      bubble.classList.remove('show');
    }, 2400);
  }

  var NEO_LINES = [
    'Coucou!',
    'Try the live preview below.',
    'I keep every chat, locally.',
    'Alt + Space, from anywhere.',
    'Ten clips, zero disk writes.'
  ];

  neos.forEach(function (neo) {
    neo.addEventListener('click', function () {
      bounceNeo(neo);
      neo.classList.add('is-excited');

      window.setTimeout(function () {
        neo.classList.remove('is-excited');
      }, 900);

      if (neo.id === 'heroNeo') {
        neoSpeech(NEO_LINES[Math.floor(Math.random() * NEO_LINES.length)]);
      }

      if (neo.id === 'pillNeo') {
        showToast('Neo says: hover the lenses below.');
      }
    });
  });

  // Neo notices the download and preview buttons.
  $$('[data-neo-hover]').forEach(function (target) {
    target.addEventListener('pointerenter', function () {
      neos.forEach(function (neo) {
        neo.classList.add('is-excited');
      });
    });

    target.addEventListener('pointerleave', function () {
      neos.forEach(function (neo) {
        neo.classList.remove('is-excited');
      });
    });

    target.addEventListener('focus', function () {
      neos.forEach(function (neo) {
        neo.classList.add('is-excited');
      });
    });

    target.addEventListener('blur', function () {
      neos.forEach(function (neo) {
        neo.classList.remove('is-excited');
      });
    });
  });

  /* --------------------------------------------------------- live preview */
  var zone = $('.notch-zone');
  var pill = $('#pill');
  var satButtons = $$('.sat', zone || document);
  var copyChip = $('#copyChip');
  var chatPanel = $('#chatPanel');
  var shelfPanel = $('#shelfPanel');
  var chatLog = $('#demoChatLog');
  var chatForm = $('#demoChatForm');
  var chatInput = $('#demoChatInput');
  var dropTarget = $('#dropTarget');
  var shelfList = $('#shelfList');
  var toastEl = $('#demoToast');
  var pillSub = $('#pillSub');
  var toastTimer = 0;

  function showToast(text) {
    if (!toastEl) {
      return;
    }

    toastEl.textContent = text;
    toastEl.classList.add('show');

    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastEl.classList.remove('show');
    }, 2800);
  }

  function bloom() {
    if (zone) {
      zone.classList.add('is-bloomed');
    }
  }

  function unbloom() {
    if (!zone) {
      return;
    }

    if (chatPanel && !chatPanel.hidden) {
      return;
    }

    if (shelfPanel && !shelfPanel.hidden) {
      return;
    }

    zone.classList.remove('is-bloomed');
  }

  if (pill && zone) {
    pill.addEventListener('pointerenter', bloom);
    pill.addEventListener('focusin', bloom);
    zone.addEventListener('focusin', bloom);
    zone.addEventListener('pointerleave', unbloom);
    zone.addEventListener('focusout', function (event) {
      if (!zone.contains(event.relatedTarget)) {
        unbloom();
      }
    });
  }

  function runCopy(label) {
    if (!copyChip) {
      return;
    }

    var span = copyChip.querySelector('span') || copyChip;
    span.textContent = label || 'Copied';

    copyChip.classList.remove('run');
    void copyChip.offsetWidth;
    copyChip.classList.add('run');

    window.setTimeout(function () {
      copyChip.classList.remove('run');
    }, 1520);
  }

  var demoCopy = $('#demoCopy');
  if (demoCopy) {
    demoCopy.addEventListener('click', function () {
      runCopy('Copied');
      bounceNeo($('#pillNeo'));
      if (pillSub) {
        pillSub.textContent = 'clipboard ready';
        window.setTimeout(function () {
          pillSub.textContent = 'ready · Claude';
        }, 2200);
      }
    });
  }

  function closePanels() {
    if (chatPanel) {
      chatPanel.hidden = true;
    }

    if (shelfPanel) {
      shelfPanel.hidden = true;
    }

    if (zone) {
      zone.classList.remove('is-bloomed');
    }
  }

  function openPanel(kind) {
    if (!zone) {
      return;
    }

    bloom();

    if (kind === 'ai' && chatPanel) {
      if (shelfPanel) {
        shelfPanel.hidden = true;
      }
      chatPanel.hidden = false;
      window.setTimeout(function () {
        if (chatInput) {
          chatInput.focus();
        }
      }, 60);
      return;
    }

    if (kind === 'files' && shelfPanel) {
      if (chatPanel) {
        chatPanel.hidden = true;
      }
      shelfPanel.hidden = false;
      return;
    }

    if (kind === 'clips') {
      showToast('Clipboard · the last 10 snippets, kept in RAM only.');
      return;
    }

    if (kind === 'gear') {
      showToast('Gear · OLED black glass, 5 accents, 60 fps SDF.');
    }
  }

  satButtons.forEach(function (button) {
    button.addEventListener('click', function () {
      openPanel(button.getAttribute('data-sat'));
    });
  });

  $$('[data-close-panel]').forEach(function (button) {
    button.addEventListener('click', closePanels);
  });

  // Chat ------------------------------------------------------------------
  function appendChatMessage(role, text) {
    if (!chatLog) {
      return null;
    }

    var message = document.createElement('div');
    message.className = 'msg ' + (role === 'user' ? 'msg-user' : 'msg-ai');
    message.textContent = text;
    chatLog.appendChild(message);
    chatLog.scrollTop = chatLog.scrollHeight;
    return message;
  }

  var REPLIES = {
    default: 'AuraBar lives at the top edge of your screen. Press Alt + Space to capture a selection, then ask me to summarise, translate or explain it.',
    history: 'Every finished chat is written to %AppData%\\AuraBar\\chats.json with an auto title. Open the history drawer to reopen or hold-to-delete one.',
    glass: 'The pill is a 2D signed-distance field: capsules and circles blended with a smin, traced by marching squares, then lit with crown and caustic passes at 60 fps.',
    copy: 'Copying splits a blue capsule downward through the hourglass neck. Nothing ever clips above the top of the monitor.',
    download: 'Pick Windows or Android in the platform grid. The release list is fetched live from GitHub Releases, with every historical version and direct .exe or .apk links.'
  };

  function pickReply(prompt) {
    var text = prompt.toLowerCase();

    if (/chat|history|save/.test(text)) {
      return REPLIES.history;
    }

    if (/glass|sdf|prism|fps/.test(text)) {
      return REPLIES.glass;
    }

    if (/copy|clipboard/.test(text)) {
      return REPLIES.copy;
    }

    if (/download|install|version|release/.test(text)) {
      return REPLIES.download;
    }

    return REPLIES.default;
  }

  if (chatForm) {
    chatForm.addEventListener('submit', function (event) {
      event.preventDefault();

      var value = chatInput ? chatInput.value.trim() : '';
      if (!value) {
        return;
      }

      appendChatMessage('user', value);

      if (chatInput) {
        chatInput.value = '';
      }

      var typing = document.createElement('div');
      typing.className = 'msg msg-ai';
      typing.innerHTML = '<span class="typing"><i></i><i></i><i></i></span>';
      chatLog.appendChild(typing);
      chatLog.scrollTop = chatLog.scrollHeight;

      window.setTimeout(function () {
        typing.textContent = pickReply(value);
        chatLog.scrollTop = chatLog.scrollHeight;
      }, 620 + Math.random() * 380);
    });
  }

  // Shelf -----------------------------------------------------------------
  var dragPayload = null;

  $$('.mock-file').forEach(function (file) {
    file.addEventListener('dragstart', function (event) {
      dragPayload = {
        name: file.getAttribute('data-file-name') || 'file.txt',
        size: file.getAttribute('data-file-size') || '4 KB'
      };

      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'copy';
        event.dataTransfer.setData('text/plain', dragPayload.name);
      }
    });

    file.addEventListener('dragend', function () {
      dragPayload = null;
    });

    file.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openPanel('files');
        addShelfFile(file.getAttribute('data-file-name'), file.getAttribute('data-file-size'));
      }
    });
  });

  function shelfEmptyVisible() {
    if (!shelfList) {
      return;
    }

    var empty = $('.shelf-empty', shelfList);
    if (empty) {
      empty.hidden = $$('.shelf-item', shelfList).length > 0;
    }
  }

  function addShelfFile(name, size) {
    if (!shelfList || !name) {
      return;
    }

    var item = document.createElement('div');
    item.className = 'shelf-item';

    var extension = name.indexOf('.') > -1 ? name.split('.').pop().slice(0, 4).toUpperCase() : 'FILE';

    var glyph = document.createElement('span');
    glyph.className = 'si-glyph';
    glyph.textContent = extension;

    var body = document.createElement('span');
    body.className = 'si-body';

    var title = document.createElement('b');
    title.textContent = name;

    var meta = document.createElement('em');
    meta.textContent = (size || '4 KB') + ' · held in memory';

    body.appendChild(title);
    body.appendChild(meta);

    var ask = document.createElement('button');
    ask.type = 'button';
    ask.className = 'si-ask';
    ask.textContent = 'Ask AI';
    ask.addEventListener('click', function () {
      openPanel('ai');
      if (chatInput) {
        chatInput.value = 'Summarise ' + name;
        chatInput.focus();
      }
    });

    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'si-remove';
    remove.setAttribute('aria-label', 'Remove ' + name);
    remove.textContent = '✕';
    remove.addEventListener('click', function () {
      item.remove();
      shelfEmptyVisible();
    });

    item.appendChild(glyph);
    item.appendChild(body);
    item.appendChild(ask);
    item.appendChild(remove);
    shelfList.appendChild(item);
    shelfEmptyVisible();

    if (pillSub) {
      pillSub.textContent = 'file shelved';
      window.setTimeout(function () {
        pillSub.textContent = 'ready · Claude';
      }, 2200);
    }
  }

  if (dropTarget) {
    ['dragenter', 'dragover'].forEach(function (type) {
      dropTarget.addEventListener(type, function (event) {
        event.preventDefault();
        if (event.dataTransfer) {
          event.dataTransfer.dropEffect = 'copy';
        }
        dropTarget.classList.add('is-over');
      });
    });

    ['dragleave', 'dragend'].forEach(function (type) {
      dropTarget.addEventListener(type, function () {
        dropTarget.classList.remove('is-over');
      });
    });

    dropTarget.addEventListener('drop', function (event) {
      event.preventDefault();
      dropTarget.classList.remove('is-over');

      var name = dragPayload && dragPayload.name;
      var size = dragPayload && dragPayload.size;

      if (!name && event.dataTransfer) {
        name = event.dataTransfer.getData('text/plain') || 'dropped-file.txt';
      }

      addShelfFile(name || 'dropped-file.txt', size || '4 KB');
      dragPayload = null;
      showToast('Held on the file shelf · drag it back out any time.');
    });

    dropTarget.addEventListener('click', function () {
      addShelfFile('meeting-notes.md', '8 KB');
      showToast('Sample file shelved.');
    });
  }

  // Hint chips ------------------------------------------------------------
  $$('.hint').forEach(function (hint) {
    hint.addEventListener('click', function () {
      var kind = hint.getAttribute('data-hint');

      if (kind === 'hover' || kind === 'pet') {
        bloom();
        var neo = $('#pillNeo');
        bounceNeo(neo);
        if (neo) {
          neo.classList.add('is-excited');
          window.setTimeout(function () {
            neo.classList.remove('is-excited');
          }, 900);
        }
        return;
      }

      if (kind === 'copy') {
        runCopy('Copied');
        return;
      }

      if (kind === 'chat') {
        openPanel('ai');
        return;
      }

      if (kind === 'drop') {
        openPanel('files');
        addShelfFile('release-notes.md', '12 KB');
      }
    });
  });

  /* ----------------------------------------------------- spotlight cards */
  $$('[data-spotlight]').forEach(function (card) {
    var frame = 0;
    var latest = null;

    card.addEventListener('pointermove', function (event) {
      latest = { x: event.clientX, y: event.clientY };

      if (frame) {
        return;
      }

      frame = window.requestAnimationFrame(function () {
        frame = 0;
        if (!latest) {
          return;
        }

        var rect = card.getBoundingClientRect();
        var x = latest.x - rect.left;
        var y = latest.y - rect.top;

        card.style.setProperty('--mx', x + 'px');
        card.style.setProperty('--my', y + 'px');

        if (!reduceMotion) {
          card.style.setProperty('--rx', (((y / rect.height) - 0.5) * -3).toFixed(2) + 'deg');
          card.style.setProperty('--ry', (((x / rect.width) - 0.5) * 3).toFixed(2) + 'deg');
        }
      });
    });

    card.addEventListener('pointerleave', function () {
      card.style.removeProperty('--rx');
      card.style.removeProperty('--ry');
    });
  });

  /* ------------------------------------------------------------ markdown */
  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function inlineMarkdown(text) {
    var out = escapeHtml(text);
    out = out.replace(/`([^`]+)`/g, '<code>$1</code>');
    out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
      '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
    return out;
  }

  function renderMarkdown(source) {
    var text = String(source || '').replace(/\r\n/g, '\n').trim();

    if (!text) {
      return '<p>No notes provided for this release.</p>';
    }

    var codeBlocks = [];

    text = text.replace(/```([\w+#.-]*)[ \t]*\n?([\s\S]*?)```/g, function (_, lang, code) {
      var token = 'CODEBLOCK' + codeBlocks.length + 'AA';
      codeBlocks.push('<pre><code>' + escapeHtml(code.replace(/\n$/, '')) + '</code></pre>');
      return '\n' + token + '\n';
    });

    var lines = text.split('\n');
    var html = '';
    var list = null;
    var paragraph = [];

    function flushParagraph() {
      if (paragraph.length) {
        html += '<p>' + inlineMarkdown(paragraph.join(' ')) + '</p>';
        paragraph = [];
      }
    }

    function closeList() {
      if (list) {
        html += '</' + list + '>';
        list = null;
      }
    }

    lines.forEach(function (raw) {
      var trimmed = raw.trim();

      if (!trimmed) {
        flushParagraph();
        closeList();
        return;
      }

      var blockIndex = -1;
      codeBlocks.forEach(function (_, index) {
        if (trimmed === 'CODEBLOCK' + index + 'AA') {
          blockIndex = index;
        }
      });

      if (blockIndex > -1) {
        flushParagraph();
        closeList();
        html += codeBlocks[blockIndex];
        return;
      }

      var heading = /^(#{1,4})\s+(.*)$/.exec(trimmed);
      if (heading) {
        flushParagraph();
        closeList();
        html += '<h3>' + inlineMarkdown(heading[2]) + '</h3>';
        return;
      }

      var quote = /^>\s?(.*)$/.exec(trimmed);
      if (quote) {
        flushParagraph();
        closeList();
        html += '<p><em>' + inlineMarkdown(quote[1]) + '</em></p>';
        return;
      }

      var bullet = /^[-*•]\s+(.*)$/.exec(trimmed);
      if (bullet) {
        flushParagraph();
        if (list !== 'ul') {
          closeList();
          html += '<ul>';
          list = 'ul';
        }
        html += '<li>' + inlineMarkdown(bullet[1]) + '</li>';
        return;
      }

      var ordered = /^\d+[.)]\s+(.*)$/.exec(trimmed);
      if (ordered) {
        flushParagraph();
        if (list !== 'ol') {
          closeList();
          html += '<ol>';
          list = 'ol';
        }
        html += '<li>' + inlineMarkdown(ordered[1]) + '</li>';
        return;
      }

      if (/^[-*_]{3,}$/.test(trimmed)) {
        flushParagraph();
        closeList();
        html += '<hr>';
        return;
      }

      if (list) {
        closeList();
      }

      paragraph.push(trimmed);
    });

    flushParagraph();
    closeList();

    return html || '<p>No notes provided for this release.</p>';
  }

  /* ------------------------------------------------ android phone preview */
  var phoneScreen = $('#phoneScreen');
  var bubble = $('#bubbleNeo');
  var phoneCard = $('#phoneCard');
  var phoneCardClose = $('#phoneCardClose');
  var hideZone = $('#phoneHideZone');
  var bubbleSize = 62;
  var bubblePos = null;
  var dragState = null;
  var bubbleMoved = 0;
  var bubbleSnapTimer = 0;

  function bubbleMetrics() {
    if (!phoneScreen) {
      return null;
    }

    return { w: phoneScreen.clientWidth, h: phoneScreen.clientHeight };
  }

  function clampBubble(x, y) {
    var metrics = bubbleMetrics();

    if (!metrics) {
      return { x: x, y: y };
    }

    return {
      x: clamp(x, 8, Math.max(8, metrics.w - bubbleSize - 8)),
      y: clamp(y, 54, Math.max(54, metrics.h - bubbleSize - 34))
    };
  }

  function setBubble(x, y, animate) {
    if (!bubble) {
      return;
    }

    var next = clampBubble(x, y);
    bubble.classList.toggle('is-snapping', !!animate);
    bubble.style.left = Math.round(next.x) + 'px';
    bubble.style.top = Math.round(next.y) + 'px';
    bubblePos = next;
  }

  function resetBubble() {
    if (!bubble || !phoneScreen) {
      return;
    }

    phoneScreen.classList.remove('is-tucked', 'is-dragging-bubble');
    bubble.hidden = false;

    var metrics = bubbleMetrics();

    if (!metrics || !metrics.w) {
      return;
    }

    bubble.classList.remove('is-snapping');
    setBubble(metrics.w - bubbleSize - 14, Math.round(metrics.h * 0.52), false);
  }

  function snapBubble() {
    var metrics = bubbleMetrics();

    if (!bubble || !metrics || !bubblePos) {
      return;
    }

    var targetX = bubblePos.x + bubbleSize / 2 < metrics.w / 2 ? 14 : metrics.w - bubbleSize - 14;
    var targetY = clampBubble(targetX, bubblePos.y).y;

    setBubble(targetX, targetY, true);
    window.clearTimeout(bubbleSnapTimer);
    bubbleSnapTimer = window.setTimeout(function () {
      if (bubble) {
        bubble.classList.remove('is-snapping');
      }
    }, 680);
  }

  function tuckBubble() {
    if (!bubble || !phoneScreen) {
      return;
    }

    phoneScreen.classList.add('is-tucked');
    phoneScreen.classList.remove('is-dragging-bubble');
    bubble.classList.remove('is-snapping');
    bubble.hidden = true;

    if (phoneCard) {
      phoneCard.hidden = true;
    }
  }

  function endBubbleDrag(event) {
    if (!dragState) {
      return;
    }

    dragState = null;
    bubble.classList.remove('is-dragging');
    phoneScreen.classList.remove('is-dragging-bubble');

    var zoneRect = hideZone ? hideZone.getBoundingClientRect() : null;
    var overHide = zoneRect &&
      event.clientX >= zoneRect.left && event.clientX <= zoneRect.right &&
      event.clientY >= zoneRect.top && event.clientY <= zoneRect.bottom;

    if (overHide) {
      tuckBubble();
      return;
    }

    if (bubbleMoved < 6) {
      if (phoneCard) {
        phoneCard.hidden = !phoneCard.hidden;
      }

      bubble.classList.remove('is-bouncing');
      void bubble.offsetWidth;
      bubble.classList.add('is-bouncing');
      return;
    }

    snapBubble();
  }

  if (bubble && phoneScreen) {
    bubble.addEventListener('pointerdown', function (event) {
      event.preventDefault();

      var rect = bubble.getBoundingClientRect();
      dragState = { dx: event.clientX - rect.left, dy: event.clientY - rect.top };
      bubbleMoved = 0;
      bubble.classList.remove('is-snapping', 'is-bouncing');
      bubble.classList.add('is-dragging');
      phoneScreen.classList.add('is-dragging-bubble');

      if (phoneCard) {
        phoneCard.hidden = true;
      }

      try {
        bubble.setPointerCapture(event.pointerId);
      } catch (error) {
        /* pointer capture is optional */
      }
    });

    bubble.addEventListener('pointermove', function (event) {
      if (!dragState || !bubblePos) {
        return;
      }

      var screenRect = phoneScreen.getBoundingClientRect();
      var x = event.clientX - screenRect.left - dragState.dx;
      var y = event.clientY - screenRect.top - dragState.dy;

      bubbleMoved += Math.abs(x - bubblePos.x) + Math.abs(y - bubblePos.y);
      setBubble(x, y, false);
    });

    bubble.addEventListener('pointerup', endBubbleDrag);
    bubble.addEventListener('pointercancel', endBubbleDrag);
  }

  if (phoneCardClose) {
    phoneCardClose.addEventListener('click', function () {
      if (phoneCard) {
        phoneCard.hidden = true;
      }
    });
  }

  if (hideZone) {
    hideZone.addEventListener('click', function () {
      if (phoneScreen && phoneScreen.classList.contains('is-tucked')) {
        resetBubble();
      }
    });
  }

  /* ------------------------------------------------------ preview switch */
  var previewTabs = $$('[data-preview-mode]');
  var desktopStage = $('#desktop');
  var phoneStage = $('#phoneStage');

  function setPreviewMode(mode) {
    previewTabs.forEach(function (tab) {
      var active = tab.getAttribute('data-preview-mode') === mode;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    if (desktopStage) {
      desktopStage.hidden = mode !== 'desktop';
    }

    if (phoneStage) {
      phoneStage.hidden = mode !== 'mobile';
    }

    var section = $('.preview-section');
    if (section) {
      section.classList.toggle('mode-mobile', mode === 'mobile');
    }

    if (mode === 'mobile') {
      window.requestAnimationFrame(resetBubble);
    }
  }

  previewTabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      setPreviewMode(tab.getAttribute('data-preview-mode'));
    });
  });

  window.addEventListener('resize', function () {
    if (phoneStage && !phoneStage.hidden && bubblePos && !phoneScreen.classList.contains('is-tucked')) {
      snapBubble();
    }
  }, { passive: true });

  /* ------------------------------------------------------- optical themes */
  var previewSection = $('.preview-section');
  var themeOptions = $$('.theme-option');
  var presetOptions = $$('.preset-option');
  var presetSeg = $('#presetSeg');
  var opticalState = { x: 0.32, y: 0.05, tx: 0.32, ty: 0.05, raf: 0, lastMove: 0 };

  function setOpticalTheme(theme) {
    if (!previewSection) {
      return;
    }

    previewSection.dataset.theme = theme;
    var liquid = theme === 'liquid';

    if (presetSeg) {
      presetSeg.hidden = !liquid;
    }

    themeOptions.forEach(function (option) {
      var active = option.getAttribute('data-theme') === theme;
      option.classList.toggle('is-active', active);
      option.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    wakeOptics();
  }

  function setLiquidPreset(preset) {
    if (!previewSection) {
      return;
    }

    previewSection.dataset.preset = preset;
    previewSection.style.setProperty('--lx', '30%');
    previewSection.style.setProperty('--ly', '0%');

    presetOptions.forEach(function (option) {
      var active = option.getAttribute('data-preset') === preset;
      option.classList.toggle('is-active', active);
      option.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    wakeOptics();
  }

  function opticsTick(now) {
    if (!previewSection) {
      return;
    }

    opticalState.raf = 0;
    opticalState.lastMove = opticalState.lastMove || now;

    opticalState.x += (opticalState.tx - opticalState.x) * 0.16;
    opticalState.y += (opticalState.ty - opticalState.y) * 0.16;

    previewSection.style.setProperty('--lx', (opticalState.x * 100).toFixed(2) + '%');
    previewSection.style.setProperty('--ly', (opticalState.y * 100).toFixed(2) + '%');

    var settled = Math.abs(opticalState.tx - opticalState.x) < 0.002 &&
      Math.abs(opticalState.ty - opticalState.y) < 0.002;
    var tail = now - opticalState.lastMove < 1200;

    if (!settled || tail) {
      opticalState.raf = window.requestAnimationFrame(opticsTick);
    }
  }

  function wakeOptics() {
    if (!previewSection || opticalState.raf) {
      return;
    }

    opticalState.lastMove = performance.now();
    opticalState.raf = window.requestAnimationFrame(opticsTick);
  }

  themeOptions.forEach(function (option) {
    option.addEventListener('click', function () {
      setOpticalTheme(option.getAttribute('data-theme'));
    });
  });

  presetOptions.forEach(function (option) {
    option.addEventListener('click', function () {
      setLiquidPreset(option.getAttribute('data-preset'));
    });
  });

  if (previewSection) {
    setOpticalTheme('glass');
    setLiquidPreset('hydro');

    previewSection.addEventListener('pointermove', function (event) {
      var rect = previewSection.getBoundingClientRect();

      if (!rect.width || !rect.height) {
        return;
      }

      opticalState.tx = clamp((event.clientX - rect.left) / rect.width, 0, 1);
      opticalState.ty = clamp((event.clientY - rect.top) / rect.height, 0, 1);
      wakeOptics();
    }, { passive: true });
  }

  /* ------------------------------------------------------------- releases */
  var modal = $('#downloadModal');
  var modalTitle = $('#modalTitle');
  var modalLead = $('#modalLead');
  var stepPlatforms = $('#stepPlatforms');
  var stepReleases = $('#stepReleases');
  var releaseStatus = $('#releaseStatus');
  var releaseList = $('#releaseList');
  var backButton = $('#backToPlatforms');
  var lastFocus = null;
  var releasesCache = null;
  var releaseRequest = null;

  function formatDate(value) {
    if (!value) {
      return 'unreleased';
    }

    var date = new Date(value);
    if (isNaN(date.getTime())) {
      return 'unreleased';
    }

    try {
      return new Intl.DateTimeFormat(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      }).format(date);
    } catch (error) {
      return date.toISOString().slice(0, 10);
    }
  }

  function formatSize(bytes) {
    var value = Number(bytes) || 0;

    if (!value) {
      return 'size unknown';
    }

    if (value < 1024 * 1024) {
      return Math.max(1, Math.round(value / 1024)) + ' KB';
    }

    return (value / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function formatCount(value) {
    var number = Number(value) || 0;

    try {
      return new Intl.NumberFormat().format(number);
    } catch (error) {
      return String(number);
    }
  }

  function openModal() {
    if (!modal) {
      return;
    }

    lastFocus = document.activeElement;
    modal.hidden = false;
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    showPlatformStep();

    var close = $('.modal-close', modal);
    if (close) {
      close.focus();
    }
  }

  function closeModal() {
    if (!modal || modal.hidden) {
      return;
    }

    modal.hidden = true;
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';

    if (lastFocus && typeof lastFocus.focus === 'function') {
      lastFocus.focus();
    }
  }

  function showPlatformStep() {
    if (stepPlatforms) {
      stepPlatforms.hidden = false;
    }

    if (stepReleases) {
      stepReleases.hidden = true;
    }

    if (modalTitle) {
      modalTitle.textContent = 'Choose your platform';
    }

    if (modalLead) {
      modalLead.textContent = 'Pick the build that matches your machine.';
    }
  }

  var PLATFORM_COPY = {
    windows: {
      title: 'Windows releases',
      lead: 'Latest build first, then every historical version straight from GitHub.',
      file: '.exe',
      none: 'No Windows .exe attached to this release.',
      empty: 'No Windows releases published yet.',
      repo: 'View on GitHub Repository',
      repoUrl: function () { return repo.url; }
    },
    android: {
      title: 'Android releases',
      lead: 'Every APK from GitHub, newest first. Install it on any Android 8.0+ phone.',
      file: '.apk',
      none: 'No Android .apk attached to this release.',
      empty: 'No Android builds published yet.',
      repo: 'Open the android branch',
      repoUrl: function () { return repo.url + '/tree/android'; }
    }
  };

  var currentPlatform = 'windows';

  function showReleasesStep(platform) {
    var copy = PLATFORM_COPY[platform] || PLATFORM_COPY.windows;

    currentPlatform = platform;

    if (stepPlatforms) {
      stepPlatforms.hidden = true;
    }

    if (stepReleases) {
      stepReleases.hidden = false;
    }

    if (modalTitle) {
      modalTitle.textContent = copy.title;
    }

    if (modalLead) {
      modalLead.textContent = copy.lead;
    }

    var repoButton = $('#repoButton');
    if (repoButton) {
      repoButton.href = copy.repoUrl();
      repoButton.childNodes[0].nodeValue = copy.repo + ' ';
    }

    loadReleases();
  }

  function setStatus(text) {
    if (releaseStatus) {
      releaseStatus.textContent = text;
    }
  }

  function releaseError(message, options) {
    if (!releaseList) {
      return;
    }

    var extra = '';

    if (options && options.reset) {
      var reset = new Date(Number(options.reset) * 1000);
      if (!isNaN(reset.getTime())) {
        extra = ' The public API limit resets at ' +
          reset.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + '.';
      }
    }

    releaseList.innerHTML =
      '<div class="release-empty"><b>' + escapeHtml(message) + '</b>' +
      escapeHtml(extra) +
      '<br><a href="' + repo.url + '/releases" target="_blank" rel="noreferrer">' +
      'Open the releases page on GitHub</a></div>';
  }

  function renderSkeletons() {
    if (!releaseList) {
      return;
    }

    releaseList.innerHTML =
      '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
  }

  function pickWindowsAsset(release) {
    var assets = (release && release.assets) || [];
    var exe = null;
    var fallback = null;

    assets.forEach(function (asset) {
      var name = (asset.name || '').toLowerCase();

      if (!exe && /\.exe$/.test(name)) {
        exe = asset;
      }

      if (!fallback && /(win|x64|x86|setup|portable)/.test(name)) {
        fallback = asset;
      }
    });

    return exe || fallback;
  }

  function pickAndroidAsset(release) {
    var assets = (release && release.assets) || [];
    var apk = null;

    assets.forEach(function (asset) {
      if (!apk && /\.apk$/i.test(asset.name || '')) {
        apk = asset;
      }
    });

    return apk;
  }

  function pickAsset(release, platform) {
    return platform === 'android' ? pickAndroidAsset(release) : pickWindowsAsset(release);
  }

  function renderRelease(release, isLatest, platform) {
    var copy = PLATFORM_COPY[platform] || PLATFORM_COPY.windows;
    var tag = release.tag_name || 'untitled';
    var name = release.name && release.name !== tag ? release.name : '';
    var asset = pickAsset(release, platform);
    var notes = renderMarkdown(release.body);
    var assetsCount = (release.assets || []).length;

    var article = document.createElement('article');
    article.className = 'release' + (isLatest ? ' is-latest' : '');

    var head = document.createElement('div');
    head.className = 'release-head';

    var tagEl = document.createElement('span');
    tagEl.className = 'release-tag';
    tagEl.textContent = tag;
    head.appendChild(tagEl);

    if (name) {
      var nameEl = document.createElement('span');
      nameEl.className = 'release-name';
      nameEl.textContent = name;
      head.appendChild(nameEl);
    }

    if (isLatest) {
      var latestBadge = document.createElement('span');
      latestBadge.className = 'release-latest';
      latestBadge.textContent = 'Latest';
      head.appendChild(latestBadge);
    }

    if (release.prerelease) {
      var pre = document.createElement('span');
      pre.className = 'release-pre';
      pre.textContent = 'Pre-release';
      head.appendChild(pre);
    }

    var dateEl = document.createElement('span');
    dateEl.className = 'release-date';
    dateEl.textContent = formatDate(release.published_at || release.created_at);
    head.appendChild(dateEl);

    article.appendChild(head);

    var notesEl = document.createElement('div');
    notesEl.className = 'release-notes';
    notesEl.innerHTML = notes;
    article.appendChild(notesEl);

    var foot = document.createElement('div');
    foot.className = 'release-foot';

    if (asset && asset.browser_download_url) {
      var link = document.createElement('a');
      link.className = 'release-asset';
      link.href = asset.browser_download_url;
      link.rel = 'noreferrer';
      link.innerHTML =
        '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">' +
        '<path d="M8 2v8m0 0 3.2-3.2M8 10 4.8 6.8M3 12.6h10" fill="none" stroke="currentColor" ' +
        'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '<span></span>';
      link.querySelector('span').textContent = 'Download ' + (asset.name || copy.file);
      foot.appendChild(link);

      var meta = document.createElement('span');
      meta.className = 'release-meta';
      meta.textContent = formatSize(asset.size) + ' · ' +
        formatCount(asset.download_count) + ' downloads';
      foot.appendChild(meta);
    } else {
      var missing = document.createElement('span');
      missing.className = 'release-meta';
      missing.textContent = copy.none;
      foot.appendChild(missing);
    }

    if (assetsCount > 1 || !asset) {
      var assetsLink = document.createElement('a');
      assetsLink.className = 'release-assets-link';
      assetsLink.href = release.html_url || (repo.url + '/releases');
      assetsLink.target = '_blank';
      assetsLink.rel = 'noreferrer';
      assetsLink.textContent = 'All assets ↗';
      foot.appendChild(assetsLink);
    }

    article.appendChild(foot);

    return article;
  }

  function renderReleases(list) {
    if (!releaseList) {
      return;
    }

    var platform = currentPlatform;
    var copy = PLATFORM_COPY[platform] || PLATFORM_COPY.windows;
    var published = list.filter(function (release) {
      return release && !release.draft && pickAsset(release, platform);
    });

    if (!published.length) {
      setStatus('No ' + (platform === 'android' ? 'Android' : 'Windows') + ' builds yet');
      releaseError(copy.empty, null);
      return;
    }

    setStatus(published.length + (published.length === 1 ? ' release' : ' releases') +
      ' · latest ' + (published[0].tag_name || ''));

    releaseList.innerHTML = '';
    releaseList.appendChild(renderRelease(published[0], true, platform));

    published.slice(1).forEach(function (release) {
      releaseList.appendChild(renderRelease(release, false, platform));
    });
  }

  function loadReleases() {
    if (!releaseList) {
      return null;
    }

    if (releasesCache) {
      renderReleases(releasesCache);
      return Promise.resolve(releasesCache);
    }

    if (releaseRequest) {
      return releaseRequest;
    }

    setStatus('Fetching releases from GitHub…');
    renderSkeletons();

    var collected = [];

    function fetchPage(page) {
      var url = API_ROOT + '/repos/' + encodeURIComponent(repo.owner) + '/' +
        encodeURIComponent(repo.name) + '/releases?per_page=100&page=' + page;

      return fetch(url, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store'
      }).then(function (response) {
        if (!response.ok) {
          var error = new Error('GitHub responded with ' + response.status);
          error.status = response.status;
          error.remaining = response.headers.get('x-ratelimit-remaining');
          error.reset = response.headers.get('x-ratelimit-reset');
          throw error;
        }

        return response.json();
      }).then(function (batch) {
        if (!Array.isArray(batch)) {
          throw new Error('Unexpected GitHub response.');
        }

        collected = collected.concat(batch);

        if (batch.length === 100 && page < 5) {
          return fetchPage(page + 1);
        }

        return collected;
      });
    }

    releaseRequest = fetchPage(1).then(function (list) {
      releasesCache = list;

      if (!list.length) {
        setStatus('No releases yet');
        releaseError('No releases published yet.', null);
      } else {
        renderReleases(list);
      }

      return list;
    }).catch(function (error) {
      if (error && (error.status === 403 || error.status === 429)) {
        setStatus('GitHub API limit reached');
        releaseError(
          'GitHub’s public API refused the request.',
          { reset: error.reset }
        );
      } else if (error && error.status === 404) {
        setStatus('Repository not found');
        releaseError('Could not find ' + repo.owner + ' / ' + repo.name + ' on GitHub.', null);
      } else {
        setStatus('Could not reach GitHub');
        releaseError('Releases could not be loaded right now.', null);
      }

      return [];
    }).then(function (list) {
      releaseRequest = null;
      return list;
    });

    return releaseRequest;
  }

  // Modal wiring ----------------------------------------------------------
  $$('[data-download]').forEach(function (button) {
    button.addEventListener('click', openModal);
  });

  $$('[data-close-modal]').forEach(function (element) {
    element.addEventListener('click', closeModal);
  });

  $$('#stepPlatforms .platform').forEach(function (platform) {
    platform.addEventListener('click', function () {
      if (platform.disabled) {
        return;
      }

      var target = platform.getAttribute('data-platform');

      if (target === 'windows' || target === 'android') {
        showReleasesStep(target);
      }
    });
  });

  if (backButton) {
    backButton.addEventListener('click', showPlatformStep);
  }

  document.addEventListener('keydown', function (event) {
    if (!modal || modal.hidden) {
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      closeModal();
      return;
    }

    if (event.key !== 'Tab') {
      return;
    }

    var focusable = $$(
      'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
      modal
    ).filter(function (element) {
      return element.offsetParent !== null || element === document.activeElement;
    });

    if (!focusable.length) {
      return;
    }

    var first = focusable[0];
    var last = focusable[focusable.length - 1];

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  /* -------------------------------------------------------- nav + reveal */
  var nav = $('#nav');
  var scrollQueued = false;

  function syncNav() {
    scrollQueued = false;
    if (!nav) {
      return;
    }
    nav.classList.toggle('scrolled', window.scrollY > 8);
  }

  window.addEventListener('scroll', function () {
    if (!scrollQueued) {
      scrollQueued = true;
      window.requestAnimationFrame(syncNav);
    }
  }, { passive: true });

  syncNav();

  var reveals = $$('.reveal');

  if ('IntersectionObserver' in window && !reduceMotion) {
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          observer.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

    reveals.forEach(function (element) {
      observer.observe(element);
    });

    // Hero content is above the fold and should never wait.
    $$('.hero .reveal').forEach(function (element) {
      element.classList.add('in');
    });
  } else {
    reveals.forEach(function (element) {
      element.classList.add('in');
    });
  }

  var year = $('#year');
  if (year) {
    year.textContent = String(new Date().getFullYear());
  }

  wireRepoLinks();
})();
