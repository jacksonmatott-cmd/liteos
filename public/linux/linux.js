import {V86} from '/runtimes/linux/libv86.mjs';
import {Terminal} from '/runtimes/linux/xterm.mjs';

const $ = selector => document.querySelector(selector);
const media = name => ({url:'/runtimes/linux/'+name});
const encoder = new TextEncoder();
const areas = [$('#shell-panel'), $('#search-panel')];
const tabs = [$('#shell-tab'), $('#search-tab')];
const display = $('#browser-display');
const terminal = new Terminal({
  cols:80, rows:24, fontSize:13, scrollback:900,
  fontFamily:'ui-monospace, SFMono-Regular, Consolas, monospace',
  theme:{background:'#0d1425', foreground:'#e5ecff', cursor:'#a7c9ff'},
});
const keys = {
  tab:['\t', 9], back:['\x1b[D', 37], up:['\x1b[A', 38],
  down:['\x1b[B', 40], space:[' ', 32], enter:['\r', 13],
};
let computer, generation = 0, bootTimer, browserTimer;
let active = 0, state = 'stopped', browser = 'waiting', triedBrowser = false;
let width = 1024, height = 768;

function updateStatus(message, loading = false, overlay = false) {
  $('#status').textContent = message;
  $('#boot-message').textContent = message;
  $('#boot-overlay').hidden = !overlay;
  $('.loader').hidden = !loading;
}

function updateBrowser(next) {
  browser = next;
  const ready = next === 'running';
  $('#browser-typing').hidden = !ready;
  $('#browser-placeholder').hidden = ready;
  $('#open-browser').hidden = !['ready', 'failed'].includes(next);
  display.hidden = !ready;
  $('#browser-message').textContent = {
    waiting:'Waiting for Linux…', ready:'DuckDuckGo Lite is ready to open.',
    starting:'Starting the guest browser…', failed:'The guest browser could not start. Try opening it again.',
    running:'',
  }[next];
  fitDisplay();
}

function sendSerial(channel, value) {
  if (state === 'running') computer?.serial_send_bytes(channel, encoder.encode(value));
}

function fitTerminal() {
  if (active === 0) {
    terminal.options.fontSize = Math.min(16, Math.max(8, Math.floor((areas[0].clientWidth - 18) / 50)));
  }
}

function fitDisplay() {
  if (active !== 1 || display.hidden) return;
  const {clientWidth, clientHeight} = areas[1];
  const scaled = Math.min(width, clientWidth, clientHeight * width / height);
  display.style.setProperty('--display-width', Math.floor(scaled)+'px');
}

function startBrowser() {
  if (state !== 'running' || !['ready', 'failed'].includes(browser)) return;
  triedBrowser = true;
  updateBrowser('starting');
  sendSerial(1, 'start\r');
  clearTimeout(browserTimer);
  browserTimer = setTimeout(() => updateBrowser('failed'), 30000);
}

function maybeStartBrowser() {
  if (active === 1 && !triedBrowser) startBrowser();
}

function selectTab(channel, focus = true) {
  active = channel;
  for (let index = 0; index < tabs.length; index++) {
    tabs[index].setAttribute('aria-selected', String(index === active));
    tabs[index].tabIndex = index === active ? 0 : -1;
    areas[index].hidden = index !== active;
  }
  computer?.mouse_set_enabled(active === 1);
  fitTerminal();
  fitDisplay();
  maybeStartBrowser();
  if (focus && state === 'running') {
    if (channel === 0) terminal.focus();
    else if (browser === 'running') display.focus();
  }
}

terminal.open($('#shell'));
terminal.onData(data => sendSerial(0, data));
for (const [channel, tab] of tabs.entries()) {
  tab.addEventListener('click', () => selectTab(channel));
  tab.addEventListener('keydown', event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const destination = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : 1 - channel;
    selectTab(destination, false);
    tabs[destination].focus();
  });
}
new ResizeObserver(() => {
  fitTerminal();
  fitDisplay();
}).observe($('.workspace'));
display.addEventListener('focus', () => computer?.keyboard_set_enabled(true));
display.addEventListener('blur', () => computer?.keyboard_set_enabled(false));
$('#open-browser').addEventListener('click', startBrowser);
for (const button of document.querySelectorAll('[data-key]')) {
  button.addEventListener('click', () => {
    const [serial, keyCode] = keys[button.dataset.key];
    if (active === 0) {
      sendSerial(0, serial);
      terminal.focus();
    } else if (browser === 'running') {
      void computer?.keyboard_send_keys([keyCode]);
    }
  });
}
$('#browser-typing').addEventListener('submit', async event => {
  event.preventDefault();
  const input = $('#browser-text'), value = input.value;
  if (!computer || browser !== 'running' || !value) return;
  const current = generation, button = $('#type-button');
  button.disabled = true;
  try {
    // Pace input to leave room for the guest's emulated keyboard buffer.
    await computer.keyboard_send_text(value, 6);
    input.value = '';
  } finally {
    button.disabled = false;
    if (generation === current && active === 1) display.focus();
  }
});

async function shutDown(message = 'Linux is off') {
  ++generation;
  clearTimeout(bootTimer);
  clearTimeout(browserTimer);
  state = 'stopped';
  const old = computer;
  computer = null;
  $('#power').disabled = true;
  try { await old?.destroy(); }
  finally {
    $('#power').textContent = 'Start Linux';
    $('#power').disabled = false;
    updateBrowser('waiting');
    updateStatus(message, false, true);
  }
}

function boot() {
  if (state !== 'stopped') return;
  const current = ++generation;
  state = 'starting';
  triedBrowser = false;
  updateBrowser('waiting');
  terminal.reset();
  $('#power').textContent = 'Shut down';
  updateStatus('Starting Alpine Linux…', true, true);
  const scheme = location.protocol === 'https:' ? 'wisps://' : 'wisp://';
  const relayUrl = scheme+location.host+'/api/linux/network';
  const fail = message => {
    if (generation === current) void shutDown(message).catch(console.error);
  };
  try {
    computer = new V86({
      wasm_path:'/runtimes/linux/v86.wasm',
      bios:media('seabios.bin'), vga_bios:media('vgabios.bin'),
      bzimage:media('vmlinuz'), initrd:media('initramfs.gz'),
      cmdline:'console=ttyS0,115200 rdinit=/liteos-init tsc=reliable quiet',
      uart1:true, memory_size:192 * 1024 * 1024, autostart:true,
      screen:{container:display}, disable_speaker:true,
      net_device:{type:'virtio', relay_url:relayUrl, dns_method:'static'},
    });
  } catch {
    fail('Linux could not start. Try starting it again.');
    return;
  }
  computer.keyboard_set_enabled(false);
  computer.mouse_set_enabled(active === 1);
  computer.add_listener('emulator-ready', () => {
    if (generation !== current) return;
    computer.keyboard_set_enabled(false);
    computer.mouse_set_enabled(active === 1);
  });
  bootTimer = setTimeout(() => fail('Linux took too long to start. Try again.'), 75000);
  computer.add_listener('download-error', () => fail('A Linux boot file failed to load. Try starting it again.'));
  computer.add_listener('screen-set-size', ([w, h]) => {
    if (w && h) { width = w; height = h; fitDisplay(); }
  });

  let shellTail = '', output = [], flushing = false;
  computer.add_listener('serial0-output-byte', byte => {
    if (generation !== current) return;
    output.push(byte);
    if (!flushing) {
      flushing = true;
      requestAnimationFrame(() => {
        if (generation === current) terminal.write(new Uint8Array(output));
        output = [];
        flushing = false;
      });
    }
    shellTail = (shellTail + String.fromCharCode(byte)).slice(-50);
    if (state === 'starting' && shellTail.endsWith('liteos:~# ')) {
      clearTimeout(bootTimer);
      state = 'running';
      updateStatus('Running');
      maybeStartBrowser();
    }
  });

  let browserTail = '';
  computer.add_listener('serial1-output-byte', byte => {
    if (generation !== current) return;
    browserTail = (browserTail + String.fromCharCode(byte)).slice(-75);
    if (browserTail.endsWith('Browser ready.')) {
      clearTimeout(browserTimer);
      updateBrowser('ready');
      maybeStartBrowser();
    }
    if (browserTail.endsWith('Opening DuckDuckGo Lite.')) {
      clearTimeout(browserTimer);
      updateBrowser('running');
      if (active === 1) display.focus();
    }
  });
}

$('#power').addEventListener('click', () => {
  if (state === 'stopped') boot();
  else if (state === 'starting' || confirm('Shut down Linux and discard its temporary session files?')) {
    void shutDown().catch(console.error);
  }
});
window.addEventListener('pagehide', () => { if (computer) void shutDown().catch(console.error); });
selectTab(0, false);
boot();
