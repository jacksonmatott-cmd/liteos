export const HISTORY_PER_FILE = 5;
export const HISTORY_BUDGET = 12 * 1048576;

export function fileUsage(files) {
  return files.reduce((sum, file) =>
    sum + (file.size || 0) + (file.versions || []).reduce((bytes, version) => bytes + version.size, 0), 0);
}

export function preserveVersion(files, file, content, time, quota) {
  const size = file.size || 0;
  if (file.kind !== 'file' || size > 1048576 || (!file.blob && (file.content || '') === content)) return;
  const nextSize = new TextEncoder().encode(content).byteLength;
  if (fileUsage(files) + nextSize > quota) return;
  const copy = {
    id: crypto.randomUUID(), size, mime: file.mime, content: file.content,
    blob: file.blob || null, modified_at: file.modified_at, saved_at: time,
  };
  file.versions = [copy, ...(file.versions || [])].slice(0, HISTORY_PER_FILE);
  const history = files.flatMap(owner => (owner.versions || []).map(version => ({owner, version})));
  history.sort((a,b)=>a.version.saved_at-b.version.saved_at);
  let bytes = history.reduce((sum, item) => sum + item.version.size, 0);
  for (const {owner, version} of history) {
    if (bytes <= HISTORY_BUDGET) break;
    owner.versions = owner.versions.filter(item => item.id !== version.id);
    bytes -= version.size;
  }
}

export function visibleFile(entry) {
  if (!entry.versions) return entry;
  const {versions,...file} = entry;
  return {...file,versionCount:versions.length};
}

export function restoredName(name) {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0,dot) + ' (restored)' + name.slice(dot) : name + ' (restored)';
}
