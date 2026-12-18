import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {connect} from 'node:net';
import {once} from 'node:events';
import {Duplex} from 'node:stream';
import {setTimeout as delay} from 'node:timers/promises';
import {V86} from 'v86';
import {WebSocketServer} from 'ws';
import {linuxSearchSession} from '../worker/linux-network.js';

const [assetPath, mode] = process.argv.slice(2);
if (!assetPath) throw Error('Pass the directory containing the Linux boot files.');

function socketFor(destination) {
  const tcp = connect(destination.port, destination.hostname);
  const streams = Duplex.toWeb(tcp);
  return {
    ...streams,
    opened:once(tcp, 'connect'),
    closed:once(tcp, 'close'),
    close:async () => { tcp.destroy(); },
  };
}

const relay = new WebSocketServer({host:'127.0.0.1', port:0});
relay.on('connection', peer => linuxSearchSession(peer, socketFor));
await once(relay, 'listening');
const asset = (name) => ({url:resolve(assetPath, name)});
const emulator = new V86({
  wasm_path:resolve('node_modules/v86/build/v86.wasm'),
  bios:asset('seabios.bin'), vga_bios:asset('vgabios.bin'),
  bzimage:asset('vmlinuz'), initrd:asset('initramfs.gz'),
  cmdline:'console=ttyS0,115200 rdinit=/liteos-init tsc=reliable quiet',
  uart1:true, memory_size:192 * 1024 * 1024, autostart:true, disable_speaker:true,
  net_device:{type:'virtio', dns_method:'static', relay_url:`wisp://127.0.0.1:${relay.address().port}`},
});
const output = ['', ''];
const encoder = new TextEncoder();
for (const channel of [0, 1]) {
  emulator.add_listener(`serial${channel}-output-byte`, byte => {
    output[channel] = (output[channel] + String.fromCharCode(byte)).slice(-40000);
  });
}
async function waitFor(channel, match, waitMs = 55000) {
  const end = Date.now() + waitMs;
  while (Date.now() < end) {
    if (match.test(output[channel])) return output[channel];
    await delay(50);
  }
  throw Error(`Guest did not report ${match}:\n${output[channel]}`);
}
const type = (channel, line) => emulator.serial_send_bytes(channel, encoder.encode(line + '\r'));

try {
  await waitFor(0, /liteos:~# $/);
  type(0, "uname -m; ip -o address show; test -c /dev/fb0 && echo DISPLAY_OK; echo SHELL_OK");
  const shell = await waitFor(0, /\r\nSHELL_OK\r\n/);
  assert.match(shell, /\ri686\r\n|\ni686\r\n/);
  assert.match(shell, /192\.168\.86\.100\/24/);
  assert.match(shell, /\r\nDISPLAY_OK\r\n/);
  await waitFor(1, /Browser ready\./);
  type(1, 'start');
  await waitFor(1, /Opening DuckDuckGo Lite\./);
  type(0, "sleep 3; ps -o args | grep '^/usr/bin/links -g'; echo BROWSER_OK");
  const browser = await waitFor(0, /\r\nBROWSER_OK\r\n/);
  assert.match(browser, /\r\n\/usr\/bin\/links -g/);
  console.log('Linux boot, interactive shell, network device and graphical Links startup passed.');

  if (mode === '--search') {
    type(0, "timeout 25 links -dump -ssl.certificates 2 'https://lite.duckduckgo.com/lite/?q=Alpine+Linux'; echo SEARCH_DONE");
    const result = (await waitFor(0, /\r\nSEARCH_DONE\r\n/, 40000)).split('SEARCH_DONE').at(-2);
    assert.match(result, /alpinelinux\.org|Alpine Linux is a security-oriented/i, result);
    console.log('A live DuckDuckGo Lite search returned Alpine Linux results inside the guest.');
  }
} finally {
  await emulator.destroy();
  for (const peer of relay.clients) peer.terminate();
  relay.close();
}
