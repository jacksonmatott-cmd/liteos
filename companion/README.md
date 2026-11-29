# LiteOS Browser Companion

The companion runs an isolated Edge or Chrome session on your Windows computer. LiteOS shows and controls that browser in its own window, so pages use normal top-level browser navigation. The companion listens on the local machine and accepts a single viewer with a fresh pairing code each time you start it.

## Connect from LiteOS

1. Extract the ZIP on your Windows PC. Install Node.js 22 or newer. The companion uses Microsoft Edge by default.
2. For a temporary HTTPS address, install Cloudflare cloudflared. Open Command Prompt in the extracted folder and run:

       Start-LiteBrowser.cmd --tunnel

   The terminal displays a **Companion address** and a **Pairing code**. Keep the terminal and the browser window open. The first launch installs the pinned Playwright dependency.
3. In LiteOS, open **Lite Browser → Full browser**. Paste the **Companion address**, choose **Connect browser**, then enter the **Pairing code** inside the browser window.

If you publish LiteOS to your own Cloudflare hostname, add the origin of that site:

    Start-LiteBrowser.cmd --tunnel --site https://your-liteos.example

For Chrome, append **--browser chrome**. For your own HTTPS tunnel, point it at **http://127.0.0.1:8791** and start the companion with **--public-url https://your-browser.example**. The origin given with **--site** must match the LiteOS site opened on the viewing device. A temporary Cloudflare tunnel URL changes when the tunnel restarts.

## Use and disconnect

Enter addresses or Google searches in the Full browser toolbar. Click or tap the live page. On a phone, tap the field on the page, then use **Type into the page** and **Send text**. Use **Enter** to submit from the remote keyboard. **Disconnect** closes the separate browser session. Press Ctrl+C on the PC to shut down the companion and its temporary tunnel.

The pairing code grants control of the companion browser and should be shared only with an intended viewer. The browser uses your PC's network. It starts with its own temporary profile. The display stream carries the page image and accepts input. Audio plays on the host PC. Downloads and device permissions are outside this viewer.
