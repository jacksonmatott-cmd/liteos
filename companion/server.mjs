import {createServer} from 'node:http';
import {randomBytes, timingSafeEqual} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {parseArgs} from 'node:util';
import {pathToFileURL} from 'node:url';
import {openBrowser, viewportSize} from './browser.mjs';
import {downloadLimit} from './downloads.mjs';

const LOCAL = /^(?:localhost|127\.0\.0\.1|\[::1\])$/i;
const TUNNEL = /^[a-z0-9-]+\.trycloudflare\.com$/i;
const DEFAULT_SITE = 'https://liteos-desktop.jacksonmatott.chatgpt.site';
const IDLE_MS = 90000;
const FILES = new Map([
  ['/', ['viewer.html', 'text/html; charset=utf-8']],
  ['/viewer.js', ['viewer.js', 'text/javascript; charset=utf-8']],
  ['/viewer.css', ['viewer.css', 'text/css; charset=utf-8']],
]);

function address(input) {
  const url = new URL(input);
  if (url.username || url.password || (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL.test(url.hostname)))) {
    throw new Error('Use an HTTPS origin or a local development origin.');
  }
  if (url.pathname !== '/' || url.search || url.hash) throw new Error('Enter just the site origin.');
  return url;
}

function requestOrigin(host, publicURL) {
  if (typeof host !== 'string' || !/^[a-z0-9.[\]:-]+$/i.test(host)) return '';
  const url = new URL('http://' + host);
  if (LOCAL.test(url.hostname)) return url.origin;
  if (TUNNEL.test(url.hostname) && !url.port) return 'https://' + url.host;
  if (url.host === publicURL?.host) return publicURL.origin;
  return '';
}

function equal(value, expected) {
  if (typeof value !== 'string' || value.length !== expected.length) return false;
  const bytes = Buffer.from(value);
  return bytes.length === expected.length && timingSafeEqual(bytes, Buffer.from(expected));
}

async function body(request) {
  if (!request.headers['content-type']?.startsWith('application/json')) throw new Error('Expected a JSON request.');
  const chunks = [];
  let bytes = 0;
  for await (const piece of request) {
    bytes += piece.length;
    if (bytes > 8192) throw new Error('This request is too large.');
    chunks.push(piece);
  }
  const value = JSON.parse(Buffer.concat(chunks).toString());
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid browser request.');
  return value;
}

export async function startCompanion({
  site = DEFAULT_SITE, parent, port = 8791, publicUrl, channel = 'auto',
  open = async (viewport,maxDownloadBytes) => {
    const options={viewport,maxDownloadBytes};
    if(channel!=='auto')return openBrowser({...options,channel});
    try{return await openBrowser({...options,channel:'msedge'});}
    catch{return openBrowser({...options,channel:'chrome'});}
  },
} = {}) {
  const siteOrigin = address(site).origin;
  const parentOrigin = parent ? ' ' + address(parent).origin : '';
  const publicURL = publicUrl ? address(publicUrl) : null;
  const pairingCode = randomBytes(10).toString('hex');
  let active = null;
  let failed = 0;
  let lastFailure = 0;
  const assets = new Map(await Promise.all([...FILES].map(async ([route, [file, type]]) => [
    route, {type, contents: await readFile(new URL(file, import.meta.url))},
  ])));

  async function closeSession(session) {
    if (active === session) active = null;
    await session?.browser?.close().catch(() => {});
  }

  const timer = setInterval(() => {
    if (active && (Date.now() - active.seen > IDLE_MS || (active.browser && !active.browser.alive()))) void closeSession(active);
  }, 5000);
  timer.unref();

  const server = createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    response.setHeader('Content-Security-Policy',
      "default-src 'self'; img-src data:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self' " + siteOrigin + parentOrigin);
    const send = (status, value) => {
      if (response.destroyed) return;
      response.writeHead(status, {'Content-Type': 'application/json; charset=utf-8'});
      response.end(JSON.stringify(value));
    };

    try {
      const origin = requestOrigin(request.headers.host, publicURL);
      if (!origin || (request.headers.origin && request.headers.origin !== origin)) {
        send(403, {error: 'This browser origin is unavailable.'});
        return;
      }
      const url = new URL(request.url, origin);
      const asset = assets.get(url.pathname);
      if (asset && request.method === 'GET') {
        response.writeHead(200, {'Content-Type': asset.type});
        response.end(asset.contents);
        return;
      }

      if (url.pathname === '/api/pair' && request.method === 'POST') {
        if (Date.now() - lastFailure > 30000) failed = 0;
        if (failed >= 10) {
          send(429, {error: 'Wait 30 seconds, then try the pairing code again.'});
          return;
        }
        const data = await body(request);
        const code = typeof data.code === 'string' ? data.code.replace(/[\s-]/g, '').toLowerCase() : '';
        if (!equal(code, pairingCode)) {
          failed++;
          lastFailure = Date.now();
          send(403, {error: 'The pairing code did not match.'});
          return;
        }
        if (active) {
          send(409, {error: 'The browser is already paired. Disconnect the other viewer or restart the companion.'});
          return;
        }
        const viewport = viewportSize(data.width, data.height);
        const session = {token: randomBytes(32).toString('base64url'), seen: Date.now(), browser: null, pending: 0};
        active = session;
        try {
          session.browser = await open(viewport,downloadLimit(data.maxDownloadBytes));
          if (active !== session || response.destroyed) {
            await closeSession(session);
            return;
          }
          send(200, {token: session.token, downloads: !!downloadLimit(data.maxDownloadBytes)});
        } catch {
          await closeSession(session);
          send(503, {error: 'Could not start the browser. Check that the selected Edge or Chrome is installed.'});
        }
        return;
      }

      const isFrame = url.pathname === '/api/frame' && request.method === 'GET';
      const isAction = url.pathname === '/api/action' && request.method === 'POST';
      const isDisconnect = url.pathname === '/api/disconnect' && request.method === 'POST';
      const downloadId = /^\/api\/downloads\/([a-f0-9-]{36})$/.exec(url.pathname)?.[1];
      const isDownload = downloadId && ['GET','DELETE'].includes(request.method);
      if (!isFrame && !isAction && !isDisconnect && !isDownload) {
        send(404, {error: 'This companion address is unavailable.'});
        return;
      }
      const session = active;
      if (!session?.browser || !equal(request.headers.authorization, 'Bearer ' + session.token)) {
        send(401, {error: 'Pair with your companion to continue.'});
        return;
      }
      session.seen = Date.now();
      if (isFrame) {
        const after = Number(url.searchParams.get('after'));
        send(200, session.browser.snapshot(Number.isSafeInteger(after) ? after : 0));
      } else if (isDisconnect) {
        await closeSession(session);
        send(200, {});
      } else if (isDownload) {
        const downloads=session.browser.downloads;
        if(request.method==='DELETE'){
          if(!await downloads?.drop(downloadId))send(404,{error:'This download is unavailable.'});
          else send(200,{ok:true});
        }else{
          const bytes=await downloads?.get(downloadId);
          if(active!==session||!bytes){send(404,{error:'This download is unavailable.'});return;}
          response.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':bytes.length});
          response.end(bytes);
        }
      } else {
        if (session.pending >= 8) {
          send(429, {error: 'The browser is busy. Try the action again.'});
          return;
        }
        session.pending++;
        try {
          const action = await body(request);
          if (active !== session) throw new Error('The browser session ended.');
          await session.browser.run(action);
          send(200, {});
        } finally {
          session.pending--;
        }
      }
    } catch (error) {
      const detail = error.message.split('\n')[0].slice(0, 250);
      send(400, {error: detail || 'The browser could not complete that action.'});
    }
  });

  server.requestTimeout = 20000;
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '127.0.0.1', resolve);
    });
  } catch (error) {
    clearInterval(timer);
    throw error;
  }
  return {
    port: server.address().port,
    pairingCode,
    async close() {
      clearInterval(timer);
      const stopped = new Promise(resolve => server.close(resolve));
      await closeSession(active);
      await stopped;
    },
  };
}

async function main() {
  const {values} = parseArgs({options: {
    site: {type: 'string', default: DEFAULT_SITE},
    parent: {type: 'string'},
    port: {type: 'string', default: '8791'},
    browser: {type: 'string', default: 'auto'},
    'public-url': {type: 'string'},
    tunnel: {type: 'boolean', default: false},
  }});
  if (!['msedge', 'chrome','auto'].includes(values.browser)) throw new Error('Choose --browser auto, msedge, or chrome.');
  const port = Number(values.port);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Choose a port from 1024 to 65535.');
  const host = await startCompanion({site: values.site, parent:values.parent, port, channel: values.browser, publicUrl: values['public-url']});
  const local = 'http://127.0.0.1:' + host.port;
  console.log('LiteOS Browser Companion is running at ' + local);
  console.log('Pairing code: ' + host.pairingCode.match(/.{4}/g).join('-'));
  if (values['public-url']) console.log('Companion address: ' + address(values['public-url']).origin);
  const tunnel = values.tunnel ? spawn('cloudflared', ['tunnel', '--url', local], {windowsHide: true}) : null;
  if (tunnel) {
    let output = '';
    let reported = false;
    const read = chunk => {
      output = (output + chunk.toString()).slice(-3000);
      const found = output.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
      if (found && !reported) {
        reported = true;
        console.log('Companion address: ' + found[0]);
      }
    };
    tunnel.stdout.on('data', read);
    tunnel.stderr.on('data', read);
    tunnel.on('error', () => console.error('Install Cloudflare cloudflared and restart with --tunnel, or use your own HTTPS tunnel.'));
    tunnel.on('exit', () => { if (!reported) console.error('The tunnel did not start. Check the cloudflared configuration.'); });
  } else if (!values['public-url']) {
    console.log('For access from the hosted LiteOS site, provide a trusted HTTPS tunnel or start with --tunnel.');
  }
  console.log('Leave this window open while browsing. Press Ctrl+C to stop.');
  const stop = async () => {
    tunnel?.kill();
    await host.close();
    process.exit(0);
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
