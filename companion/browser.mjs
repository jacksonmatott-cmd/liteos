import {createDownloads,downloadLimit} from './downloads.mjs';

export function webURL(value) {
  if (typeof value !== 'string' || !value.trim() || value.length > 4096) {
    throw new Error('Enter a website or search.');
  }
  const input = value.trim();
  let url;
  if (/^[a-z][\w+.-]*:\/\//i.test(input) || /^https?:/i.test(input)) {
    url = new URL(input);
  } else if (/^(?:[\w-]+\.)+[\w-]+(?::\d+)?(?:[/?#]\S*)?$/i.test(input)) {
    url = new URL('https://' + input);
  } else {
    if (/^(?:javascript|data|file|blob|about|chrome|edge):/i.test(input)) {
      throw new Error('Use an HTTP or HTTPS website address.');
    }
    url = new URL('https://www.google.com/search');
    url.searchParams.set('q', input);
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Use an HTTP or HTTPS address without credentials.');
  }
  return url.href;
}

export function viewportSize(width, height) {
  const clamp = (value, min, max) => Math.max(min, Math.min(max, Math.round(value)));
  if (!Number.isFinite(width) || !Number.isFinite(height)) throw new Error('Invalid browser size.');
  return {width: clamp(width, 280, 1600), height: clamp(height, 220, 1080)};
}

export async function openBrowser({channel, executablePath, headless = false, viewport, maxDownloadBytes = 0}) {
  const {chromium} = await import('playwright-core');
  const browser = await chromium.launch({
    ...(executablePath ? {executablePath} : {channel}),
    headless,
    chromiumSandbox: true,
    timeout: 12000,
  });
  try {
    const limit = downloadLimit(maxDownloadBytes);
    const downloads = createDownloads(limit);
    const context = await browser.newContext({viewport, acceptDownloads: limit > 0});
    const first = await context.newPage();
    first.on('download', downloads.add);
    let active = first;
    let size = viewport;
    let sequence = 0;
    let pixels = null;
    let frame = null;
    let sampling = false;
    let queue = Promise.resolve();

    async function sample() {
      if (sampling || !browser.isConnected()) return;
      const page = active;
      sampling = true;
      try {
        const bytes = await page.screenshot({type: 'jpeg', quality: 70, scale: 'css', timeout: 2500});
        if (page === active && bytes.length <= 1_500_000 && (!pixels || !pixels.equals(bytes))) {
          pixels = bytes;
          frame = {sequence: ++sequence, data: bytes.toString('base64')};
        }
      } catch {
        // Navigation and closing a remote tab can cancel an in-flight capture.
      } finally {
        sampling = false;
      }
    }

    async function show(page) {
      active = page;
      frame = null;
      pixels = null;
      await page.setViewportSize(size);
      void sample();
    }

    function showPopup(page) {
      page.on('download', downloads.add);
      if (context.pages().length > 5) {
        void page.close().catch(() => {});
        return;
      }
      page.on('close', () => {
        const previous = context.pages().at(-1);
        if (page === active && previous) void show(previous).catch(() => {});
      });
      void show(page).catch(() => {});
    }

    context.on('page', showPopup);
    await show(first);
    const timer = setInterval(sample, 140);
    timer.unref();
    browser.on('disconnected', () => clearInterval(timer));

    async function command(action) {
      const page = active;
      switch (action.type) {
        case 'navigate':
          try {
            await page.goto(webURL(action.url), {waitUntil: 'commit', timeout: 12000});
          } catch (error) {
            if (!error.message.startsWith('page.goto: Download is starting')) throw error;
            if (!limit) throw new Error('Sign in to LiteOS and allow imports to save browser downloads.');
          }
          break;
        case 'reload':
          await page.reload({waitUntil: 'commit', timeout: 12000});
          break;
        case 'back':
          if (!await page.goBack({waitUntil: 'commit', timeout: 12000}) && page !== first) await page.close();
          break;
        case 'forward':
          await page.goForward({waitUntil: 'commit', timeout: 12000});
          break;
        case 'resize':
          size = viewportSize(action.width, action.height);
          await page.setViewportSize(size);
          break;
        case 'tap':
          if (!Number.isFinite(action.x) || !Number.isFinite(action.y) || action.x < 0 || action.x > 1 || action.y < 0 || action.y > 1) throw new Error('Invalid pointer position.');
          await page.mouse.click(action.x * (size.width - 1), action.y * (size.height - 1), {
            clickCount: action.count === 2 ? 2 : 1,
            button: action.button === 'right' ? 'right' : 'left',
          });
          break;
        case 'scroll':
          if (!Number.isFinite(action.x) || !Number.isFinite(action.y)) throw new Error('Invalid scroll.');
          if (action.at && Number.isFinite(action.at.x) && Number.isFinite(action.at.y)) {
            const coordinate = value => Math.max(0, Math.min(1, value));
            await page.mouse.move(coordinate(action.at.x) * (size.width - 1), coordinate(action.at.y) * (size.height - 1));
          }
          await page.mouse.wheel(Math.max(-1500, Math.min(1500, action.x)), Math.max(-1500, Math.min(1500, action.y)));
          break;
        case 'key':
          if (typeof action.key !== 'string' || !/^(?:(?:Control|Alt|Shift|Meta)\+)*(?:[A-Za-z0-9]|Enter|Backspace|Delete|Escape|Tab|Home|End|PageDown|PageUp|ArrowLeft|ArrowRight|ArrowUp|ArrowDown|Space)$/.test(action.key)) throw new Error('Unsupported key.');
          await page.keyboard.press(action.key);
          break;
        case 'text':
          if (typeof action.text !== 'string' || action.text.length > 2048) throw new Error('Text must be 2,048 characters or fewer.');
          await page.keyboard.insertText(action.text);
          if (action.submit === true) await page.keyboard.press('Enter');
          break;
        default:
          throw new Error('That browser action is unavailable.');
      }
    }

    return {
      alive: () => browser.isConnected() && !active.isClosed(),
      snapshot: (after) => ({
        sequence,
        image: frame && frame.sequence > after ? frame.data : null,
        width: size.width,
        height: size.height,
        url: /^https?:\/\//.test(active.url()) ? active.url() : '',
        downloads: downloads.state(),
      }),
      downloads,
      run(action) {
        const pending = queue.then(() => command(action));
        queue = pending.catch(() => {});
        return pending;
      },
      close() { clearInterval(timer); downloads.close(); return browser.close(); },
    };
  } catch (error) {
    await browser.close().catch(() => {});
    throw error;
  }
}
