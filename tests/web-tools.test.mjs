import test from 'node:test';
import assert from 'node:assert/strict';
import {addBrowserEntry, browserState, canPreview, webDestination} from '../public/web-browser.js';
import {isWorkerProgram, programKind} from '../public/programs.js';

test('bare domains, local hosts, ports, paths, and explicit HTTP navigate to sites', () => {
  for (const [input, expected] of [
    ['example.org/somewhere?x=1#top', 'https://example.org/somewhere?x=1#top'],
    ['www.example.org.:8443', 'https://www.example.org.:8443/'],
    ['localhost:3000', 'http://localhost:3000/'],
    ['[::1]:4173/index.html', 'http://[::1]:4173/index.html'],
    ['//example.org', 'https://example.org/'],
    ['http://example.org', 'http://example.org/'],
    ['例子.example', 'https://xn--fsqu00a.example/'],
  ]) {
    const result = webDestination(input);
    assert.equal(result.type, 'site');
    assert.equal(result.url, expected);
  }
});

test('Google searches preserve operators, punctuation and Unicode', () => {
  for (const query of ['site:example.org fox + café & tea', 'filetype:pdf', 'hello world']) {
    const result = webDestination(query);
    const url = new URL(result.url);
    assert.equal(result.type, 'search');
    assert.equal(url.origin + url.pathname, 'https://www.google.com/search');
    assert.equal(url.searchParams.get('q'), query);
  }
  assert.equal(webDestination('   ').type, 'home');
});

test('navigation rejects non-web schemes and credentials, and preview honors workspace boundaries', () => {
  for (const value of ['javascript:alert(1)', 'data:text/html,test', 'file:///a', 'view-source:https://example.org', 'https://user:password@example.org']) {
    assert.throws(() => webDestination(value));
  }
  const origin = 'https://liteos.test';
  assert.equal(canPreview(webDestination('https://example.org'), origin), true);
  assert.equal(canPreview(webDestination('https://example.org'), origin, true), false);
  assert.equal(canPreview(webDestination('http://example.org'), origin), false);
  assert.equal(canPreview(webDestination(origin + '/index.html'), origin), false);
  assert.equal(canPreview(webDestination('engine test'), origin), false);
});

test('browser history avoids duplicate destinations and replaces forward entries after navigation', () => {
  const data = {};
  const history = browserState(data);
  const first = webDestination('example.org');
  addBrowserEntry(history, first);
  addBrowserEntry(history, {...first, preview: true});
  assert.equal(history.entries.length, 2);
  assert.equal(history.entries[history.index].preview, true);
  history.index--;
  const next = webDestination('mozilla.org');
  addBrowserEntry(history, next);
  assert.deepEqual(browserState(data).entries.map(entry => entry.url), ['https://www.google.com/', next.url]);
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
