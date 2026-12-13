import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createServer} from 'node:net';
import {once} from 'node:events';
import {WebSocket} from 'ws';
import {startQemuHost} from '../server.mjs';

test('VM pairing, display tickets, and byte-checked transfers are session scoped',async t=>{
 const tcp=createServer(socket=>{socket.write('RFB 003.008\n');socket.on('error',()=>{});});
 tcp.listen(0,'127.0.0.1');
 await once(tcp,'listening');
 let phase='running';
 let network='internet';
 const machine={state:()=>({phase,network,internetAllowed:true}),
  display:()=>({port:tcp.address().port,password:'test-rfb'}),
  async action(name){if(name!=='shutdown')throw Error('Unavailable test command.');phase='off';return this.state();},
  async close(){await new Promise(resolve=>tcp.close(resolve));},
 };
 let now=Date.now();
 const host=await startQemuHost({machine,port:0,site:'https://liteos.example',clock:()=>now});
 t.after(()=>host.close());
 const origin='http://127.0.0.1:'+host.port;
 const page=await fetch(origin);
 assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'self' https:\/\/liteos\.example/);
 const guestPage=await fetch(origin+'/send');
 assert.match(guestPage.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 const call=(route,{method='GET',data,token,headers={},body}={})=>fetch(origin+'/api/'+route,{
  method,headers:{Origin:origin,...(data!==undefined?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{}),...headers},
  body:data===undefined?body:JSON.stringify(data),
 });
 const post=(route,data,token)=>call(route,{method:'POST',data,token});
 const original=host.pairingCode;
 assert.equal((await call('status')).status,401);
 assert.equal((await call('pair',{method:'POST',data:{code:original},headers:{Origin:'https://other.example'}})).status,403);
 const paired=await post('pair',{code:original,limit:8});
 assert.equal(paired.status,200);
 const {token}=await paired.json();
 assert.notEqual(host.pairingCode,original);
 assert.equal((await post('pair',{code:host.pairingCode})).status,409);

 const display=await (await post('display',{},token)).json();
 const protocols=['binary','litevm.'+display.ticket];
 const endpoint=origin.replace('http:','ws:')+'/screen';
 const wrong=new WebSocket(endpoint,protocols,{origin:'https://other.example'});
 assert.match((await once(wrong,'error'))[0].message,/403/);
 const socket=new WebSocket(endpoint,protocols,{origin});
 const [first]=await once(socket,'message');
 assert.equal(first.toString(),'RFB 003.008\n');
 socket.close();
 await once(socket,'close');
 const reused=new WebSocket(endpoint,protocols,{origin});
 assert.match((await once(reused,'error'))[0].message,/403/);

 const transfer=await (await post('transfer',{},token)).json();
 const payload=Buffer.from([0,46,128,255]);
 const send=(code,name,body=payload)=>call('receive',{method:'POST',body,headers:{
  'Content-Type':'application/octet-stream','X-LiteVM-Transfer':code,'X-LiteVM-Filename':encodeURIComponent(name),
 }});
 assert.equal((await send('wrong','setup.bin')).status,403);
 assert.equal((await send(transfer.code,'../setup.bin')).status,400);
 assert.equal((await send(transfer.code,'setup.bin')).status,200);
 assert.equal((await send(transfer.code,'setup.bin')).status,403);
 const {file}=await (await call('status',{token})).json();
 assert.equal(file.sha256,createHash('sha256').update(payload).digest('hex'));
 assert.equal((await call('file/'+file.id)).status,401);
 assert.deepEqual(Buffer.from(await (await call('file/'+file.id,{token})).arrayBuffer()),payload);
 assert.equal((await call('file/'+file.id,{method:'DELETE',token})).status,200);
 const next=await (await post('transfer',{},token)).json();
 assert.equal((await send(next.code,'large.bin',Buffer.alloc(9))).status,413);
 assert.equal((await (await call('status',{token})).json()).file,null);
 network='offline';
 assert.equal((await post('transfer',{},token)).status,403);
 now+=121000;
 assert.equal((await call('status',{token})).status,401);
 assert.equal((await post('pair',{code:original})).status,403);
 const restricted=await (await post('pair',{code:host.pairingCode,limit:0})).json();
 network='internet';
 assert.equal((await post('transfer',{},restricted.token)).status,403);
});
