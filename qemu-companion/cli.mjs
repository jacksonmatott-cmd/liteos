import {execFile,spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {createMachine,machineConfig} from './machine.mjs';
import {startQemuHost} from './server.mjs';

const SITE='https://liteos-desktop.jacksonmatott.chatgpt.site';
const exec=promisify(execFile);
const options={
  site:{type:'string',default:SITE}, parent:{type:'string'}, 'public-url':{type:'string'},
  tunnel:{type:'boolean'}, internet:{type:'boolean'}, port:{type:'string',default:'8793'},
  iso:{type:'string'}, workspace:{type:'string'}, qemu:{type:'string'}, 'qemu-img':{type:'string'},
  bios:{type:'string'}, 'uefi-code':{type:'string'}, 'uefi-vars':{type:'string'},
  'secure-boot':{type:'boolean'}, swtpm:{type:'string'}, accelerator:{type:'string'},
  memory:{type:'string'}, cpus:{type:'string'}, disk:{type:'string'}, display:{type:'string'},
  'network-card':{type:'string'}, 'data-dir':{type:'string'}, help:{type:'boolean'},
};

function executable(value,name) {
  if(value)return value;
  if(process.platform==='win32'){
    const installed=join(process.env.ProgramFiles||'C:\\Program Files','qemu',name+'.exe');
    if(existsSync(installed))return installed;
    return name+'.exe';
  }
  return name;
}

async function main() {
  const {values}=parseArgs({options});
  if(values.help){
    console.log('LiteOS QEMU Companion\nnode cli.mjs --iso PATH --tunnel --internet\nSee README.md for firmware, TPM, and networking options.');
    return;
  }
  const port=Number(values.port);
  if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('Choose a port from 1024 to 65535.');
  if(values.tunnel&&values['public-url'])throw new Error('Choose either a temporary tunnel or the HTTPS address of your existing tunnel.');
  const config=machineConfig({
    qemu:executable(values.qemu,'qemu-system-x86_64'),imageTool:executable(values['qemu-img'],'qemu-img'),
    workspace:values.workspace||fileURLToPath(new URL('./litevm-data',import.meta.url)),iso:values.iso,
    bios:values.bios,uefiCode:values['uefi-code'],uefiVars:values['uefi-vars'],secureBoot:values['secure-boot'],
    tpm:values.swtpm,memory:values.memory,cpus:values.cpus,diskGB:values.disk,display:values.display,
    accelerator:values.accelerator,dataDir:values['data-dir'],internetAllowed:values.internet,networkCard:values['network-card'],
  });
  try{
    await Promise.all([config.qemu,config.imageTool].map(binary=>exec(binary,['--version'],{timeout:8000,windowsHide:true})));
  }catch{throw new Error('QEMU and qemu-img must be installed. Check PATH or pass their locations with --qemu and --qemu-img.');}
  const machine=createMachine(config,text=>{if(text)console.error(text);});
  console.log('LiteOS QEMU Companion');
  const host=await startQemuHost({machine,site:values.site,parent:values.parent,port,publicUrl:values['public-url'],
    onCode:code=>console.log('Pairing code: '+code.match(/.{4}/g).join('-'))});
  const local='http://127.0.0.1:'+host.port;
  console.log('Local service: '+local);
  if(values['public-url'])console.log('Companion address: '+new URL(values['public-url']).origin);
  const tunnel=values.tunnel?spawn('cloudflared',['tunnel','--url',local],{windowsHide:true}):null;
  if(tunnel){
    let printed=false;
    let output='';
    const receive=chunk=>{
      output=(output+chunk.toString()).slice(-2500);
      const url=output.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i)?.[0];
      if(url&&!printed){printed=true;console.log('Companion address: '+host.allowURL(url));}
    };
    tunnel.stdout.on('data',receive);
    tunnel.stderr.on('data',receive);
    tunnel.once('error',()=>console.error('Could not start cloudflared. Install it or provide the address of an existing tunnel.'));
    tunnel.once('exit',()=>{if(!printed)console.error('The tunnel did not start. The companion is listening locally.');});
  }
  console.log('Use Start → LiteVM on the LiteOS desktop. Shut down your guest before closing this window.');
  let closing=false;
  async function close(){
    if(closing)return;
    closing=true;
    tunnel?.kill();
    await host.close();
  }
  process.on('SIGINT',()=>void close());
  process.on('SIGTERM',()=>void close());
}

main().catch(error=>{console.error(error.message);process.exitCode=1;});
