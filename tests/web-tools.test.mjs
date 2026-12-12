import test from 'node:test';
import assert from 'node:assert/strict';
import {addBrowserEntry, browserState, companionAddress, embedIssue, webDestination} from '../public/web-browser.js';
import {isWorkerProgram, programKind} from '../public/programs.js';

test('addresses support public HTTPS, local hosts, ports, paths, and secure upgrades', () => {
  for (const [input, expected] of [
    ['example.org/somewhere?x=1#top', 'https://example.org/somewhere?x=1#top'],
    ['www.example.org.:8443', 'https://www.example.org.:8443/'],
    ['localhost:3000', 'http://localhost:3000/'],
    ['[::1]:4173/index.html', 'http://[::1]:4173/index.html'],
    ['//example.org', 'https://example.org/'],
    ['http://example.org', 'https://example.org/'],
    ['http://example.org:3000', 'http://example.org:3000/'],
    ['例子.example', 'https://xn--fsqu00a.example/'],
  ]) {
    const result = webDestination(input);
    assert.equal(result.type, 'site');
    assert.equal(result.url, expected);
  }
});

test('Google home and searches use the in-window address and preserve the query', () => {
  for (const query of ['site:example.org fox + café & tea', 'filetype:pdf', 'hello world']) {
    const result = webDestination(query);
    const url = new URL(result.url);
    assert.equal(result.type, 'search');
    assert.equal(url.origin + url.pathname, 'https://www.google.com/search');
    assert.equal(url.searchParams.get('igu'), '1');
    assert.equal(url.searchParams.get('q'), query);
  }
  assert.equal(webDestination('   ').type, 'home');
  assert.equal(webDestination('google.com').url, webDestination('').url);
  assert.equal(webDestination('https://google.com/search?q=fox&igu=0').url, 'https://www.google.com/search?q=fox&igu=1&newwindow=0');
});

test('navigation rejects non-web schemes and credentials, and iframes honor workspace boundaries', () => {
  for (const value of ['javascript:alert(1)', 'data:text/html,test', 'file:///a', 'view-source:https://example.org', 'https://user:password@example.org']) {
    assert.throws(() => webDestination(value));
  }
  const origin = 'https://liteos.test';
  assert.equal(embedIssue(webDestination('https://example.org'), origin), '');
  assert.match(embedIssue(webDestination('https://example.org'), origin, true), /regular LiteOS desktop/);
  assert.match(embedIssue(webDestination('http://example.org:3000'), origin), /HTTPS/);
  assert.match(embedIssue(webDestination(origin + '/index.html'), origin), /Start/);
  assert.equal(embedIssue(webDestination('engine test'), origin), '');
});

test('copied Google result links open a validated destination', () => {
  const googleResult = new URL('https://www.google.com/url');
  googleResult.searchParams.set('q', 'http://example.org/results#details');
  assert.equal(webDestination(googleResult.href).url, 'https://example.org/results#details');
  googleResult.searchParams.set('q', 'data:text/html,example');
  assert.throws(() => webDestination(googleResult.href), /HTTP or HTTPS/);
  googleResult.hostname = 'google.com.example.org';
  assert.equal(webDestination(googleResult.href).url, googleResult.href);
});

test('YouTube watch, share, Shorts, and live links open their official player', () => {
  assert.equal(webDestination('youtube.com').type, 'youtube');
  assert.equal(webDestination('https://m.youtube.com').url, 'https://www.youtube.com/');
  for (const input of [
    'https://www.youtube.com/watch?v=M7lc1UVf-VE&t=1m30s',
    'https://youtu.be/M7lc1UVf-VE?t=90',
    'https://youtube.com/shorts/M7lc1UVf-VE#t=90',
    'https://m.youtube.com/live/M7lc1UVf-VE?start=90',
  ]) {
    const video = webDestination(input);
    assert.equal(video.type, 'video');
    assert.equal(video.url, 'https://www.youtube.com/embed/M7lc1UVf-VE?start=90');
  }
  assert.equal(webDestination('https://youtube.com.example.org/watch?v=M7lc1UVf-VE').type, 'site');
  assert.equal(webDestination('https://www.youtube.com/watch?v=missing').type, 'site');
  assert.equal(webDestination('https://www.youtube-nocookie.com/embed/M7lc1UVf-VE').url, 'https://www.youtube-nocookie.com/embed/M7lc1UVf-VE');
});

test('browser history avoids duplicate destinations and replaces forward entries after navigation', () => {
  const data = {};
  const history = browserState(data);
  const first = webDestination('example.org');
  addBrowserEntry(history, first);
  addBrowserEntry(history, webDestination('https://example.org'));
  assert.equal(history.entries.length, 2);
  assert.equal(history.entries[history.index].input, 'https://example.org');
  history.index--;
  const next = webDestination('mozilla.org');
  addBrowserEntry(history, next);
  assert.deepEqual(browserState(data).entries.map(entry => entry.url), [webDestination('').url, next.url]);
  for (let page = 1; page <= 50; page++) addBrowserEntry(history, webDestination(`mozilla.org/${page}`));
  assert.equal(history.entries.length, 40);
  assert.equal(history.index, 39);
});

test('the runner recognizes exact case-insensitive file extensions', () => {
  assert.equal(programKind('app.HTML'), 'html');
  assert.equal(programKind('app.htm'), 'html');
  assert.equal(programKind('hello world.js'), 'javascript');
  assert.equal(programKind('worker.MJS'), 'module');
  assert.equal(programKind('greeting.lite'), 'litescript');
  for (const file of ['setup.exe', 'setup.msi', 'program.bat', 'script.js.txt', 'README', 'file.js ']) {
    assert.equal(programKind(file), null);
  }
  assert.equal(isWorkerProgram(programKind('worker.MJS')), true);
  assert.equal(isWorkerProgram(programKind('app.HTML')), false);
});

test('Full browser keeps the selected site and rejects unsafe or same-origin companion addresses', () => {
  const origin = 'https://liteos.example';
  const remote = 'https://browser.example';
  const entry = webDestination('example.org/test?q=abc');
  const connected = companionAddress(remote, origin, entry);
  assert.equal(connected.host, 'browser.example');
  assert.equal(new URLSearchParams(new URL(connected.url).hash.slice(1)).get('url'), entry.url);
  assert.throws(() => companionAddress(origin + '/program', origin, entry));
  assert.throws(() => companionAddress('http://browser.example', origin, entry));
  assert.throws(() => companionAddress('https://browser.example/?code=example', origin, entry));
  const search = companionAddress(remote, origin, webDestination('hello world'));
  const target = new URL(new URLSearchParams(new URL(search.url).hash.slice(1)).get('url'));
  assert.equal(target.searchParams.get('q'), 'hello world');
  assert.equal(target.searchParams.has('igu'), false);
});

test('malformed hosts, ports and credential-like input stay out of searches', () => {
  for (const input of ['bad..test', 'site.test:xyz', 'example.org:65536', 'https:/example.org',
    'https:///example.org', 'https://-bad.test', 'user:secret@example.org', 'custom:payload']) {
    assert.throws(() => webDestination(input), undefined, input);
  }
  assert.equal(webDestination('example.org/a b').url, 'https://example.org/a%20b');
  assert.equal(webDestination('node.js tutorials').type, 'search');
});

test('manual fallback uses normal watch and search links', async () => {
  const {externalAddress} = await import('../public/web-browser.js');
  assert.equal(externalAddress(webDestination('youtu.be/M7lc1UVf-VE?t=2m')),
    'https://www.youtube.com/watch?v=M7lc1UVf-VE&t=120');
  assert.equal(externalAddress(webDestination('cats & dogs')), 'https://www.google.com/search?q=cats+%26+dogs');
});
