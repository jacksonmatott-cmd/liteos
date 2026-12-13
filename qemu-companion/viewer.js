import RFB from './novnc/core/rfb.js';

const $=selector=>document.querySelector(selector);
const args=new URLSearchParams(location.hash.slice(1));
const bridge=args.get('bridge');
const parentOrigin=args.get('parent');
const linked=parent!==window&&/^https?:\/\//.test(parentOrigin||'')&&/^[a-f0-9-]{36}$/.test(bridge||'');
const screen=$('#screen');
const keys={Escape:0xff1b,F2:0xffbf,F12:0xffc9,ArrowUp:0xff52,ArrowDown:0xff54,Enter:0xff0d};
let permissions=null;
let token='';
let machine=null;
let file=null;
let fileLimit=0;
let pendingSave=null;
let connection=null;
let connecting=false;
let connected=false;
let retryDisplay=false;
let zoomed=false;
let pollTimer;
let errorCount=0;
let noticeTimer;
let lastActivity=0;

function notice(text='') {
  clearTimeout(noticeTimer);
  const item=$('#notice');
  item.hidden=!text;
  item.textContent=text;
  if(text)noticeTimer=setTimeout(()=>{item.hidden=true;},6500);
}

function toLiteOS(type,data={}) {
  if(linked)parent.postMessage({type,bridge,...data},parentOrigin);
}

addEventListener('message',event=>{
  const data=event.data;
  if(!linked||event.source!==parent||event.origin!==parentOrigin||data?.bridge!==bridge)return;
  if(data.type==='liteos:vm-capabilities'){
    permissions={connect:data.connect===true,limit:Number(data.maxDownloadBytes)||0};
    $('#pair-submit').disabled=!permissions.connect;
    if(!permissions.connect&&token)void disconnect();
    return;
  }
  if(data.type!=='liteos:vm-file-result'||data.id!==pendingSave)return;
  pendingSave=null;
  if(data.ok){
    void discardFile(data.id);
    notice('File saved to your LiteOS Downloads.');
  }else notice(data.error||'LiteOS could not save this file.');
  drawFile();
});
toLiteOS('liteos:vm-ready');
if(!linked)notice('Open LiteVM from a signed-in LiteOS profile.');

async function api(path,body,authorization=token) {
  const headers={};
  if(authorization)headers.Authorization='Bearer '+authorization;
  if(body!==undefined)headers['Content-Type']='application/json';
  const response=await fetch('./api/'+path,{method:body===undefined?'GET':'POST',headers,
    body:body===undefined?undefined:JSON.stringify(body),credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(38000)});
  const data=await response.json();
  if(!response.ok)throw Object.assign(new Error(data.error||'The VM companion did not respond.'),{status:response.status});
  return data;
}

function closeDisplay() {
  const old=connection;
  connection=null;
  connecting=false;
  connected=false;
  retryDisplay=false;
  old?.disconnect();
  screen.replaceChildren();
  $('#display-error').hidden=true;
}

function returnToPair(message='') {
  token='';
  machine=null;
  file=null;
  pendingSave=null;
  clearTimeout(pollTimer);
  closeDisplay();
  $('#console').hidden=true;
  $('#pair').hidden=false;
  $('#transfer').hidden=true;
  $('#transfer-code').hidden=true;
  $('#send-url').value='';
  $('#send-code').value='';
  notice(message);
}

async function disconnect() {
  const previous=token;
  returnToPair('Viewer disconnected. The VM keeps running.');
  if(previous)try{await api('disconnect',{},previous);}catch{}
}

function renderPower() {
  if(!machine)return;
  const phase=machine.phase;
  const prepared=phase==='ready'||phase==='running';
  $('#power-state').textContent={off:'Powered off',starting:'Preparing VM…',ready:'Ready to boot',running:'Running'}[phase];
  $('#hardware').textContent=[machine.firmware,`${machine.cpus} vCPU`,`${machine.memory} MB RAM`,machine.tpm?'TPM 2.0':null,
    machine.secureBoot?'Secure Boot configured':null,prepared&&machine.network==='internet'?'Internet (NAT)':'Offline'].filter(Boolean).join(' · ');
  $('#preflight').hidden=prepared;
  $('#prepare').querySelector('button').disabled=phase==='starting';
  screen.hidden=!prepared;
  $('#boot-actions').hidden=phase!=='ready';
  $('#boot').disabled=!connected;
  $('#zoom').hidden=!prepared;
  $('#zoom').disabled=!connected;
  $('#firmware-keys').hidden=!prepared;
  $('#guest-keyboard').hidden=!prepared;
  $('#restart').disabled=phase!=='running';
  $('#shutdown').disabled=phase!=='running';
  $('#open-transfer').hidden=!file&&(!fileLimit||phase!=='running'||machine.network!=='internet');
  $('#new-transfer').disabled=!!file||phase!=='running'||machine.network!=='internet';
  $('#boot-device').querySelector('[value="iso"]').disabled=!machine.iso;
  $('#vm-network').querySelector('[value="internet"]').disabled=!machine.internetAllowed;
}

function drawFile() {
  $('#staged').hidden=!file;
  if(file){
    $('#staged-name').textContent=`${file.name} · ${new Intl.NumberFormat().format(file.size)} bytes`;
    $('#staged-hash').value=file.sha256;
  }
  $('#save-file').disabled=Boolean(pendingSave);
  $('#discard-file').disabled=Boolean(pendingSave);
  renderPower();
}

function applyState(result) {
  const previous=file;
  if(result.machine)machine=result.machine;
  if('file' in result)file=result.file;
  if(file&&file.id!==previous?.id){
    $('#transfer').hidden=false;
    $('#transfer-code').hidden=true;
    $('#send-code').value='';
  }
  drawFile();
  if(['ready','running'].includes(machine?.phase)){
    if(!connection&&!retryDisplay)void viewScreen();
  }else closeDisplay();
}

async function poll() {
  const current=token;
  if(!current)return;
  try{
    const state=await api('status');
    if(token!==current)return;
    errorCount=0;
    applyState(state);
  }catch(error){
    if(token!==current)return;
    if(error.status===401){returnToPair('Session ended. Use the latest pairing code on the host.');return;}
    if(++errorCount===2)notice('The VM is reconnecting…');
  }
  if(token===current)pollTimer=setTimeout(poll,1500);
}

function displayError(text) {
  retryDisplay=true;
  const overlay=$('#display-error');
  overlay.querySelector('span').textContent=text;
  overlay.hidden=false;
}

function displayZoom(rfb) {
  rfb.scaleViewport=!zoomed;
  rfb.clipViewport=zoomed;
  rfb.dragViewport=zoomed;
  const button=$('#zoom');
  button.textContent=zoomed?'Fit':'Zoom';
  button.setAttribute('aria-pressed',String(zoomed));
}

async function viewScreen() {
  if(!token||connection||connecting)return;
  connecting=true;
  retryDisplay=false;
  const current=token;
  try{
    const result=await api('display',{});
    if(token!==current||!['ready','running'].includes(machine?.phase))return;
    const endpoint=new URL('./screen',location.href);
    endpoint.protocol=endpoint.protocol==='https:'?'wss:':'ws:';
    const rfb=new RFB(screen,endpoint.href,{shared:false,credentials:{password:result.password},wsProtocols:['binary','litevm.'+result.ticket]});
    connection=rfb;
    displayZoom(rfb);
    rfb.resizeSession=false;
    rfb.qualityLevel=5;
    rfb.compressionLevel=2;
    rfb.addEventListener('connect',()=>{
      if(connection!==rfb)return;
      connected=true;
      $('#display-error').hidden=true;
      renderPower();
    });
    rfb.addEventListener('disconnect',()=>{
      if(connection!==rfb)return;
      connection=null;
      connected=false;
      if(['ready','running'].includes(machine?.phase))displayError('Guest display disconnected.');
      renderPower();
    });
    rfb.addEventListener('securityfailure',()=>notice('QEMU rejected the display connection.'));
  }catch(error){if(token===current)displayError(error.message);}
  finally{connecting=false;}
}

$('#pair-form').addEventListener('submit',async event=>{
  event.preventDefault();
  if(!permissions?.connect||token)return;
  const button=$('#pair-submit'),code=$('#pair-code');
  button.disabled=true;
  try{
    const result=await api('pair',{code:code.value,limit:permissions.limit},'');
    code.value='';
    fileLimit=result.limit;
    token=result.token;
    notice();
    $('#pair').hidden=true;
    $('#console').hidden=false;
    applyState(result);
    if(result.machine?.iso)$('#boot-device').value='iso';
    void poll();
  }catch(error){notice(error.message);}
  finally{button.disabled=!permissions?.connect;}
});

async function action(name,value={}) {
  try{applyState(await api('machine',{action:name,...value}));}
  catch(error){notice(error.message);renderPower();}
}

$('#prepare').addEventListener('submit',async event=>{
  event.preventDefault();
  if(machine?.phase!=='off')return;
  event.target.querySelector('button').disabled=true;
  notice('Preparing the virtual disk and display…');
  await action('prepare',{boot:$('#boot-device').value,network:$('#vm-network').value});
});
$('#vm-network').addEventListener('change',event=>{
  $('#network-note').textContent=event.target.value==='internet'?'Internet mode gives the guest your host’s outbound network access.':'Offline keeps the guest disconnected.';
});
$('#boot').addEventListener('click',async event=>{
  if(!connected)return;
  event.target.disabled=true;
  await action('boot');
  connection?.focus();
});
$('#cancel-boot').addEventListener('click',()=>void action('cancel'));
$('#shutdown').addEventListener('click',()=>void action('shutdown'));
$('#restart').addEventListener('click',()=>{const dialog=$('#confirm-reset');dialog.returnValue='cancel';dialog.showModal();});
$('#confirm-reset').addEventListener('close',event=>{if(event.target.returnValue==='reset')void action('reset');});
$('#disconnect').addEventListener('click',()=>void disconnect());
$('#reopen-screen').addEventListener('click',()=>void viewScreen());
$('#zoom').addEventListener('click',()=>{if(connected){zoomed=!zoomed;displayZoom(connection);}});
$('#show-firmware').addEventListener('click',event=>{
  const panel=$('#firmware');
  panel.hidden=!panel.hidden;
  event.target.setAttribute('aria-expanded',String(!panel.hidden));
});
for(const button of document.querySelectorAll('[data-key]'))button.addEventListener('click',()=>{
  if(connected)connection.sendKey(keys[button.dataset.key],button.dataset.key);
});
$('#guest-keyboard').addEventListener('submit',event=>{
  event.preventDefault();
  if(!connected)return;
  const text=$('#guest-text');
  for(const char of text.value){const key=char.codePointAt(0);connection.sendKey(key<=255?key:0x1000000+key);}
  text.value='';
  connection.focus();
});

$('#open-transfer').addEventListener('click',()=>{$('#transfer').hidden=!$('#transfer').hidden;});
$('#new-transfer').addEventListener('click',async event=>{
  const button=event.target;
  button.disabled=true;
  try{
    const result=await api('transfer',{});
    $('#send-url').value=result.url;
    $('#send-code').value=result.code;
    $('#transfer-limit').textContent=`One file up to ${result.limit/1048576} MB. Code expires in 5 minutes.`;
    $('#transfer-code').hidden=false;
  }catch(error){notice(error.message);}
  finally{renderPower();}
});

async function discardFile(id) {
  try{
    const response=await fetch('./api/file/'+id,{method:'DELETE',headers:{Authorization:'Bearer '+token},credentials:'omit',cache:'no-store'});
    if(!response.ok)throw new Error('Could not discard the staged file.');
    if(file?.id===id)file=null;
  }catch(error){notice(error.message);}
  finally{drawFile();}
}

$('#discard-file').addEventListener('click',()=>{if(file)void discardFile(file.id);});
$('#save-file').addEventListener('click',async()=>{
  if(!file||pendingSave||!permissions?.limit)return;
  const staged=file;
  const current=token;
  pendingSave=staged.id;
  drawFile();
  try{
    const response=await fetch('./api/file/'+staged.id,{headers:{Authorization:'Bearer '+current},credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(30000)});
    if(!response.ok||staged.size>permissions.limit)throw new Error('This file is unavailable or exceeds the profile limit.');
    const blob=await response.blob();
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));
    const hash=Array.from(digest,byte=>byte.toString(16).padStart(2,'0')).join('');
    if(blob.size!==staged.size||hash!==staged.sha256)throw new Error('File integrity check failed. Send it again from the guest.');
    if(current===token)toLiteOS('liteos:vm-file',{id:staged.id,name:staged.name,blob});
  }catch(error){if(current===token){pendingSave=null;notice(error.message);drawFile();}}
});

addEventListener('pagehide',()=>{
  if(token)void fetch('./api/disconnect',{method:'POST',headers:{Authorization:'Bearer '+token},cache:'no-store',credentials:'omit',keepalive:true}).catch(()=>{});
});

function reportActivity(){
  if(!token||Date.now()-lastActivity<5000)return;
  lastActivity=Date.now();
  toLiteOS('liteos:vm-activity');
}
addEventListener('pointerdown',reportActivity,{capture:true});
addEventListener('keydown',reportActivity,{capture:true});
