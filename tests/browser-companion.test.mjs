import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {startCompanion} from '../companion/server.mjs';
import {webURL} from '../companion/browser.mjs';
import {createDownloads} from '../companion/downloads.mjs';

test('the companion requires pairing and accepts controls only inside one authenticated session', async () => {
  const controls = [];
  let closed = 0;
  const site = 'https://liteos.example';
  const host = await startCompanion({port:0,site,open:async viewport => {
    assert.deepEqual(viewport,{width:360,height:480});
    return {
      alive:()=>true,
      snapshot:after=>({sequence:1,image:after>=1?null:'c2NyZWVu',url:'https://example.org/'}),
      run:async action=>{controls.push(action);},
      close:async ()=>{closed++;},
    };
  }});
  try {
    const base = 'http://127.0.0.1:' + host.port;
    const post = (route, body, headers={}) => fetch(base + '/api/' + route, {
      method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body),
    });
    const viewer = await fetch(base);
    assert.match(viewer.headers.get('content-security-policy'),/frame-ancestors 'self' https:\/\/liteos\.example/);
    const pair = {code:host.pairingCode,width:360,height:480};
    assert.equal((await post('pair',pair,{Origin:'https://another.example'})).status,403);
    assert.equal((await post('pair',{...pair,code:'0000'})).status,403);
    assert.equal((await fetch(base + '/api/frame')).status,401);
    const paired = await post('pair',pair,{Origin:base});
    assert.equal(paired.status,200);
    const {token} = await paired.json();
    assert.equal((await post('pair',pair)).status,409);
    const auth = {Authorization:'Bearer ' + token};
    const navigation = {type:'navigate',url:'https://example.org/'};
    assert.equal((await post('action',navigation)).status,401);
    assert.equal((await post('action',navigation,auth)).status,200);
    assert.deepEqual(controls,[navigation]);
    assert.equal((await (await fetch(base + '/api/frame?after=1',{headers:auth})).json()).image,null);
    assert.equal((await post('disconnect',{},auth)).status,200);
    assert.equal((await post('action',navigation,auth)).status,401);
    assert.equal(closed,1);
  } finally {
    await host.close();
  }
});

test('the remote address bar accepts web addresses and uses genuine Google searches', () => {
  assert.equal(webURL('http://example.org/page'),'http://example.org/page');
  assert.equal(webURL('example.org/page'),'https://example.org/page');
  assert.equal(new URL(webURL('test query')).searchParams.get('q'),'test query');
  assert.throws(()=>webURL('file:///test.txt'));
  assert.throws(()=>webURL('https://user:secret@example.org'));
});

test('only signed-in downloads within the session limit are staged and removable', async t => {
  const folder=await mkdtemp(join(tmpdir(),'liteos-download-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  async function fixture(name,bytes){
    const path=join(folder,name);
    await writeFile(path,bytes);
    const state={canceled:false,deleted:false};
    return {state,suggestedFilename:()=>name,path:async()=>path,
      cancel:async()=>{state.canceled=true;},delete:async()=>{state.deleted=true;await rm(path);}};
  }
  const guest=createDownloads(0);
  const guestFile=await fixture('guest.bin','guest');
  await guest.add(guestFile);
  assert.equal(guestFile.state.canceled,true);
  assert.equal(guest.state().files.length,0);
  const downloads=createDownloads(8);
  const oversize=await fixture('large.bin','more than eight bytes');
  await downloads.add(oversize);
  assert.equal(oversize.state.deleted,true);
  assert.match(downloads.state().notice,/size limit/);
  const file=await fixture('binary.bin',Buffer.from([0,255,1]));
  await downloads.add(file);
  const [staged]=downloads.state().files;
  assert.deepEqual({...staged,id:undefined},{id:undefined,name:'binary.bin',size:3,status:'ready'});
  assert.deepEqual(await downloads.get(staged.id),Buffer.from([0,255,1]));
  assert.equal(await downloads.drop(staged.id),true);
  assert.equal(await downloads.get(staged.id),null);
  assert.equal(file.state.deleted,true);
});
