import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const store = '.runtime-cache/linux-guest';
const sizeLimit = 25 * 1024 * 1024;
const modules = {
  'libv86.mjs':'v86/build/libv86.mjs',
  'v86.wasm':'v86/build/v86.wasm',
  'v86-fallback.wasm':'v86/build/v86-fallback.wasm',
  'xterm.mjs':'@xterm/xterm/lib/xterm.mjs',
  'xterm.css':'@xterm/xterm/css/xterm.css',
};
const checksum = bytes => createHash('sha256').update(bytes).digest('hex');

export async function hydrateLinux() {
  const manifest = JSON.parse(await readFile('linux-runtime.json','utf8'));
  await mkdir(store, {recursive:true});
  await Promise.all(Object.entries(manifest).map(async ([name, spec]) => {
    if (spec.size > sizeLimit) throw Error('Linux boot file exceeds the static asset limit: '+name);
    const path = store+'/'+name;
    const cached = await readFile(path).catch(() => null);
    if (cached?.length === spec.size && checksum(cached) === spec.sha256) return;
    const response = await fetch(spec.url, {signal:AbortSignal.timeout(120000)});
    if (!response.ok) throw Error('Could not download Linux boot file '+name+' (HTTP '+response.status+').');
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length !== spec.size || checksum(bytes) !== spec.sha256) throw Error('Linux boot file integrity check failed: '+name);
    await writeFile(path, bytes);
  }));
  return async function copyLinuxAssets(destination) {
    await mkdir(destination, {recursive:true});
    await Promise.all([
      ...Object.keys(manifest).map(name => copyFile(store+'/'+name, destination+'/'+name)),
      ...Object.entries(modules).map(([name, path]) => copyFile('node_modules/'+path, destination+'/'+name)),
    ]);
  };
}
