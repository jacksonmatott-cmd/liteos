(() => {
  'use strict';

  const $ = selector => document.querySelector(selector);
  const pair = $('#pair');
  const connected = $('#connected');
  const address = $('#address');
  const screen = $('#screen');
  const frame = $('#frame');
  const status = $('#status');
  const params = new URLSearchParams(location.hash.slice(1));
  let initialURL = params.get('url') || 'https://www.google.com/';
  const parentOrigin = params.get('parent');
  const bridge = params.get('bridge');
  const hasParent = parent !== window && /^https?:\/\//.test(parentOrigin || '') && /^[a-f0-9-]{36}$/.test(bridge || '');
  let maxDownloadBytes = 0;
  let downloadEnabled = false;
  let lastDownloads = '';
  let files = [];
  const pendingSaves = new Set();
  let token = '';
  let sequence = 0;
  let timer;
  let resizeTimer;
  let failures = 0;
  let pointer;
  let pendingWheel = [0, 0];
  let wheelPoint;
  let wheelTimer;
  let lastSize = '';

  function notice(message = '') {
    status.textContent = message;
    status.hidden = !message;
  }

  function sendToLiteOS(type, data = {}) {
    if (hasParent) parent.postMessage({type,bridge,...data}, parentOrigin);
  }

  addEventListener('message', event => {
    const message = event.data;
    if (!hasParent || event.source !== parent || event.origin !== parentOrigin || message?.bridge !== bridge) return;
    if (message.type === 'liteos:companion-capabilities') {
      maxDownloadBytes = Number(message.maxDownloadBytes) || 0;
      return;
    }
    if (message.type === 'liteos:companion-navigate' && typeof message.url === 'string' && /^https?:\/\//.test(message.url)) {
      initialURL = message.url;
      if (token) {
        address.value = initialURL;
        void action({type:'navigate',url:initialURL});
      }
      return;
    }
    if (message.type !== 'liteos:download-result' || !pendingSaves.delete(message.id)) return;
    if (message.ok) {
      void removeDownload(message.id);
      notice('Saved to your LiteOS Downloads.');
    } else notice(message.error || 'Could not save the file to LiteOS.');
    drawDownloads();
  });
  sendToLiteOS('liteos:companion-ready');

  async function request(path, payload, authorization = token, signal) {
    const headers = authorization ? {Authorization: 'Bearer ' + authorization} : {};
    const post = payload !== undefined;
    if (post) headers['Content-Type'] = 'application/json';
    const response = await fetch('./api/' + path, {
      method: post ? 'POST' : 'GET',
      cache: 'no-store',
      credentials: 'omit',
      headers,
      body: post ? JSON.stringify(payload) : undefined,
      signal,
    });
    const result = await response.json();
    if (!response.ok) throw Object.assign(new Error(result.error || 'The companion is unavailable.'), {status: response.status});
    return result;
  }

  function showPair(message = '') {
    token = '';
    clearTimeout(timer);
    clearTimeout(resizeTimer);
    clearTimeout(wheelTimer);
    wheelTimer = null;
    pendingWheel = [0, 0];
    failures = 0;
    sequence = 0;
    lastSize = '';
    downloadEnabled = false;
    pendingSaves.clear();
    files = [];
    lastDownloads = '';
    $('#downloads').open = false;
    $('#downloads').hidden = true;
    pointer = null;
    frame.removeAttribute('src');
    frame.hidden = true;
    $('#loading').hidden = false;
    connected.hidden = true;
    pair.hidden = false;
    notice(message);
  }

  async function poll() {
    const current = token;
    if (!current) return;
    try {
      const state = await request('frame?after=' + sequence, undefined, current, AbortSignal.timeout(7000));
      if (token !== current) return;
      const recovering = failures > 0;
      failures = 0;
      if (recovering) notice();
      sequence = state.sequence;
      if (state.url && document.activeElement !== address && address.value !== state.url) address.value = state.url;
      if (state.image) {
        frame.src = 'data:image/jpeg;base64,' + state.image;
        frame.hidden = false;
        $('#loading').hidden = true;
      }
      if(downloadEnabled && state.downloads) {
        const newFile = state.downloads.files.some(file => !files.some(old => old.id === file.id));
        files = state.downloads.files;
        $('#download-notice').hidden = !state.downloads.notice;
        $('#download-notice').textContent = state.downloads.notice;
        if (newFile || state.downloads.notice) $('#downloads').open = true;
        drawDownloads();
      }
    } catch (error) {
      if (token !== current) return;
      failures++;
      if (error.status === 401 || failures >= 5) {
        showPair(error.status === 401 ? 'Session ended. Pair again to continue.' : 'The companion stopped responding.');
        return;
      }
      notice('Reconnecting to the companion…');
    }
    if (token === current) timer = setTimeout(poll, failures ? 800 : 135);
  }

  async function action(details) {
    if (!token) return;
    try {
      await request('action', details, token, AbortSignal.timeout(16000));
      if (!failures) notice();
    } catch (error) {
      if (error.status === 401) showPair(error.message);
      else notice(error.message);
    }
  }

  function dimensions() {
    const box = screen.getBoundingClientRect();
    return {
      width: Math.max(280, Math.min(1600, Math.round(box.width || innerWidth))),
      height: Math.max(220, Math.min(1080, Math.round(box.height || innerHeight - 110))),
    };
  }

  $('#pair-form').addEventListener('submit', async event => {
    event.preventDefault();
    const button = event.target.querySelector('button');
    const code = $('#code');
    button.disabled = true;
    notice('Starting the browser on your computer…');
    try {
      const result = await request('pair', {code: code.value, ...dimensions(), maxDownloadBytes}, '', AbortSignal.timeout(28000));
      code.value = '';
      token = result.token;
      downloadEnabled = hasParent && !!result.downloads;
      $('#downloads').hidden = !downloadEnabled;
      pair.hidden = true;
      connected.hidden = false;
      address.value = initialURL;
      notice();
      void poll();
      const size = dimensions();
      lastSize = JSON.stringify(size);
      await action({type: 'resize', ...size});
      await action({type: 'navigate', url: initialURL});
    } catch (error) {
      notice(error.message === 'Failed to fetch' ? 'The companion could not be reached.' : error.message);
    } finally {
      button.disabled = false;
    }
  });

  function drawDownloads() {
    const signature = JSON.stringify([files,[...pendingSaves]]);
    if (signature === lastDownloads) return;
    lastDownloads = signature;
    const panel = $('#download-list');
    panel.replaceChildren();
    $('#downloads').querySelector('summary').textContent = files.length ? 'Downloads (' + files.length + ')' : 'Downloads';
    if (!files.length) {
      panel.textContent = 'Browser downloads will appear here.';
      return;
    }
    for (const file of files) {
      const item = document.createElement('div');
      item.className = 'download-row';
      const name = document.createElement('span');
      name.textContent = file.name;
      item.append(name);
      if (file.status === 'ready') {
        const save = document.createElement('button');
        save.disabled = pendingSaves.has(file.id);
        save.textContent = save.disabled ? 'Saving…' : 'Save to LiteOS';
        save.addEventListener('click', () => void saveDownload(file));
        const discard = document.createElement('button');
        discard.disabled = save.disabled;
        discard.textContent = 'Discard';
        discard.addEventListener('click', () => void removeDownload(file.id));
        item.append(save,discard);
      } else {
        const progress = document.createElement('span');
        progress.textContent = 'Receiving…';
        item.append(progress);
      }
      panel.append(item);
    }
  }

  async function saveDownload(file) {
    if (!token || !downloadEnabled || pendingSaves.has(file.id)) return;
    pendingSaves.add(file.id);
    drawDownloads();
    const active = token;
    try {
      const response = await fetch('./api/downloads/' + encodeURIComponent(file.id), {
        headers: {Authorization:'Bearer ' + active}, credentials:'omit', cache:'no-store', signal:AbortSignal.timeout(45000),
      });
      if (!response.ok || Number(response.headers.get('content-length')) !== file.size) throw new Error('The download is unavailable.');
      const blob = await response.blob();
      if (blob.size !== file.size) throw new Error('The download was incomplete.');
      if (token === active) sendToLiteOS('liteos:browser-download',{id:file.id,name:file.name,blob});
    } catch (error) {
      if (token !== active) return;
      pendingSaves.delete(file.id);
      notice(error.message);
      drawDownloads();
    }
  }

  async function removeDownload(id) {
    if (!token) return;
    try {
      const response=await fetch('./api/downloads/' + encodeURIComponent(id), {
        method:'DELETE',headers:{Authorization:'Bearer '+token},credentials:'omit',
      });
      if (!response.ok) throw new Error('The companion could not release that file.');
      files=files.filter(file=>file.id!==id);
      drawDownloads();
    } catch(error) { notice(error.message); }
  }

  $('#navigate').addEventListener('submit', event => {
    event.preventDefault();
    void action({type: 'navigate', url: address.value});
    screen.focus();
  });

  $('#text-form').addEventListener('submit', event => {
    event.preventDefault();
    const text = $('#text');
    if (text.value) void action({type: 'text', text: text.value});
    text.value = '';
    screen.focus();
  });

  document.addEventListener('click', async event => {
    const name = event.target.closest('button')?.dataset.action;
    if (name === 'disconnect') {
      const current = token;
      showPair('Disconnected.');
      try { await request('disconnect', {}, current, AbortSignal.timeout(6000)); } catch {}
    } else if (name === 'home') {
      await action({type: 'navigate', url: 'https://www.google.com/'});
    } else if (name === 'enter') {
      await action({type: 'key', key: 'Enter'});
    } else if (['back', 'forward', 'reload'].includes(name)) {
      await action({type: name});
    }
  });

  new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    if (!token) return;
    resizeTimer = setTimeout(() => {
      const size = dimensions();
      const signature = JSON.stringify(size);
      if (signature === lastSize) return;
      lastSize = signature;
      void action({type: 'resize', ...size});
    }, 160);
  }).observe(screen);

  function point(event) {
    const box = frame.getBoundingClientRect();
    return {x: (event.clientX - box.left) / box.width, y: (event.clientY - box.top) / box.height};
  }

  frame.addEventListener('pointerdown', event => {
    if (event.button !== 0 && event.button !== 2) return;
    screen.focus();
    pointer = {id: event.pointerId, x: event.clientX, y: event.clientY, at: point(event)};
    frame.setPointerCapture(event.pointerId);
  });
  frame.addEventListener('pointercancel', () => { pointer = null; });
  frame.addEventListener('pointerup', event => {
    if (pointer?.id !== event.pointerId) return;
    const dx = pointer.x - event.clientX;
    const dy = pointer.y - event.clientY;
    const at = pointer.at;
    pointer = null;
    const cursor = point(event);
    if (Math.abs(dx) + Math.abs(dy) > 8 && event.pointerType !== 'mouse') {
      void action({type: 'scroll', x: dx * 2, y: dy * 2, at});
    } else if (cursor.x >= 0 && cursor.x <= 1 && cursor.y >= 0 && cursor.y <= 1) {
      void action({type: 'tap', ...cursor, button: event.button === 2 ? 'right' : 'left'});
    }
  });
  frame.addEventListener('contextmenu', event => event.preventDefault());

  screen.addEventListener('wheel', event => {
    event.preventDefault();
    const scale = event.deltaMode === 1 ? 18 : event.deltaMode === 2 ? screen.clientHeight : 1;
    pendingWheel[0] += event.deltaX * scale;
    pendingWheel[1] += event.deltaY * scale;
    wheelPoint = event.target === frame ? point(event) : undefined;
    if (wheelTimer) return;
    wheelTimer = setTimeout(() => {
      const [x, y] = pendingWheel;
      pendingWheel = [0, 0];
      wheelTimer = null;
      void action({type: 'scroll', x, y, at: wheelPoint});
    }, 60);
  }, {passive: false});

  screen.addEventListener('keydown', event => {
    if (event.isComposing || event.key === 'Process') return;
    const modifiers = [
      event.ctrlKey && 'Control', event.altKey && 'Alt', event.metaKey && 'Meta',
      event.shiftKey && 'Shift',
    ].filter(Boolean);
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'v') return;
    const key = event.key === ' ' ? 'Space' : event.key;
    if (/^[a-z0-9]$|^(?:Space|Enter|Backspace|Delete|Escape|Tab|Home|End|PageDown|PageUp|ArrowLeft|ArrowRight|ArrowUp|ArrowDown)$/i.test(key)) {
      event.preventDefault();
      void action({type: 'key', key: [...modifiers, key].join('+')});
    } else if (key.length === 1 && !event.ctrlKey && !event.altKey && !event.metaKey) {
      event.preventDefault();
      void action({type: 'text', text: key});
    }
  });

  screen.addEventListener('paste', event => {
    const text = event.clipboardData?.getData('text/plain');
    if (!text) return;
    event.preventDefault();
    void action({type: 'text', text: text.slice(0, 2048)});
  });

  addEventListener('pagehide', () => {
    if (!token) return;
    void fetch('./api/disconnect', {method: 'POST', keepalive: true, headers: {Authorization: 'Bearer ' + token}}).catch(() => {});
  });
})();
