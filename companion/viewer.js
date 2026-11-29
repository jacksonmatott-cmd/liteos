(() => {
  'use strict';

  const $ = selector => document.querySelector(selector);
  const pair = $('#pair');
  const connected = $('#connected');
  const address = $('#address');
  const screen = $('#screen');
  const frame = $('#frame');
  const status = $('#status');
  const initialURL = new URLSearchParams(location.hash.slice(1)).get('url') || 'https://www.google.com/';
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
      const result = await request('pair', {code: code.value, ...dimensions()}, '', AbortSignal.timeout(17000));
      code.value = '';
      token = result.token;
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
