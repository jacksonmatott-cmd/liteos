export const MAX_PROGRAM_BYTES = 1024 * 1024;

export function programKind(name) {
  const extension = /\.([^.]+)$/.exec(String(name))?.[1].toLowerCase();
  switch (extension) {
    case 'html':
    case 'htm': return 'html';
    case 'js': return 'javascript';
    case 'mjs': return 'module';
    case 'wasm': return 'wasm';
    case 'lite': return 'litescript';
    default: return null;
  }
}

export function isWorkerProgram(kind) {
  return kind === 'javascript' || kind === 'module' || kind === 'wasm';
}

export function isAppFile(name) {
  return Boolean(programKind(name) || /\.liteapp$/i.test(name));
}

export const PROGRAM_DEMO = `const names = ['Avery', 'Jordan', 'Morgan'];
console.log('Hello from a JavaScript file running in LiteOS!');
for (const name of names) console.log('Welcome, ' + name + '.');
console.log({ guests: names.length, sum: 21 + 21 });
`;
