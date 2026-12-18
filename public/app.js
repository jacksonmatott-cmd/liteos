import {addBrowserEntry,browserState,companionAddress,embedIssue,externalAddress,webAddress,webDestination} from './web-browser.js';
import {isAppFile,isWorkerProgram,MAX_PROGRAM_BYTES,programKind,PROGRAM_DEMO} from './programs.js';
import {qemuWorkspaceView,vmAddress} from './qemu-workspace.js';
import {explorerView,explorerTabs,transfersView} from './explorer.js';
import {planUpload,transferFile,navigateFolder,folderLabel} from './file-system.js';
import {createLocalStore,storageHealth,storageMessage,filePage,powerMode,performancePolicy,aiContext} from './runtime.js';
import {DESKTOP_LIMIT,FIRST_DESKTOP,desktopWindows,normalizeDesktops,normalizePinnedApps,applyWindowLayout,fitWindowBounds,snapBounds,localDateKey} from './desktop-state.js';
import {taskbarView,startView,searchView,taskView,jumpListView,snapView,managerView,calendarView} from './desktop-ui.js';
import {clearGameStorage,withGameClear} from './heroes3/library.js';
import {exportWorkspace,importWorkspace,mergeWorkspace} from './workspace-backup.js';
import {DeviceAccounts,DEVICE_POLICIES,devicePath} from './device-accounts.js';
import {icon as I,fluentTile as T,mark} from './icons.js';
import {runLiteScript} from './litescript.js';
import {writeHTML,sheetsHTML,markdownHTML,sampleSheet,sheetValue,parseSheet,parseCSV,toCSV,DEMO_APP} from './productivity.js';
const $=s=>document.querySelector(s),H=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const apps={linux:{name:'Linux',short:'Linux',w:1040,h:735},litevm:{name:'LiteVM',short:'LiteVM',w:1040,h:740},litecraft:{name:'LiteCraft',short:'LiteCraft',w:1120,h:760},tasks:{name:'Task Manager',short:'Tasks',w:760,h:590},heroes3:{name:'Heroes III',short:'Heroes III',w:990,h:750},google:{name:'Google',short:'Google',w:730,h:550},apps:{name:'Lite Apps',short:'Apps',w:810,h:620},write:{name:'Lite Write',short:'Write',w:850,h:650},sheets:{name:'Lite Sheets',short:'Sheets',w:900,h:620},apphost:{name:'Lite App',short:'App window',w:800,h:640},home:{name:'LiteOS Home',short:'Home',w:740,h:650},files:{name:'File Explorer',short:'File Explorer',w:1000,h:660},notes:{name:'Lite Notes',short:'Notes',w:690,h:540},browser:{name:'Lite Browser',short:'Browser',w:750,h:540},assistant:{name:'Lite Assistant',short:'Assistant',w:500,h:610},settings:{name:'Settings',short:'Settings',w:880,h:620},store:{name:'Lite Store',short:'Store',w:810,h:610},terminal:{name:'Lite Terminal',short:'Terminal',w:740,h:490},photos:{name:'Lite Photos',short:'Photos',w:770,h:560},paint:{name:'Lite Paint',short:'Paint',w:800,h:580},calc:{name:'Lite Calculator',short:'Calculator',w:350,h:500},games:{name:'Lite Games',short:'Games',w:570,h:610},security:{name:'Lite Security',short:'Security',w:800,h:590},remote:{name:'Remote Windows',short:'Remote PC',w:780,h:570},bin:{name:'Recycle Bin',short:'Recycle Bin',w:760,h:530}};
const defaults={desktops:normalizeDesktops(),browserCompanion:'',vmCompanion:'',performanceMode:'balanced',taskbarAlignment:'center',startPins:normalizePinnedApps(),doNotDisturb:false,theme:'light',wallpaper:'blue',accent:'#6255cf',reduceMotion:false,transparency:true,notifications:true,showSeconds:false,autoLockMinutes:15,fontScale:'normal',desktopIcons:true,sounds:false,startFullscreen:false,highContrast:false};
const defaultPolicies=DEVICE_POLICIES;
const S={desktopId:FIRST_DESKTOP,user:null,pol:{...defaultPolicies},prefs:{...defaults},files:[],wins:[],active:null,z:10,menu:null,query:'',dock:false,transfers:[],transfersOpen:false,fileClipboard:null,modal:null,cloud:false,status:{},lock:false,guest:true,lastActivity:Date.now(),family:[],sessions:[],audit:[],shares:[],chat:[],chatDraft:'',aiBusy:false,notifications:[],guestLoaded:false,startAll:false,startEditing:false,context:null,snapFor:null,calendarOffset:0,selectedDate:null,desktopRestore:null};
const localDB=createLocalStore('liteos-local','state');
const localGet=key=>localDB.get(key);
async function localSet(key,value){try{return await localDB.set(key,value);}catch(error){throw Object.assign(Error(storageMessage(error)),{name:error.name});}}
const newId=()=>crypto.randomUUID();
const deviceAccounts=new DeviceAccounts({restore:mergeWorkspace,get:localGet,set:localSet,seed:guestSeed,device:navigator.userAgent.slice(0,150),getToken:()=>sessionStorage.getItem('liteos.session')||localStorage.getItem('liteos.remember'),setToken:(value,remember)=>{const old=sessionStorage.getItem('liteos.session');if(value){sessionStorage.setItem('liteos.session',value);if(remember)localStorage.setItem('liteos.remember',value);else localStorage.removeItem('liteos.remember');}else{sessionStorage.removeItem('liteos.session');if(!old||localStorage.getItem('liteos.remember')===old)localStorage.removeItem('liteos.remember');}},lock:navigator.locks?fn=>navigator.locks.request('liteos-device-accounts',fn):null});
async function api(path,options={}){if(!['/status','/ai'].includes(path)){const result=await deviceAccounts.request(path,options);if(['/policies','/password','/family','/sessions/revoke'].includes(path)&&options.method&&options.method!=='GET')localStorage.setItem('liteos.profile-update',newId());return result;}if(path==='/ai'&&S.user)await deviceAccounts.request('/feature',{body:{feature:'allowAI'}});const headers=new Headers(options.headers||{});if(options.body)headers.set('Content-Type','application/json');if(S.aiCode)headers.set('Authorization','Bearer '+S.aiCode);try{const r=await fetch('/api'+path,{credentials:'same-origin',signal:AbortSignal.timeout(path==='/ai'?65000:8000),...options,headers});const d=await r.json().catch(()=>({error:'LiteOS returned an incomplete response.'}));if(!r.ok){const error=Error(d.error||'This action could not be completed.');error.status=r.status;throw error;}return d;}catch(e){if(path==='/status')return {storage:'device',cloud:false,ai:false,provider:null};throw e;}}
function toast(text,error=false){if(S.prefs.notifications)S.notifications.unshift({text,time:Date.now()});S.notifications=S.notifications.slice(0,10);const badge=$('#notification-count');if(badge){badge.textContent=S.notifications.length;badge.hidden=!S.notifications.length;}if(S.prefs.doNotDisturb&&!error)return;const e=document.createElement('div');e.className='toast'+(error?' error':'');e.innerHTML=I(error?'alert':'check')+`<span>${H(text)}</span>`;$('#toasts').appendChild(e);setTimeout(()=>e.remove(),5000);}
function guestSeed(){const t=Date.now(),base=['Desktop','Documents','Downloads','Pictures','Music','Videos','Projects','Apps'].map(n=>({id:newId(),path:'/Home/'+n,name:n,kind:'folder',mime:'inode/directory',content:null,size:0,modified_at:t,trashed:0}));const files=[['Welcome to LiteOS.txt','Welcome to LiteOS\n\nA little lighter. A lot more you.\n\nYour files live in L:/Home. Create documents, import photos, make a painting or write your first LiteScript.\n\nGuest files stay in this browser. Create a family profile for separate files and parent controls on this device. Use Download or your device’s share sheet to transfer copies.\n\nLiteOS is a browser desktop. Open Heroes III to import an owned Complete installation and run its browser engine. Other Windows installers and Steam files need a compatible native or remote computer.\n\nKeyboard shortcuts: Ctrl+Space for Start, Ctrl+K to search, F9 for Task View.\nRight-click the desktop for quick settings. Use Snap layouts on a window title bar to arrange apps. Customize pinned apps in Start → All apps.\n'],['hello.lite','@echo off\nrem Your first LiteScript\nset NAME=friend\necho Hello, %NAME%!\npwd\ndir\nmkdir Projects/Demo\nwrite Projects/Demo/hello.txt Made with LiteScript\necho Your first file is ready.'],['Ideas.txt','My next great idea\n\nA place for the things you want to make.\n']];return [...base,...files.map(([name,content])=>({id:newId(),path:'/Home/Documents/'+name,name,kind:'file',mime:'text/plain',content,size:content.length,modified_at:t,trashed:0}))];}
async function loadGuest(){S.desktopId=FIRST_DESKTOP;S.guest=true;S.user=null;S.pol={...defaultPolicies};const [files,prefs]=await Promise.all([localGet('files'),localGet('preferences')]);S.files=files||guestSeed();S.prefs={...defaults,...prefs};if(!files)await localSet('files',S.files);S.guestLoaded=true;}
async function refreshFiles(){if(S.user)S.files=(await api('/files')).files;else await localSet('files',S.files);}
async function createFile(path,content='',kind='file'){path=devicePath(path);if(!S.user&&path.startsWith('/Home/Apps/'))throw Error('Sign in to save apps to your LiteOS account.');if(new TextEncoder().encode(content).length>1048576)throw Error('Text documents support up to 1 MB.');if(S.files.some(f=>f.path===path))throw Error('A file already exists at this path.');if(S.user){await api('/files',{method:'POST',body:JSON.stringify({path,content,kind})});await refreshFiles();}else{if(!path.startsWith('/Home/')||path.includes('/../'))throw Error('Use a path inside L:/Home.');const parent=path.slice(0,path.lastIndexOf('/'));if(parent!=='/Home'&&!S.files.some(f=>f.path===parent&&f.kind==='folder'&&!f.trashed))throw Error('Parent folder does not exist.');S.files.push({id:newId(),path,name:path.split('/').at(-1),kind,mime:kind==='folder'?'inode/directory':'text/plain',content,modified_at:Date.now(),size:new TextEncoder().encode(content).length,trashed:0});await refreshFiles();}return S.files.find(f=>f.path===path);}
async function readContent(f){if(f.blob)return f.blob.text();return f.content||'';}
async function fileBlob(f){return f.blob||new Blob([f.content||''],{type:f.mime||'text/plain'});}
async function updateFile(f,updates){if('content'in updates&&new TextEncoder().encode(String(updates.content)).length>1048576)throw Error('Text documents support up to 1 MB.');if('name'in updates)devicePath(f.path.slice(0,f.path.lastIndexOf('/')+1)+updates.name);if(S.user){await api('/files/'+f.id,{method:'PATCH',body:JSON.stringify(updates)});await refreshFiles();}else{if('content'in updates){f.content=updates.content;f.blob=null;f.mime='text/plain';f.size=new TextEncoder().encode(f.content).length;}if(updates.name){if(/[\\/:*?"<>|]/.test(updates.name))throw Error('Choose a name without slashes or special characters.');const old=f.path,p=old.slice(0,old.lastIndexOf('/')+1)+updates.name;if(S.files.some(x=>x.id!==f.id&&x.path===p))throw Error('This name is already used.');for(const x of S.files)if(x.path.startsWith(old+'/'))x.path=p+x.path.slice(old.length);f.name=updates.name;f.path=p;}if('trashed'in updates){f.trashed=updates.trashed?1:0;for(const x of S.files)if(f.kind==='folder'&&x.path.startsWith(f.path+'/'))x.trashed=f.trashed;}f.modified_at=Date.now();await refreshFiles();}}
async function savePrefs(values){Object.assign(S.prefs,values);if(S.user)await api('/preferences',{method:'PATCH',body:JSON.stringify(values)});else await localSet('preferences',S.prefs);document.cookie='liteos_preferences='+encodeURIComponent(JSON.stringify({theme:S.prefs.theme,wallpaper:S.prefs.wallpaper}))+'; Path=/; Max-Age=31536000; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');applyPrefs();render();}
function applyPrefs(){S.prefs.performanceMode=powerMode(S.prefs.performanceMode);const dark=S.prefs.theme==='dark'||S.prefs.theme==='system'&&matchMedia('(prefers-color-scheme:dark)').matches;document.body.className=[dark?'dark':'',(S.prefs.reduceMotion||matchMedia('(prefers-reduced-motion:reduce)').matches)?'reduce-motion':'',(!S.prefs.transparency||powerMode(S.prefs.performanceMode)==='efficiency')?'no-transparency':'',!S.prefs.desktopIcons?'hide-desktop-icons':'',S.prefs.fontScale==='large'?'text-large':'',S.prefs.highContrast?'high-contrast':'',S.focus?'focus-mode':''].join(' ');document.documentElement.style.setProperty('--accent',S.prefs.accent);}
function allowed(k){if(S.pol[k]===false)return false;return !(S.user?.role==='child'&&!S.pol[{allowAI:'childAI',allowSharing:'childSharing',allowExternalApps:'childExternalApps',allowGameRuntime:'childGames'}[k]]&&['allowAI','allowSharing','allowExternalApps','allowGameRuntime'].includes(k));}
function requireFeature(k){if(!allowed(k)){toast('This action is restricted by your family policy.',true);return false;}return true;}
function requireAppAccount(){if(S.user&&!S.lock)return true;toast('Sign in to install or run your own LiteOS apps.',true);return false;}
function displayName(){return S.user?.display_name||'Guest';}function initials(){return displayName().split(/\s+/).map(x=>x[0]).slice(0,2).join('').toUpperCase();}
function fmtSize(n){if(!n)return '—';if(n<1024)return n+' B';if(n<1048576)return (n/1024).toFixed(1)+' KB';if(n>=1073741824)return (n/1073741824).toFixed(1)+' GB';return (n/1048576).toFixed(1)+' MB';}
function fmtDate(t){return new Date(t).toLocaleDateString(undefined,{month:'short',day:'numeric'});}
function btn(text,action,cls='secondary',extra=''){return `<button type="button" class="button ${cls}" data-action="${action}" ${extra}>${text}</button>`;}
function openApp(app,data={}){if(!apps[app])return;if(app==='apphost'&&!requireAppAccount())return;if(app==='apphost'&&(!data.fileId||!['html','web','javascript','module','wasm'].includes(data.kind))){toast('Choose an app from Lite Apps.',true);return;}if(['heroes3','litecraft'].includes(app)&&!requireFeature('allowGameRuntime'))return;if(['terminal','linux'].includes(app)&&!requireFeature('allowTerminal'))return;if(['remote','browser','google','linux'].includes(app)&&!requireFeature('allowExternalApps'))return;S.menu=null;S.context=null;S.snapFor=null;S.desktopRestore=null;let w=S.wins.find(w=>w.app===app&&(!['notes','files','apphost'].includes(app)||(app==='apphost'&&w.data.fileId===data.fileId)));if(w){w.min=false;if(app==='apphost'){w.data={...data};}else if(app==='remote'){if(w.data.blobURL)URL.revokeObjectURL(w.data.blobURL);w.data={...data};}else Object.assign(w.data,data);focusWin(w.id);return;}if(['heroes3','litecraft'].includes(app))data={gameToken:newId(),profile:S.user?.id||'guest',...data};if(['browser','google'].includes(app)){
 data={browserToken:newId(),...data};
 if(S.user&&S.prefs.browserCompanion&&!crossOriginIsolated&&!data.companion){
  const history=browserState(data);
  try{data.companion=companionAddress(S.prefs.browserCompanion,location.origin,history.entries[history.index],newId());}catch{}
 }
}const count=desktopWindows(S).length;w={id:newId(),app,desktop:S.desktopId,data:{...data},z:++S.z,min:false,max:false,x:Math.max(118,Math.round((innerWidth-apps[app].w)/2)-85)+count*16,y:Math.min(66+count*19,140),w:Math.min(apps[app].w,innerWidth-135),h:Math.min(apps[app].h,innerHeight-105)};if(app==='files'||app==='bin')w.data={page:0,filter:'',path:'/Home',history:['/Home'],historyIndex:0,...data,trash:app==='bin',selected:null};if(app==='notes')w.data={name:'Untitled.txt',text:'',saved:true,...data};if(app==='settings')w.data={category:'system',tab:'overview',...data};if(app==='terminal')w.data={output:[{text:'LiteOS [Version 1.1.0]\nLiteScript 0.1 · Your ideas, one command at a time.\nType HELP to get started.\n'}],...data};if(app==='write')w.data={name:'My document.md',text:'# A fresh document\n\nA place for your next idea.\n\n- Write something worth keeping.\n- Make it your own.\n',saved:true,preview:false,...data};if(app==='sheets')w.data={name:'My spreadsheet.litesheet',cells:sampleSheet(),selected:'A1',saved:true,...data};if(app==='calc')w.data={expression:'0'};if(app==='games')w.data={game:'tic',board:Array(9).fill(''),turn:'X',...data};Object.assign(w,fitWindowBounds(w,innerWidth,innerHeight));S.wins.push(w);S.active=w.id;render();loadAppData(w);}
function focusWin(id){S.menu=null;S.context=null;S.snapFor=null;const w=S.wins.find(x=>x.id===id);if(!w)return;S.desktopId=w.desktop||FIRST_DESKTOP;w.z=++S.z;w.min=false;S.active=id;render();}
function currentWin(){return S.wins.find(w=>w.id===S.active);}function winByEl(el){return S.wins.find(w=>w.id===el.closest('.window')?.dataset.win)||currentWin();}
function closeWin(id){const w=S.wins.find(x=>x.id===id);if(['heroes3','litecraft'].includes(w?.app)&&w.data.running&&!confirm('Save inside the game first. Close this game window now?'))return;if(w?.data.blobURL)URL.revokeObjectURL(w.data.blobURL);S.wins=S.wins.filter(x=>x.id!==id);S.active=desktopWindows(S).filter(w=>!w.min).sort((a,b)=>b.z-a.z)[0]?.id;render();}
async function loadAppData(w){try{if(w.app==='settings'||w.app==='security'){if(w.data.tab==='family'&&S.user?.role==='parent')S.family=(await api('/family')).members;if(w.data.tab==='sessions'&&S.user)S.sessions=(await api('/sessions')).sessions;if((w.data.tab==='audit'||w.app==='security')&&S.user?.role==='parent')S.audit=(await api('/audit')).events;if(w.data.tab==='sharing'&&S.user)S.shares=(await api('/shares')).shares;}render();}catch(e){toast(e.message,true);}}
const desktopApps=['bin','files','browser','apps','linux','litevm','litecraft'];
function render(){S.prefs.desktops=normalizeDesktops(S.prefs.desktops);if(!S.prefs.desktops.some(d=>d.id===S.desktopId))S.desktopId=FIRST_DESKTOP;S.wins=S.wins.filter(w=>(!['heroes3','litecraft'].includes(w.app)||allowed('allowGameRuntime'))&&!((['terminal','linux'].includes(w.app)||w.app==='apphost'&&isWorkerProgram(w.data.kind))&&!allowed('allowTerminal')||(['browser','google','linux'].includes(w.app)||w.app==='remote'&&!w.data.previewType||w.app==='apphost'&&w.data.kind==='web')&&!allowed('allowExternalApps')));applyPrefs();const t=new Date();renderShell(`<main class="desktop wallpaper-${H(S.prefs.wallpaper)}" id="desktop"><div class="desktop-clock"><time id="desktop-time">${H(t.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}))}</time><div>${H(t.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'}))}</div></div><span class="mobile-home-label">Your personal space</span><nav class="desktop-icons" aria-label="Desktop apps">${desktopApps.filter(app=>app!=='linux'||linuxAccessible()).map(app=>`<button class="desktop-shortcut" data-action="open" data-app="${app}">${T(app)}<span>${H(apps[app].name)}</span></button>`).join('')}</nav><div class="desktop-wordmark">${mark()}<span><strong>LiteOS</strong><small>A LITTLE LIGHTER.</small></span></div>${S.wins.filter(w=>!w.min||['apphost','browser','google','heroes3','litecraft','litevm','linux'].includes(w.app)).map(windowHTML).join('')}${S.dock?dockHTML():''}${taskbarHTML()}${transfersView(S.transfers.filter(job=>job.profile===profileScope()),S.transfersOpen&&!S.lock,I)}${S.menu==='start'?startHTML():S.menu==='search'?searchHTML():S.menu==='quick'?quickHTML():S.menu==='tasks'?taskView(desktopContext()):S.menu==='calendar'?calendarView(desktopContext()):''}${S.snapFor?snapView(desktopContext()):''}${contextHTML()}${S.lock?lockHTML():''}</main>`);if(S.wallpaperURL)$('#desktop').style.backgroundImage=`url("${S.wallpaperURL}")`;initPaint();requestAnimationFrame(()=>{const chat=$('.chat-messages');if(chat)chat.scrollTop=chat.scrollHeight;const term=$('.terminal-output');if(term)term.scrollTop=term.scrollHeight;});}
function windowHTML(w){const a=apps[w.app];return `<section class="window ${w.id===S.active?'active':''} ${w.max?'maximized':''} ${w.min?'minimized':''} ${w.snap?'snapped':''} ${(w.desktop||FIRST_DESKTOP)!==S.desktopId?'other-desktop':''}" data-run-token="${H(w.data.sandboxToken||w.data.browserToken||w.data.gameToken||(w.app==='litevm'&&vmAccess()?w.data.vm?.bridge:'')||'')}" data-win="${w.id}" style="left:${w.x}px;top:${w.y}px;width:${w.w}px;height:${w.h}px;z-index:${w.z}" aria-label="${H(a.name)}"><header class="titlebar" data-drag="${w.id}"><button class="icon-button mobile-back" data-action="minimize" title="Back to desktop">${I('back')}</button>${['files','bin'].includes(w.app)?explorerTabs(w,I):I(w.app)}<span class="window-title ${['files','bin'].includes(w.app)?'explorer-window-title':''}">${H(['notes','write','sheets','apphost'].includes(w.app)?w.data.name+' — '+a.name:w.app==='remote'&&w.data.previewType?w.data.name+' — Lite Viewer':a.name)}</span><div class="window-controls"><button class="snap-control" data-action="snap-menu" aria-label="Snap layouts" title="Snap layouts">${I('snap')}</button><button class="minimize" data-action="minimize" aria-label="Minimize">${I('minus')}</button><button class="maximize" data-action="maximize" aria-label="${w.max?'Restore window':'Maximize'}">${I('maximize')}</button><button class="close" data-action="close" aria-label="Close">${I('close')}</button></div></header><div class="window-content ${['heroes3','litecraft'].includes(w.app)?'game-content':w.app==='linux'?'linux-content':''}">${appHTML(w)}</div><div class="resize-handle" data-resize="${w.id}"></div></section>`;}
function taskbarHTML(){return taskbarView(desktopContext());}
function dockHTML(){return `<aside class="assistant-dock"><div class="dock-top">${T('assistant')}<strong>Lite Assistant</strong><button class="icon-button" data-action="dismiss-dock" aria-label="Hide assistant card">${I('close')}</button></div><div class="dock-body">${I('assistant','spark')}<h3>A little help goes a long way.</h3><p>Your ideas, questions, and everyday tasks. All in one place.</p><button class="suggestion" data-action="ask" data-prompt="What can I do in LiteOS?">${I('home')}Show me around LiteOS</button><button class="suggestion" data-action="ask" data-prompt="Help me write my first LiteScript.">${I('code')}Create something new</button></div><div class="dock-input"><span>What’s on your mind?</span><button data-action="open" data-app="assistant" aria-label="Open assistant">${I('assistant')}</button></div></aside>`;}
function startHTML(){return startView(desktopContext());}
function searchHTML(){return searchView(desktopContext());}
function quickHTML(){const tiles=[['quick-theme','moon','Dark mode',S.prefs.theme==='dark'],['quick-dnd','bell','Do not disturb',S.prefs.doNotDisturb],['focus','sun','Focus',S.focus],['quick-transparency','display','Transparency',S.prefs.transparency],['quick-motion','accessibility','Reduce motion',S.prefs.reduceMotion],['lock','lock','Lock',false]];return `<section class="quick-panel modern-quick" aria-label="Quick settings"><div class="section-heading"><h3>Quick settings</h3><button class="icon-button" data-action="open" data-app="settings" aria-label="Settings">${I('settings')}</button></div><p class="quick-connection">${I(navigator.onLine?'wifi':'alert')}${navigator.onLine?'Connected to the internet':'Offline · Your local files are available'}</p><div class="quick-grid">${tiles.map(([action,icon,label,on])=>`<button class="quick-tile ${on?'on':''}" data-action="${action}" aria-pressed="${!!on}">${I(icon)}<span>${label}</span></button>`).join('')}</div><div class="quick-footer"><span>${S.user?'Device profile':'Guest workspace'}</span><button class="text-button" data-action="calendar">Notifications ${S.notifications.length?'('+S.notifications.length+')':''}</button></div></section>`;}
function recentHTML(f){return `<button class="recent-row" data-action="file-open" data-file="${f.id}">${I(f.kind==='folder'?'folder':f.name.endsWith('.lite')?'code':'document')}<span><strong>${H(f.name)}</strong><small>LiteFS ${H('L:'+f.path.slice(0,f.path.lastIndexOf('/')))}</small></span><small>${H(fmtDate(f.modified_at))}</small></button>`;}
function appHTML(w){switch(w.app){case'linux':return '<iframe class="linux-frame" title="Alpine Linux and DuckDuckGo" src="/linux/" sandbox="allow-scripts allow-same-origin allow-modals allow-forms"></iframe>';case'litevm':return liteVmHTML(w);case'tasks':return managerView(desktopContext());case'litecraft':return litecraftHTML(w);case'heroes3':return heroesHTML(w);case'google':return browserHTML(w);case'apps':return launcherHTML();case'write':return writeHTML(w,H,I,btn);case'sheets':return sheetsHTML(w,H,I);case'apphost':return appHostHTML(w);case'home':return homeHTML();case'files':case'bin':return filesHTML(w);case'notes':return notesHTML(w);case'settings':return settingsHTML(w);case'assistant':return assistantHTML();case'terminal':return terminalHTML(w);case'browser':return browserHTML(w);case'store':return storeHTML();case'calc':return calcHTML(w);case'games':return gamesHTML(w);case'photos':return photosHTML();case'paint':return paintHTML(w);case'security':return securityHTML();case'remote':return remoteHTML(w);default:return '';}}
function homeHTML(){return `<div class="home-app"><div class="home-top"><div class="brand">${mark()}LiteOS</div><span class="pill">${I(S.user?'wifi':'user')}${S.user?'Saved on this device':'Personal workspace'}</span></div><div class="eyebrow">A LITTLE LIGHTER. A LOT MORE YOU.</div><h1 class="hero-greeting">Make yourself at home${S.user?', '+H(displayName().split(' ')[0]):''}.</h1><p class="hero-description">A familiar space for your files, your ideas, and everything in between.</p><div class="home-grid"><button class="home-card" data-action="open" data-app="files">${T('files')}<strong>Your files</strong><small>A place for everything</small></button><button class="home-card" data-action="open" data-app="notes">${T('notes')}<strong>A fresh thought</strong><small>Make a little note</small></button><button class="home-card" data-action="open" data-app="browser">${T('browser')}<strong>Out to explore</strong><small>Your window to the web</small></button></div><div class="section-heading"><h3>Recently in your space</h3><button class="text-button" data-action="open" data-app="files">View all</button></div>${S.files.filter(f=>f.kind==='file'&&!f.trashed).sort((a,b)=>b.modified_at-a.modified_at).slice(0,3).map(recentHTML).join('')}<div class="home-footer">${I(S.user?'security':'disk')}<span>${S.user?'Your profile files are saved on this device.':'Your guest files are saved on this device.'}</span>${!S.user?'<button class="text-button" data-action="account">Connect an account</button>':''}</div></div>`;}
function filesHTML(w){return explorerView(w,{files:S.files,icon:I,tile:T,size:fmtSize,date:fmtDate,profile:S.user,clipboard:S.fileClipboard?.profile===profileScope()?S.fileClipboard:null,uploadLimit:S.pol.maxUploadMB});}

function notesHTML(w){return `<div class="notes-layout"><div class="toolbar"><input class="notes-title" aria-label="Document name" data-note-name="${w.id}" value="${H(w.data.name)}"><span class="editor-save-status">${w.data.saved?'Saved':'Unsaved changes'}</span><button data-action="note-save">${I('save')}Save</button>${w.data.name.endsWith('.lite')?'<button data-action="script-run">'+I('terminal')+'Run</button>':''}${S.user&&w.data.fileId?btn('History','file-history','secondary small',`data-file="${w.data.fileId}"`):''}<button data-action="note-download" title="Download document">${I('download')}</button></div><textarea class="notes-editor ${w.data.name.endsWith('.lite')?'code':''}" data-note-text="${w.id}" spellcheck="${!w.data.name.endsWith('.lite')}" placeholder="Start a little something…" aria-label="Document text">${H(w.data.text)}</textarea><footer class="statusbar"><span data-note-count>${w.data.text.length} characters</span><span>Plain text · UTF-8 · Lite Notes</span></footer></div>`;}
function assistantHTML(){return `<div class="assistant-layout"><div class="assistant-header">${T('assistant')}<span><strong>Lite Assistant</strong><small>${S.user&&S.status.ai&&S.aiCode?H(S.aiUnavailable||S.status.provider+' · '+S.status.model):'LiteOS help · Device mode'}</small></span><span style="flex:1"></span>${S.user?'<button class="icon-button" data-action="ai-retry" aria-label="Connect optional AI">'+I('settings')+'</button>':''}<button class="icon-button" data-action="chat-clear" aria-label="New conversation">${I('plus')}</button></div><div class="chat-messages">${S.chat.length?S.chat.map(m=>`<div class="message ${m.role}"><small>${m.role==='user'?'You':m.local?'LiteOS help':'Lite Assistant'}</small>${H(m.content)}</div>`).join(''):`<div class="assistant-welcome">${T('assistant')}<h2>What’s on your mind?</h2><p>${S.user&&S.status.ai?'A little help with your next big idea. Ask, create, or learn something new.':'Explore LiteOS with built-in help. Optional cloud AI needs the owner’s service connection and access code.'}</p><div class="chat-suggestions">${['What can I do in LiteOS?','Help me write a LiteScript.','How do I share a file?','How do family controls work?'].map(p=>`<button class="suggestion" data-action="ask" data-prompt="${H(p)}">${H(p)}</button>`).join('')}</div></div>`}${S.aiBusy?'<div class="message assistant"><span class="loading"></span> Thinking…</div>':''}</div><form class="chat-compose" data-form="chat"><textarea class="input" id="chat-input" placeholder="Ask a little. Make a lot." aria-label="Message" ${S.aiBusy?'disabled':''}>${H(S.chatDraft)}</textarea><button class="button" aria-label="Send message" ${S.aiBusy?'disabled':''}>${I('send')}</button></form><div class="chat-caption">${S.aiUnavailable?'Built-in help active. Your AI provider account needs credits.':S.user&&S.status.ai&&S.aiCode?'Messages are sent to your AI provider. Check important answers.':'Built-in help runs locally. No AI request is made in device mode.'}</div></div>`;}
function terminalHTML(w){return `<div class="terminal-layout"><div class="terminal-top"><span>LITESCRIPT 0.1</span><span>Browser sandbox · L:/Home</span></div><div class="terminal-output">${w.data.output.map(o=>`<span class="${o.error?'error':o.prompt?'prompt':''}">${H(o.text)}</span>\n`).join('')}</div><form class="terminal-form" data-form="terminal"><span>L:/Home&gt;</span><input name="command" autocomplete="off" spellcheck="false" aria-label="LiteScript command" placeholder="Type a command…"><button ${w.data.running?'disabled':''}>Run</button></form></div>`;}
function browserHTML(w) {
 const history=browserState(w.data),entry=history.entries[history.index];
 if(w.data.companion&&!crossOriginIsolated){
  return `<div class="embedded-browser web-panel">
   <iframe class="browser-frame" title="Full browser companion" data-companion-frame="${w.id}" src="${H(w.data.companion.url)}" sandbox="allow-scripts allow-same-origin allow-forms" referrerpolicy="no-referrer"></iframe>
   <footer class="browser-status">
    <span>Full browser · ${H(w.data.companion.host)}</span>
    <div class="browser-status-actions"><button class="text-button" data-action="open" data-app="files" data-path="/Home/Downloads">Downloads</button><button class="text-button" data-action="browser-companion">Connection</button><button class="text-button" data-action="browser-embedded">Embedded view</button></div>
   </footer>
  </div>`;
 }
 const issue=embedIssue(entry,location.origin,crossOriginIsolated);
 const google=entry.type==='home'||entry.type==='search';
 const title=google?'Google inside LiteOS':entry.label+' inside LiteOS';
 const video=entry.type==='video';
 const tool=(action,icon,label,disabled=false)=>`<button type="button" class="icon-button" data-action="${action}" aria-label="${label}" title="${label}" ${disabled?'disabled':''}>${I(icon)}</button>`;
 return `<div class="embedded-browser web-panel">
 <form class="browser-toolbar" data-form="browser">
  ${tool('browser-back','back','Back',history.index===0)}${tool('browser-forward','chevron','Forward',history.index===history.entries.length-1)}
  ${tool('browser-home','home','Google home')}${tool('browser-reload','refresh','Reload page',!!issue)}
  <input class="input" name="query" placeholder="Search Google or enter a website" aria-label="Search Google or enter address" value="${H(entry.input)}" maxlength="4096" spellcheck="false" autocomplete="off">
  <button class="button small" type="submit" aria-label="Go">${I('search')}</button>
 </form>
 ${issue?`<div class="web-content"><section class="web-card">
  ${T('browser')}<h2>Website unavailable</h2><p>${H(issue)}</p>
 </section></div>`:entry.type==='youtube'?`<div class="web-content"><section class="web-card">
  ${T('video')}<h2>YouTube</h2><p>Paste a video link to watch it inside LiteOS.</p>
  <form class="youtube-open" data-form="youtube-video">
   <input class="input" name="query" type="text" inputmode="url" placeholder="https://youtu.be/…" aria-label="YouTube video link" maxlength="4096" autocomplete="off" spellcheck="false" required>
   <button class="button" type="submit">Play</button>
  </form>
  <button class="text-button" data-action="youtube-example">Try a sample video</button>
 </section></div>`:`<iframe data-browser-page class="browser-frame" title="${H(title)}" src="${H(entry.url)}" sandbox="allow-scripts allow-same-origin allow-forms" referrerpolicy="${video?'strict-origin-when-cross-origin':'no-referrer'}" allow="${video?'encrypted-media; picture-in-picture; ':''}fullscreen"></iframe>`}
 <footer class="browser-status">
  <span role="status">${issue||entry.type==='youtube'?H(entry.label):'Loading '+H(entry.label)+'…'}</span>
  <div class="browser-status-actions">
   ${issue?'':`<a class="text-button" target="_blank" rel="noopener noreferrer" href="${H(externalAddress(entry))}">Open in new tab</a>`}
   <button class="text-button browser-full" data-action="browser-companion">Full browser</button>
   <button class="text-button" data-action="open" data-app="litevm">LiteVM</button>
   <button class="text-button" data-action="browser-paste">Paste link</button>
   <button class="text-button" data-action="browser-help">Site not loading?</button>
  </div>
 </footer>
 </div>`;
}

const webApps=[['Google','Search & Google apps','G','https://www.google.com','native'],['Google Docs','Documents in the cloud','D','https://docs.google.com'],['YouTube','A world of video','▶','https://www.youtube.com'],['Steam','Your games, connected','S','https://store.steampowered.com'],['Scratch','Create with blocks','S','https://scratch.mit.edu'],['Photopea','Advanced editor · In OS window','P','https://www.photopea.com','embedded']];
function storeHTML(){return `<div class="store-app"><div class="store-hero"><div class="eyebrow" style="color:#a9cdfc">MADE FOR YOUR SPACE</div><h2>Small apps.<br>Big possibilities.</h2><p>Useful little tools, your favorite web apps, and room for more.</p>${I('store')}</div><div class="section-heading"><h3>Web essentials</h3><span class="pill">Web & embedded apps</span></div><div class="store-grid">${webApps.map(([n,d,l,u,mode='external'],i)=>`<div class="store-card"><div class="web-logo">${l}</div><span><strong>${H(n)}</strong><small>${H(d)}</small><small>${mode==='embedded'?'Runs inside LiteOS':mode==='native'?'Search inside LiteOS':'Opens in Lite Browser'}</small></span><button class="button secondary small" data-action="install-web" data-index="${i}">${S.files.some(f=>f.path==='/Home/Apps/'+n+'.liteapp')?'Open':'Add app'}</button></div>`).join('')}</div><div class="settings-card" style="margin-top:22px"><h3>Bring your own apps</h3><p>Import .liteapp shortcuts, HTML apps, or Windows downloads. Browser apps run in a sandbox. Windows .exe, .msi, and Steam games are stored as files and need a remote Windows PC to run.</p><div style="display:flex;gap:9px;flex-wrap:wrap">${btn(I('upload')+'Import a file','file-import')}${btn(I('remote')+'Remote Windows','open','secondary','data-app="remote"')}</div></div></div>`;}
function calcHTML(w){return `<div class="calc-layout"><div class="calc-display">${H(w.data.expression)}</div><div class="calc-buttons">${['C','⌫','%','÷','7','8','9','×','4','5','6','−','1','2','3','+','±','0','.','='].map(x=>`<button class="${x==='='?'equals':isNaN(x)?'operator':''}" data-action="calc" data-value="${x}">${x}</button>`).join('')}</div></div>`;}
function gamesHTML(w){const d=w.data;let board='',msg='';if(d.game==='tic'){const wins=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];const winner=wins.find(a=>d.board[a[0]]&&a.every(i=>d.board[i]===d.board[a[0]]));d.over=!!winner||d.board.every(Boolean);msg=winner?d.board[winner[0]]+' wins!':d.over?'A friendly draw.':d.turn+'’s turn · Pass and play';board=`<div class="game-board tic">${d.board.map((x,i)=>`<button data-action="tic" data-index="${i}" ${d.over||x?'disabled':''} aria-label="Square ${i+1}">${x}</button>`).join('')}</div>`;}else{if(!d.mines)resetMines(d);msg=d.mineLost?'A mine! Try a fresh board.':d.revealed.filter(Boolean).length===54?'You found every safe square!':'10 hidden mines · '+d.revealed.filter(Boolean).length+'/54 safe';board=`<div class="game-board mines">${Array.from({length:64},(_,i)=>`<button class="${d.revealed[i]?'revealed':''}" data-action="mine" data-index="${i}" aria-label="Square ${i+1}" ${d.revealed[i]||d.mineLost?'disabled':''}>${d.revealed[i]?d.mines.includes(i)?'✳':mineNeighbors(i).filter(n=>d.mines.includes(n)).length||'':''}</button>`).join('')}</div>`;}return `<div class="games-app"><div class="games-intro"><span><div class="eyebrow">TAKE A LITTLE BREAK</div><h2 style="margin:0">Lite Games</h2></span>${T('games')}</div><div class="game-tabs"><button class="${d.game==='tic'?'active':''}" data-action="game-tab" data-game="tic">Tic-tac-toe</button><button class="${d.game==='mines'?'active':''}" data-action="game-tab" data-game="mines">Mines</button></div><div class="game-message">${H(msg)}</div>${board}<div class="game-controls">${btn(I('refresh')+'New game','game-reset')}</div><p class="muted" style="font-size:12px;text-align:center">Made for LiteOS. No download needed.</p></div>`;}
function photosHTML(){const photos=S.files.filter(f=>!f.trashed&&f.mime?.startsWith('image/'));return `<div class="photo-app"><div class="eyebrow">A FRESH PERSPECTIVE</div><h2>Make it your own.</h2><p class="muted" style="font-size:13px">Choose a Lite wallpaper, or bring a photo from your device.</p><div class="photo-grid">${[['blue','Twilight'],['aurora','Aurora'],['dusk','Dusk'],['midnight','Midnight'],['light','Daylight']].map(([v,n])=>`<div class="photo-card"><div class="wallpaper-preview wallpaper-${v}"></div><strong>${n}</strong><button class="button secondary" data-action="wallpaper" data-value="${v}">Set background</button></div>`).join('')}</div><div class="section-heading" style="margin-top:26px"><h3>Your pictures</h3>${btn(I('upload')+'Import','photo-import','secondary small')}</div>${photos.map(recentHTML).join('')||'<p class="muted" style="font-size:13px">Your imported pictures will appear here.</p>'}</div>`;}
function paintHTML(w){return `<div class="paint-layout"><div class="paint-tools"><label>Ink <input type="color" data-paint-color value="${H(w.data.color||'#347cf0')}"></label><label>Size <input type="range" data-paint-size min="1" max="30" value="${w.data.size||4}"></label><span style="flex:1"></span>${btn('Clear','paint-clear','secondary small')}${btn(I('save')+'Save','paint-save','secondary small')}</div><div class="paint-area"><canvas width="1000" height="650" data-paint="${w.id}" aria-label="Drawing canvas"></canvas></div><div class="statusbar"><span>Lite Paint · Draw with touch or mouse</span><span>PNG</span></div></div>`;}
function securityHTML(){return `<div class="settings-body"><div class="eyebrow">YOUR SPACE, YOUR CONTROL</div><h2>Lite Security</h2><div class="security-hero">${I('security')}<span><h3>${S.user?'Account protection is active':'Explore with peace of mind.'}</h3><p>${S.user?'Local password profile · Device storage':'Guest files stay on this device. Sign in for family controls.'}</p></span></div><div class="settings-card"><h3>Protection overview</h3><div class="list-info"><div><span>Connection</span><strong>${location.protocol==='https:'?'HTTPS encrypted':'Local development'}</strong></div><div><span>Device profile</span><strong>${S.user?'Signed in':'Not connected'}</strong></div><div><span>Family policies</span><strong>${S.user?'Applies to LiteOS actions':'Device mode'}</strong></div><div><span>Imported applications</span><strong>Sandboxed browser apps</strong></div><div><span>AI credentials</span><strong>Server secret</strong></div></div></div><div class="settings-card"><h3>Security integrations</h3><p>Export structured audit events for your security tools. Local events include sign-ins, password changes, imports, and family-policy changes.</p>${btn(I('download')+'Export audit JSON','audit-export')}${btn('Open group policies','open','secondary','data-app="settings" data-category="security" data-tab="policies"')}</div><div class="notice">${I('info')}Lite Security protects actions within LiteOS. Your device’s antivirus, firewall, and operating-system security remain managed by your device.</div></div>`;}
function remoteHTML(w){if(w.data.url)return `<div class="reader" style="height:100%"><iframe class="remote-frame" src="${H(w.data.url)}" title="Remote Windows session" sandbox="allow-scripts allow-forms allow-pointer-lock allow-presentation" allow="fullscreen; gamepad"></iframe></div>`;if(w.data.previewType){if(w.data.previewType==='html')return `<div class="reader" style="height:100%"><iframe src="${H(w.data.blobURL)}" sandbox="allow-scripts allow-forms" title="Imported browser application"></iframe></div>`;if(w.data.previewType==='text')return `<div class="preview-text">${H(w.data.content)}</div>`;return `<div class="preview-media">${w.data.previewType==='image'?`<img src="${H(w.data.blobURL)}" alt="${H(w.data.name)}">`:w.data.previewType==='audio'?`<audio src="${H(w.data.blobURL)}" controls></audio>`:`<video src="${H(w.data.blobURL)}" controls></video>`}</div>`;}return `<div class="remote-app">${T('remote')}<div class="eyebrow">YOUR WINDOWS PC, CONNECTED</div><h2>A bridge to your bigger apps.</h2><p class="muted" style="font-size:14px">Windows executables and Steam games need a Windows computer. Connect a compatible, already-running HTTPS browser streaming service to view it here.</p><form data-form="remote"><label class="field"><span>Streaming web address</span><input class="input" name="url" type="url" placeholder="https://your-streaming-service.example" required></label><button class="button">Open connection</button></form><div class="notice">${I('info')}LiteOS does not include a Windows virtual machine or a streaming server. The service must support embedding and browser input. If it blocks embedding, open it in a separate tab.</div><div style="display:flex;gap:9px;flex-wrap:wrap">${btn(I('external')+'Steam Remote Play info','external','secondary','data-url="https://store.steampowered.com/remoteplay"')}${btn('Manage imported apps','open','secondary','data-app="files" data-path="/Home/Apps"')}</div></div>`;}
const settingsCategories={system:['System','display'],personal:['Personalization','paint'],accounts:['Accounts','users'],security:['Security','security'],privacy:['Privacy','privacy'],apps:['Applications','store'],network:['Network','network'],accessibility:['Accessibility','accessibility']};
const settingTabs={system:[['overview','Overview'],['display','Display'],['performance','Performance'],['storage','Storage'],['danger','Danger']],personal:[['wallpaper','Background'],['theme','Theme'],['start','Start']],accounts:[['profile','Your account'],['family','Family'],['password','Password'],['sessions','Sessions']],security:[['overview','Overview'],['policies','Group policies'],['audit','Audit log']],privacy:[['data','Your data'],['sharing','Sharing']],apps:[['installed','Installed apps'],['imports','Importing']],network:[['status','Status'],['remote','Remote Windows']],accessibility:[['display','Display & motion']]};
function settingsHTML(w){const d=w.data,c=d.category;if(!settingTabs[c])d.category='system';const tabs=settingTabs[d.category];if(!tabs.some(t=>t[0]===d.tab))d.tab=tabs[0][0];return `<div class="settings-layout"><nav class="settings-sidebar"><div class="settings-profile"><div class="avatar">${H(initials())}</div><span><strong>${H(displayName())}</strong><small>${S.user?H(S.user.username)+' · '+S.user.role:'Your personal workspace'}</small></span></div>${Object.entries(settingsCategories).map(([k,[n,i]])=>`<button class="nav-item ${k===d.category?'active':''}" data-action="settings-category" data-category="${k}">${I(i)}<span>${n}</span></button>`).join('')}</nav><div class="settings-body"><h2>${settingsCategories[d.category][0]}</h2><p class="settings-subtitle">${({system:'A space that works the way you do.',personal:'A little more like you.',accounts:'Your people, your passwords, your peace of mind.',security:'Thoughtful controls for your digital space.',privacy:'Know what stays on this device and what you share.',apps:'The tools that make this space yours.',network:'Connected, on this device.',accessibility:'A comfortable space for everyone.'})[d.category]}</p><div class="settings-tabs">${tabs.map(([v,n])=>`<button class="${d.tab===v?'active':''}" data-action="settings-tab" data-tab="${v}">${n}</button>`).join('')}</div>${settingsContent(d.category,d.tab)}</div></div>`;}
function card(title,content,description=''){return `<section class="settings-card"><h3>${title}</h3>${description?`<p>${description}</p>`:''}${content}</section>`;}
function settingToggle(title,detail,key){return `<div class="setting-row"><span><strong>${title}</strong><small>${detail}</small></span><button class="toggle ${S.prefs[key]?'on':''}" data-action="toggle-pref" data-key="${key}" role="switch" aria-label="${H(title)}" aria-checked="${!!S.prefs[key]}"></button></div>`;}
function settingSelect(title,detail,key,options){return `<div class="setting-row"><span><strong>${title}</strong><small>${detail}</small></span><select class="input" data-pref="${key}" aria-label="${H(title)}">${options.map(([v,n])=>`<option value="${v}" ${String(S.prefs[key])===String(v)?'selected':''}>${n}</option>`).join('')}</select></div>`;}
function cloudNotice(){return `<div class="notice">${I('user')}Create a free device profile to use passwords and family controls. Your files stay in this browser.</div>${btn('Connect an account','account','')}`;}
function healthHTML(){const h=S.health;return `<div class="list-info"><div><span>Browser usage · all LiteOS profiles and games</span><strong>${h?.usage==null?'Not measured':fmtSize(h.usage)}</strong></div><div><span>Estimated browser quota</span><strong>${h?.quota==null?'Not reported':fmtSize(h.quota)}</strong></div><div><span>Persistent storage</span><strong>${h?h.persistent?'Granted':'Not granted':'Not checked'}</strong></div></div><p>Browser estimates cover this site's storage. Keep downloaded backups; browser data can still be cleared manually.</p>${btn('Refresh storage report','storage-health','secondary')}${navigator.storage?.persist?btn('Request persistent storage','storage-persist','secondary'):''}`;}
function settingsContent(c,t){const used=S.files.reduce((n,f)=>n+(f.size||0),0);if(c==='system'){
 if(t==='danger')return `<section class="settings-card danger-card">${I('alert')}<h3>Clear Browser Data</h3><p>Remove all LiteOS profiles, files, game libraries, game saves, passwords, preferences, and LiteOS cookies from this browser. Download a backup first if you want to keep your work. A parent in your family must approve with their password.</p><p>This clears data belonging to LiteOS. Websites cannot erase other websites’ cookies, downloads, or your browser’s full history.</p>${btn('Clear Browser Data','clear-browser-dialog','danger')}</section>`;
 if(t==='display')return card('Your display',settingSelect('Interface theme','Choose light, dark, or follow your device.','theme',[['light','Light'],['dark','Dark'],['system','Use device setting']])+settingSelect('Text size','Larger text for a more comfortable workspace.','fontScale',[['normal','Default'],['large','Large']])+settingToggle('Transparency','Glass effects in Start and the taskbar.','transparency')+settingToggle('Show desktop shortcuts','Keep your most-used Lite apps close.','desktopIcons'));
 if(t==='performance')return card('Performance mode',settingSelect('Rendering profile','Balanced is recommended. Efficiency caps LiteCraft at 30 FPS and reduces transparency; Quality allows a sharper game image.','performanceMode',[['balanced','Balanced'],['efficiency','Efficiency'],['quality','Quality']])+`<p>Minimized LiteCraft windows and hidden tabs stop drawing. Game simulation pauses until you resume. These settings apply to LiteOS and supported apps.</p>`)+card('Browser storage',healthHTML());
 if(t==='storage')return card('LiteFS storage',`<div class="stat-grid"><div class="stat"><strong>${fmtSize(used)}</strong><small>File data</small></div><div class="stat"><strong>${S.files.filter(f=>f.kind==='file'&&!f.trashed).length}</strong><small>Files</small></div><div class="stat"><strong>${S.files.filter(f=>f.trashed).length}</strong><small>In Recycle Bin</small></div></div><div class="progress-track"><div style="width:${Math.max(1,Math.min(100,used/(250*1048576)*100))}%"></div></div><p class="muted" style="font-size:12px">${S.user?'250 MB local allowance per profile; browser storage limits also apply.':'Guest storage uses your browser’s available device storage.'} Upload limit: ${S.pol.maxUploadMB} MB per file.</p>${btn('Open your files','open','secondary','data-app="files" data-path="/Home"')}`)+card('Browser storage',healthHTML())+card('Your file structure','<div class="list-info"><div><span>L:/Home</span><strong>Your personal files</strong></div><div><span>L:/Home/Documents</span><strong>Notes & scripts</strong></div><div><span>L:/Home/Downloads</span><strong>Imported files</strong></div><div><span>L:/Home/Apps</span><strong>Web app manifests</strong></div></div>');
 return `<div class="about-logo"><img src="/assets/lite.svg" alt="LiteOS logo"><span><strong>LiteOS</strong><small>A little lighter. A lot more you.</small></span></div>`+card('Your system',`<div class="list-info"><div><span>Edition</span><strong>LiteOS Personal</strong></div><div><span>Version</span><strong>1.1.0 · Desktop edition</strong></div><div><span>Workspace</span><strong>${S.user?'Device profile':'Guest · This device'}</strong></div><div><span>File system</span><strong>LiteFS</strong></div><div><span>Language</span><strong>LiteScript 0.1</strong></div><div><span>Display</span><strong>${innerWidth} × ${innerHeight}</strong></div></div>`)+card('Session preferences',settingSelect('Automatically lock','Locks your device profile when inactive. Guest mode uses a simple lock screen.','autoLockMinutes',[[0,'Never'],[5,'5 minutes'],[15,'15 minutes'],[30,'30 minutes'],[60,'1 hour']])+settingToggle('Taskbar seconds','Show seconds in your desktop clock.','showSeconds')+settingToggle('Do not disturb','Keep notifications in Notification center without pop-up messages.','doNotDisturb'));
 }
 if(c==='personal'){
 if(t==='wallpaper')return card('Choose your background',`<div class="wallpaper-grid">${[['blue','Twilight'],['aurora','Aurora'],['dusk','Dusk'],['midnight','Midnight'],['light','Daylight']].map(([v,n])=>`<button class="wallpaper-preview wallpaper-${v} ${S.prefs.wallpaper===v?'selected':''}" data-action="wallpaper" data-value="${v}" aria-label="${n}"><small>${n}</small></button>`).join('')}</div>${btn(I('upload')+'Choose a photo','background-import','secondary small')}`,'Start fresh with a Lite wallpaper, or use your own photo.');
 if(t==='theme')return card('Appearance',settingSelect('Theme','Set the mood of your workspace.','theme',[['light','Light'],['dark','Dark'],['system','Use device setting']])+settingToggle('Transparency effects','A softer, layered desktop.','transparency'))+card('Your accent color',`<div class="color-options">${['#347cf0','#7273dc','#28967d','#cf6f96','#cc8639','#5b728f'].map(col=>`<button class="color-dot ${S.prefs.accent===col?'selected':''}" style="background:${col}" data-action="accent" data-value="${col}" aria-label="Accent ${col}"></button>`).join('')}</div>`);
 return card('Start & desktop',settingToggle('Full-screen Start','A larger app screen on desktop. Phones always use full screen.','startFullscreen')+settingToggle('Desktop shortcuts','Show Lite apps on the desktop.','desktopIcons')+settingToggle('Reduced motion','Keep window transitions still.','reduceMotion')+settingSelect('Taskbar alignment','Place Start and your app icons in the center or on the left.','taskbarAlignment',[['center','Center'],['left','Left']]))+card('Start pins','<p>Choose All apps in Start to pin your favorites. Use Edit pins to remove a pin.</p>'+btn('Customize Start','start','secondary'));
 }
 if(c==='accounts'){
 if(t==='profile')return card('Your account',`<div class="family-row"><div class="avatar">${H(initials())}</div><span><strong>${H(displayName())}</strong><small>${S.user?H(S.user.username)+' · '+S.user.role+' account':'Guest session'}</small></span><span class="pill">${S.user?'Local profile':'Device'}</span></div><p class="muted" style="font-size:13px;margin-top:15px">${S.user?'Your files and settings stay in this browser. Each family member has a separate file space. Download files or use a workspace backup to move to another device.':'Your guest files stay in this browser. Create a free local profile for a password and family controls. No cloud database or billing setup is required.'}</p>${S.user?btn('Sign out','logout','secondary'):btn('Sign in or create account','account','')}`);
 if(!S.user)return cloudNotice();
 if(t==='family')return S.user.role!=='parent'?card('Family managed','<p class="muted">Your parent manages family members and permissions in LiteOS. Each profile has a separate file space on this device.</p>'):card('Your family',`${S.family.map(u=>`<div class="family-row"><div class="avatar">${H(u.display_name.slice(0,1).toUpperCase())}</div><span><strong>${H(u.display_name)}</strong><small>@${H(u.username)}</small></span><span class="pill">${u.role}</span></div>`).join('')}${btn(I('plus')+'Add family member','family-add','secondary small','style="margin-top:16px"')}`,'Parents can create child accounts or add another parent. Each person gets a separate password and file space.')+card('Parental controls','<p>Child accounts cannot use cloud AI, use Share, or open external websites through LiteOS unless a parent enables those permissions.</p>'+btn('Manage group policies','open','secondary','data-app="settings" data-category="security" data-tab="policies"'));
 if(t==='password')return card('Change your password',`<form data-form="password"><label class="field"><span>Current password</span><input class="input" name="current" type="password" autocomplete="current-password" required></label><label class="field"><span>New password</span><input class="input" name="password" type="password" autocomplete="new-password" minlength="8" required><small>Use at least 8 characters.</small></label><button class="button">Update password</button></form>`,'Other sessions will be signed out after you change your password.');
 return card('Signed-in sessions',S.sessions.map(s=>`<div class="family-row"><span><strong>${s.current?'This device':'Browser session'}</strong><small>${H(s.device.slice(0,65))}<br>Signed in ${H(new Date(s.created_at).toLocaleString())}</small></span>${s.current?'<span class="pill success">Current</span>':btn('Revoke','session-revoke','secondary small',`data-id="${s.token_hash}"`)}</div>`).join('')||'<p class="muted">No other sessions.</p>');
 }
 if(c==='security'){
 if(t==='overview')return card('Account & workspace protection',`<div class="security-hero">${I('security')}<span><h3>Built-in, thoughtful controls.</h3><p>Password profiles, separate file spaces, family permissions, and device file sharing.</p></span></div>${btn('Open Lite Security','open','secondary','data-app="security"')}`)+card('Data boundaries','<p>Accounts, files, and salted password hashes are saved in this browser’s IndexedDB storage. Family policies apply to LiteOS actions. Someone with control of the browser or device can inspect or change its local storage; these controls are not a device security boundary.</p><p>These controls apply inside LiteOS. They do not change Windows Group Policy, scan executables, or manage your device’s firewall.</p>');
 if(t==='policies'){if(!S.user)return cloudNotice();const rows=[['allowAI','Cloud AI assistant','Allow AI requests for this family.'],['allowSharing','File sharing','Allow downloading copies through Share and the device share sheet.'],['allowImports','File imports','Allow files to be imported into device storage.'],['allowGameRuntime','Installed game runtimes','Allow Heroes III and other enabled game runtimes.'],['childGames','Children: installed games','Allow child profiles to run installed game runtimes.'],['allowTerminal','Lite Terminal','Show the LiteScript interpreter in the interface.'],['allowExternalApps','External web apps','Allow web shortcuts through LiteOS.'],['childAI','Children: AI assistant','Let child accounts send messages to the AI provider.'],['childSharing','Children: file sharing','Let child accounts send file copies through Share.'],['childExternalApps','Children: external apps','Let child accounts open external sites through LiteOS.']];return card('Family group policies',rows.map(([k,n,d])=>`<div class="policy-row"><span><strong>${n}</strong><small>${d}</small></span><button class="toggle ${S.pol[k]?'on':''}" data-action="policy-toggle" data-key="${k}" role="switch" aria-label="${n}" aria-checked="${!!S.pol[k]}" ${S.user.role!=='parent'?'disabled':''}></button></div>`).join('')+`<div class="policy-row"><span><strong>Maximum upload</strong><small>Size limit for each imported file.</small></span><select class="input" style="width:110px" data-policy="maxUploadMB" ${S.user.role!=='parent'?'disabled':''}>${[1,5,10,20].map(v=>`<option value="${v}" ${S.pol.maxUploadMB===v?'selected':''}>${v} MB</option>`).join('')}</select></div>`,'A parent password is required for every policy change. Policies apply to this browser’s LiteOS profiles, not to the host operating system or other websites.');}
 if(!S.user||S.user.role!=='parent')return card('Parent access required','<p>Audit events are available to parent accounts in your family.</p>');return card('Family audit log',`${btn(I('download')+'Export JSON','audit-export','secondary small')}<div style="margin-top:12px">${S.audit.length?S.audit.map(a=>`<div class="audit-row"><strong>${H(a.event)}</strong><small>${H(a.username||'Family')} · ${H(new Date(a.created_at).toLocaleString())}</small>${a.detail?`<p>${H(a.detail)}</p>`:''}</div>`).join(''):'<p class="muted">No events yet.</p>'}</div>`,'Structured events can be imported into your SIEM or other security tools.');
 }
 if(c==='privacy'){
 if(t==='data')return card('Workspace backups','<div class="backup-actions">'+btn(I('download')+'Export workspace','workspace-export','secondary')+btn(I('upload')+'Restore workspace','workspace-import','secondary')+'</div>','Move your files and appearance between devices with a password-protected .litebackup file. Backups support up to 50 MB; download larger files separately.')+card('Where your data lives','<div class="list-info"><div><span>Guest files</span><strong>IndexedDB · This browser</strong></div><div><span>Profile files</span><strong>IndexedDB · This browser</strong></div><div><span>Session token</span><strong>This browser only</strong></div><div><span>Preference cookie</span><strong>Theme & wallpaper only</strong></div><div><span>AI conversations</span><strong>Memory · Current session</strong></div><div><span>Tracking & advertising</span><strong>None built in</strong></div></div>')+card('Your choices',settingToggle('Notification history','Keep in-session notices in the quick settings panel.','notifications')+'<p class="muted" style="font-size:12px;margin-top:16px">Clearing this device’s LiteOS data is available under System → Danger, with a parent’s approval.</p>');
 return card('File sharing','<p>Use Lite Files → Share to send copies through your device’s share sheet or download them. There are no hosted public links, uploads, expiry timers, or monthly storage charges.</p><p>Copies you send cannot be revoked. Your parent can control the Share action in Group policies.</p>');
 }
 if(c==='apps'){
 if(t==='imports')return card('Bring your own files','<p>Images, text, audio, video, and LiteScript files open in Lite apps. Run HTML, JavaScript (.js and .mjs), and LiteScript (.lite) from File Explorer. A .liteapp file is a JSON manifest with a name and an HTTPS URL.</p><p>Windows .exe, .msi, and Steam downloads are stored as files. They require Windows or a compatible remote PC service to execute.</p>'+btn(I('upload')+'Import from this device','file-import','secondary'))+card('Example .liteapp','<pre class="preview-text" style="padding:5px;font-size:12px">'+H(JSON.stringify({name:'My app',url:'https://example.com',mode:'external'},null,2))+'</pre>');
 const installed=S.user?S.files.filter(f=>!f.trashed&&f.path.startsWith('/Home/Apps/')&&f.kind==='file'):[];return card('Built-in Lite apps',`<div class="start-grid">${['apps','files','write','sheets','notes','browser','assistant','terminal','photos','paint','calc','games'].map(a=>`<button class="start-app" data-action="open" data-app="${a}">${T(a)}<span>${apps[a].short}</span></button>`).join('')}</div>`)+card('Your imported apps',installed.map(recentHTML).join('')||'<p class="muted">Add your first app from Lite Store.</p>')+btn('Explore Lite Store','open','secondary','data-app="store"');
 }
 if(c==='network')return t==='remote'?card('Windows & game streaming','<p>Open a QEMU guest in LiteVM or connect a compatible streaming service for your Windows PC.</p>'+btn('Open Remote Windows','open','secondary','data-app="remote"')+btn('Open LiteVM','open','secondary','data-app="litevm"')):card('Connection status',`<div class="list-info"><div><span>Internet</span><strong>${navigator.onLine?'Online':'Offline'}</strong></div><div><span>File storage</span><strong>On this device</strong></div><div><span>Device profile</span><strong>${S.user?'Signed in':'Guest'}</strong></div><div><span>AI provider</span><strong>${S.status.ai?H(S.status.provider):'Not configured'}</strong></div></div>${btn(I('refresh')+'Check connection','diagnostics','secondary small','style="margin-top:14px"')}`)+card('About connectivity','<p>Guest files and built-in tools use your browser. Local accounts and files need no server database. Google and optional cloud AI need an internet connection. Wi-Fi and network hardware are managed by your device.</p>');
 if(c==='accessibility')return card('Comfort & clarity',settingSelect('Text size','Choose a comfortable reading size.','fontScale',[['normal','Default'],['large','Large']])+settingToggle('High contrast','Stronger text, borders, and controls.','highContrast')+settingToggle('Reduce motion','Disable window and panel animations.','reduceMotion')+settingToggle('Transparency','Turn off glass effects for a solid background.','transparency'))+card('Keyboard shortcuts','<div class="list-info"><div><span>Open Start</span><strong>Ctrl + Space</strong></div><div><span>Search</span><strong>Ctrl + K</strong></div><div><span>Close a menu</span><strong>Escape</strong></div><div><span>Save in Notes</span><strong>Ctrl + S</strong></div><div><span>Send a message</span><strong>Enter</strong></div></div>');
 return '';
}
function lockHTML(){const name=S.lockUser?.display_name||displayName();return `<section class="lock-screen"><div class="brand lock-brand">${mark()}LiteOS</div><div><div class="lock-time" id="lock-time">${H(new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}))}</div><div class="lock-date">${H(new Date().toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'}))}</div><div class="avatar">${H(name.slice(0,1).toUpperCase())}</div><h2>${H(name)}</h2>${S.lockUser?`<form data-form="unlock"><input class="input" type="password" name="password" autocomplete="current-password" placeholder="Your password" required aria-label="Password"><button class="button">Unlock your space</button><div class="form-error" id="unlock-error"></div></form>`:btn('Welcome back','unlock-guest','')}<small>${S.lockUser?'Your device profile is locked.':'Guest session · No password set'}</small></div></section>`;}
function showModal(html,type='',data={}){S.modal={type,data};$('#dialogs').innerHTML=`<div class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true"><button class="icon-button modal-close" data-action="modal-close" aria-label="Close dialog">${I('close')}</button>${html}</section></div>`;requestAnimationFrame(()=>$('#dialogs input:not([type=checkbox]),#dialogs textarea')?.focus());}
function hideModal(){
 const transfer=S.modal?.type==='vm-receive'&&S.modal.data.transfer;
 if(transfer&&!transfer.settled){transfer.settled=true;transfer.reply(false,'The file was not saved.');}
 S.modal=null;$('#dialogs').innerHTML='';
}
function showAuth(mode='login'){S.authMode=mode;showModal(`<div class="brand">${mark()}LiteOS</div><h2>${mode==='register'?'A space of your own.':'Welcome to your space.'}</h2><p class="muted">${mode==='register'?'Create your family’s first parent account.':'Open a profile saved in this browser. Profiles do not automatically sync to other devices.'}</p><div class="auth-tabs"><button class="${mode==='login'?'active':''}" data-action="auth-tab" data-mode="login">Sign in</button><button class="${mode==='register'?'active':''}" data-action="auth-tab" data-mode="register">Create account</button></div><form data-form="auth">${mode==='register'?'<label class="field"><span>Your name</span><input class="input" name="display_name" autocomplete="name" maxlength="60" required></label>':''}<label class="field"><span>Username</span><input class="input" name="username" autocomplete="username" pattern="[A-Za-z0-9_]{3,30}" title="3–30 letters, numbers, or underscores" required></label><label class="field"><span>Password</span><div class="password-wrap"><input class="input" name="password" id="auth-password" type="password" autocomplete="${mode==='register'?'new-password':'current-password'}" ${mode==='register'?'minlength="8"':''} required><button type="button" class="icon-button" data-action="password-show" aria-label="Show or hide password">${I('eye')}</button></div>${mode==='register'?'<small>At least 8 characters. Your password is never stored as plain text.</small>':''}</label>${mode==='login'?'<label class="checkbox"><input name="remember" type="checkbox" checked>Keep me signed in on this device</label>':'<div class="notice">This creates a parent account for a new family. A parent can add child accounts in Settings → Accounts → Family. These profiles exist only in this browser; they do not use a cloud database.</div>'}<div class="form-error" id="auth-error"></div><button class="button" style="width:100%">${mode==='register'?'Create your account':'Sign in'}</button></form><div style="text-align:center;margin-top:17px"><button class="text-button" data-action="modal-close">Continue in guest mode</button></div>`,'auth');}
function accountMenu(){if(!S.user){showAuth();return;}openApp('settings',{category:'accounts',tab:'profile'});}
function askParent(title,description,action,data={}){if(!S.user){showAuth();return;}showModal(`<h2>${H(title)}</h2><p>${H(description)}</p><form data-form="parent"><label class="field"><span>Parent username</span><input class="input" name="username" autocomplete="username" value="${S.user.role==='parent'?H(S.user.username):''}" required ${action==='policy'?'readonly':''}></label><label class="field"><span>Parent password</span><input class="input" name="password" type="password" autocomplete="current-password" required></label><div class="form-error" id="parent-error"></div><div class="form-actions">${btn('Cancel','modal-close','secondary')}<button class="button ${action==='clear'?'danger':''}">${action==='clear'?'Approve and clear':'Approve change'}</button></div></form>`,'parent',{action,...data});}
function downloadBlob(blob,name){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);}
async function downloadFile(f){if(f)downloadBlob(await fileBlob(f),f.name);}
function external(url){if(!requireFeature('allowExternalApps'))return;let parsed;try{parsed=new URL(url);if(parsed.protocol!=='https:')throw Error();}catch{toast('Use a valid HTTPS address.',true);return;}window.open(parsed.href,'_blank','noopener,noreferrer');}
async function openFile(f){if(!f)return;if(f.trashed){await updateFile(f,{trashed:false});toast('File restored.');render();return;}if(f.kind==='folder'){const w=currentWin();if(w&&['files','bin'].includes(w.app)){w.app='files';navigateFolder(w.data,f.path);render();}else openApp('files',{path:f.path});return;}
 if(/\.liteapp$/i.test(f.name)){if(!requireAppAccount()||!requireFeature('allowExternalApps'))return;try{const manifest=JSON.parse(await readContent(f));const url=webAddress(manifest.url);if(url.protocol!=='https:')throw Error();if(manifest.app==='google'||f.name==='Google.liteapp'&&url.href==='https://www.google.com/'&&manifest.mode==='external'){openApp('google');return;}if(manifest.mode==='embedded'){if(url.origin===location.origin)throw Error('Embedded web apps must use another origin.');openApp('apphost',{kind:'web',url:url.href,name:String(manifest.name||f.name).slice(0,60),fileId:f.id,sandboxToken:newId()});}else openBrowserDestination(webDestination(url.href));}catch{toast('Invalid .liteapp manifest. Use a name and an HTTPS URL.',true);}return;}
 if(/\.(exe|msi|dll|bat|cmd|com|scr|appx|msix|deb|rpm|dmg|apk|jar|zip|7z|iso|acf)$/i.test(f.name)){showModal(`<h2>${H(f.name)}</h2><p>This file is safely stored in LiteOS. It needs its native operating system or a compatible remote computer to run.</p><p>Heroes III uses its own browser engine. Other Windows games need a compatible native or remote computer.</p>${btn('Open LiteVM','open','secondary','data-app="litevm"')}<div class="form-actions">${btn('Download file','modal-download','secondary',`data-file="${f.id}"`)}${btn('Remote Windows','modal-remote','')}</div>`,'native');return;}
 if(['html','wasm'].includes(programKind(f.name))){
  if(!requireAppAccount())return;
  showModal(`<h2>${H(f.name)}</h2><p>Run this file inside the LiteOS sandbox, or install a copy in your Apps folder.</p><div class="form-actions">${btn('Install in Apps','file-install','secondary',`data-file="${f.id}"`)}${btn('Run','file-run','',`data-file="${f.id}"`)}</div>`,'open-program');
  return;
 }
 if(f.mime?.startsWith('image/')||f.mime?.startsWith('audio/')||f.mime?.startsWith('video/')){const blob=await fileBlob(f),blobURL=URL.createObjectURL(blob);openApp('remote',{previewType:f.mime?.startsWith('image/')?'image':f.mime?.startsWith('audio/')?'audio':f.mime?.startsWith('video/')?'video':'html',blobURL,name:f.name,url:null});return;}
 if(f.size>1048576){showModal(`<h2>A bigger file.</h2><p>The Lite Notes editor supports text up to 1 MB. You can download this file to open it on your device.</p>${btn('Download file','modal-download','secondary',`data-file="${f.id}"`)}`);return;}
 if(/\.md$/i.test(f.name)){openApp('write',{fileId:f.id,name:f.name,text:await readContent(f),saved:true});return;}if(/\.(litesheet|csv)$/i.test(f.name)){const text=await readContent(f);openApp('sheets',{fileId:/\.csv$/i.test(f.name)?null:f.id,name:f.name.replace(/\.csv$/i,'.litesheet'),cells:f.name.toLowerCase().endsWith('.csv')?parseCSV(text):parseSheet(text),selected:'A1',saved:!f.name.toLowerCase().endsWith('.csv')});return;}
 openApp('notes',{fileId:f.id,name:f.name,text:await readContent(f),saved:true});
}
async function launchProgram(file,confirmed=false) {
 if(!file||file.kind!=='file'||file.trashed||!requireAppAccount())return;
 const kind=programKind(file.name);
 if(!kind)throw Error('Choose an HTML, JavaScript, WebAssembly, or LiteScript file.');
 if(!requireFeature('allowTerminal'))return;
 if(file.size>MAX_PROGRAM_BYTES)throw Error('Runnable files can be up to 1 MB.');
 if(kind==='litescript'&&!confirmed) {
  showModal(`<h2>Run ${H(file.name)}?</h2><p>LiteScript can read and modify files in this LiteOS profile.</p><div class="form-actions">${btn('Cancel','modal-close')}${btn('Run script','file-run-confirm','',`data-file="${file.id}"`)}</div>`,'run-script',{profile:profileScope()});
  return;
 }
 const scope=profileScope();
 const content=kind==='wasm'?await (await fileBlob(file)).arrayBuffer():await readContent(file);
 if(S.lock||profileScope()!==scope)return;
 if(kind==='litescript') {
  openApp('terminal');
  await runCommands(S.wins.find(win=>win.app==='terminal'),content);
  return;
 }
 openApp('apphost',{kind,name:file.name,fileId:file.id,content,sandboxToken:newId()});
}
const profileScope=()=>S.user?.id||'guest';
function vmAccess(){return Boolean(S.user&&!S.lock&&!crossOriginIsolated&&allowed('allowGameRuntime')&&allowed('allowExternalApps'));}

function liteVmHTML(win){
 return qemuWorkspaceView({win,escape:H,tile:T,signedIn:!!S.user,access:vmAccess(),isolated:crossOriginIsolated,
  remembered:S.user?S.prefs.vmCompanion:'',embedded:location.pathname==='/arclink-embed'});
}

const vmReceived=new WeakMap();
addEventListener('message',event=>{
 const data=event.data;
 if(!['liteos:vm-ready','liteos:vm-activity','liteos:vm-file'].includes(data?.type))return;
 const win=S.wins.find(w=>w.app==='litevm'&&w.data.vm?.bridge===data.bridge);
 const vm=win?.data.vm;
 const frame=win&&document.querySelector(`iframe[data-vm-frame="${win.id}"]`);
 if(!vm||event.origin!==vm.origin||frame?.contentWindow!==event.source)return;
 const send=(type,fields)=>event.source.postMessage({type,bridge:vm.bridge,...fields},vm.origin);
 const allow=vmAccess(),max=allow&&allowed('allowImports')?S.pol.maxUploadMB*1048576:0;
 if(data.type==='liteos:vm-ready'){send('liteos:vm-capabilities',{connect:allow,maxDownloadBytes:max});return;}
 if(data.type==='liteos:vm-activity'){if(allow)S.lastActivity=Date.now();return;}
 if(typeof data.id!=='string'||!/^[a-f0-9-]{36}$/.test(data.id))return;
 const reply=(ok,error)=>send('liteos:vm-file-result',{id:data.id,ok,error});
 if(!max||!(data.blob instanceof Blob)||data.blob.size>max||typeof data.name!=='string'||data.name.length>120){
  reply(false,'Sign in with file imports allowed and choose a file within your profile limit.');return;
 }
 const saved=vmReceived.get(vm)||new Set();
 vmReceived.set(vm,saved);
 if(saved.has(data.id)){reply(true);return;}
 if(S.modal){reply(false,'Close the current LiteOS dialog before saving a VM file.');return;}
 const transfer={id:data.id,win,vm,expected:profileScope(),blob:data.blob,name:data.name,reply,saved,settled:false};
 showModal(`<h2>Save from LiteVM?</h2><p>${H(data.name)} · ${fmtSize(data.blob.size)}</p><p>Save a copy in your LiteOS Downloads.</p><div class="form-actions">${btn('Cancel','modal-close')}${btn('Save file','vm-save-file','')}</div>`,'vm-receive',{transfer});
});

async function saveVmFile(){
 const transfer=S.modal?.type==='vm-receive'&&S.modal.data.transfer;
 if(!transfer||transfer.settled)return;
 transfer.settled=true;
 try{
  if(!vmAccess()||!allowed('allowImports')||profileScope()!==transfer.expected||!S.wins.includes(transfer.win)||transfer.win.data.vm!==transfer.vm)throw Error('The active VM or profile changed.');
  const saved=await importBlob(new File([transfer.blob],transfer.name),'/Home/Downloads','',transfer.expected);
  transfer.saved.add(transfer.id);
  if(transfer.saved.size>100)transfer.saved.delete(transfer.saved.values().next().value);
  if(profileScope()===transfer.expected&&!S.lock){toast('Saved '+saved.name+' to Downloads.');render();}
  transfer.reply(true);
 }catch(error){transfer.reply(false,error.message);}
 finally{if(S.modal?.data?.transfer===transfer)hideModal();}
}

let uploadBusy=false;
function pickFiles(path='/Home/Downloads',background=false,folder=false){if(!requireFeature('allowImports'))return;const input=document.createElement('input');input.type='file';input.multiple=!background;input.className='native-upload-input';input.setAttribute('aria-label',folder?'Choose folder to upload':'Choose files to upload');if(folder){input.setAttribute('webkitdirectory','');input.multiple=true;}if(background)input.accept='image/*';document.body.appendChild(input);input.addEventListener('cancel',()=>input.remove(),{once:true});input.addEventListener('change',()=>{queueUploads([...input.files],path,{background,folder});input.remove();},{once:true});input.click();}
async function importBlob(file,path='/Home/Downloads',relative='',expected=profileScope()){if(!requireFeature('allowImports'))throw Error('File imports are disabled.');if(!S.user&&(path==='/Home/Apps'||path.startsWith('/Home/Apps/')))throw Error('Sign in to save apps to your LiteOS account.');if(S.lock||profileScope()!==expected)throw Error('The active profile changed. Upload again from the intended account.');if(S.user){const form=new FormData();form.append('file',file);form.append('destination',path);form.append('relative',relative);const result=await api('/files/upload',{method:'POST',body:form,expectedUser:expected});if(profileScope()===expected)await refreshFiles();return S.files.find(f=>f.id===result.file.id)||result.file;}const plan=planUpload(S.files,file,path,relative,{maxBytes:S.pol.maxUploadMB*1048576});await localSet('files',plan.files);if(profileScope()===expected)S.files=plan.files;return plan.file;}
function queueUploads(files,path,{background=false,folder=false}={}){if(!requireFeature('allowImports'))return;if(!files.length){toast('Choose Upload folder to import a folder.',true);return;}if(files.length>1000){toast('Upload up to 1,000 files at a time.',true);return;}if(!uploadBusy)S.transfers=[];const scope=profileScope();for(const file of files)S.transfers.push({id:newId(),name:file.name,path,status:'queued',profile:scope,relative:folder?file.webkitRelativePath:'',background,_file:file});S.transfersOpen=true;render();runUploads();}
async function runUploads(){if(uploadBusy)return;uploadBusy=true;try{let job;while((job=S.transfers.find(j=>j.status==='queued'))){job.status='saving';render();await new Promise(resolve=>requestAnimationFrame(resolve));try{const f=await importBlob(job._file,job.path,job.relative,job.profile);job.path=f.path;job.status='done';if(job.background&&profileScope()===job.profile)await setCustomWallpaper(f);}catch(error){job.status='error';job.error=storageMessage(error);}finally{job._file=null;}render();}}finally{uploadBusy=false;render();}}
async function fileClipboardAction(action,w,f){if(!w||!['files','bin'].includes(w.app))return;if(action==='file-copy'||action==='file-cut'){if(!f||f.trashed)return;S.fileClipboard={id:f.id,mode:action==='file-cut'?'move':'copy',profile:profileScope()};S.context=null;render();toast(f.name+(action==='file-cut'?' cut. Choose a destination and Paste.':' copied. Choose a destination and Paste.'));return;}const clip=S.fileClipboard;if(!clip||clip.profile!==profileScope())throw Error('Copy a file in this profile first.');const source=S.files.find(f=>f.id===clip.id),destination=w.data.path;if(!S.user&&(destination==='/Home/Apps'||destination.startsWith('/Home/Apps/')))throw Error('Sign in to save apps to your LiteOS account.');if(S.user){await api('/files/'+clip.id+'/transfer',{method:'POST',expectedUser:clip.profile,body:JSON.stringify({mode:clip.mode,destination})});await refreshFiles();}else{const plan=transferFile(S.files,clip.id,destination,clip.mode);await localSet('files',plan.files);S.files=plan.files;}if(clip.mode==='move')S.fileClipboard=null;S.context=null;render();toast((source?.name||'Item')+(clip.mode==='move'?' moved.':' copied.'));}
async function setCustomWallpaper(f){if(S.wallpaperURL)URL.revokeObjectURL(S.wallpaperURL);S.wallpaperURL=URL.createObjectURL(await fileBlob(f));await savePrefs({wallpaper:'custom',wallpaperFile:f.id});}
async function loadWallpaper(){if(S.prefs.wallpaper==='custom'&&S.prefs.wallpaperFile){const f=S.files.find(f=>f.id===S.prefs.wallpaperFile);if(f&&!f.trashed&&f.mime.startsWith('image/')){if(S.wallpaperURL)URL.revokeObjectURL(S.wallpaperURL);S.wallpaperURL=URL.createObjectURL(await fileBlob(f));}else S.wallpaperURL=null;}}
function newFileDialog(w){const path=w&&['files','bin'].includes(w.app)&&!w.data.trash?w.data.path:'/Home/Documents';showModal(`<h2>A little something new.</h2><form data-form="new-file"><label class="field"><span>Kind</span><select class="input" name="kind"><option value="file">Text document</option><option value="folder">Folder</option><option value="script">LiteScript</option></select></label><label class="field"><span>Name</span><input class="input" name="name" placeholder="My new idea" required maxlength="100"></label><small>Created in ${H('L:'+path)}</small><div class="form-error" id="new-error"></div><div class="form-actions">${btn('Cancel','modal-close','secondary')}<button class="button">Create</button></div></form>`,'new-file',{path});}
async function saveNote(w){if(w.app==='write'&&!/\.md$/i.test(w.data.name))w.data.name+='.md';let f=S.files.find(f=>f.id===w.data.fileId);if(f){await updateFile(f,{content:w.data.text});if(f.name!==w.data.name)await updateFile(S.files.find(x=>x.id===f.id),{name:w.data.name});}else{let name=w.data.name.trim()||'Untitled.txt';if(/[\\/:*?"<>|]/.test(name))throw Error('Choose a document name without slashes.');if(!name.includes('.'))name+='.txt';f=await createFile('/Home/Documents/'+name,w.data.text);w.data.name=name;w.data.fileId=f.id;}w.data.saved=true;render();toast('Saved to LiteFS.');}
async function showFileHistory(file){
 const scope=profileScope();
 const {versions}=await api('/files/'+file.id+'/versions',{expectedUser:scope});
 if(S.lock||scope!==profileScope())return;
 showModal(`<h2>File History</h2><p>${H(file.name)}</p><div class="file-history-list">
 ${versions.map(version=>`<div><span><strong>${H(new Date(version.modified_at).toLocaleString())}</strong><small>${fmtSize(version.size)}</small></span>${btn('Restore copy','file-restore-version','secondary small',`data-file="${file.id}" data-version="${version.id}"`)}</div>`).join('')||'<p>Earlier versions appear after you save changes to this file.</p>'}
 </div>`,'file-history');
}
function fileMenu(f){if(!f)return;showModal(`<h2>${H(f.name)}</h2><p>${H('L:'+f.path)}</p><div style="display:grid;gap:10px">${f.trashed?`${btn('Restore','file-restore','secondary',`data-file="${f.id}"`)}${btn('Delete permanently','file-permanent','danger',`data-file="${f.id}"`)}`:`${btn(I('edit')+'Rename','file-rename','secondary',`data-file="${f.id}"`)}${S.user&&f.kind==='file'&&isAppFile(f.name)?btn('Install in Apps','file-install','secondary',`data-file="${f.id}"`):''}${S.user&&f.kind==='file'?btn('File History','file-history','secondary',`data-file="${f.id}"`):''}${f.mime?.startsWith('image/')?btn(I('photos')+'Set as background','file-wallpaper','secondary',`data-file="${f.id}"`):''}${btn(I('bin')+'Move to Recycle Bin','file-delete','secondary',`data-file="${f.id}"`)}`}</div>`,'file-menu');}
async function shareFile(f){if(!requireFeature('allowSharing'))return;if(S.user)await deviceAccounts.request('/feature',{body:{feature:'allowSharing'}});showModal(`<h2>A file worth sharing.</h2><p>Send a copy of ${H(f.name)} with your device’s share sheet, or download it to send yourself. LiteOS does not upload your file or create a public link.</p><p class="muted">A sent copy belongs to its recipient and cannot be revoked.</p><div class="form-actions">${btn(I('download')+'Download copy','modal-download','secondary',`data-file="${f.id}"`)}${navigator.share?btn('Share with device','native-share','',`data-file="${f.id}"`):''}</div>`,'share',{fileId:f.id});}
async function askAI(text){text=text.trim();if(!text||S.aiBusy)return;if(text.length>6000){toast('Keep each assistant message under 6,000 characters.',true);return;}if(!requireFeature('allowAI'))return;S.chatDraft='';S.chat.push({role:'user',content:text});S.aiBusy=true;render();try{if(S.user&&S.status.ai&&S.aiCode&&!S.aiUnavailable){const d=await api('/ai',{method:'POST',body:JSON.stringify({messages:aiContext(S.chat)})});S.chat.push({role:'assistant',content:d.answer});}else{S.chat.push({role:'assistant',local:true,content:localHelp(text)});}}catch(e){if(e.status===402)S.aiUnavailable='Provider credits unavailable';S.chat.push({role:'assistant',content:'Cloud AI: '+e.message+'\n\n'+localHelp(text),local:true});}finally{S.aiBusy=false;render();}}
function localHelp(text){text=text.toLowerCase();if(/snap|task view|taskbar|start menu|desktop/.test(text))return 'Arrange your workspace:\n\n• F9 opens Task View to switch between open windows.\n• Use Snap layouts on a window title bar for halves or quarters. Drag a title bar to a screen edge to snap it.\n• Start → All apps lets you pin or unpin apps.\n• Settings → Personalization → Start & taskbar changes taskbar alignment.\n• Click the clock for your calendar and notifications.\n• Task Manager lists your real LiteOS windows; closing a document asks you to save changes.\n\nThese features work locally without an AI request.';if(/script|terminal|code/.test(text))return 'Open Lite Terminal from Start and type HELP.\n\nTry:\nECHO Hello, LiteOS!\nDIR\nWRITE "Documents/My note.txt" Hello from LiteScript\n\nLiteScript supports variables with SET NAME=friend and ECHO Hello, %NAME%!. You can save multi-line scripts with a .lite extension in Lite Notes.\n\nThis is built-in LiteOS help. The optional connected AI service is configured separately.';if(/shar|friend/.test(text))return 'To share a file:\n1. Open Lite Files and select a file.\n2. Choose Share.\n3. Send a copy with your device share sheet, or download it to send yourself.\n\nNo paid database or file hosting is used. Sent copies cannot be revoked. Child accounts need a parent to enable sharing.';if(/parent|famil|child|danger/.test(text))return 'A new family starts with a parent account. In Settings → Accounts → Family, a parent can add children or another parent.\n\nGroup policies control AI, file sharing, imports, and web shortcuts. Child accounts have AI, the Share action, and external sites restricted by default. Local controls can be bypassed by someone who manages the browser.\n\nSettings → System → Danger contains Clear Browser Data. It always requires a parent password and clears only LiteOS data on this device.';return 'Welcome to LiteOS. Here are a few places to start:\n\n• Lite Files: create, import, download, and share files.\n• Lite Notes: write a thought or a .lite script.\n• Lite Paint: draw with a mouse or your finger.\n• Lite Store: add your favorite web shortcuts.\n• Settings: choose a background, personalize your desktop, and manage family controls.\n\nGuest files and signed-in profiles are saved in this browser. Download files to transfer them to another device. Windows executables need a remote Windows PC to run.\n\nThis is built-in help, available without an AI request.';}
async function runCommands(w,source){if(!w||w.data.running||!requireFeature('allowTerminal'))return;const scope=profileScope();if(S.user)await deviceAccounts.request('/feature',{body:{feature:'allowTerminal'}});if(S.lock||profileScope()!==scope||!S.wins.includes(w)||w.data.running)return;const checkScope=()=>{if(S.lock||profileScope()!==scope||!allowed('allowTerminal'))throw Error('The script stopped because the active profile changed.');};w.data.running=true;w.data.output.push({text:'L:\\Home> '+source,prompt:true});render();const fileAt=p=>{checkScope();return S.files.find(f=>f.path===p&&!f.trashed);};try{await runLiteScript(source,{username:S.user?.username||'Guest',print:t=>w.data.output.push({text:String(t)}),clear:()=>w.data.output=[],list:async p=>{checkScope();return S.files.filter(f=>!f.trashed&&f.path.slice(0,f.path.lastIndexOf('/'))===p);},isFolder:async p=>fileAt(p)?.kind==='folder',mkdir:async p=>{checkScope();return createFile(p,'','folder');},read:async p=>{const f=fileAt(p);if(!f||f.kind==='folder')throw Error('File not found: L:'+p);return readContent(f);},write:async(p,text)=>{const f=fileAt(p);if(f)await updateFile(f,{content:text});else await createFile(p,text);},remove:async p=>{const f=fileAt(p);if(!f)throw Error('File not found.');await updateFile(f,{trashed:true});},open:async name=>{checkScope();const key=Object.keys(apps).find(k=>k===name.toLowerCase()||apps[k].name.toLowerCase()===name.toLowerCase());if(!key)throw Error('App not found. Try OPEN notes.');openApp(key);}});}catch(e){w.data.output.push({text:e.message,error:true});}finally{w.data.running=false;render();}}
function calculate(expr){expr=expr.replaceAll('×','*').replaceAll('÷','/').replaceAll('−','-');if(!/^[0-9. +*/()%-]+$/.test(expr))throw Error('Invalid');const tokens=expr.match(/\d*\.?\d+|[()+*/%-]/g)||[];let at=0;function factor(){let sign=1;if(tokens[at]==='-'){sign=-1;at++;}else if(tokens[at]==='+')at++;let n;if(tokens[at]==='('){at++;n=sum();if(tokens[at++]!==')')throw Error('Invalid');}else{n=Number(tokens[at++]);if(!Number.isFinite(n))throw Error('Invalid');}if(tokens[at]==='%'){at++;n/=100;}return sign*n;}function product(){let n=factor();while(['*','/'].includes(tokens[at])){const op=tokens[at++],v=factor();n=op==='*'?n*v:n/v;}return n;}function sum(){let n=product();while(['+','-'].includes(tokens[at])){const op=tokens[at++],v=product();n=op==='+'?n+v:n-v;}return n;}const n=sum();if(at!==tokens.length||!Number.isFinite(n))throw Error('Invalid');return String(Number(n.toFixed(10)));}
function mineNeighbors(i){const x=i%8,y=Math.floor(i/8),out=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if((dx||dy)&&x+dx>=0&&x+dx<8&&y+dy>=0&&y+dy<8)out.push((y+dy)*8+x+dx);return out;}
function resetMines(d){d.mines=[];while(d.mines.length<10){const x=Math.floor(Math.random()*64);if(!d.mines.includes(x))d.mines.push(x);}d.revealed=Array(64).fill(false);d.mineLost=false;}
function revealMine(d,i){if(d.revealed[i]||d.mineLost)return;if(d.mines.includes(i)){d.mineLost=true;d.mines.forEach(x=>d.revealed[x]=true);return;}const queue=[i];while(queue.length){const n=queue.pop();if(d.revealed[n])continue;d.revealed[n]=true;const neighbors=mineNeighbors(n);if(!neighbors.some(x=>d.mines.includes(x)))neighbors.filter(x=>!d.revealed[x]&&!d.mines.includes(x)).forEach(x=>queue.push(x));}}
function initPaint(){document.querySelectorAll('canvas[data-paint]').forEach(canvas=>{if(canvas.dataset.ready)return;canvas.dataset.ready='true';const w=S.wins.find(w=>w.id===canvas.dataset.paint),ctx=canvas.getContext('2d');canvas._liteImage=w.data.image;ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);if(w.data.image){const image=new Image();image.onload=()=>ctx.drawImage(image,0,0);image.src=w.data.image;}let drawing=false;const pos=e=>{const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height};};canvas.addEventListener('pointerdown',e=>{drawing=true;canvas.setPointerCapture(e.pointerId);const p=pos(e);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x+.1,p.y+.1);ctx.strokeStyle=w.data.color||'#347cf0';ctx.lineWidth=w.data.size||4;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();});canvas.addEventListener('pointermove',e=>{if(!drawing)return;const p=pos(e);ctx.lineTo(p.x,p.y);ctx.stroke();});const end=()=>{if(!drawing)return;drawing=false;w.data.image=canvas.toDataURL('image/png');canvas._liteImage=w.data.image;};canvas.addEventListener('pointerup',end);canvas.addEventListener('pointercancel',end);});}
async function lock(){S.menu=null;if(S.user){S.lockUser={username:S.user.username,display_name:S.user.display_name};await api('/auth/logout',{method:'POST',body:'{}'});sessionStorage.setItem('liteos.lock',JSON.stringify(S.lockUser));}S.lock=true;render();}
async function clearBrowserData(){return withGameClear(async()=>{await api('/clear-browser-data',{method:'POST',body:JSON.stringify({approval:S.modal.data.approval})});await clearGameStorage();await localDB.close();await new Promise((res,rej)=>{const r=indexedDB.deleteDatabase('liteos-local');r.onsuccess=res;r.onerror=()=>rej(r.error);r.onblocked=()=>rej(Error('Close other LiteOS tabs and try again.'));});for(const k of Object.keys(localStorage))if(k.startsWith('liteos'))localStorage.removeItem(k);for(const k of Object.keys(sessionStorage))if(k.startsWith('liteos'))sessionStorage.removeItem(k);localStorage.setItem('liteos.storage-cleared',newId());localStorage.removeItem('liteos.storage-cleared');document.cookie='liteos_preferences=; Path=/; Max-Age=0';if('caches'in window)for(const k of await caches.keys())if(k.startsWith('liteos'))await caches.delete(k);hideModal();location.reload();});}
document.addEventListener('click',async e=>{if(e.detail>1&&e.target.closest('.desktop-shortcut'))return;const el=e.target.closest('[data-action]');if(!el)return;const action=el.dataset.action,w=(S.context?.win&&el.closest('.context-menu')?S.wins.find(w=>w.id===S.context.win):null)||winByEl(el),f=S.files.find(f=>f.id===(el.dataset.file||w?.data.selected));try{switch(action){
 case'run-dialog':S.menu=null;S.context=null;render();showRunDialog();break;
 case'run-full-browser':openApp('browser');{const browser=S.wins.find(w=>w.app==='browser');if(browser)showBrowserCompanion(browser);}break;
 case'vm-close-viewer':if(w?.app==='litevm'){delete w.data.vm;render();}break;
 case'vm-save-file':await saveVmFile();break;
 case'desktop-add':await newDesktop();break;
 case'desktop-select':selectDesktop(el.dataset.desktop);break;
 case'desktop-rename':renameDesktop(el.dataset.desktop);break;
 case'desktop-remove':await removeDesktop(el.dataset.desktop);break;
 case'task-view':S.context=null;S.snapFor=null;S.menu=S.menu==='tasks'?null:'tasks';render();break;
 case'menu-close':S.menu=null;S.context=null;S.snapFor=null;render();break;
 case'start-all':S.startAll=!S.startAll;S.query='';render();break;
 case'start-edit':S.startEditing=!S.startEditing;S.startAll=false;render();break;
 case'pin-start':{const id=el.dataset.app;if(!Object.hasOwn(apps,id)||id==='apphost')break;const pins=normalizePinnedApps(S.prefs.startPins);S.context=null;await savePrefs({startPins:normalizePinnedApps(pins.includes(id)?pins.filter(a=>a!==id):[...pins,id])});break;}
 case'window-focus':focusWin(el.dataset.targetWin);break;
 case'window-close':requestCloseWindow(S.wins.find(x=>x.id===el.dataset.targetWin));break;
 case'snap-menu':if(w&&innerWidth>600){S.menu=null;S.context=null;const box=el.getBoundingClientRect();S.snapAnchor={x:box.right-310,y:box.bottom+7};S.snapFor=S.snapFor===w.id?null:w.id;render();}break;
 case'snap-close':S.snapFor=null;render();break;
 case'snap-window':{const target=S.wins.find(x=>x.id===el.dataset.targetWin);if(target){applyWindowLayout(target,el.dataset.layout,innerWidth,innerHeight);S.snapFor=null;focusWin(target.id);}break;}
 case'quick-dnd':await savePrefs({doNotDisturb:!S.prefs.doNotDisturb});break;
 case'quick-transparency':await savePrefs({transparency:!S.prefs.transparency});break;
 case'quick-motion':await savePrefs({reduceMotion:!S.prefs.reduceMotion});break;
 case'calendar':S.context=null;S.snapFor=null;S.menu=S.menu==='calendar'?null:'calendar';render();break;
 case'calendar-month':S.calendarOffset=Math.max(-1200,Math.min(1200,S.calendarOffset+Number(el.dataset.offset)));render();break;
 case'calendar-select':S.selectedDate=el.dataset.date;render();break;
 case'calendar-today':S.calendarOffset=0;S.selectedDate=localDateKey(new Date());render();break;
 case'calendar-note':{const key=S.selectedDate||localDateKey(new Date());S.menu=null;openApp('notes',{name:key+'.txt',text:new Date(key+'T12:00:00').toLocaleDateString(undefined,{dateStyle:'full'})+'\n\n',saved:false});break;}
 case'desktop-refresh':S.context=null;render();toast('Desktop refreshed.');break;
 case'open':{const data={};for(const k of ['category','tab','path'])if(el.dataset[k])data[k]=el.dataset[k];openApp(el.dataset.app,data);break;}
 case'task':{const existing=desktopWindows(S).find(x=>x.app===el.dataset.app);if(existing&&existing.id===S.active&&!existing.min){existing.min=true;S.active=desktopWindows(S).filter(x=>!x.min).sort((a,b)=>b.z-a.z)[0]?.id;render();}else if(existing)focusWin(existing.id);else openApp(el.dataset.app);break;}
 case'start':S.startAll=false;S.startEditing=false;S.snapFor=null;S.context=null;S.menu=S.menu==='start'?null:'start';S.query='';render();break;
 case'search':S.context=null;S.snapFor=null;S.menu=S.menu==='search'?null:'search';S.query='';render();requestAnimationFrame(()=>$('#global-search')?.focus());break;
 case'quick':S.context=null;S.snapFor=null;S.menu=S.menu==='quick'?null:'quick';render();break;
 case'dismiss-dock':S.dock=false;render();break;
 case'desktop':toggleDesktop();break;
 case'minimize':w.min=true;S.active=desktopWindows(S).filter(x=>!x.min).sort((a,b)=>b.z-a.z)[0]?.id;render();break;
 case'maximize':if(w){applyWindowLayout(w,w.max?'restore':'max',innerWidth,innerHeight);S.snapFor=null;render();}break;
 case'close':requestCloseWindow(w);break;
 case'discard-note':{const id=S.modal.data.winId;hideModal();closeWin(id);break;}
 case'save-close-note':{const n=S.wins.find(x=>x.id===S.modal.data.winId);if(n.app==='sheets')await saveSheet(n);else await saveNote(n);hideModal();closeWin(n.id);break;}
 case'account':accountMenu();break;
 case'auth-tab':showAuth(el.dataset.mode);break;
 case'modal-close':hideModal();break;
 case'password-show':{const input=$('#auth-password');input.type=input.type==='password'?'text':'password';break;}
 case'logout':await api('/auth/logout',{method:'POST',body:'{}'});S.chat=[];S.aiCode=null;S.aiUnavailable=null;S.wins=[];await loadGuest();S.wallpaperURL=null;await loadWallpaper();openApp('home');toast('Signed out. Your files remain on this device.');break;
 case'lock':await lock();break;
 case'unlock-guest':S.lock=false;render();break;
 case'quick-theme':await savePrefs({theme:S.prefs.theme==='dark'?'light':'dark'});break;
 case'focus':S.focus=!S.focus;render();break;
 case'clear-notifications':S.notifications=[];render();break;
 case'file-path':w.app='files';navigateFolder(w.data,el.dataset.path);render();break;
 case'file-trash':w.data.trash=true;w.data.selected=null;render();break;
 case'file-select':if(S.lastFileClick?.id===f.id&&Date.now()-S.lastFileClick.time<450){S.lastFileClick=null;await openFile(f);}else{w.data.selected=f.id;S.lastFileClick={id:f.id,time:Date.now()};render();}break;
 case'file-open':S.context=null;await openFile(f);break;
 case'file-history':if(f&&S.user)await showFileHistory(f);break;
 case'file-restore-version':{
  if(!f||!S.user)break;
  const restored=await api('/files/'+f.id+'/versions/'+el.dataset.version,{method:'POST',expectedUser:profileScope()});
  await refreshFiles();hideModal();render();toast('Restored '+restored.file.name+' as a separate copy.');break;
 }
 case'file-install':{
  if(!f||!requireAppAccount()||!requireFeature('allowImports'))break;
  const installed=await api('/apps/install',{method:'POST',body:{id:f.id},expectedUser:profileScope()});
  await refreshFiles();hideModal();S.context=null;openApp('apps');
  toast(installed.file.name+' is ready in Lite Apps.');break;
 }
 case'file-run':S.context=null;if(['file-menu','open-program'].includes(S.modal?.type))hideModal();render();await launchProgram(f);break;
 case'file-run-confirm':if(S.modal?.type==='run-script'&&S.modal.data.profile===profileScope()){hideModal();await launchProgram(f,true);}break;
 case'file-new':newFileDialog(w);break;
 case'folder-import':pickFiles(w?.data.path||'/Home/Downloads',false,true);break;
 case'show-transfers':S.transfersOpen=true;render();break;
 case'hide-transfers':S.transfersOpen=false;render();break;
 case'cancel-transfers':for(const job of S.transfers)if(job.status==='queued'){job.status='cancelled';job._file=null;}render();break;
 case'file-copy':case'file-cut':case'file-paste':await fileClipboardAction(action,w,f);break;
 case'explorer-up':navigateFolder(w.data,w.data.path.slice(0,w.data.path.lastIndexOf('/'))||'/Home');render();break;
 case'explorer-back':case'explorer-forward':{const d=w.data;d.historyIndex=Math.max(0,Math.min((d.history?.length||1)-1,(d.historyIndex||0)+(action==='explorer-back'?-1:1)));Object.assign(d,{path:d.history[d.historyIndex],selected:null,filter:'',page:0});d.tabs[d.tabIndex]=d.path;render();break;}
 case'explorer-tab-add':if(w.data.tabs.length>=8){toast('Close a tab before opening another.',true);break;}w.data.tabs.push('/Home');w.data.tabIndex=w.data.tabs.length-1;Object.assign(w.data,{path:'/Home',history:['/Home'],historyIndex:0,filter:'',selected:null,page:0});render();break;
 case'explorer-tab':w.data.tabIndex=Number(el.dataset.index);Object.assign(w.data,{path:w.data.tabs[w.data.tabIndex],history:[w.data.tabs[w.data.tabIndex]],historyIndex:0,filter:'',selected:null,page:0,trash:false});render();break;
 case'explorer-tab-close':{const d=w.data;if(d.tabs.length>1){d.tabs.splice(Number(el.dataset.index),1);d.tabIndex=Math.min(d.tabIndex,d.tabs.length-1);Object.assign(d,{path:d.tabs[d.tabIndex],history:[d.tabs[d.tabIndex]],historyIndex:0,selected:null,filter:'',page:0});render();}break;}
 case'explorer-view':w.data.view=w.data.view==='icons'?'details':'icons';render();break;
 case'explorer-details':w.data.details=!w.data.details;render();break;
 case'explorer-direction':w.data.direction=w.data.direction===-1?1:-1;render();break;
 case'file-import':pickFiles(w&&['files','bin'].includes(w.app)&&!w.data.trash?w.data.path:'/Home/Downloads');break;
 case'photo-import':pickFiles('/Home/Pictures');break;
 case'background-import':pickFiles('/Home/Pictures',true);break;
 case'file-refresh':await refreshFiles();render();toast('Files refreshed.');break;
 case'file-download':case'modal-download':await downloadFile(f);break;
 case'file-menu':S.context=null;render();fileMenu(f);break;
 case'file-delete':await updateFile(f,{trashed:true});hideModal();render();toast('Moved to Recycle Bin.');break;
 case'file-restore':await updateFile(f,{trashed:false});hideModal();render();toast('Restored to LiteFS.');break;
 case'file-permanent':{showModal(`<h2>Delete this file permanently?</h2><p>${H(f.name)} will be removed from LiteOS. This cannot be undone.</p><div class="form-actions">${btn('Cancel','modal-close','secondary')}${btn('Delete permanently','file-delete-confirm','danger',`data-file="${f.id}"`)}</div>`);break;}
 case'file-delete-confirm':if(S.user)await api('/files/'+f.id,{method:'DELETE'});else S.files=S.files.filter(x=>x.id!==f.id&&!(f.kind==='folder'&&x.path.startsWith(f.path+'/')));await refreshFiles();hideModal();render();toast('File permanently deleted.');break;
 case'file-rename':S.context=null;render();showModal(`<h2>A new name.</h2><form data-form="rename"><label class="field"><span>File name</span><input class="input" name="name" value="${H(f.name)}" maxlength="120" required></label><div class="form-error" id="rename-error"></div><div class="form-actions">${btn('Cancel','modal-close','secondary')}<button class="button">Rename</button></div></form>`,'rename',{fileId:f.id});break;
 case'file-wallpaper':await setCustomWallpaper(f);hideModal();toast('Background updated.');break;
 case'file-share':if(f)await shareFile(f);break;
 case'copy-share':await navigator.clipboard.writeText(S.modal.data.url);toast('Share link copied.');break;
 case'native-share':{const file=S.files.find(x=>x.id===S.modal.data.fileId);if(!file||!requireFeature('allowSharing'))break;if(S.user)await deviceAccounts.request('/feature',{body:{feature:'allowSharing'}});const copy=new File([await fileBlob(file)],file.name,{type:file.mime||'application/octet-stream'});if(navigator.canShare?.({files:[copy]}))await navigator.share({title:file.name,files:[copy]});else{downloadBlob(copy,file.name);toast('File sharing is unavailable here. Downloaded a copy to send.');}break;}
 case'note-save':await saveNote(w);break;
 case'note-download':downloadBlob(new Blob([w.data.text],{type:'text/plain'}),w.data.name);break;
 case'script-run':{if(!requireAppAccount()||!requireFeature('allowTerminal'))break;const text=w.data.text;openApp('terminal');const terminal=S.wins.find(x=>x.app==='terminal');await runCommands(terminal,text);break;}
 case'ask':openApp('assistant');await askAI(el.dataset.prompt);break;
 case'ai-retry':if(!S.status.ai){toast(S.status.aiSetup||'The optional AI service is not connected. Built-in help is available.',true);break;}showModal('<h2>Connect optional AI</h2><p>Enter the owner’s AI access code for this deployment. It stays in memory until sign-out. Built-in help works without a service.</p><form data-form="ai-connect"><label class="field"><span>AI access code</span><input class="input" type="password" name="code" required autocomplete="off"></label><button class="button">Connect</button></form>');break;
 case'chat-clear':S.chat=[];S.chatDraft='';render();break;
 case'browser-home':navigateBrowser(w,'');break;
 case'browser-back':case'browser-forward':{
  const history=browserState(w.data),delta=action==='browser-back'?-1:1;
  history.index=Math.min(history.entries.length-1,Math.max(0,history.index+delta));
  refreshBrowser(w);
  break;
 }
 case'browser-reload':refreshBrowser(w);break;
 case'youtube-example':navigateBrowser(w,'https://www.youtube.com/watch?v=M7lc1UVf-VE');break;
 case'browser-companion':if(w&&requireFeature('allowExternalApps'))showBrowserCompanion(w);break;
 case'browser-embedded':delete w.data.companion;delete w.data.companionNavigation;refreshBrowser(w);break;
 case'forget-companion':await savePrefs({browserCompanion:''});hideModal();toast('Saved browser address removed.');break;
 case'browser-paste':await pasteBrowserLink(w);break;
 case'browser-help':showModal(`<h2>Site not loading?</h2><p>Some sites forbid embedded views. LiteOS cannot reliably detect that or read links followed inside another site. Open in new tab uses the last address you submitted. Back and Forward follow your address bar history.</p><p>If tapping a Google result has no effect, touch and hold it to copy its link. Use Paste link in Lite Browser, then choose Go.</p><p>Sites that block embedding can open with Full browser from a connected computer.</p><div class="form-actions">${btn('Done','modal-close')}</div>`,'browser-help');break;
 case'desktop-mode':if(!S.wins.some(x=>['heroes3','litecraft'].includes(x.app)&&x.data.running))location.href='/';else toast('Save and close running games before leaving game mode.',true);break;
 case'external':external(el.dataset.url);break;
 case'install-web':{if(!requireAppAccount()||!requireFeature('allowExternalApps')||!requireFeature('allowImports'))break;const [name,description,letter,url,mode='external']=webApps[Number(el.dataset.index)];const existing=S.files.find(f=>f.path==='/Home/Apps/'+name+'.liteapp'&&!f.trashed);if(existing){const manifest=JSON.parse(await readContent(existing));if(['embedded','native'].includes(mode)&&manifest.url===url&&manifest.mode==='external')await updateFile(existing,{content:JSON.stringify({...manifest,mode,...(mode==='native'?{app:'google'}:{})},null,2)});await openFile(S.files.find(f=>f.id===existing.id));break;}const installed=await createFile('/Home/Apps/'+name+'.liteapp',JSON.stringify({name,url,mode,...(mode==='native'?{app:'google'}:{})},null,2));if(['embedded','native'].includes(mode))await openFile(installed);toast(name+' added to L:/Home/Apps.');render();break;}
 case'modal-remote':hideModal();openApp('remote',{url:null,previewType:null});break;
 case'wallpaper':if(S.wallpaperURL){URL.revokeObjectURL(S.wallpaperURL);S.wallpaperURL=null;}await savePrefs({wallpaper:el.dataset.value,wallpaperFile:null});toast('A fresh background.');break;
 case'accent':await savePrefs({accent:el.dataset.value});break;
 case'toggle-pref':await savePrefs({[el.dataset.key]:!S.prefs[el.dataset.key]});break;
 case'settings-category':w.data.category=el.dataset.category;w.data.tab=settingTabs[w.data.category][0][0];render();await loadAppData(w);break;
 case'settings-tab':w.data.tab=el.dataset.tab;render();await loadAppData(w);break;
 case'family-add':showModal(`<h2>A space for someone new.</h2><p>Add a child or another parent to your family.</p><form data-form="family"><div class="form-row"><label class="field"><span>Name</span><input class="input" name="display_name" required maxlength="60"></label><label class="field"><span>Username</span><input class="input" name="username" required pattern="[A-Za-z0-9_]{3,30}"></label></div><label class="field"><span>Account role</span><select class="input" name="role"><option value="child">Child</option><option value="parent">Parent</option></select></label><label class="field"><span>Their new password</span><input class="input" name="password" type="password" minlength="8" autocomplete="new-password" required></label><label class="field"><span>Your parent password</span><input class="input" name="parentPassword" type="password" autocomplete="current-password" required></label><div class="form-error" id="family-error"></div><div class="form-actions">${btn('Cancel','modal-close','secondary')}<button class="button">Add to family</button></div></form>`,'family');break;
 case'policy-toggle':askParent('Approve a policy change.','Confirm your parent password to change this family policy.','policy',{policies:{[el.dataset.key]:!S.pol[el.dataset.key]}});break;
 case'session-revoke':await api('/sessions/revoke',{method:'POST',body:JSON.stringify({id:el.dataset.id})});S.sessions=(await api('/sessions')).sessions;render();toast('Session revoked.');break;
 case'share-revoke':await api('/shares/'+el.dataset.id,{method:'DELETE'});S.shares=(await api('/shares')).shares;render();toast('Share link revoked.');break;
 case'audit-export':if(!S.user||S.user.role!=='parent'){toast('Sign in with a parent account to export family events.',true);break;}S.audit=(await api('/audit')).events;downloadBlob(new Blob([JSON.stringify({source:'LiteOS',version:'0.1.0',exported_at:new Date().toISOString(),events:S.audit},null,2)],{type:'application/json'}),'LiteOS-Security-Audit.json');toast('Audit export downloaded.');break;
 case'clear-browser-dialog':askParent('Parent approval required.','This removes LiteOS data from this browser and signs out the current session. All LiteOS profiles and files on this browser will be removed.','clear');break;
 case'storage-health':S.health=await storageHealth(navigator.storage);render();break;
 case'storage-persist':{const granted=await navigator.storage.persist();S.health=await storageHealth(navigator.storage);render();toast(granted?'Persistent storage granted. Keep backups of important files.':'The browser did not grant persistent storage. Your files remain available.');break;}
 case'file-page':w.data.page=(w.data.page||0)+Number(el.dataset.offset);render();break;
 case'diagnostics':S.status=await api('/status');render();toast('Device storage is ready. '+(S.status.ai?'Optional AI service is responding.':'Built-in help is available.'));break;
 case'workspace-export':showModal('<h2>Keep a copy of your space.</h2><p>Download an encrypted backup of your files and appearance. Choose a backup password and keep it; it is needed to restore on another device. Account credentials and family policies are not included.</p><form data-form="workspace-export"><label class="field"><span>Backup password</span><input class="input" name="password" type="password" minlength="8" maxlength="200" autocomplete="new-password" required></label><div class="form-error" id="workspace-export-error"></div><button class="button">Download encrypted backup</button></form>');break;
 case'workspace-import':{if(!requireFeature('allowImports'))break;const picker=document.createElement('input');picker.type='file';picker.accept='.litebackup';picker.addEventListener('change',()=>{const file=picker.files[0];if(file)showModal('<h2>Bring your space with you.</h2><p>Restore '+H(file.name)+'. Existing files are kept; duplicate names receive an imported suffix. This adds files to your current profile.</p><form data-form="workspace-import"><label class="field"><span>Backup password</span><input class="input" type="password" name="password" required autocomplete="off"></label><div class="form-error" id="workspace-import-error"></div><button class="button">Restore workspace</button></form>','workspace-import',{file});});picker.click();break;}
 case'app-import':if(requireAppAccount())pickFiles('/Home/Apps');break;
 case'app-demo':{if(!requireAppAccount())break;let f=S.files.find(f=>f.path==='/Home/Apps/Little Counter.html');if(f?.trashed)await updateFile(f,{trashed:false});if(!f)f=await createFile('/Home/Apps/Little Counter.html',DEMO_APP);await launchProgram(S.files.find(x=>x.id===f.id));break;}
 case'app-create':if(!requireAppAccount())break;showModal(`<h2>A little app of your own.</h2><p>Single-file HTML apps run inside LiteOS. Inline JavaScript and CSS are supported. Apps cannot access LiteOS accounts, files, or external network services.</p><form data-form="create-app"><label class="field"><span>App name</span><input class="input" name="name" value="My app.html" maxlength="100" required></label><label class="field"><span>HTML, CSS, and JavaScript</span><textarea class="input app-code-input" name="html" rows="12" spellcheck="false" required>${H(DEMO_APP)}</textarea></label><div class="form-error"></div><div class="form-actions">${btn('Cancel','modal-close','secondary')}<button class="button">Save & run</button></div></form>`,'create-app');break;
 case'program-demo':{
  if(!requireAppAccount())break;
  let file=S.files.find(f=>f.path==='/Home/Apps/Hello LiteOS.js');
  if(!file)file=await createFile('/Home/Apps/Hello LiteOS.js',PROGRAM_DEMO);
  if(file.trashed){await updateFile(file,{trashed:false});file=S.files.find(f=>f.id===file.id);}
  await launchProgram(file);break;
 }
 case'app-stop':w.data.stopped=true;w.data.sandboxToken=newId();render();break;
 case'app-reload':{
  const file=S.files.find(item=>item.id===w.data.fileId);
  if(!file||file.trashed)throw Error('The original file is unavailable.');
  if(w.data.kind==='web')await openFile(file);else await launchProgram(file);
  break;
 }
 case'app-edit':{const f=S.files.find(f=>f.id===w.data.fileId);if(f)openApp('notes',{fileId:f.id,name:f.name,text:await readContent(f),saved:true});break;}
 case'write-format':{const area=document.querySelector(`[data-win="${w.id}"] [data-note-text]`),start=area?.selectionStart||0,end=area?.selectionEnd||start,selection=w.data.text.slice(start,end),format=el.dataset.format;let insertion=selection;if(format==='bold')insertion='**'+(selection||'bold text')+'**';if(format==='italic')insertion='_'+(selection||'italic text')+'_';if(format==='heading')insertion='\n## '+(selection||'Heading')+'\n';if(format==='list')insertion='\n- '+(selection||'List item')+'\n';w.data.text=w.data.text.slice(0,start)+insertion+w.data.text.slice(end);w.data.preview=false;w.data.saved=false;render();const next=document.querySelector(`[data-win="${w.id}"] [data-note-text]`);next?.focus();next?.setSelectionRange(start+insertion.length,start+insertion.length);break;}
 case'write-view':w.data.preview=!w.data.preview;render();break;
 case'write-export':downloadBlob(new Blob([w.data.text],{type:'text/markdown'}),w.data.name);break;
 case'sheet-save':await saveSheet(w);break;
 case'sheet-export':downloadBlob(new Blob([toCSV(w.data.cells)],{type:'text/csv'}),w.data.name.replace(/\.litesheet$/i,'')+'.csv');break;
 case'calc':{let v=el.dataset.value,exp=w.data.expression;if(v==='C')exp='0';else if(v==='⌫')exp=exp.slice(0,-1)||'0';else if(v==='='){try{exp=calculate(exp);}catch{exp='Error';}}else if(v==='±'){exp=String(-Number(exp)||0);}else{if(exp==='0'||exp==='Error')exp=/[0-9.]/.test(v)?v:'0'+v;else exp+=v;}w.data.expression=exp.slice(0,80);render();break;}
 case'tic':if(!w.data.over&&!w.data.board[Number(el.dataset.index)]){w.data.board[Number(el.dataset.index)]=w.data.turn;w.data.turn=w.data.turn==='X'?'O':'X';render();}break;
 case'game-tab':w.data.game=el.dataset.game;render();break;
 case'game-reset':w.data.board=Array(9).fill('');w.data.turn='X';resetMines(w.data);render();break;
 case'mine':revealMine(w.data,Number(el.dataset.index));render();break;
 case'paint-clear':w.data.image=null;render();break;
 case'paint-save':{const canvas=document.querySelector(`canvas[data-paint="${w.id}"]`);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));const f=await importBlob(new File([blob],'My painting.png',{type:'image/png'}),'/Home/Pictures');toast('Saved '+f.name+' to Pictures.');break;}
}}catch(err){toast(err.message||'This action could not be completed.',true);}});
document.addEventListener('submit',async e=>{const form=e.target;if(!form.dataset.form)return;e.preventDefault();const type=form.dataset.form,fd=new FormData(form),data=Object.fromEntries(fd.entries()),w=winByEl(form),button=form.querySelector('button:not([type=button])');if(button)button.disabled=true;try{switch(type){
 case'workspace-export':{const backup=await exportWorkspace(S.files,S.prefs,data.password);downloadBlob(backup,'LiteOS-workspace.litebackup');hideModal();toast('Encrypted workspace backup downloaded.');break;}
 case'workspace-import':{if(!requireFeature('allowImports'))break;const restored=await importWorkspace(S.modal.data.file,data.password);let preferences;if(S.user){preferences=(await api('/workspace/import',{method:'POST',body:{workspace:restored}})).preferences;await refreshFiles();}else{const result=mergeWorkspace(S.files,restored);S.files=result.files;await localSet('files',S.files);preferences=result.preferences;}await savePrefs(preferences);await loadWallpaper();hideModal();render();toast('Workspace restored. Existing files were kept.');break;}
 case'auth':{const route=S.authMode==='register'?'/auth/register':'/auth/login';data.remember=fd.has('remember');const result=await api(route,{method:'POST',body:JSON.stringify(data)});S.user=result.user;S.pol=result.policies;S.guest=false;S.desktopId=FIRST_DESKTOP;S.prefs={...defaults,...S.user.preferences};S.chat=[];S.wins=[];S.wallpaperURL=null;S.status=await api('/status');await refreshFiles();await loadWallpaper();hideModal();openApp('home');toast('Welcome, '+displayName()+'.');break;}
 case'new-file':{let name=data.name.trim();if(/[\\/:*?"<>|]/.test(name)||name==='.'||name==='..')throw Error('Use a name without slashes or special characters.');if(data.kind==='script'&&!name.endsWith('.lite'))name+='.lite';if(data.kind==='file'&&!name.includes('.'))name+='.txt';const f=await createFile(S.modal.data.path+'/'+name,data.kind==='script'?'@echo off\necho Hello, LiteOS!\n':'',data.kind==='folder'?'folder':'file');hideModal();render();toast(name+' created.');if(f.kind==='file')await openFile(f);break;}
 case'create-app':{if(!requireAppAccount())break;let name=data.name.trim().replace(/[\\/:*?\"<>|]/g,'_');if(!name)throw Error('Choose an app name.');if(!/\.html?$/i.test(name))name+='.html';const f=await createFile('/Home/Apps/'+name,data.html);hideModal();await launchProgram(f);toast('App saved in L:/Home/Apps.');break;}
 case'rename':await updateFile(S.files.find(f=>f.id===S.modal.data.fileId),{name:data.name.trim()});hideModal();render();toast('File renamed.');break;
 case'ai-connect':S.aiCode=data.code;S.aiUnavailable=null;hideModal();toast('AI access code set for this session.');break;
 case'chat':await askAI(S.chatDraft||$('#chat-input').value);break;
 case'terminal':await runCommands(w,data.command);break;
 case'browser':navigateBrowser(w,data.query);break;
 case'run-command':await runDesktopCommand(data.command);break;
 case'desktop-rename':{
  const id=S.modal?.data?.desktopId,name=data.name.trim();
  if(!name||!S.prefs.desktops.some(d=>d.id===id))throw Error('Enter a desktop name.');
  await savePrefs({desktops:S.prefs.desktops.map(d=>d.id===id?{...d,name}:d)});
  hideModal();break;
 }
 case'companion-connect':{
  if(S.lock||!requireFeature('allowExternalApps')||S.modal?.type!=='companion')break;
  const browser=S.wins.find(win=>win.id===S.modal.data.winId);
  if(!browser)throw Error('Open Lite Browser to connect again.');
  const history=browserState(browser.data);
  browser.data.companion=companionAddress(data.url,location.origin,history.entries[history.index],newId());
  delete browser.data.companionNavigation;
  if(S.user&&fd.has('remember'))await savePrefs({browserCompanion:browser.data.companion.address});
  hideModal();
  refreshBrowser(browser);
  break;
 }
 case'vm-connect':{
  if(!vmAccess()||w?.app!=='litevm')break;
  const address=vmAddress(data.address,location.origin,newId());
  const profile=profileScope();
  if(fd.has('remember')||S.prefs.vmCompanion)await savePrefs({vmCompanion:fd.has('remember')?address.address:''});
  if(profileScope()!==profile||!S.wins.includes(w)||!vmAccess())break;
  w.data.vm=address;render();break;
 }
 case'youtube-video':navigateBrowser(w,data.query,{videoOnly:true});break;
 case'remote':{if(!requireFeature('allowExternalApps'))break;let url;try{url=new URL(data.url);if(url.protocol!=='https:')throw Error();}catch{throw Error('Enter a valid HTTPS streaming address.');}w.data={url:url.href};render();toast('Connecting to your streaming service.');break;}
 case'family':await api('/family',{method:'POST',body:JSON.stringify(data)});S.family=(await api('/family')).members;hideModal();render();toast('Family member created.');break;
 case'password':await api('/password',{method:'POST',body:JSON.stringify(data)});form.reset();toast('Password changed. Other sessions were signed out.');break;
 case'parent':{const modalData=S.modal.data;if(modalData.action==='policy'){if(data.username!==S.user.username)throw Error('Sign in with this parent account to update its family policies.');const result=await api('/policies',{method:'PATCH',body:JSON.stringify({parentPassword:data.password,policies:modalData.policies})});S.pol=result.policies;hideModal();render();toast('Family policy updated.');}else{const result=await api('/parent-approve',{method:'POST',body:JSON.stringify({username:data.username,password:data.password})});S.modal.data.approval=result.approval;await clearBrowserData();}break;}
 case'unlock':{const result=await api('/auth/login',{method:'POST',body:JSON.stringify({username:S.lockUser.username,password:data.password})});S.user=result.user;S.pol=result.policies;S.prefs={...defaults,...S.user.preferences};S.lock=false;S.lockUser=null;sessionStorage.removeItem('liteos.lock');await refreshFiles();render();break;}
 }}catch(err){const error=form.querySelector('.form-error')||$('#'+type+'-error');if(error)error.textContent=err.message;else toast(err.message,true);}finally{if(button?.isConnected)button.disabled=false;}});
document.addEventListener('input',e=>{const el=e.target;if(el.dataset.noteText){const w=S.wins.find(w=>w.id===el.dataset.noteText);w.data.text=el.value;w.data.saved=false;const section=el.closest('.window');section.querySelector('[data-note-count]').textContent=el.value.length+' characters';const save=section.querySelector('.editor-save-status');if(save)save.textContent='Unsaved changes';const preview=section.querySelector('[data-write-preview]');if(preview)preview.innerHTML=markdownHTML(el.value,H);}if(el.dataset.noteName){const w=S.wins.find(w=>w.id===el.dataset.noteName);w.data.name=el.value;w.data.saved=false;}if(el.id==='chat-input')S.chatDraft=el.value;if(el.id==='start-search'||el.id==='global-search'){S.query=el.value;const pos=el.selectionStart,id=el.id;render();const next=$('#'+id);next?.focus();next?.setSelectionRange(pos,pos);}if(el.dataset.sheetCell||el.hasAttribute('data-sheet-formula')){const w=winByEl(el),a=el.dataset.sheetCell||w.data.selected;w.data.cells[a]=el.value.slice(0,1000);w.data.saved=false;syncSheet(w);}if(el.hasAttribute('data-paint-color'))winByEl(el).data.color=el.value;if(el.hasAttribute('data-paint-size'))winByEl(el).data.size=Number(el.value);});
document.addEventListener('change',async e=>{try{if(e.target.dataset.pref){let v=e.target.value;if(e.target.dataset.pref==='autoLockMinutes')v=Number(v);await savePrefs({[e.target.dataset.pref]:v});}if(e.target.dataset.policy){const key=e.target.dataset.policy;askParent('Approve a policy change.','Confirm your parent password to change this family policy.','policy',{policies:{[key]:Number(e.target.value)}});}}catch(err){toast(err.message,true);}});
document.addEventListener('dblclick',async e=>{const row=e.target.closest('[data-action="file-select"]');if(row){if(S.lastFileClick?.id!==row.dataset.file)return;S.lastFileClick=null;try{await openFile(S.files.find(f=>f.id===row.dataset.file));}catch(err){toast(err.message,true);}}else if(e.target.closest('.titlebar')&&!e.target.closest('button')){const w=winByEl(e.target);applyWindowLayout(w,w.max?'restore':'max',innerWidth,innerHeight);render();}});
let dragState=null;
function endWindowInteraction(cancel=false){if(dragFrame){cancelAnimationFrame(dragFrame);dragFrame=0;if(!cancel&&dragPoint)paintWindowDrag(dragPoint);}const d=dragState;dragState=null;document.documentElement.classList.remove('window-interaction');$('#snap-preview')?.remove();if(!d)return;const w=S.wins.find(w=>w.id===d.id);if(w&&d.layout&&!cancel){w.restoreBounds={x:d.x,y:d.y,w:d.w,h:d.h};applyWindowLayout(w,d.layout,innerWidth,innerHeight);}render();}
document.addEventListener('pointerdown',e=>{S.lastActivity=Date.now();if(S.lock)return;const section=e.target.closest('.window');if(section){const w=S.wins.find(w=>w.id===section.dataset.win);if(!w)return;if(S.active!==w.id){S.active=w.id;w.z=++S.z;document.querySelectorAll('.window.active').forEach(x=>x.classList.remove('active'));section.classList.add('active');section.style.zIndex=w.z;}const handle=e.target.closest('[data-resize]'),bar=e.target.closest('[data-drag]');if(e.button===0&&innerWidth>600&&(handle||bar&&!e.target.closest('button'))){if(w.max||w.snap){const box=section.getBoundingClientRect(),ratio=(e.clientX-box.left)/box.width;applyWindowLayout(w,'restore',innerWidth,innerHeight);if(bar){w.x=e.clientX-ratio*w.w;w.y=e.clientY-20;Object.assign(w,fitWindowBounds(w,innerWidth,innerHeight));}section.classList.remove('maximized','snapped');Object.assign(section.style,{left:w.x+'px',top:w.y+'px',width:w.w+'px',height:w.h+'px'});}dragState={id:w.id,resize:!!handle,startX:e.clientX,startY:e.clientY,x:w.x,y:w.y,w:w.w,h:w.h};document.documentElement.classList.add('window-interaction');try{(handle||bar).setPointerCapture(e.pointerId);}catch{}e.preventDefault();}}else if(!e.target.closest('.start-menu,.search-panel,.quick-panel,.calendar-panel,.task-view,.snap-menu,.context-menu,.taskbar,.modal')&&(S.menu||S.context||S.snapFor)){S.menu=null;S.context=null;S.snapFor=null;render();}});
function paintWindowDrag(e){if(!dragState)return;const d=dragState,w=S.wins.find(w=>w.id===d.id),el=document.querySelector(`[data-win="${d.id}"]`);if(!w||!el)return endWindowInteraction(true);const dx=e.clientX-d.startX,dy=e.clientY-d.startY;const bounds=fitWindowBounds(d.resize?{x:d.x,y:d.y,w:d.w+dx,h:d.h+dy}:{x:d.x+dx,y:d.y+dy,w:d.w,h:d.h},innerWidth,innerHeight);Object.assign(w,bounds);Object.assign(el.style,{left:w.x+'px',top:w.y+'px',width:w.w+'px',height:w.h+'px'});d.layout=!d.resize&&innerWidth>=720?(e.clientY<18?'max':e.clientX<18?'left':e.clientX>innerWidth-18?'right':null):null;if(d.layout){let preview=$('#snap-preview');if(!preview){preview=document.createElement('div');preview.id='snap-preview';preview.setAttribute('aria-hidden','true');$('#desktop').appendChild(preview);}const box=snapBounds(d.layout,innerWidth,innerHeight);Object.assign(preview.style,{left:box.x+'px',top:box.y+'px',width:box.w+'px',height:box.h+'px'});}else $('#snap-preview')?.remove();}
let dragFrame=0,dragPoint;document.addEventListener('pointermove',e=>{if(!dragState)return;dragPoint={clientX:e.clientX,clientY:e.clientY};if(!dragFrame)dragFrame=requestAnimationFrame(()=>{dragFrame=0;paintWindowDrag(dragPoint);});});

document.addEventListener('pointerup',()=>endWindowInteraction());document.addEventListener('pointercancel',()=>endWindowInteraction(true));
document.addEventListener('keydown',async e=>{S.lastActivity=Date.now();if(S.lock)return;if(e.key==='Escape'){if(S.modal)hideModal();else{S.menu=null;S.context=null;S.snapFor=null;render();}}if(e.key==='F9'){e.preventDefault();S.menu=S.menu==='tasks'?null:'tasks';S.context=null;S.snapFor=null;render();}if((e.ctrlKey||e.metaKey)&&e.code==='Space'){e.preventDefault();S.menu=S.menu==='start'?null:'start';S.startAll=false;S.query='';S.context=null;S.snapFor=null;render();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();S.menu='search';S.query='';render();$('#global-search')?.focus();}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'&&['notes','write','sheets'].includes(currentWin()?.app)){e.preventDefault();try{if(currentWin().app==='sheets')await saveSheet(currentWin());else await saveNote(currentWin());}catch(err){toast(err.message,true);}}if(e.target.id==='chat-input'&&e.key==='Enter'&&!e.shiftKey){e.preventDefault();await askAI(e.target.value);}});
window.addEventListener('beforeunload',e=>{if(S.wins.some(w=>['notes','write','sheets'].includes(w.app)&&!w.data.saved)){e.preventDefault();e.returnValue='';}});
window.addEventListener('online',()=>toast('You’re back online.'));window.addEventListener('offline',()=>toast('You’re offline. Guest files are still on this device.'));
setInterval(()=>{const now=new Date(),opts={hour:'numeric',minute:'2-digit',...(S.prefs.showSeconds?{second:'2-digit'}:{})};for(const id of ['desktop-time','tray-time','lock-time']){const el=$('#'+id);if(el&&!document.hidden){const text=now.toLocaleTimeString([],opts);if(el.textContent!==text)el.textContent=text;}}const minutes=Number(S.prefs.autoLockMinutes);if(!S.lock&&minutes>0&&Date.now()-S.lastActivity>minutes*60000)lock().catch(e=>toast(e.message,true));},1000);
function syncViewport(){document.documentElement.style.setProperty('--lite-height',(window.visualViewport?.height||innerHeight)+'px');}window.addEventListener('resize',syncViewport);window.visualViewport?.addEventListener('resize',syncViewport);syncViewport();
async function boot(){await loadGuest();try{const lockData=sessionStorage.getItem('liteos.lock');if(lockData){const saved=JSON.parse(lockData),profiles=(await localGet('accounts-v2'))?.users||[];if(profiles.some(u=>u.username===saved.username)){S.lockUser=saved;S.lock=true;}else sessionStorage.removeItem('liteos.lock');}try{const d=await api('/me');S.user=d.user;S.pol=d.policies;S.prefs={...defaults,...d.user.preferences};S.guest=false;await refreshFiles();}catch{}}catch{}await loadWallpaper();if(location.pathname==='/game-mode')openApp('heroes3');else render();api('/status').then(status=>{S.status=status;render();});storageHealth(navigator.storage).then(health=>S.health=health);}
boot().catch(e=>{console.error(e);$('#app').innerHTML='<div style="padding:35px;color:white"><h1>LiteOS</h1><p>'+H(storageMessage(e))+'</p><p>Try a regular browsing tab with storage enabled, or close other LiteOS tabs and retry.</p><a href="/" style="color:white">Reload LiteOS</a></div>';});
function renderShell(markup){
 updateShell(markup);
 for(const frame of document.querySelectorAll('iframe[data-browser-page]:not([data-watched])')){
  frame.dataset.watched='true';
  const status=frame.parentElement.querySelector('[role="status"]');
  const report=message=>{if(frame.isConnected)status.textContent=message;};
  const timer=setTimeout(()=>report('Still waiting. Retry or open in a new tab.'),12000);
  // A load event also fires for some blocked documents. Never infer success.
  frame.addEventListener('load',()=>{
   clearTimeout(timer);
   report('Blank or refused? The site may block embedding.');
  });
  frame.addEventListener('error',()=>{
   clearTimeout(timer);
   report('Page unavailable. Check the address or retry.');
  });
 }
}
function updateShell(markup){
 const current=$('#desktop');if(!current){$('#app').innerHTML=markup;return;}
 const template=document.createElement('template');template.innerHTML=markup;const incoming=template.content.firstElementChild;
 const key=el=>el.dataset.win?'window:'+el.dataset.win:el.tagName+':'+el.classList.item(0);
 const old=new Map([...current.children].map(el=>[key(el),el])),keep=new Set();
 current.className=incoming.className;current.removeAttribute('style');
 for(const next of [...incoming.children]){const k=key(next),existing=old.get(k);keep.add(k);
  const w=next.dataset.win&&S.wins.find(w=>w.id===next.dataset.win);
  if(existing&&(['apphost','browser','google','heroes3','litecraft','linux'].includes(w?.app)||w?.app==='litevm'&&existing.dataset.runToken)&&existing.dataset.runToken===next.dataset.runToken){existing.className=next.className;existing.setAttribute('style',next.getAttribute('style')||'');existing.querySelector('.titlebar').innerHTML=next.querySelector('.titlebar').innerHTML;if(w.app==='litecraft'){const frame=existing.querySelector('iframe');frame?.contentWindow?.postMessage({type:'liteos:game-visibility',hidden:!!w.min},location.origin);frame?.contentWindow?.postMessage({type:'liteos:performance',mode:S.prefs.performanceMode},location.origin);}}
  else if(existing){const canvas=existing.querySelector('canvas[data-paint]');if(canvas&&canvas._liteImage===w?.data.image)next.querySelector('canvas[data-paint]')?.replaceWith(canvas);existing.replaceWith(next);}else current.appendChild(next);
 }
 for(const[k,el]of old)if(!keep.has(k))el.remove();
}
function launcherHTML() {
 const builtins=['linux','litevm','litecraft','heroes3','write','sheets','google','notes','calc','paint','games','terminal'];
 const installed=S.user?S.files.filter(f=>!f.trashed&&f.kind==='file'&&f.path.startsWith('/Home/Apps/')&&isAppFile(f.name)):[];
 return `<div class="launcher-app">
  <div class="launcher-heading"><span><h2>Lite Apps</h2><p>Launch a built-in app or run a file from your device.</p></span>${T('apps')}</div>
  <div class="launcher-native-grid">${builtins.filter(app=>desktopContext().canOpen(app)).map(app=>`<button data-action="open" data-app="${app}" class="launcher-native">${T(app)}<strong>${H(apps[app].name)}</strong></button>`).join('')}</div>
  <section class="launcher-run-card">
   <h3>Run a local program</h3>
   <p>In File Explorer, choose <strong>Run</strong> for HTML, JavaScript, LiteScript, or standalone WebAssembly. Choose <strong>Install in Apps</strong> to keep a shortcut in your account.</p>
   <div class="launcher-actions">${S.user?`${btn('Import files','app-import','')}${btn('Try JavaScript','program-demo')}${btn('Try HTML','app-demo')}${btn('Create HTML app','app-create')}`:`${btn('Sign in to install apps','account','')}`}</div>
  </section>
  <div class="section-heading"><h3>Installed apps</h3>${btn('Open Apps folder','open','secondary small','data-app="files" data-path="/Home/Apps"')}</div>
  ${installed.map(file=>`<button class="launcher-installed" data-action="${programKind(file.name)?'file-run':'file-open'}" data-file="${file.id}">${T('apphost')}<span><strong>${H(file.name)}</strong></span>${I('chevron')}</button>`).join('')||'<p class="muted">Files in your Apps folder appear here.</p>'}
 </div>`;
}

function appHostHTML(w) {
 const data=w.data,worker=isWorkerProgram(data.kind),local=data.kind!=='web';
 const source=local?(worker?'/program.html#':'/sandbox.html#')+data.sandboxToken:data.url;
 const sandbox=local?'allow-scripts':'allow-scripts allow-same-origin allow-forms allow-downloads allow-pointer-lock allow-presentation';
 const label=worker?(data.kind==='wasm'?'WebAssembly console':'JavaScript console'):local?'HTML app':'Web app';
 const controls=local?`${data.kind==='wasm'?'':btn('Edit source','app-edit','secondary small')}${!data.stopped?btn('Stop','app-stop','secondary small'):''}`: `<a href="${H(data.url)}" target="_blank" rel="noopener noreferrer" class="button secondary small">Open in tab</a>`;
 return `<div class="app-host"><div class="toolbar program-toolbar">
  <span class="app-host-label">${I(local?'code':'browser')}${label}</span><span class="toolbar-spacer"></span>
  ${controls}${btn(data.stopped?'Run again':'Restart','app-reload','secondary small')}
 </div>
 ${data.stopped?'<div class="program-stopped"><h3>Program stopped</h3><p>Choose Run again to start a fresh session.</p></div>':
  `<iframe class="app-runner" data-app-frame="${w.id}" title="${H(worker?'Console for '+data.name:data.name)}" src="${H(source)}" sandbox="${sandbox}" referrerpolicy="no-referrer" allow="fullscreen; gamepad"></iframe>`}
 </div>`;
}

async function saveSheet(w){w.data.text=JSON.stringify({version:1,cells:w.data.cells},null,2);if(!/\.litesheet$/i.test(w.data.name))w.data.name+='.litesheet';await saveNote(w);}
function syncSheet(w){const section=document.querySelector(`[data-win="${w.id}"]`);if(!section)return;const selected=w.data.selected||'A1',formula=section.querySelector('[data-sheet-formula]');section.querySelector('[data-cell-label]').textContent=selected;if(document.activeElement!==formula)formula.value=w.data.cells[selected]||'';for(const input of section.querySelectorAll('[data-sheet-cell]')){const a=input.dataset.sheetCell;input.parentElement.classList.toggle('selected',a===selected);if(input!==document.activeElement)input.value=sheetValue(w.data.cells,a);}const label=section.querySelector('.editor-save-status');if(label)label.textContent=w.data.saved?'Saved':'Unsaved changes';}
document.addEventListener('focusin',e=>{const el=e.target;if(el.dataset.sheetCell){const w=winByEl(el);w.data.selected=el.dataset.sheetCell;el.value=w.data.cells[w.data.selected]||'';syncSheet(w);}});
document.addEventListener('focusout',e=>{if(e.target.dataset.sheetCell||e.target.hasAttribute('data-sheet-formula')){const w=winByEl(e.target);setTimeout(()=>syncSheet(w),0);}});
document.addEventListener('keydown',e=>{const el=e.target;if(e.key==='Enter'&&el.dataset.sheetCell){e.preventDefault();const a=el.dataset.sheetCell,row=Number(a.slice(1));el.blur();const next=el.closest('.window')?.querySelector(`[data-sheet-cell="${a[0]+Math.min(24,row+1)}"]`);next?.focus();}});
window.addEventListener('message',event=>{
 const message=event.data;
 if(S.lock||!S.user||!allowed('allowTerminal')||event.origin!=='null'||!['liteos:sandbox-ready','liteos:program-ready'].includes(message?.type))return;
 const win=S.wins.find(w=>w.app==='apphost'&&!w.data.stopped&&w.data.sandboxToken===message.token);
 if(!win)return;
 const frame=document.querySelector(`iframe[data-app-frame="${win.id}"]`);
 if(frame?.contentWindow!==event.source)return;
 const {kind,content,sandboxToken:token}=win.data;
 if(kind==='html'&&message.type==='liteos:sandbox-ready')event.source.postMessage({type:'liteos:launch',token,html:content},'*');
 if(isWorkerProgram(kind)&&allowed('allowTerminal')&&message.type==='liteos:program-ready')event.source.postMessage({type:'liteos:run-program',token,kind,source:content},'*');
});

function showBrowserCompanion(win) {
 if(crossOriginIsolated){toast('Open Lite Browser on the regular desktop to connect a browser.',true);return;}
 const saved=win.data.companion?.address||S.prefs.browserCompanion||'';
 showModal(`<h2>Full browser</h2>
 <p>Open websites in Edge or Chrome on your computer and use them inside LiteOS. A signed-in account can save files to its Downloads folder.</p>
 <p><a href="/downloads/LiteOS-Browser-Companion.zip" download>Download the Windows companion</a>. Extract it and run Start-LiteBrowser. Enter its address, then pair with the code shown on the PC.</p>
 ${location.pathname==='/arclink-embed'?'<p>For ArcLink, start the companion with <code>--parent https://redmontarchives.com</code>.</p>':''}
 <form data-form="companion-connect"><label class="field"><span>Companion address</span><input class="input" name="url" type="url" value="${H(saved)}" placeholder="https://your-browser.trycloudflare.com" autocomplete="off" required></label>
 ${S.user?'<label class="checkbox"><input type="checkbox" name="remember" checked>Use this address when opening Lite Browser</label>':''}
 <div class="form-error"></div><div class="form-actions">${S.user&&S.prefs.browserCompanion?btn('Forget address','forget-companion','secondary'):''}<button class="button" type="submit">Connect browser</button></div></form>`,'companion',{winId:win.id});
}

const browserDownloads=new WeakMap();
addEventListener('message',async event=>{
 const message=event.data;
 if(!['liteos:companion-ready','liteos:browser-download'].includes(message?.type))return;
 const win=S.wins.find(w=>w.data.companion?.bridge&&w.data.companion.bridge===message.bridge);
 const bridge=win?.data.companion;
 const frame=win&&document.querySelector(`iframe[data-companion-frame="${win.id}"]`);
 if(!bridge||event.origin!==bridge.origin||frame?.contentWindow!==event.source)return;
 const canSave=Boolean(S.user&&!S.lock&&allowed('allowExternalApps')&&allowed('allowImports'));
 const send=(type,data)=>event.source.postMessage({type,bridge:bridge.bridge,...data},bridge.origin);
 if(message.type==='liteos:companion-ready'){
  send('liteos:companion-capabilities',{maxDownloadBytes:canSave?S.pol.maxUploadMB*1048576:0});
  if(win.data.companionNavigation)send('liteos:companion-navigate',{url:win.data.companionNavigation});
  return;
 }
 if(typeof message.id!=='string'||!/^[-a-f0-9]{36}$/.test(message.id))return;
 const reply=(ok,error)=>send('liteos:download-result',{id:message.id,ok,error});
 if(!canSave){reply(false,'Sign in to your LiteOS account and allow file imports.');return;}
 if(!(message.blob instanceof Blob)||message.blob.size>S.pol.maxUploadMB*1048576||typeof message.name!=='string'||message.name.length>120){
  reply(false,'The browser download exceeds the file limit or has an invalid name.');return;
 }
 const transfers=browserDownloads.get(bridge)||new Map();
 browserDownloads.set(bridge,transfers);
 if(transfers.get(message.id)==='saved'){reply(true);return;}
 if(transfers.get(message.id)==='saving'||transfers.size>=100){reply(false,'The transfer is busy. Reconnect if this continues.');return;}
 transfers.set(message.id,'saving');
 const expected=profileScope();
 try{
  const saved=await importBlob(new File([message.blob],message.name),'/Home/Downloads','',expected);
  if(profileScope()!==expected||S.lock)throw Error('The active profile changed.');
  transfers.set(message.id,'saved');
  toast('Saved '+saved.name+' to Downloads.');
  render();
  reply(true);
 }catch(error){transfers.delete(message.id);reply(false,error.message);}
});

function refreshBrowser(win) {
 win.data.browserToken=newId();
 render();
}

function navigateBrowser(win,input,{videoOnly=false}={}) {
 if(!win||S.lock||!requireFeature('allowExternalApps'))return;
 const entry=webDestination(input);
 if(videoOnly&&entry.type!=='video')throw Error('Enter a link to a YouTube video.');
 addBrowserEntry(browserState(win.data),entry);
 refreshBrowser(win);
}

function openBrowserDestination(entry) {
 if(S.lock||!requireFeature('allowExternalApps'))return;
 const win=S.wins.find(win=>win.app==='browser');
 if(!win){openApp('browser',{browserHistory:{entries:[entry],index:0}});return;}
 addBrowserEntry(browserState(win.data),entry);
 const companion=win.data.companion;
 if(companion)win.data.companionNavigation=externalAddress(entry);
 else win.data.browserToken=newId();
 focusWin(win.id);
 if(companion){
  const frame=document.querySelector(`iframe[data-companion-frame="${win.id}"]`);
  frame?.contentWindow?.postMessage({type:'liteos:companion-navigate',bridge:companion.bridge,url:win.data.companionNavigation},companion.origin);
 }
}

async function pasteBrowserLink(win) {
 const input=document.querySelector(`[data-win="${win.id}"] [data-form="browser"] [name="query"]`);
 if(!input)return;
 input.focus();
 input.select();
 try {
  const text=await navigator.clipboard.readText();
  if(input.isConnected&&!S.lock&&text)input.value=text.trim().slice(0,input.maxLength);
 } catch {
  if(input.isConnected)toast('Paste your copied link into the address bar.');
 }
}

window.addEventListener('storage',async event=>{if(event.key==='liteos.storage-cleared'&&event.newValue){location.reload();return;}if(event.key!=='liteos.profile-update'||!S.user)return;try{const current=await deviceAccounts.request('/me');S.pol=current.policies;render();}catch{S.lockUser={username:S.user.username,display_name:S.user.display_name};S.user=null;S.files=[];S.wins=[];S.chat=[];S.aiCode=null;S.lock=true;render();}});

function heroesHTML(w){return `<iframe class="heroes-frame" data-heroes-frame="${w.id}" title="Heroes III library" src="/heroes3/index.html?profile=${encodeURIComponent(w.data.profile)}&token=${encodeURIComponent(w.data.gameToken)}" allow="fullscreen; gamepad; cross-origin-isolated" sandbox="allow-scripts allow-same-origin allow-forms allow-downloads allow-pointer-lock allow-modals"></iframe>`;}
window.addEventListener('message',event=>{if(event.origin!==location.origin||event.data?.type!=='liteos:heroes3')return;const w=S.wins.find(w=>w.app==='heroes3'&&w.data.gameToken===event.data.token);const frame=w&&document.querySelector(`iframe[data-heroes-frame="${w.id}"]`);if(!frame||frame.contentWindow!==event.source)return;S.lastActivity=Date.now();if(event.data.action==='game-mode'){if(S.wins.some(x=>['notes','write','sheets'].includes(x.app)&&!x.data.saved)){toast('Save open documents before entering game mode.',true);return;}location.href='/game-mode?app=heroes3';}else if(event.data.action==='desktop-mode'){if(S.wins.some(x=>['heroes3','litecraft'].includes(x.app)&&x.data.running)){toast('Save and close running games before leaving game mode.',true);return;}location.href='/';}else if(event.data.action==='download'){if(event.data.blob instanceof Blob&&['Heroes-III-Complete.zip','Heroes-III-saves.h3save'].includes(event.data.name))downloadBlob(event.data.blob,event.data.name);}else if(event.data.action==='running')w.data.running=true;else if(event.data.action==='stopped')w.data.running=false;});


function linuxAccessible(){return allowed('allowTerminal')&&allowed('allowExternalApps');}
function desktopContext(){return {state:S,apps,icon:I,tile:T,mark,displayName:displayName(),initials:initials(),recentHTML,canOpen:app=>app==='linux'?linuxAccessible():['heroes3','litecraft'].includes(app)?allowed('allowGameRuntime'):app==='terminal'?allowed('allowTerminal'):['browser','google','remote'].includes(app)?allowed('allowExternalApps'):true};}
function requestCloseWindow(w){if(!w)return;if(['notes','write','sheets'].includes(w.app)&&!w.data.saved){showModal(`<h2>Keep this thought?</h2><p>You have unsaved changes in ${H(w.data.name)}.</p><div class="form-actions">${btn('Keep editing','modal-close','secondary')}${btn('Discard','discard-note','secondary')}${btn('Save & close','save-close-note','')}</div>`,'unsaved',{winId:w.id});}else closeWin(w.id);}
function toggleDesktop(){
 const windows=desktopWindows(S);
 if(S.desktopRestore?.length&&windows.every(w=>w.min)){
  for(const w of windows)if(S.desktopRestore.includes(w.id))w.min=false;
  S.active=windows.filter(w=>!w.min).sort((a,b)=>b.z-a.z)[0]?.id;
  S.desktopRestore=null;
 }else{
  S.desktopRestore=windows.filter(w=>!w.min).map(w=>w.id);
  windows.forEach(w=>w.min=true);
  S.active=null;
 }
 S.menu=null;S.context=null;S.snapFor=null;render();
}

function selectDesktop(id) {
 if(!S.prefs.desktops.some(d=>d.id===id))return;
 S.desktopId=id;
 S.desktopRestore=null;
 S.context=null;
 S.snapFor=null;
 S.active=desktopWindows(S).filter(w=>!w.min).sort((a,b)=>b.z-a.z)[0]?.id;
 render();
}

async function newDesktop() {
 if(S.prefs.desktops.length>=DESKTOP_LIMIT)throw Error('Create up to six desktops.');
 let number=1;
 while(S.prefs.desktops.some(d=>d.name==='Desktop '+number))number++;
 const item={id:newId(),name:'Desktop '+number};
 await savePrefs({desktops:[...S.prefs.desktops,item]});
 selectDesktop(item.id);
}

async function removeDesktop(id) {
 if(id===FIRST_DESKTOP)return;
 if(!S.prefs.desktops.some(d=>d.id===id))return;
 for(const win of desktopWindows(S,id))win.desktop=FIRST_DESKTOP;
 const current=id===S.desktopId?FIRST_DESKTOP:S.desktopId;
 await savePrefs({desktops:S.prefs.desktops.filter(d=>d.id!==id)});
 selectDesktop(current);
 toast('Windows from that desktop moved to '+S.prefs.desktops[0].name+'.');
}

function showRunDialog() {
 showModal(`<h2>Run</h2><form data-form="run-command"><label class="field"><span>LiteOS app, file path, or web address</span><input class="input" name="command" maxlength="4096" placeholder="explorer or L:/Home/Documents" autocomplete="off" required></label><div class="form-error"></div><div class="form-actions"><button class="button" type="submit">Open</button></div></form>`,'run-command');
}

async function runDesktopCommand(value) {
 const command=String(value||'').trim(),lower=command.toLowerCase();
 const aliases={explorer:'files',notepad:'notes',calculator:'calc',settings:'settings',terminal:'terminal',browser:'browser',downloads:'files',qemu:'litevm',bios:'litevm'};
 const app=Object.hasOwn(aliases,lower)?aliases[lower]:Object.keys(apps).find(id=>id!=='apphost'&&[id,apps[id].name.toLowerCase()].includes(lower));
 if(app){hideModal();openApp(app,lower==='downloads'?{path:'/Home/Downloads'}:{});return;}
 const path=/^(?:l:)?[\\/]home(?:[\\/]|$)/i.test(command)?command.replace(/^l:/i,'').replaceAll('\\','/'):null;
 if(path==='/Home'){hideModal();openApp('files');return;}
 const file=path?S.files.find(f=>!f.trashed&&f.path===devicePath(path)):S.files.find(f=>!f.trashed&&f.path.startsWith('/Home/Apps/')&&f.name.toLowerCase()===lower);
 if(file){
  hideModal();
  if(programKind(file.name))await launchProgram(file);else await openFile(file);
  return;
 }
 if(/^https?:\/\//i.test(command)){
  const entry=webDestination(command);
  hideModal();openBrowserDestination(entry);
  return;
 }
 throw Error('Choose a LiteOS app, an L:/Home path, or a web address.');
}

addEventListener('keydown',event=>{
 if(!S.lock&&event.altKey&&event.shiftKey&&event.code==='KeyR'){
  event.preventDefault();S.menu=null;S.context=null;render();showRunDialog();
 }
});

function renameDesktop(id) {
 const desktop=S.prefs.desktops.find(item=>item.id===id);
 if(!desktop)return;
 showModal(`<h2>Rename desktop</h2><form data-form="desktop-rename"><label class="field"><span>Desktop name</span><input class="input" name="name" maxlength="30" value="${H(desktop.name)}" required></label><div class="form-error"></div><div class="form-actions"><button class="button" type="submit">Save</button></div></form>`,'desktop-rename',{desktopId:id});
}

function contextHTML(){const c=S.context;if(!c)return '';if(c.taskApp)return jumpListView(desktopContext(),c.taskApp,c);if(c.file){const f=S.files.find(f=>f.id===c.file);if(!f)return '';return `<section class="context-menu file-context" style="left:${c.x}px;top:${c.y}px" aria-label="File menu"><div class="context-tools">${[['file-cut','cut','Cut'],['file-copy','copy','Copy'],['file-paste','paste','Paste'],['file-rename','edit','Rename'],['file-share','share','Share'],['file-delete','bin','Recycle']].map(([action,icon,label])=>`<button data-action="${action}" data-file="${f.id}" title="${label}" aria-label="${label}">${I(icon)}</button>`).join('')}</div><button data-action="file-open" data-file="${f.id}">${I('files')}Open</button>${f.kind==='file'&&!f.trashed&&programKind(f.name)?`<button data-action="file-run" data-file="${f.id}">${I('code')}Run</button>`:''}<button data-action="file-download" data-file="${f.id}" ${f.kind==='folder'?'disabled':''}>${I('download')}Download</button><button data-action="file-menu" data-file="${f.id}">${I('info')}Properties</button></section>`;}return `<section class="context-menu" style="left:${c.x}px;top:${c.y}px" aria-label="Desktop menu"><strong>${c.app?'Start app':'LiteOS desktop'}</strong>${c.app?`<button data-action="pin-start" data-app="${H(c.app)}">${I('pin')}${normalizePinnedApps(S.prefs.startPins).includes(c.app)?'Unpin from Start':'Pin to Start'}</button>`:`<button data-action="desktop-refresh">${I('refresh')}Refresh desktop</button><button data-action="task-view">${I('taskview')}Task View</button><button data-action="open" data-app="tasks">${I('tasks')}Task Manager</button><hr><button data-action="open" data-app="settings" data-category="personal" data-tab="wallpaper">${I('photos')}Personalize</button><button data-action="open" data-app="settings" data-category="system" data-tab="display">${I('display')}Display settings</button>`}</section>`;}
document.addEventListener('contextmenu',e=>{if(S.lock)return;
 const task=e.target.closest('.taskbar .task-app[data-app]');
 if(task&&Object.hasOwn(apps,task.dataset.app)){
  e.preventDefault();S.menu=null;S.snapFor=null;
  S.context={taskApp:task.dataset.app,x:Math.max(6,Math.min(innerWidth-268,e.clientX-40)),y:Math.max(6,Math.min(e.clientY,innerHeight-365))};
  render();return;
 }
 const row=e.target.closest('[data-action="file-select"]');if(row){e.preventDefault();const w=winByEl(row);w.data.selected=row.dataset.file;S.context={file:row.dataset.file,win:w.id,x:Math.max(8,Math.min(innerWidth-280,e.clientX)),y:Math.max(8,Math.min(innerHeight-250,e.clientY))};render();return;}const app=e.target.closest('.start-pin [data-app],.all-app-row [data-app]')?.dataset.app;if(!app&&e.target.closest('.window,.start-menu,.search-panel,.quick-panel,.calendar-panel,.task-view,.snap-menu,.modal'))return;if(!e.target.closest('#desktop'))return;e.preventDefault();S.menu=app?'start':null;S.snapFor=null;S.context={app:app&&Object.hasOwn(apps,app)?app:null,x:Math.max(8,Math.min(innerWidth-245,e.clientX)),y:Math.max(8,Math.min(innerHeight-330,e.clientY))};render();});
let refitTimer;addEventListener('resize',()=>{clearTimeout(refitTimer);refitTimer=setTimeout(()=>{if(dragState)return;for(const w of S.wins){if(w.max)continue;if(w.snap){const box=snapBounds(w.snap,innerWidth,innerHeight);Object.assign(w,{x:box.x,y:box.y,w:box.w,h:box.h,max:box.layout==='max',snap:box.layout==='max'?null:box.layout});}else Object.assign(w,fitWindowBounds(w,innerWidth,innerHeight));}S.snapFor=null;render();},120);});

function litecraftHTML(w){return `<iframe class="heroes-frame" data-litecraft-frame="${w.id}" title="LiteCraft" src="/litecraft/index.html?profile=${encodeURIComponent(w.data.profile)}&token=${encodeURIComponent(w.data.gameToken)}" allow="fullscreen" sandbox="allow-scripts allow-same-origin allow-downloads allow-pointer-lock allow-modals allow-forms"></iframe>`;}
window.addEventListener('message',event=>{if(event.origin!==location.origin||event.data?.type!=='liteos:litecraft')return;const w=S.wins.find(w=>w.app==='litecraft'&&w.data.gameToken===event.data.token),frame=w&&document.querySelector(`iframe[data-litecraft-frame="${w.id}"]`);if(!frame||frame.contentWindow!==event.source)return;S.lastActivity=Date.now();if(event.data.action==='running')w.data.running=true;if(event.data.action==='stopped')w.data.running=false;});

let fileFilterTimer;document.addEventListener('input',event=>{if(!event.target.hasAttribute('data-file-filter'))return;const input=event.target,w=winByEl(input);w.data.filter=input.value;w.data.page=0;clearTimeout(fileFilterTimer);fileFilterTimer=setTimeout(()=>{if(!S.wins.includes(w)||S.active!==w.id)return;const pos=input.selectionStart;render();const next=document.querySelector(`[data-win="${w.id}"] [data-file-filter]`);next?.focus();if(next?.type!=='search')next?.setSelectionRange(pos,pos);},120);});
for(const query of ['(prefers-color-scheme:dark)','(prefers-reduced-motion:reduce)'])matchMedia(query).addEventListener('change',applyPrefs);

addEventListener('message',event=>{if(event.origin!==location.origin||event.data?.type!=='liteos:performance-request')return;for(const win of S.wins.filter(w=>w.app==='litecraft')){const frame=document.querySelector(`[data-win="${win.id}"] iframe`);if(event.source===frame?.contentWindow)frame.contentWindow.postMessage({type:'liteos:performance',mode:S.prefs.performanceMode},location.origin);}});

// Native desktop uploads: drag files from the host into an Explorer window.
document.addEventListener('dragover',event=>{if(!event.dataTransfer?.types.includes('Files'))return;event.preventDefault();const target=event.target.closest('[data-upload-target]');document.querySelectorAll('.drop-target').forEach(el=>{if(el!==target)el.classList.remove('drop-target');});target?.classList.add('drop-target');event.dataTransfer.dropEffect='copy';});
document.addEventListener('dragleave',event=>{if(!event.relatedTarget)document.querySelectorAll('.drop-target').forEach(el=>el.classList.remove('drop-target'));});
document.addEventListener('drop',event=>{if(!event.dataTransfer?.types.includes('Files'))return;event.preventDefault();document.querySelectorAll('.drop-target').forEach(el=>el.classList.remove('drop-target'));const target=event.target.closest('[data-upload-target]'),win=target&&winByEl(target);queueUploads([...event.dataTransfer.files],win&&!win.data.trash?win.data.path:'/Home/Downloads');});
document.addEventListener('change',event=>{if(event.target.hasAttribute('data-explorer-sort')){winByEl(event.target).data.sort=event.target.value;render();}});
document.addEventListener('keydown',async event=>{if(S.lock||S.modal||event.target.closest('input,textarea,[contenteditable]'))return;const w=currentWin();if(!w||!['files','bin'].includes(w.app))return;const action=(event.ctrlKey||event.metaKey)?({c:'file-copy',x:'file-cut',v:'file-paste'})[event.key.toLowerCase()]:null;if(action){if(action!=='file-paste'&&window.getSelection()?.toString())return;event.preventDefault();try{await fileClipboardAction(action,w,S.files.find(f=>f.id===w.data.selected));}catch(error){toast(error.message,true);}}});

document.addEventListener('change',event=>{
 const select=event.target.closest('select[data-move-desktop]');
 if(!select||!S.prefs.desktops.some(d=>d.id===select.value))return;
 const win=S.wins.find(w=>w.id===select.dataset.moveDesktop);
 if(!win)return;
 win.desktop=select.value;
 selectDesktop(S.desktopId);
});
