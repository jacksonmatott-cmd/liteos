# LiteOS Browser Companion

The companion runs an isolated Edge or Chrome session on your Windows computer. LiteOS shows and controls that browser in its own window, so pages use normal top-level browser navigation. The companion listens on the local machine and accepts a single viewer with a fresh pairing code each time you start it.

## Connect from LiteOS

1. Extract the ZIP on your Windows PC. Install [Node.js 22 or newer](https://nodejs.org/en/download) and [Cloudflare cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/). The companion tries Microsoft Edge first and uses Chrome if Edge cannot start.
2. Double-click **Start-LiteBrowser.cmd** for a temporary HTTPS address. To start it from Command Prompt, run:

       Start-LiteBrowser.cmd --tunnel

   The terminal displays a **Companion address** and a **Pairing code**. Keep the terminal and the browser window open. The first launch installs the pinned Playwright dependency.
3. In LiteOS, open **Lite Browser → Full browser**. Paste the **Companion address**, choose **Connect browser**, then enter the **Pairing code** inside the browser window.

If you publish LiteOS to your own Cloudflare hostname, add the origin of that site:

    Start-LiteBrowser.cmd --tunnel --site https://your-liteos.example

For Chrome, append **--browser chrome**. For your own HTTPS tunnel, point it at **http://127.0.0.1:8791** and start the companion with **--public-url https://your-browser.example**. The origin given with **--site** must match the LiteOS site opened on the viewing device. A temporary Cloudflare tunnel URL changes when the tunnel restarts.

When LiteOS is embedded in ArcLink Developer Central, also add **--parent https://redmontarchives.com** so the companion can load in that trusted parent. Start with the matching **--site** origin when using your own LiteOS domain.

## Use and disconnect

Enter addresses or Google searches in the Full browser toolbar. Click or tap the live page. On a phone, tap the field on the page, then use **Type into the page** and **Send text**. Use **Enter** to submit from the remote keyboard. **Disconnect** closes the separate browser session. Press Ctrl+C on the PC to shut down the companion and its temporary tunnel.

Sign in to LiteOS before connecting if you want downloads. Click the site's download link, then choose **Save to LiteOS** in the companion's Downloads panel. The companion temporarily stages up to five files. They are removed from the host's temporary browser folder after saving, discarding, or closing the browser session. Files can be any type up to your profile's limit, with a maximum of 20 MB per file.

The pairing code grants control of the companion browser and should be shared only with an intended viewer. The browser uses your PC's network. It starts with its own temporary profile. The display stream carries the page image and accepts input. Audio plays on the host PC. Device permissions are managed by the host browser.
