// v86 uses Wisp v1 for TCP payloads. These guest-only addresses map to
// DuckDuckGo endpoints. The client never supplies an outbound hostname.
const LINUX_SEARCH_HOSTS = new Map([
  ['192.0.2.53', 'lite.duckduckgo.com'],
  ['192.0.2.54', 'duckduckgo.com'],
  ['192.0.2.55', 'html.duckduckgo.com'],
  ['192.0.2.56', 'links.duckduckgo.com'],
  ['192.0.2.57', 'www.duckduckgo.com']
]);
const LINUX_STREAM_WINDOW = 16;
const LINUX_MAX_STREAMS = 4;
const LINUX_MAX_FRAME = 64 * 1024;
const LINUX_MAX_BYTES = 10 * 1024 * 1024;
const LINUX_IDLE = 120000;
const linuxDecoder = new TextDecoder();
const LINUX_ASSETS = new Map([
  ['v86.wasm','application/wasm'], ['v86-fallback.wasm','application/wasm'],
  ['libv86.mjs','text/javascript'], ['xterm.mjs','text/javascript'], ['xterm.css','text/css'],
  ['vmlinuz','application/octet-stream'], ['initramfs.gz','application/octet-stream'],
  ['seabios.bin','application/octet-stream'], ['vgabios.bin','application/octet-stream']
]);

export async function linuxRuntime(request, env, url) {
  const type = LINUX_ASSETS.get(url.pathname.slice('/runtimes/linux/'.length));
  if (!type || !env.GAME_ASSETS) return new Response('Not found', {status:404});
  const asset = await env.GAME_ASSETS.fetch(request);
  if (!asset.ok) return asset;
  const headers = new Headers(asset.headers);
  headers.set('Content-Type', type);
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(asset.body, {status:asset.status, headers});
}

function linuxPacket(type, id, size) {
  const packet = new Uint8Array(5 + size);
  const view = new DataView(packet.buffer);
  view.setUint8(0, type);
  view.setUint32(1, id, true);
  return {packet, view};
}

export function linuxDestination(payload) {
  if (payload.length < 4 || payload.length > 18 || payload[0] !== 1) return null;
  const port = new DataView(payload.buffer, payload.byteOffset).getUint16(1, true);
  const hostname = LINUX_SEARCH_HOSTS.get(linuxDecoder.decode(payload.subarray(3)));
  return port === 443 && hostname ? {hostname, port} : null;
}

export function linuxSearchSession(peer, openSocket, idleMs = LINUX_IDLE) {
  const streams = new Map();
  let idle, stopped = false, transferred = 0, openings = 0;

  function send(type, id, data) {
    if (stopped) return;
    const {packet, view} = linuxPacket(type, id, typeof data === 'number' ? (type === 3 ? 4 : 1) : data.length);
    if (type === 3) view.setUint32(5, data, true);
    else if (type === 4) packet[5] = data;
    else packet.set(data, 5);
    try { peer.send(packet); }
    catch { shutdown(); }
  }

  function closeStream(id, reason, notify = true) {
    const stream = streams.get(id);
    if (!stream) return;
    streams.delete(id);
    void stream.socket.close().catch(() => {});
    if (notify) send(4, id, reason);
    touch();
  }

  function shutdown(code = 1000) {
    if (stopped) return;
    stopped = true;
    clearTimeout(idle);
    for (const id of streams.keys()) closeStream(id, 2, false);
    try { peer.close(code); } catch {}
  }

  function touch() {
    clearTimeout(idle);
    if (!stopped && streams.size) {
      idle = setTimeout(() => {
        for (const id of streams.keys()) closeStream(id, 2);
      }, idleMs);
    }
  }

  function count(bytes) {
    transferred += bytes;
    if (transferred > LINUX_MAX_BYTES) shutdown(1008);
    return !stopped;
  }

  async function receive(id, stream) {
    try {
      await stream.socket.opened;
      const reader = stream.socket.readable.getReader();
      try {
        while (streams.get(id) === stream) {
          const {value, done} = await reader.read();
          if (done || streams.get(id) !== stream || !count(value.length)) break;
          for (let start = 0; start < value.length; start += LINUX_MAX_FRAME) {
            send(2, id, value.subarray(start, start + LINUX_MAX_FRAME));
          }
          touch();
        }
      } finally { reader.releaseLock(); }
      closeStream(id, 2);
    } catch { closeStream(id, 3); }
  }

  function connect(id, payload) {
    const destination = linuxDestination(payload);
    if (!destination) { send(4, id, 0x48); return; }
    if (streams.has(id)) { shutdown(1002); return; }
    if (streams.size >= LINUX_MAX_STREAMS || ++openings > 80) { send(4, id, 0x49); return; }
    try {
      const socket = openSocket(destination);
      void socket.closed.catch(() => {});
      const stream = {socket, writer:socket.writable.getWriter(), pending:0, accepted:0, tail:Promise.resolve()};
      streams.set(id, stream);
      touch();
      void receive(id, stream);
    } catch { send(4, id, 0x44); }
  }

  function message(event) {
    if (stopped) return;
    const data = event.data instanceof ArrayBuffer ? new Uint8Array(event.data) : event.data;
    if (!(data instanceof Uint8Array) || data.length < 5 || data.length > LINUX_MAX_FRAME + 5) {
      shutdown(1002);
      return;
    }
    touch();
    const id = new DataView(data.buffer, data.byteOffset).getUint32(1, true);
    if (!id) { shutdown(1002); return; }
    const payload = data.subarray(5);
    if (data[0] === 1) { connect(id, payload); return; }
    if (data[0] === 4) { closeStream(id, 2, false); return; }
    if (data[0] !== 2) { shutdown(1002); return; }
    const stream = streams.get(id);
    if (!stream || !count(payload.length)) return;
    if (++stream.pending > LINUX_STREAM_WINDOW) { closeStream(id, 0x49); return; }
    stream.tail = stream.tail.then(async () => {
      if (streams.get(id) !== stream) return;
      await stream.writer.write(payload);
      stream.pending--;
      if (++stream.accepted % LINUX_STREAM_WINDOW === 0 && streams.get(id) === stream) {
        send(3, id, LINUX_STREAM_WINDOW);
      }
    }).catch(() => closeStream(id, 3));
  }

  peer.addEventListener('message', message);
  peer.addEventListener('close', () => shutdown());
  peer.addEventListener('error', () => shutdown(1011));
  touch();
  send(3, 0, LINUX_STREAM_WINDOW);
  return shutdown;
}

export async function linuxNetwork(request) {
  if (request.method !== 'GET' || request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
    return new Response('A Linux search connection requires WebSocket.', {status:426});
  }
  if (request.headers.get('Origin') !== new URL(request.url).origin) {
    return new Response('Use the Linux app in LiteOS.', {status:403});
  }
  const {connect} = await import('cloudflare:sockets');
  const [client, server] = Object.values(new WebSocketPair());
  server.binaryType = 'arraybuffer';
  server.accept();
  linuxSearchSession(server, destination => connect(destination));
  return new Response(null, {status:101, webSocket:client});
}
