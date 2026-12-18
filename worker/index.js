import {api} from './api.js';
import {ARCLINK_FRAME_ANCESTOR,HttpError,programPolicy,sandboxPolicy} from './core.js';
import {gameRuntime,engineSource} from './game-runtime.js';
import {linuxNetwork,linuxRuntime} from './linux-network.js';
// The build replaces this declaration with the project's static asset bytes.
const ASSETS = {};
const SECURITY={'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin','Permissions-Policy':'camera=(), microphone=(), geolocation=()','X-Frame-Options':'SAMEORIGIN','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; font-src 'self'; media-src 'self' blob:; frame-src 'self' https: blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'"};
const GAME_CSP="default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";
const LINUX_PAGES=new Set(['/linux/','/linux/index.html']);
const EMBED_PATH='/arclink-embed';
const RUNNER_POLICIES={'/sandbox.html':sandboxPolicy(),'/program.html':programPolicy()};
export default {async fetch(request,env,ctx){const url=new URL(request.url),p=url.pathname;let response;try{
 if(p==='/api/linux/network')return await linuxNetwork(request);
 if(!['GET','HEAD'].includes(request.method)&&!p.startsWith('/api/'))throw new HttpError(405,'Method not allowed.');
 if(p==='/api/runtime/heroes3/vcmiclient.js')response=await gameRuntime(request,env,ctx);
 else if(p.startsWith('/runtimes/sources/'))response=await engineSource(request,env,ctx);
 else if(p.startsWith('/api/'))response=await api(request,env,ctx);
 else if(p.startsWith('/runtimes/heroes3/'))response=await gameRuntime(request,env,ctx);
 else if(p.startsWith('/runtimes/linux/'))response=await linuxRuntime(request,env,url);
 else{const route=p==='/'||p==='/game-mode'||p===EMBED_PATH?'/index.html':p==='/heroes3/'?'/heroes3/index.html':p==='/linux/'?'/linux/index.html':p,asset=ASSETS[route];const policy=Object.hasOwn(RUNNER_POLICIES,route)?RUNNER_POLICIES[route]:null;response=asset?assetResponse(request,asset,policy?{'Content-Security-Policy':policy,'Cross-Origin-Resource-Policy':'same-origin'}:{}):new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}});}

 }catch(e){if(!(e instanceof HttpError))console.error('LiteOS request failed',e.message);response=Response.json({error:e instanceof HttpError?e.message:'LiteOS could not complete this request. Please retry.'},{status:e.status||500,headers:{'Cache-Control':'no-store'}});}
 const headers=new Headers(response.headers);for(const[k,v]of Object.entries(SECURITY))if(!headers.has(k))headers.set(k,v);
 if(p===EMBED_PATH&&response.ok){
  headers.set('Content-Security-Policy',SECURITY['Content-Security-Policy'].replace("frame-ancestors 'self'",'frame-ancestors '+ARCLINK_FRAME_ANCESTOR));
  headers.delete('X-Frame-Options');
 }
 if(Object.hasOwn(RUNNER_POLICIES,p))headers.delete('X-Frame-Options');
 if(LINUX_PAGES.has(p)&&response.ok){
  const socket=(url.protocol==='https:'?'wss://':'ws://')+url.host+'/api/linux/network';
  headers.set('Content-Security-Policy',GAME_CSP.replace("connect-src 'self'","connect-src 'self' "+socket).replace("frame-ancestors 'self'","frame-ancestors 'self' "+ARCLINK_FRAME_ANCESTOR));
  headers.set('Cross-Origin-Resource-Policy','same-origin');
  headers.delete('X-Frame-Options');
 }
 if(p==='/game-mode'||p.startsWith('/heroes3/')||p.startsWith('/runtimes/heroes3/')||p==='/api/runtime/heroes3/vcmiclient.js'){headers.set('Cross-Origin-Opener-Policy','same-origin');headers.set('Cross-Origin-Embedder-Policy','require-corp');headers.set('Cross-Origin-Resource-Policy','same-origin');}
 if(p.startsWith('/heroes3/')||p.startsWith('/runtimes/heroes3/')||p==='/api/runtime/heroes3/vcmiclient.js')headers.set('Content-Security-Policy',GAME_CSP);
 if(p==='/downloads/LiteOS-Browser-Companion.zip')headers.set('Content-Disposition','attachment; filename="LiteOS-Browser-Companion.zip"');
 if(p==='/downloads/LiteOS-QEMU-Companion.zip')headers.set('Content-Disposition','attachment; filename="LiteOS-QEMU-Companion.zip"');
 if(new URL(request.url).protocol==='https:')headers.set('Strict-Transport-Security','max-age=31536000');return new Response(request.method==='HEAD'?null:response.body,{status:response.status,headers});}};

export function assetResponse(request,asset,extra={}){const headers={'Content-Type':asset.type,'Cache-Control':'private,max-age=0,must-revalidate',...extra};if(asset.etag)headers.ETag=asset.etag;const match=request.headers.get('If-None-Match');if(asset.etag&&match&&match.split(',').some(tag=>tag.trim()==='*'||tag.trim().replace(/^W\//,'')===asset.etag.replace(/^W\//,'')))return new Response(null,{status:304,headers});if(asset.size!==undefined)headers['Content-Length']=String(asset.size);if(request.method==='HEAD')return new Response(null,{headers});return new Response(asset.binary?Uint8Array.from(atob(asset.content),c=>c.charCodeAt(0)):asset.content,{headers});}
