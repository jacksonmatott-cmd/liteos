const LOCAL=/^(localhost|127\.0\.0\.1)$/i;

export function vmAddress(value,origin,bridge) {
  let url;
  try{url=new URL(String(value).trim());}catch{throw new Error('Enter the HTTPS address printed by the QEMU companion.');}
  const site=new URL(origin);
  const localPreview=site.protocol==='http:'&&LOCAL.test(site.hostname)&&LOCAL.test(url.hostname)&&url.protocol==='http:';
  if(url.protocol!=='https:'&&!localPreview||url.origin===site.origin||url.username||url.password||url.search||url.hash){
    throw new Error('Use a separate QEMU companion address without credentials or URL parameters.');
  }
  if(!url.pathname.endsWith('/'))url.pathname+='/';
  const address=url.href;
  url.hash=new URLSearchParams({parent:origin,bridge}).toString();
  return {address,origin:url.origin,url:url.href,bridge};
}

export function qemuWorkspaceView({win,escape,tile,signedIn,access,isolated,remembered='',embedded=false}) {
  const vm=win.data.vm;
  if(access&&vm)return `<div class="qemu-console">
    <iframe title="LiteVM QEMU console" data-vm-frame="${win.id}" src="${escape(vm.url)}" sandbox="allow-scripts allow-same-origin allow-forms" referrerpolicy="no-referrer" allow="fullscreen"></iframe>
    <footer class="browser-status"><span>QEMU · ${escape(new URL(vm.origin).hostname)}</span><div class="browser-status-actions">
      <button class="text-button" data-action="open" data-app="files" data-path="/Home/Downloads">Downloads</button>
      <button class="text-button" data-action="vm-close-viewer">Close viewer</button>
    </div></footer>
  </div>`;

  return `<div class="qemu-setup">
    <div class="launcher-heading"><span><h2>LiteVM</h2><p>Open a QEMU virtual machine from your desktop.</p></span>${tile('litevm')}</div>
    <div class="qemu-capabilities" aria-label="Virtual machine features">
      <div><strong>Browser &amp; Steam</strong><small>Open Chrome and Steam in your guest operating system.</small></div>
      <div><strong>BIOS &amp; boot</strong><small>Boot an installer ISO or your saved virtual disk.</small></div>
      <div><strong>File transfer</strong><small>Send a selected guest download to your signed-in profile.</small></div>
    </div>
    <section class="launcher-run-card">
      <h3>Connect a host</h3>
      <p>On your PC, extract the companion and start it with QEMU and your own installer ISO. Paste the address shown in its terminal.</p>
      <a class="button secondary small" href="/downloads/LiteOS-QEMU-Companion.zip" download>Download QEMU companion</a>
      ${embedded?'<p>For ArcLink, start the companion with <code>--parent https://redmontarchives.com</code>.</p>':''}
      ${isolated?'<p>Open the regular LiteOS desktop to connect a QEMU host.</p>':access?`<form data-form="vm-connect" class="qemu-form">
        <label class="field"><span>QEMU companion address</span><input class="input" type="url" name="address" value="${escape(remembered)}" placeholder="https://your-vm.trycloudflare.com" required autocomplete="off" spellcheck="false"></label>
        <label class="checkbox"><input type="checkbox" name="remember" ${remembered?'checked':''}>Remember this address</label>
        <p class="form-error" role="status"></p><button class="button" type="submit">Open VM console</button>
      </form>`:signedIn?'<p>Family policies must allow external apps and game runtimes.</p>':'<p>Sign in to pair a host and save downloaded files.</p><button class="button" data-action="account" type="button">Sign in</button>'}
    </section>
  </div>`;
}
