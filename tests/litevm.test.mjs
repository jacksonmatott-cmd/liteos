import test from 'node:test';
import assert from 'node:assert/strict';
import {vmAddress,qemuWorkspaceView} from '../public/qemu-workspace.js';
import {machineArgs,machineConfig} from '../qemu-companion/machine.mjs';

test('LiteVM requires a distinct HTTPS origin and carries a scoped iframe bridge',()=>{
 const origin='https://liteos.example';
 const bridge='16fd1cfd-0bc0-49ec-b447-5454b8984cb2';
 const remote=vmAddress('https://vm.example',origin,bridge);
 const url=new URL(remote.url);
 assert.equal(remote.address,'https://vm.example/');
 assert.equal(new URLSearchParams(url.hash.slice(1)).get('parent'),origin);
 assert.equal(new URLSearchParams(url.hash.slice(1)).get('bridge'),bridge);
 for(const address of [origin,'http://vm.example','data:text/html,bad','https://user@vm.example','https://vm.example/?token=ignored']){
  assert.throws(()=>vmAddress(address,origin,bridge));
 }
});

test('guest and restricted profiles do not mount or submit to a VM viewer',()=>{
 const props={win:{id:'vm',data:{vm:{url:'https://vm.example',origin:'https://vm.example'}}},escape:String,tile:()=>'',access:false};
 const guest=qemuWorkspaceView({...props,signedIn:false});
 assert.match(guest,/Sign in to pair/);
 assert.doesNotMatch(guest,/<iframe|data-form="vm-connect"/);
 const restricted=qemuWorkspaceView({...props,signedIn:true});
 assert.match(restricted,/Family policies/);
 assert.doesNotMatch(restricted,/<iframe|data-form="vm-connect"/);
 assert.match(qemuWorkspaceView({...props,signedIn:true,access:true}),/title="LiteVM QEMU console"/);
});

test('QEMU uses loopback display, read-only ISO, private monitor, and an explicit network mode',()=>{
 const config=machineConfig({iso:'installer,a.iso',uefiCode:'code.fd',uefiVars:'vars.fd',secureBoot:true,tpm:'swtpm'},'linux');
 const boot={disk:'/vm/data,guest.qcow2',vars:'/vm/vars.fd',tpmSocket:'/tmp/litevm/swtpm.sock',accelerator:'kvm',boot:'iso'};
 const offline=machineArgs(config,{...boot,network:'offline'});
 const internet=machineArgs(config,{...boot,network:'internet'});
 assert.ok(offline.includes('127.0.0.1:32,password=on'));
 assert.ok(offline.includes('stdio'));
 assert.ok(offline.includes('menu=on,splash-time=6000,order=cd,once=d'));
 assert.ok(offline.includes('file=/vm/data,,guest.qcow2,if=ide,format=qcow2'));
 assert.match(offline.join(' '),/installer,,a\.iso,media=cdrom,readonly=on,format=raw/);
 assert.ok(offline.includes('tpm-crb,tpmdev=tpm0'));
 assert.deepEqual(offline.slice(-2),['-nic','none']);
 assert.deepEqual(internet.slice(-2),['-nic','user,model=e1000e,ipv6=off']);
 assert.deepEqual(machineArgs(machineConfig({networkCard:'virtio-net-pci'},'linux'),{...boot,network:'internet'}).slice(-2),['-nic','user,model=virtio-net-pci,ipv6=off']);
 assert.throws(()=>machineConfig({networkCard:'unconfigured'},'linux'),/network card/);
 assert.doesNotMatch(internet.join(' '),/hostfwd|virtfs|guestfwd/);
 assert.throws(()=>machineConfig({tpm:'swtpm'},'win32'),/Linux or WSL/);
 assert.throws(()=>machineConfig({uefiCode:'code.fd'},'linux'),/both UEFI/);
});
