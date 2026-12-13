const GOOGLE = 'https://www.google.com';
const HOME = {type: 'home', input: '', url: GOOGLE + '/webhp?igu=1&newwindow=0', label: 'Google'};
const GOOGLE_HOST = /^(?:www\.)?google\.com$/i;
const LOCAL_HOST = /^(?:localhost|127\.0\.0\.1|\[::1\])$/i;
const YOUTUBE_WEB_HOST = /^(?:www\.|m\.)?youtube\.com$/i;
const YOUTUBE_PLAYER_HOST = /^(?:(?:www\.)?youtube-nocookie\.com|youtu\.be)$/i;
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
  const host = url.hostname.replace(/\.$/, '');
  if (!host.startsWith('[') && (host.length > 253 || host.split('.').some(
    label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)
  ))) throw Error('Check the website name for missing or invalid characters.');
  return url;
}

function youtubeTime(value) {
  if (/^\d+$/.test(value)) return Number(value);
  const time = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(value);
  return time ? Number(time[1] || 0) * 3600 + Number(time[2] || 0) * 60 + Number(time[3] || 0) : 0;
}

function youtubeDestination(url) {
  if ((!YOUTUBE_WEB_HOST.test(url.hostname) && !YOUTUBE_PLAYER_HOST.test(url.hostname)) || url.port) return null;
  const [, path, id] = url.pathname.split('/');
  if (url.hostname.endsWith('youtube-nocookie.com') && path !== 'embed') return null;
  const video = url.hostname === 'youtu.be' ? path
    : path === 'watch' ? url.searchParams.get('v')
    : ['shorts', 'live', 'embed'].includes(path) ? id : '';
  if (!/^[\w-]{11}$/.test(video || '')) return null;
  const origin = url.hostname.endsWith('youtube-nocookie.com') ? 'https://www.youtube-nocookie.com' : 'https://www.youtube.com';
  const player = new URL('/embed/' + video, origin);
  const time = youtubeTime(url.searchParams.get('start') || url.searchParams.get('t') || new URLSearchParams(url.hash.slice(1)).get('t') || '');
  if (Number.isSafeInteger(time) && time > 0) player.searchParams.set('start', String(time));
  return player.href;
}

export function webDestination(value) {
  const input = String(value ?? '').trim();
  if (!input) return HOME;
  if (input.length > 4096) throw Error('Keep the address or search under 4,096 characters.');
  const bare = BARE_HOST.test(input);
  const explicit = URL_SCHEME.test(input) || input.startsWith('//');
  const operator = /^(?:site|filetype|intitle|inurl|before|after|related|ext):/i.test(input);
  // Catch malformed addresses before the search fallback.
  if (/^(?:https?:)?\/\/(?:[/?#]|$)|^https?:(?!\/\/)|^:\/\//i.test(input) ||
      ((explicit || bare) && /[\\\r\n\t]/.test(input)) ||
      (!bare && !explicit && !operator && (/^[^\s/?#]+@[^\s/?#]+/.test(input) ||
       /^(?:localhost|[^\s/?#]*\.[^\s/?#]*)(?:[/?#].*)?$/i.test(input) ||
       /^[a-z][\w+.-]*:(?!\s)/i.test(input)))) {
    throw Error('Check the address or enter a search phrase. Use https:// for websites.');
  }
  if (bare || explicit) {
    const local = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::|[/?#]|$)/i.test(input);
    let url = webAddress(bare ? (local ? 'http://' : 'https://') + input : input.startsWith('//') ? 'https:' + input : input);
    if (GOOGLE_HOST.test(url.hostname) && !url.port && url.pathname === '/url') {
      const target = url.searchParams.get('url') || url.searchParams.get('q');
      if (target) url = webAddress(target);
    }
    if (url.protocol === 'http:' && !url.port && !LOCAL_HOST.test(url.hostname)) url.protocol = 'https:';
    if (GOOGLE_HOST.test(url.hostname) && !url.port && ['/', '/webhp', '/search'].includes(url.pathname)) {
      url.protocol = 'https:';
      url.hostname = 'www.google.com';
      url.pathname = url.pathname === '/search' ? '/search' : '/webhp';
      url.searchParams.set('igu', '1');
      url.searchParams.set('newwindow', '0');
      return {type: url.pathname === '/search' ? 'search' : 'home', input, url: url.href, label: 'Google'};
    }
    const video = youtubeDestination(url);
    if (video) return {type: 'video', input, url: video, label: 'YouTube'};
    if (YOUTUBE_WEB_HOST.test(url.hostname) && url.pathname === '/' && !url.port) {
      return {type: 'youtube', input, url: 'https://www.youtube.com/', label: 'YouTube'};
    }
    return {type: 'site', input, url: url.href, label: url.hostname};
  }
  const url = new URL('/search', GOOGLE);
  url.searchParams.set('igu', '1');
  url.searchParams.set('newwindow', '0');
  url.searchParams.set('q', input);
  return {type: 'search', input, url: url.href, label: 'Google'};
}

export function embedIssue(entry, origin, isolated = false) {
  if (isolated) return 'Open Lite Browser from the regular LiteOS desktop to view websites.';
  const url = new URL(entry.url);
  if (url.origin === origin) return 'Use Start to open LiteOS apps.';
  if (url.protocol !== 'https:') return 'Enter an HTTPS address to open this website inside LiteOS.';
  return '';
}

export function companionAddress(value, siteOrigin, entry, bridge = '') {
  let url;
  try { url = new URL(value.trim()); }
  catch { throw new Error('Enter the HTTPS address shown by the Browser Companion.'); }
  const site = new URL(siteOrigin);
  const localPreview = site.protocol === 'http:' && LOCAL_HOST.test(site.hostname) && LOCAL_HOST.test(url.hostname);
  if (url.protocol !== 'https:' && !(localPreview && url.protocol === 'http:')) {
    throw new Error('Enter the HTTPS address shown by the Browser Companion.');
  }
  if (url.origin === siteOrigin || url.username || url.password || url.search || url.hash) {
    throw new Error('Enter a separate companion address without credentials or URL parameters.');
  }
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  const origin=url.origin, address=url.href;
  const params=new URLSearchParams({url: externalAddress(entry)});
  if(bridge){params.set('parent',siteOrigin);params.set('bridge',bridge);}
  url.hash=params.toString();
  return {url:url.href,host:url.hostname,origin,address,bridge};
}

export function externalAddress(entry) {
  const page = new URL(entry.url);
  if (entry.type === 'home') page.href = GOOGLE;
  if (entry.type === 'search') {
    page.searchParams.delete('igu');
    page.searchParams.delete('newwindow');
  }
  if (entry.type === 'video') {
    const video = page.pathname.split('/').at(-1);
    const start = page.searchParams.get('start');
    page.href = 'https://www.youtube.com/watch?v=' + video;
    if (start) page.searchParams.set('t', start);
  }
  return page.href;
}

export function browserState(data) {
  return data.browserHistory ??= {entries: [HOME], index: 0};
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
