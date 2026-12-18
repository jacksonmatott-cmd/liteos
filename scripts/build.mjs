import {hydrate,hydrateSources} from './hydrate-games.mjs';
import {hydrateLinux} from './hydrate-linux.mjs';
import {readFile,writeFile,mkdir,readdir,rm,cp} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {crc32,zipStored} from '../public/heroes3/zip.js';
const root=process.cwd(),assets={};
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.json':'application/json','.webmanifest':'application/manifest+json','.txt':'text/plain; charset=utf-8'};
const companionPackages=[
 ['companion','LiteOS-Browser-Companion',['README.md','Start-LiteBrowser.cmd','package.json','package-lock.json','browser.mjs','downloads.mjs','server.mjs','viewer.html','viewer.js','viewer.css']],
 ['qemu-companion','LiteOS-QEMU-Companion',['README.md','Start-LiteVM.cmd','package.json','package-lock.json','cli.mjs','machine.mjs','qmp.mjs','server.mjs','viewer.html','viewer.js','viewer.css','send.html','send.js']],
];
await Promise.all(companionPackages.map(async ([directory,label,files])=>{
 const records=await Promise.all(files.map(async name=>{
  const bytes=await readFile(path.join(root,directory,name));
  return {path:label+'/'+name,file:new Blob([bytes]),crc:(crc32(bytes)^0xffffffff)>>>0};
 }));
 const zip=Buffer.from(await zipStored(records).arrayBuffer());
 assets['/downloads/'+label+'.zip']={type:'application/zip',binary:true,size:zip.length,content:zip.toString('base64'),
  etag:'W/"'+createHash('sha256').update(zip).digest('hex')+'"'};
}));
async function walk(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=path.join(dir,e.name);if(e.isDirectory())await walk(p);else{const bytes=await readFile(p),ext=path.extname(p),binary=['.png','.webp','.ico'].includes(ext);assets['/'+path.relative(path.join(root,'public'),p).split(path.sep).join('/')]={type:types[ext]||'application/octet-stream',etag:'W/"'+createHash('sha256').update(bytes).digest('hex')+'"',size:bytes.length,binary,content:bytes.toString(binary?'base64':'utf8')};}}}
const [,,copyLinuxAssets]=await Promise.all([hydrate(),hydrateSources(),hydrateLinux()]);const heroesLoader=await readFile('.runtime-cache/heroes3/vcmiclient.js','utf8');await walk(path.join(root,'public'));const core=(await readFile('worker/core.js','utf8')).replace(/export /g,'');const api=(await readFile('worker/api.js','utf8')).replace(/^import .+;\n/,'').replace(/export /g,'');const gameRuntime=(await readFile('worker/game-runtime.js','utf8')).replace(/^import .+;\n/,'').replace(/export /g,'').replace('const GAME_RUNTIME = {};','const GAME_RUNTIME = '+await readFile('runtime-manifest.json','utf8')+';').replace('const SOURCE_ARCHIVES = {};','const SOURCE_ARCHIVES = '+await readFile('source-archives.json','utf8')+';').replace('const HEROES_LOADER = "";',()=> 'const HEROES_LOADER = '+JSON.stringify(heroesLoader)+';');const linux=(await readFile('worker/linux-network.js','utf8')).replace(/^export /gm,'');const entry=(await readFile('worker/index.js','utf8')).replace(/^import .+;\n/gm,'').replace('const ASSETS = {};',()=> 'const ASSETS = '+JSON.stringify(assets)+';');
await rm('dist',{recursive:true,force:true});await mkdir('dist/server',{recursive:true});await mkdir('dist/.openai',{recursive:true});await writeFile('dist/server/index.js',core+'\n'+api+'\n'+gameRuntime+'\n'+linux+'\n'+entry);await cp('.openai/hosting.json','dist/.openai/hosting.json');await mkdir('dist/client/runtimes/heroes3',{recursive:true});await cp('.runtime-cache/heroes3','dist/client/runtimes/heroes3',{recursive:true});await mkdir('dist/client/runtimes/sources',{recursive:true});for(const name of Object.keys(JSON.parse(await readFile('source-archives.json','utf8'))))await cp('.runtime-cache/sources/'+name,'dist/client/runtimes/sources/'+name);await copyLinuxAssets('dist/client/runtimes/linux');console.log(`Built LiteOS: ${Object.keys(assets).length} assets, ${Math.round((core+api+entry).length/1024)} KB worker.`);
