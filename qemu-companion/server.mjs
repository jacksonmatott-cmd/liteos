import {createServer} from 'node:http';
import {connect as openTcp} from 'node:net';
import {createHash,randomBytes,randomUUID,timingSafeEqual} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {WebSocketServer,createWebSocketStream} from 'ws';

const LOCAL = /^(localhost|127\.0\.0\.1)$/;
const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const FILE_ROUTE = new RegExp('^/api/file/('+UUID+')$');
const IDLE = 120000;
const MAX_BYTES = 20 * 1024 * 1024;
const ASSET_NAMES = new Map([
  ['/', ['viewer.html','text/html; charset=utf-8']],
  ['/viewer.js', ['viewer.js','text/javascript; charset=utf-8']],
  ['/viewer.css', ['viewer.css','text/css; charset=utf-8']],
  ['/send', ['send.html','text/html; charset=utf-8']],
  ['/send.js', ['send.js','text/javascript; charset=utf-8']],
]);

export function siteOrigin(value) {
  const url=new URL(value);
  if(url.username||url.password||url.pathname!=='/'||url.search||url.hash||
    url.protocol!=='https:'&&!(url.protocol==='http:'&&LOCAL.test(url.hostname)))throw new Error('Use an HTTPS origin or local development origin.');
  return url.origin;
}

function limit(value) {
  return Number.isSafeInteger(value)&&value>0?Math.min(value,MAX_BYTES):0;
}

function equal(value,expected) {
  if(typeof value!=='string'||value.length!==expected.length)return false;
  const actual=Buffer.from(value);
  return actual.length===expected.length&&timingSafeEqual(actual,Buffer.from(expected));
}

function failure(status,message) {
  return Object.assign(new Error(message),{status});
}

async function bytes(request,max) {
  if(Number(request.headers['content-length'])>max){request.resume();throw failure(413,'This file exceeds the allowed size.');}
  const chunks=[];
  let length=0;
  for await(const chunk of request.iterator({destroyOnReturn:false})){
    length+=chunk.length;
    if(length>max){request.resume();throw failure(413,'This file exceeds the allowed size.');}
    chunks.push(chunk);
  }
  return Buffer.concat(chunks,length);
}

async function jsonBody(request) {
  if(!request.headers['content-type']?.startsWith('application/json'))throw failure(400,'A JSON request is required.');
  let value;
  try{value=JSON.parse((await bytes(request,4096)).toString());}catch(error){
    if(error.status)throw error;
    throw failure(400,'This request is malformed.');
  }
  if(!value||typeof value!=='object'||Array.isArray(value))throw failure(400,'This request is malformed.');
  return value;
}

function fileName(value) {
  let name;
  try{name=decodeURIComponent(String(value||'')).trim();}catch{throw failure(400,'Use a valid filename.');}
  if(!name||name.length>120||/[\u0000-\u001f\u007f\\/:*?"<>|]/.test(name)||/[. ]$/.test(name))throw failure(400,'Use a filename of up to 120 characters.');
  return name;
}

export async function startQemuHost({machine,site,parent,port=8793,publicUrl,onCode=()=>{},clock=Date.now}) {
  const allowedSite=siteOrigin(site);
  const parentSite=parent?' '+siteOrigin(parent):'';
  const origins=new Map();
  const allowURL=value=>{const origin=siteOrigin(value);origins.set(new URL(origin).host,origin);return origin;};
  if(publicUrl)allowURL(publicUrl);
  const assets=new Map(await Promise.all([...ASSET_NAMES].map(async ([route,[file,type]])=>[
    route,{type,content:await readFile(new URL(file,import.meta.url))},
  ])));
  let active=null;
  let pairing;
  let lastFailure=0;
  let failed=0;
  let busy=false;

  function freshCode() {
    pairing={code:randomBytes(10).toString('hex'),expires:clock()+15*60000};
    onCode(pairing.code);
  }

  function dropSession() {
    if(!active)return;
    active.socket?.terminate();
    active=null;
  }

  function expire() {
    const now=clock();
    if(active&&(now-active.seen>IDLE||now>active.expires))dropSession();
    if(active?.incoming&&now>active.incoming.expires)active.incoming=null;
    if(!active&&now>pairing.expires)freshCode();
  }

  const wss=new WebSocketServer({noServer:true,maxPayload:131072,perMessageDeflate:false,
    handleProtocols:protocols=>protocols.has('binary')?'binary':false});
  const server=createServer(async (request,response)=>{
    const origin=origins.get(request.headers.host);
    const send=(status,payload)=>{
      if(response.destroyed)return;
      response.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
      response.end(JSON.stringify(payload));
    };
    response.setHeader('Cache-Control','no-store');
    response.setHeader('X-Content-Type-Options','nosniff');
    response.setHeader('Referrer-Policy','no-referrer');
    response.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=(), clipboard-read=()');
    if(!origin||request.headers.origin&&request.headers.origin!==origin||
        !['GET','HEAD'].includes(request.method)&&request.headers.origin!==origin){
      send(403,{error:'This VM origin is unavailable.'});return;
    }
    let route;
    try{route=new URL(request.url,origin);}catch{send(400,{error:'This VM address is invalid.'});return;}
    if(route.origin!==origin){send(403,{error:'This VM origin is unavailable.'});return;}
    const transferPage=route.pathname==='/send';
    const ancestors=transferPage?"'none'":"'self' "+allowedSite+parentSite;
    response.setHeader('Content-Security-Policy',`default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' ${origin.replace(/^http/,'ws')}; object-src 'none'; base-uri 'none'; frame-ancestors ${ancestors}; form-action 'self'`);
    if(origin.startsWith('https:'))response.setHeader('Strict-Transport-Security','max-age=86400');

    try{
      if(request.method==='GET'){
        const asset=assets.get(route.pathname);
        if(asset){response.writeHead(200,{'Content-Type':asset.type});response.end(asset.content);return;}
        if(/^\/novnc\/(?:core|vendor)(?:\/[\w.-]+)+\.js$/.test(route.pathname)){
          const name=route.pathname.slice('/novnc/'.length);
          if(name.split('/').some(part=>part==='.'||part==='..'))throw failure(404,'Asset unavailable.');
          const content=await readFile(new URL('./node_modules/@novnc/novnc/'+name,import.meta.url)).catch(()=>null);
          if(!content)throw failure(404,'Display module unavailable. Run npm ci in the companion folder.');
          response.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'private, max-age=1800'});
          response.end(content);return;
        }
      }
      expire();
      if(route.pathname==='/api/pair'&&request.method==='POST'){
        if(active)throw failure(409,'Another viewer is paired. Disconnect it first.');
        if(clock()-lastFailure>30000)failed=0;
        if(failed>=8)throw failure(429,'Wait 30 seconds before trying again.');
        const data=await jsonBody(request);
        const code=typeof data.code==='string'?data.code.replace(/[\s-]/g,'').toLowerCase():'';
        if(!equal(code,pairing.code)){
          lastFailure=clock();failed++;
          throw failure(403,'The pairing code did not match.');
        }
        if(active)throw failure(409,'Another viewer just paired.');
        const token=randomBytes(32).toString('base64url');
        active={token,origin,seen:clock(),expires:clock()+8*3600000,limit:limit(data.limit),socket:null,incoming:null,file:null,ticket:null};
        failed=0;
        freshCode();
        send(200,{token,limit:active.limit,machine:machine.state()});return;
      }
      if(route.pathname==='/api/receive'&&request.method==='POST'){
        const session=active,incoming=session?.incoming;
        if(!incoming||incoming.claimed||session.origin!==origin||!equal(request.headers['x-litevm-transfer'],incoming.code))throw failure(403,'The transfer code is invalid or expired.');
        if(session.file)throw failure(409,'Save or discard the staged file first.');
        const name=fileName(request.headers['x-litevm-filename']);
        if(request.headers['content-type']!=='application/octet-stream')throw failure(400,'Select a file to transfer.');
        incoming.claimed=true;
        try{
          const file=await bytes(request,session.limit);
          if(active!==session||session.incoming!==incoming||clock()>incoming.expires)throw failure(409,'The transfer ended. Start a new one from LiteOS.');
          session.file={id:randomUUID(),name,size:file.length,sha256:createHash('sha256').update(file).digest('hex'),bytes:file};
        }finally{if(session.incoming===incoming)session.incoming=null;}
        send(200,{ok:true});return;
      }

      if(!route.pathname.startsWith('/api/'))throw failure(404,'This page is unavailable.');
      const session=active;
      if(!session||session.origin!==origin||!equal(request.headers.authorization,'Bearer '+session.token))throw failure(401,'Pair with the VM companion to continue.');
      session.seen=clock();
      const routeKey=request.method+' '+route.pathname;
      const fileId=FILE_ROUTE.exec(route.pathname)?.[1];
      if(routeKey==='GET /api/status'){
        const file=session.file;
        send(200,{machine:machine.state(),file:file?{id:file.id,name:file.name,size:file.size,sha256:file.sha256}:null});
      }else if(routeKey==='POST /api/disconnect'){
        dropSession();send(200,{});
      }else if(routeKey==='POST /api/machine'){
        if(busy)throw failure(409,'A VM command is already in progress.');
        busy=true;
        try{
          const data=await jsonBody(request);
          if(active!==session)throw failure(401,'The viewer session ended.');
          const state=await machine.action(data.action,data);
          send(200,{machine:state});
        }finally{busy=false;}
      }else if(routeKey==='POST /api/display'){
        const display=machine.display();
        if(!display)throw failure(409,'Prepare the virtual machine before opening its display.');
        if(session.socket)throw failure(409,'The display is already connected.');
        const ticket=randomBytes(24).toString('base64url');
        session.ticket={code:ticket,expires:clock()+15000};
        send(200,{ticket,password:display.password});
      }else if(routeKey==='POST /api/transfer'){
        const state=machine.state();
        if(!session.limit||state.phase!=='running'||state.network!=='internet')throw failure(403,'An online VM and a signed-in profile with file imports are required.');
        if(session.file||session.incoming?.claimed)throw failure(409,'Finish the current transfer first.');
        const code=randomBytes(12).toString('base64url');
        session.incoming={code,expires:clock()+5*60000,claimed:false};
        send(200,{code,url:origin+'/send',limit:session.limit});
      }else if(fileId&&(request.method==='GET'||request.method==='DELETE')){
        const file=session.file;
        if(file?.id!==fileId)throw failure(404,'This staged file is unavailable.');
        if(request.method==='DELETE'){session.file=null;send(200,{ok:true});return;}
        response.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':file.size,'Content-Disposition':'attachment'});
        response.end(file.bytes);
      }else throw failure(404,'This VM command is unavailable.');
    }catch(error){send(error.status||400,{error:error.message.split('\n')[0].slice(0,200)});}
  });

  server.on('upgrade',(request,socket,head)=>{
    expire();
    const origin=origins.get(request.headers.host);
    const session=active;
    const ticket=session?.ticket;
    const protocols=new Set(String(request.headers['sec-websocket-protocol']||'').split(',').map(value=>value.trim()));
    const display=machine.display();
    if(request.url!=='/screen'||!origin||request.headers.origin!==origin||session?.origin!==origin||
       !ticket||ticket.expires<clock()||!protocols.has('binary')||!protocols.has('litevm.'+ticket.code)||session.socket||!display){
      socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');return;
    }
    session.ticket=null;
    wss.handleUpgrade(request,socket,head,websocket=>{
      session.socket=websocket;
      const target=openTcp(display.port,'127.0.0.1');
      const stream=createWebSocketStream(websocket);
      const disconnect=()=>{target.destroy();websocket.terminate();};
      target.on('error',disconnect);
      target.on('close',disconnect);
      stream.on('error',disconnect);
      websocket.on('close',()=>{target.destroy();if(session.socket===websocket)session.socket=null;});
      stream.pipe(target).pipe(stream);
    });
  });
  server.requestTimeout=25000;
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
  const actualPort=server.address().port;
  allowURL('http://127.0.0.1:'+actualPort);
  allowURL('http://localhost:'+actualPort);
  freshCode();
  const interval=setInterval(expire,5000);
  interval.unref();
  return {port:actualPort,allowURL,get pairingCode(){return pairing.code;},
    async close(){clearInterval(interval);dropSession();await new Promise(resolve=>server.close(resolve));await machine.close();},
  };
}
