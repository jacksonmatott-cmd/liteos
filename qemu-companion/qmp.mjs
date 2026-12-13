import {createInterface} from 'node:readline';

export function qmpConnection(child) {
  const lines = createInterface({input:child.stdout});
  const pending = new Map();
  let nextId = 0;
  let closed = false;
  let greeted;
  let rejectGreeting;
  const greeting = new Promise((resolve,reject) => {
    greeted = resolve;
    rejectGreeting = reject;
  });
  const greetingTimer = setTimeout(() => rejectGreeting(new Error('QEMU did not open its machine monitor.')),8000);
  greetingTimer.unref();

  lines.on('line',line => {
    let message;
    try {message=JSON.parse(line);} catch {return;}
    if(message.QMP){clearTimeout(greetingTimer);greeted();return;}
    const entry = pending.get(message.id);
    if(!entry)return;
    pending.delete(message.id);
    clearTimeout(entry.timeout);
    if(message.error)entry.reject(new Error(message.error.desc || 'QEMU rejected the command.'));
    else entry.resolve(message.return);
  });

  function stop(error) {
    if(closed)return;
    closed=true;
    clearTimeout(greetingTimer);
    rejectGreeting(error);
    for(const {reject,timeout} of pending.values()){
      clearTimeout(timeout);
      reject(error);
    }
    pending.clear();
    lines.close();
  }

  child.once('error',stop);
  child.once('close',() => stop(new Error('The QEMU process stopped.')));
  child.stdin.on('error',stop);

  function send(execute,args) {
    if(closed)return Promise.reject(new Error('The QEMU monitor is closed.'));
    return new Promise((resolve,reject) => {
      const id = ++nextId;
      const timeout = setTimeout(() => {
        pending.delete(id);
        reject(new Error('QEMU did not respond.'));
      },5000);
      timeout.unref();
      pending.set(id,{resolve,reject,timeout});
      child.stdin.write(JSON.stringify({execute,arguments:args,id})+'\n');
    });
  }

  return {ready:async() => {await greeting;await send('qmp_capabilities');},send};
}
