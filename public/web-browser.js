const GOOGLE = 'https://www.google.com/';
const HOME = {type: 'home', input: '', url: GOOGLE, label: 'Google'};
const URL_SCHEME = /^(?:[a-z][a-z\d+.-]*:\/\/|(?:https?|javascript|vbscript|data|file|blob|mailto|ftp|about|chrome|view-source):)/i;
const BARE_HOST = /^(?:localhost|\[[\da-f:.]+\]|(?:[\p{L}\d](?:[\p{L}\d-]*[\p{L}\d])?\.)+[\p{L}\d](?:[\p{L}\d-]*[\p{L}\d])?\.?)(?::\d+)?(?:[/?#]|$)/iu;

export function webAddress(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw Error('Enter a valid website address.');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw Error('Use an HTTP or HTTPS website address.');
  }
  if (url.username || url.password) {
    throw Error('Remove the username or password from this address.');
  }
  return url;
}

export function webDestination(value) {
  const input = String(value ?? '').trim();
  if (!input) return HOME;
  if (input.length > 4096) throw Error('Keep the address or search under 4,096 characters.');
  const bare = !/\s/u.test(input) && BARE_HOST.test(input);
  if (bare || URL_SCHEME.test(input) || input.startsWith('//')) {
    const local = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::|[/?#]|$)/i.test(input);
    const url = webAddress(bare ? (local ? 'http://' : 'https://') + input : input.startsWith('//') ? 'https:' + input : input);
    return {type: 'site', input, url: url.href, label: url.hostname};
  }
  const url = new URL('/search', GOOGLE);
  url.searchParams.set('q', input);
  return {type: 'search', input, url: url.href, label: 'Google results'};
}

export function canPreview(entry, origin, isolated = false) {
  return entry.type === 'site' && !isolated && entry.url.startsWith('https://') && new URL(entry.url).origin !== origin;
}

export function browserState(data) {
  return data.browserHistory ??= {entries: [{...HOME, preview: false}], index: 0};
}

export function addBrowserEntry(history, entry) {
  const current = history.entries[history.index];
  if (current.url === entry.url && current.type === entry.type) {
    history.entries[history.index] = entry;
    return;
  }
  history.entries = [...history.entries.slice(0, history.index + 1), entry].slice(-40);
  history.index = history.entries.length - 1;
}
