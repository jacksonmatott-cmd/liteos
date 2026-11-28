import test from 'node:test';
import assert from 'node:assert/strict';
import {addBrowserEntry, browserState, embedIssue, webDestination} from '../public/web-browser.js';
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
  assert.equal(webDestination('https://google.com/search?q=fox&igu=0').url, 'https://www.google.com/search?q=fox&igu=1');
});

test('navigation rejects non-web schemes and credentials, and iframes honor workspace boundaries', () => {
  for (const value of ['javascript:alert(1)', 'data:text/html,test', 'file:///a', 'view-source:https://example.org', 'https://user:password@example.org']) {
    assert.throws(() => webDestination(value));
  }
  const origin = 'https://liteos.test';
  assert.equal(embedIssue(webDestination('https://example.org'), origin), '');
  assert.match(embedIssue(webDestination('https://example.org'), origin, true), /regular LiteOS desktop/);
  assert.match(embedIssue(webDestination('http://example.org'), origin), /HTTPS/);
  assert.match(embedIssue(webDestination(origin + '/index.html'), origin), /Start/);
  assert.equal(embedIssue(webDestination('engine test'), origin), '');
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
