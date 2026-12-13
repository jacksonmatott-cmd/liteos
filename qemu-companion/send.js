const form=document.querySelector('#send-file');
const output=document.querySelector('#send-result');
form.addEventListener('submit',async event=>{
  event.preventDefault();
  const file=document.querySelector('#guest-file').files[0];
  if(!file)return;
  const code=document.querySelector('#send-code');
  const button=form.querySelector('button');
  button.disabled=true;
  output.textContent='Sending…';
  try{
    const response=await fetch('./api/receive',{method:'POST',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(30000),
      headers:{'Content-Type':'application/octet-stream','X-LiteVM-Transfer':code.value.trim(),'X-LiteVM-Filename':encodeURIComponent(file.name)},body:file});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||'Could not send the file.');
    form.reset();
    output.textContent='File staged. Choose Save to LiteOS in the paired viewer.';
  }catch(error){output.textContent=error.message;}
  finally{button.disabled=false;}
});
