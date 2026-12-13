import {spawn,execFile} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {constants} from 'node:fs';
import {access,copyFile,link,lstat,stat,mkdir,mkdtemp,rm,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {promisify} from 'node:util';
import {qmpConnection} from './qmp.mjs';

const exec = promisify(execFile);
const qemuValue = value => value.replaceAll(',',',,');
const regularFile = async path => {
  if(!(await lstat(path)).isFile())throw new Error('VM media and disk images must be regular files.');
};

export function machineConfig(input, platform=process.platform) {
  const integer=(key,fallback,min,max) => {
    const value=Number(input[key]??fallback);
    if(!Number.isSafeInteger(value)||value<min||value>max)throw new Error(`${key} must be between ${min} and ${max}.`);
    return value;
  };
  const accelerator=input.accelerator||'auto';
  const networkCard=input.networkCard||'e1000e';
  if(!['auto','tcg','kvm','whpx'].includes(accelerator))throw new Error('Choose auto, tcg, kvm, or whpx.');
  if(!['e1000e','virtio-net-pci'].includes(networkCard))throw new Error('Choose an e1000e or virtio-net-pci network card.');
  if(accelerator==='whpx'&&platform!=='win32'||accelerator==='kvm'&&platform!=='linux')throw new Error('This accelerator is unavailable on the host.');
  if(Boolean(input.uefiCode)!==Boolean(input.uefiVars)||input.bios&&input.uefiCode)throw new Error('Choose BIOS, or provide both UEFI code and variables files.');
  if(input.secureBoot&&!input.uefiCode)throw new Error('Secure Boot needs matching, Secure Boot-capable UEFI firmware files.');
  if(input.tpm&&platform!=='linux')throw new Error('The built-in swtpm launcher requires Linux or WSL 2.');
  return {
    platform,accelerator,workspace:resolve(input.workspace||'litevm-data'),
    qemu:input.qemu||'qemu-system-x86_64', imageTool:input.imageTool||'qemu-img',
    iso:input.iso?resolve(input.iso):'', bios:input.bios?resolve(input.bios):'', dataDir:input.dataDir?resolve(input.dataDir):'',
    uefiCode:input.uefiCode?resolve(input.uefiCode):'',uefiVars:input.uefiVars?resolve(input.uefiVars):'',
    tpm:input.tpm||'',secureBoot:!!input.secureBoot,internetAllowed:!!input.internetAllowed,networkCard,
    memory:integer('memory',6144,512,32768),cpus:integer('cpus',4,1,16),
    diskGB:integer('diskGB',96,4,512),display:integer('display',32,0,99),
  };
}

export function machineArgs(config,{disk,vars,tpmSocket,accelerator,boot,network}) {
  const args = ['-machine',`q35,accel=${accelerator}${config.secureBoot?',smm=on':''}`,
    '-m',String(config.memory),'-smp',String(config.cpus),'-display','none','-vga','std',
    '-monitor','none','-serial','none','-parallel','none','-qmp','stdio','-S',
    '-device','qemu-xhci','-device','usb-tablet',
    '-vnc',`127.0.0.1:${config.display},password=on`,
    '-drive',`file=${qemuValue(disk)},if=ide,format=qcow2`,
    '-boot',`menu=on,splash-time=6000,order=cd${boot==='iso'?',once=d':''}`];
  if(accelerator==='kvm')args.push('-cpu','host');
  if(accelerator==='tcg')args.push('-cpu','max');
  if(config.dataDir)args.push('-L',config.dataDir);
  if(config.bios)args.push('-bios',config.bios);
  if(config.iso)args.push('-drive',`file=${qemuValue(config.iso)},media=cdrom,readonly=on,format=raw`);
  if(config.uefiCode){
    args.push('-drive',`if=pflash,format=raw,unit=0,readonly=on,file=${qemuValue(config.uefiCode)}`,
      '-drive',`if=pflash,format=raw,unit=1,file=${qemuValue(vars)}`);
    if(config.secureBoot)args.push('-global','driver=cfi.pflash01,property=secure,value=on');
  }
  if(tpmSocket)args.push('-chardev',`socket,id=tpmcontrol,path=${qemuValue(tpmSocket)}`,
    '-tpmdev','emulator,id=tpm0,chardev=tpmcontrol','-device','tpm-crb,tpmdev=tpm0');
  args.push('-nic',network==='internet'?`user,model=${config.networkCard},ipv6=off`:'none');
  return args;
}

async function acceleratorFor(config) {
  if(config.accelerator!=='auto')return config.accelerator;
  if(config.platform==='win32')return 'whpx:tcg';
  if(config.platform==='linux'){
    try{await access('/dev/kvm',constants.R_OK|constants.W_OK);return 'kvm';}catch{}
  }
  return 'tcg';
}

async function ensureWorkspace(config) {
  await mkdir(config.workspace,{recursive:true,mode:0o700});
  const metadata=join(config.workspace,'hardware.json');
  const signature=JSON.stringify({firmware:config.uefiCode?'uefi':'bios',secureBoot:config.secureBoot,tpm:!!config.tpm});
  await writeFile(metadata,signature,{flag:'wx',mode:0o600}).catch(error=>{if(error.code!=='EEXIST')throw error;});
  if(await readFile(metadata,'utf8')!==signature)throw new Error('Use a separate workspace when changing the firmware or TPM mode.');

  const disk=join(config.workspace,'system.qcow2');
  try{await regularFile(disk);}catch(error){
    if(error.code!=='ENOENT')throw error;
    const scratch=join(config.workspace,`disk-${randomUUID()}.qcow2`);
    try{
      await exec(config.imageTool,['create','-f','qcow2',scratch,`${config.diskGB}G`],{timeout:10000,windowsHide:true});
      await link(scratch,disk).catch(error=>{if(error.code!=='EEXIST')throw error;});
    }finally{await rm(scratch,{force:true});}
    await regularFile(disk);
  }
  const {stdout}=await exec(config.imageTool,['info','--output=json',disk],{timeout:10000,windowsHide:true});
  const info=JSON.parse(stdout);
  if(info.format!=='qcow2'||info['backing-filename']||info['format-specific']?.data?.['data-file'])throw new Error('Use a standalone LiteVM QCOW2 disk.');

  const vars=join(config.workspace,'uefi-vars.fd');
  if(config.uefiCode){
    await copyFile(config.uefiVars,vars,constants.COPYFILE_EXCL).catch(error=>{if(error.code!=='EEXIST')throw error;});
    await regularFile(vars);
  }
  return {disk,vars};
}

async function startTpm(config,log) {
  const work=await mkdtemp(join(tmpdir(),'litevm-tpm-'));
  const path=join(work,'swtpm.sock');
  const state=join(config.workspace,'tpm2');
  let child;
  try{
    await mkdir(state,{recursive:true,mode:0o700});
    child=spawn(config.tpm,['socket','--tpm2','--tpmstate',`dir=${state}`,'--ctrl',`type=unixio,path=${path}`],{stdio:['ignore','ignore','pipe'],windowsHide:true});
    let error;
    child.on('error',failure=>{error=failure;});
    child.stderr.on('data',chunk=>log(chunk.toString().trim()));
    for(let attempt=0;attempt<35;attempt++){
      if(error||child.exitCode!==null)break;
      try{if((await lstat(path)).isSocket())return {path,async close(){child.kill();await rm(work,{recursive:true,force:true});}};}catch{}
      await wait(100);
    }
    throw new Error('Could not start swtpm. Check the host firmware and TPM setup.');
  }catch(error){child?.kill();await rm(work,{recursive:true,force:true});throw error;}
}

export function createMachine(config,log=()=>{}) {
  let guest=null;
  let phase='off';
  let network='offline';
  let shuttingDown=false;
  const state=()=>({phase,network,internetAllowed:config.internetAllowed,iso:!!config.iso,
    firmware:config.uefiCode?'UEFI':'SeaBIOS',secureBoot:config.secureBoot,tpm:!!config.tpm,
    memory:config.memory,cpus:config.cpus});

  async function start(boot,requestedNetwork) {
    if(phase!=='off'||shuttingDown)throw new Error('The virtual machine is already running or starting.');
    if(!['disk','iso'].includes(boot)||boot==='iso'&&!config.iso)throw new Error('Choose a boot drive with media attached.');
    if(!['offline','internet'].includes(requestedNetwork)||requestedNetwork==='internet'&&!config.internetAllowed)throw new Error('This host only permits offline boot.');
    phase='starting';
    let tpm;
    let child;
    try{
      for(const path of [config.iso,config.bios,config.uefiCode,config.uefiVars].filter(Boolean)){
        if(!(await stat(path)).isFile())throw new Error('Select regular files for installer media and firmware.');
      }
      const files=await ensureWorkspace(config);
      const accelerator=await acceleratorFor(config);
      if(config.tpm)tpm=await startTpm(config,log);
      if(shuttingDown)throw new Error('The companion is shutting down.');
      child=spawn(config.qemu,machineArgs(config,{...files,tpmSocket:tpm?.path,accelerator,boot,network:requestedNetwork}),
        {stdio:['pipe','pipe','pipe'],windowsHide:true});
      const monitor=qmpConnection(child);
      const instance={child,monitor,password:randomBytes(6).toString('base64url'),port:5900+config.display};
      guest=instance;
      child.stderr.on('data',chunk=>log(chunk.toString().trim()));
      instance.exited=new Promise(resolve=>child.once('close',async()=>{
        if(guest===instance){guest=null;phase='starting';}
        await tpm?.close().catch(error=>log(error.message));
        if(!guest){phase='off';network='offline';}
        resolve();
      }));
      await monitor.ready();
      await monitor.send('set_password',{protocol:'vnc',password:instance.password});
      const vnc=await monitor.send('query-vnc');
      if(!vnc.enabled||vnc.host!=='127.0.0.1'||Number(vnc.service)!==instance.port)throw new Error('QEMU did not bind the expected local display.');
      network=requestedNetwork;
      phase='ready';
    }catch(error){
      if(child){child.kill();await guest?.exited;}
      else await tpm?.close();
      phase='off';network='offline';
      log(error.message);
      throw new Error('QEMU could not prepare the VM. See the companion terminal for details.');
    }
    return state();
  }

  async function action(name,data) {
    if(name==='prepare')return start(data.boot,data.network);
    if(!guest||phase==='starting')throw new Error('Prepare the virtual machine first.');
    const instance=guest;
    if(name==='boot'&&phase==='ready'){
      await instance.monitor.send('cont');
      if(guest===instance)phase='running';
    }else if(name==='reset'&&phase==='running'){
      await instance.monitor.send('system_reset');
    }else if(name==='shutdown'&&phase==='running'){
      await instance.monitor.send('system_powerdown');
    }else if(name==='cancel'&&phase==='ready'){
      await instance.monitor.send('quit').catch(()=>{});
      await instance.exited;
    }else throw new Error('This power control is unavailable.');
    return state();
  }

  return {state,action,display:()=>guest&&['ready','running'].includes(phase)?{port:guest.port,password:guest.password}:null,
    async close(){
      shuttingDown=true;
      const instance=guest;
      if(!instance)return;
      if(phase==='running'){
        await instance.monitor.send('system_powerdown').catch(()=>{});
        await Promise.race([instance.exited,wait(6000,undefined,{ref:false})]);
      }
      if(guest===instance)await instance.monitor.send('quit').catch(()=>instance.child.kill());
      await instance.exited;
    },
  };
}
