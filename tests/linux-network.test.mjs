import assert from 'node:assert/strict';
import {test} from 'node:test';
import {setImmediate} from 'node:timers/promises';
import {linuxDestination,linuxNetwork,linuxSearchSession} from '../worker/linux-network.js';

function packet(type, id, payload = []) {
  const bytes = new Uint8Array(5 + payload.length);
  bytes[0] = type;
  new DataView(bytes.buffer).setUint32(1, id, true);
  bytes.set(payload, 5);
  return bytes;
}

function destination(address, port = 443, protocol = 1) {
  return Uint8Array.of(protocol, port & 255, port >> 8, ...new TextEncoder().encode(address));
}

class Peer extends EventTarget {
  frames = [];
  send(value) { this.frames.push([...value]); }
  close(code) { this.code = code; }
  receive(data) { this.dispatchEvent(new MessageEvent('message', {data:data.buffer})); }
}

test('maps guest addresses only to the intended DuckDuckGo HTTPS destinations', () => {
  assert.deepEqual(linuxDestination(destination('192.0.2.53')), {hostname:'lite.duckduckgo.com',port:443});
  assert.deepEqual(linuxDestination(destination('192.0.2.54')), {hostname:'duckduckgo.com',port:443});
  for (const payload of [
    destination('lite.duckduckgo.com'), destination('127.0.0.1'), destination('192.0.2.58'),
    destination('192.0.2.53',80), destination('192.0.2.53',443,2), new Uint8Array(3),
  ]) assert.equal(linuxDestination(payload), null);
});

test('the relay rejects standard HTTP and WebSockets from other sites', async () => {
  const url = 'https://liteos.test/api/linux/network';
  assert.equal((await linuxNetwork(new Request(url))).status, 426);
  assert.equal((await linuxNetwork(new Request(url, {headers:{Upgrade:'websocket',Origin:'https://other.test'}}))).status, 403);
});

test('Wisp forwards bidirectional bytes and releases the socket when the browser closes', async t => {
  const peer = new Peer();
  const written = [];
  let controller, closeCount = 0;
  const close = linuxSearchSession(peer, address => {
    assert.deepEqual(address, {hostname:'lite.duckduckgo.com',port:443});
    return {
      opened:Promise.resolve(), closed:Promise.resolve(),
      readable:new ReadableStream({start(value) { controller = value; }}),
      writable:new WritableStream({write(value) { written.push([...value]); }}),
      close:async () => { closeCount++; controller.close(); },
    };
  });
  t.after(close);
  assert.deepEqual(peer.frames, [[3,0,0,0,0,16,0,0,0]]);
  peer.receive(packet(1,6,destination('127.0.0.1')));
  assert.deepEqual(peer.frames.at(-1), [4,6,0,0,0,0x48]);
  peer.receive(packet(1,7,destination('192.0.2.53')));
  peer.receive(packet(2,7,[16,3,1]));
  controller.enqueue(new Uint8Array([16,3,3]));
  await setImmediate();
  assert.deepEqual(written, [[16,3,1]]);
  assert.deepEqual(peer.frames.at(-1), [2,7,0,0,0,16,3,3]);
  peer.dispatchEvent(new Event('close'));
  assert.equal(closeCount, 1);
  assert.equal(peer.code, 1000);
});
