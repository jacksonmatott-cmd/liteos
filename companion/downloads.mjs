import {randomUUID} from 'node:crypto';
import {readFile,stat} from 'node:fs/promises';

export const MAX_DOWNLOAD_BYTES = 20 * 1024 * 1024;

export function downloadLimit(value) {
  return Number.isSafeInteger(value) && value > 0 ? Math.min(value, MAX_DOWNLOAD_BYTES) : 0;
}

function validName(value) {
  const name = String(value).replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, '_').trim().replace(/[. ]+$/, '');
  if (name.length <= 120) return name || 'Download';
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot, dot + 18) : '';
  return name.slice(0, 120 - ext.length) + ext;
}

export function createDownloads(maxBytes) {
  const limit = downloadLimit(maxBytes);
  const items = new Map();
  let receiving = false;
  let closed = false;
  let notice = '';

  function reject(download, message) {
    notice = message;
    void download.cancel().catch(() => {});
  }

  async function add(download) {
    if (!limit || closed) return reject(download, 'Sign in to LiteOS to save browser downloads.');
    if (receiving || items.size >= 5) {
      return reject(download, 'Wait for the current download or save a staged file first.');
    }

    receiving = true;
    notice = '';
    const id = randomUUID();
    const entry = {id, name: validName(download.suggestedFilename()), download, size: 0, status: 'receiving'};
    items.set(id, entry);
    const timeout = setTimeout(() => void download.cancel().catch(() => {}), 120000);
    timeout.unref();
    try {
      const path = await download.path();
      const {size} = await stat(path);
      if (closed) return;
      if (size > limit) {
        items.delete(id);
        notice = 'This file exceeds your LiteOS download size limit.';
        await download.delete().catch(() => {});
        return;
      }
      Object.assign(entry, {size, path, status: 'ready'});
    } catch {
      items.delete(id);
      if (!closed) notice = 'The browser download was canceled or incomplete.';
      await download.delete().catch(() => {});
    } finally {
      clearTimeout(timeout);
      receiving = false;
    }
  }

  async function get(id) {
    const entry = items.get(id);
    if (closed || entry?.status !== 'ready') return null;
    const bytes = await readFile(entry.path);
    if (bytes.length !== entry.size || bytes.length > limit) throw new Error('This download changed. Download it again.');
    return bytes;
  }

  async function drop(id) {
    const entry = items.get(id);
    if (entry?.status !== 'ready') return false;
    items.delete(id);
    await entry.download.delete().catch(() => {});
    return true;
  }

  return {
    add, drop, get,
    state: () => ({notice, files: [...items.values()].map(({id,name,size,status}) => ({id,name,size,status}))}),
    close() {
      closed = true;
      for (const {download} of items.values()) void download.cancel().catch(() => {});
      items.clear();
    },
  };
}
