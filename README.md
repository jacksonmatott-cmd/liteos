# LiteOS 1.1 — Ultimate

**A little lighter. A lot more you.**

LiteOS is a Windows-inspired browser desktop for computers, tablets, and phones. This edition needs **no hosted database, R2 bucket, storage subscription, or billing setup for its files and accounts**. Files, profiles, passwords, settings, and family policies are saved in the browser's free IndexedDB storage. GitHub stores the source; a small Cloudflare Worker serves the application and optional AI endpoint.

## Included

- **Linux** starts Alpine in a LiteOS window using WebAssembly. Run shell commands in **Terminal**, or open **DuckDuckGo** for the graphical Links browser and DuckDuckGo Lite. Guests can use the built-in Linux app. Family controls for Terminal and external apps both apply.
- **LiteVM** opens a local or remotely hosted QEMU guest inside LiteOS. Boot an owned installer ISO or a saved virtual disk, use the guest's actual BIOS or UEFI, and use Chrome, Steam, and program downloads inside the guest OS. Signed-in profiles can copy a selected guest download to their LiteOS Downloads after confirmation. [Set up the QEMU companion](qemu-companion/README.md).
- Named virtual desktops with window moves in **Task View** (F9), a **Run** dialog for LiteOS paths and apps (Alt+Shift+R), right-click taskbar Jump Lists, half/quarter snap layouts, customizable Start pins, and notification center with Do not disturb.
- Task Manager shows actual LiteOS windows and stored file sizes. Close actions keep document save prompts. Backgrounds, light/dark themes, reduced motion, transparency, and touch layouts remain customizable.
- **Google and Lite Browser:** Search Google or enter a website address in the toolbar. To open a copied Google result, select **Paste link**, then **Go**. Enter **youtube.com** to open the video launcher, or paste a YouTube video link into the address bar to open the official player. Websites and video owners control whether they can be embedded. Google can request browser verification.
- **Full browser:** Select **Lite Browser → Full browser** for websites that need a top-level browser. The Windows companion streams Edge or Chrome into LiteOS. Sign in before pairing to save website downloads to your account. LiteOS remembers the companion address if selected and opens the full browser by default on later launches. The host PC must stay on. See [companion setup](companion/README.md).
- Lite Write, Sheets with formulas and CSV import/export, Notes, Files, Paint, Photos, Calculator, Mines, and Tic-tac-toe run inside LiteOS.
- **Run files:** Sign in, choose a file in Explorer and select **Run**. Single-file HTML apps run in a sandbox. Standalone `.js`, `.mjs`, and `.wasm` run offline in a worker with console output and a 10-second limit. WebAssembly needs an exported zero-argument `run`, `main`, or `_start`, no host imports, and explicitly bounded memory and tables if present. LiteScript asks for confirmation because it can edit your LiteOS files. Runnable files can be up to 1 MB.
- **Install in Apps** keeps supported app files and web shortcuts in your account's Apps folder. Guests can use the built-in apps. Native installers and other file types can be stored as data. Heroes III has a dedicated browser engine described below.
- **File History** keeps up to five earlier versions of a file edited in LiteOS. Open a file's menu or the Notes toolbar to restore a separate copy. History counts toward the account's storage allowance and is capped at 12 MB per account. Workspace backups contain the current files.
- LiteFS folders, import, rename, preview, downloads, Recycle Bin, restore, permanent deletion, and batch-inspired LiteScript commands.
- Password-protected local parent and child profiles with separate file spaces. Passwords use salted PBKDF2-SHA256 hashes (210,000 iterations). There are no built-in passwords. Local profiles do not authenticate to GitHub or Google.
- Parent-approved group policy changes and a local audit log for security-tool exports. Children have AI, Share, external websites, and installed game runtimes disabled by default. These are LiteOS interface controls; someone who administers the browser or device can inspect or change local storage. They do not manage Windows Group Policy, antivirus, a firewall, or the rest of the device.
- **Settings → System → Danger** contains one button, **Clear Browser Data**. A same-family parent must enter their password. A one-use approval expires after 60 seconds. This removes **all LiteOS profiles, files, game libraries, and game saves on that browser**, plus its LiteOS preferences and cookies. It cannot clear other sites or the browser's entire history.

## Linux and DuckDuckGo

Open **Linux** from the desktop, Start → All apps, or Lite Apps. Select **DuckDuckGo** while Alpine starts. The Links browser renders [DuckDuckGo Lite](https://lite.duckduckgo.com/lite/) in the Linux guest. If DuckDuckGo displays verification, complete it in that browser. On a phone, tap a field in the guest, then use **Type** and the on-screen keys. Minimize and restore to keep the same guest open. Closing Linux or shutting it down discards its temporary session files.

The CPU and memory run in the visitor's browser. The first launch loads roughly 33 MB of boot and emulator files. The Worker forwards TLS traffic to a fixed list of DuckDuckGo endpoints for search. Guest web access is limited to DuckDuckGo. The guest's filesystem is separate from LiteFS. [Linux runtime notices and source](public/open-source/linux-notice.txt).

## LiteCraft

LiteCraft is an original single-player voxel sandbox, available from the desktop, Start, and Lite Apps. It uses the default Minecraft texture files supplied by the project owner in `26.3.x-Template.zip` and the MIT-licensed Three.js renderer. Grass, leaves and water receive biome color tints; animated water uses its first frame. Texture artwork is © Mojang / Microsoft, with source paths and checksums in `public/litecraft/textures/manifest.json`. LiteCraft is not an official Minecraft product and is not approved by or associated with Mojang or Microsoft. It does not run Minecraft Java or import Minecraft worlds/mods.

Create a seeded open world in Creative or Survival. Terrain generates in 16 × 16 chunks as you travel, up to ±29,999,984 blocks horizontally, with a build range of Y −64 through 319. The cache holds at most 128 generated chunks (12 MiB of block bytes), while the renderer streams a smaller nearby region. Floating rendering coordinates preserve block precision far from the origin. Only edits and the seed are saved; previously visited unmodified terrain regenerates deterministically. Existing 96 × 96 × 48 island saves remain playable with their original boundaries; create a new world to use the streamed generator. Mine and place blocks, gather tier-gated ores, craft equipment, fly in Creative, and explore a twenty-minute day/night cycle. New worlds use a versioned generator with 13 Overworld biomes (including Dappled Forest), biome-specific logs and foliage, cactus, red sand/terracotta, mud, podzol, snow/ice, grass tints and icy movement. Older worlds retain their saved generator and terrain; create a new world for the richer landscape. The adventure update adds three dimensions, 35 tools/weapons, 24 armor pieces, 92 recipes, food/hunger, air/drowning, fire/lava damage, placed-furnace smelting, wheat farming, chest storage, mobs, charged combat, bows, shields, basic redstone, TNT and commands. These are original simplified implementations; see [mechanics coverage](docs/litecraft-mechanics.md) for exact scope. Online multiplayer/PvP, enchantments, villagers/trading, full Java redstone behavior, strongholds and complete boss phases are not implemented.

WASD moves, Space jumps, held left click mines, right click places, 1–9 select a slot, E opens inventory/crafting, F toggles Creative flight, R uses the targeted block/item, G guards with an equipped shield, T or / opens commands, and Escape pauses. Phones use a movement pad, drag-to-look, and action buttons. Fullscreen depends on browser support. WebGL2 provides accelerated graphics. A lower-detail Canvas software renderer is used when WebGL2 is unavailable.

Worlds autosave in IndexedDB per LiteOS profile. Open-world backups use version 2 and store sparse block edits, with a 32 MB import limit; classic island version 1 backups are still accepted. Six worlds per profile are supported. Dimension terrain edits and locations, equipment durability, mobs, circuits, chests, furnace jobs and recoverable death inventories are included in saves. Older island/open-world saves migrate their inventory and optional stone pickaxe without losing terrain. Download a `.liteworld` backup from the pause menu and import it from the world menu; imports create a new copy. Guest storage stays local. The family game-runtime policy gates play; import and share policies gate restore/download. Parent-approved Clear Browser Data also clears LiteCraft worlds. Saves are separate from workspace `.litebackup` files.

## Desktop controls

The Start and Run controls draw on Windows 95, taskbar shortcuts on Windows 7, and workspace switching and snapping on Windows 10 and 11. File History adapts Windows' previous-version workflow to LiteOS files. [Windows 95 history](https://news.microsoft.com/announcement/launch-of-windows-95/) · [Windows 7 Jump Lists](https://blogs.windows.com/windowsexperience/2008/10/28/notes-on-the-windows-7-demo-from-todays-pdc-keynote/) · [Windows multitasking](https://support.microsoft.com/en-us/windows/experience/how-to-multitask-in-windows) · [File History](https://support.microsoft.com/en-us/windows/experience/backup-recovery/backup-and-restore-with-file-history).

Use **Ctrl+Space** for Start, **Ctrl+K** for search, and **F9** for Task View. In Start, choose **All apps** to pin or unpin apps, or **Edit pins** to remove favorites. Right-click an empty desktop area for Personalize, Display settings, and Task Manager. On desktop, the title-bar Snap layouts button offers halves and quarters; dragging to the top or side edge also snaps. Restore returns to the earlier window size. On phones, app windows fill the workspace and Task View switches between them.

Click the taskbar clock to browse months or open a dated draft in Notes. Do not disturb keeps notifications in the notification center while suppressing ordinary pop-ups. Preferences and Start pins are saved per local profile and included in encrypted workspace backups.

## Heroes III inside LiteOS

Open **Heroes III** from the desktop or Lite Apps. Choose your installed **Heroes III Complete / Shadow of Death** folder, or a standard ZIP of it. The engine needs `Data/H3bitmap.lod`, `Data/H3sprite.lod`, `Data/Heroes3.snd`, and the rest of the matching game installation. Maps and campaigns are imported; music is optional. A Windows installer, an EXE by itself, and the Steam **HD Edition** are not compatible game data.

**Play Heroes III** enters an isolated LiteOS game workspace when needed. Save open documents first. The real VCMI 1.7.5 WebAssembly engine supports local scenarios, campaigns, random maps, and hotseat. Online multiplayer is disabled. Game files use origin-private browser storage (OPFS), separated by LiteOS profile; they never upload to a server. Reimporting an installation stages and verifies the new files before switching, and keeps existing saves. Only one window can use a profile's installation at a time. Imports support 10,000 compatible files / 4 GB total / 2 GB per file, subject to available device quota. ZIP imports reject traversal, encryption, unsupported compression, and checksum failures.

On a phone, export **game ZIP** from your computer, transfer it to the phone's Files app, and choose that ZIP in LiteOS. The game toolbar offers Right click, Esc, and Fullscreen. The layout adapts to phones, but actual game performance and browser memory limits depend on the device. Use a current browser with OPFS, Web Locks, OffscreenCanvas, WebAssembly threads, and cross-origin isolation. iOS browser features and available memory can differ from desktop browsers. Google browsing remains available in normal desktop mode; save and close games before leaving the isolated workspace.

Save normally inside the game. **Download save backup** creates a `.h3save` file (up to 2,000 files / 64 MB); **Restore saves** merges it and renames collisions. Game saves and installations are separate from `.litebackup` workspace backups. Clearing LiteOS data or browser site storage removes them. Download backups before clearing.

Validation for this release: folder/ZIP planning, malformed archives, export round trips, memory/path limits, profile permissions, and the real WASM binaries are tested. A real browser imported/exported synthetic test files and reached VCMI's native initialization; those synthetic files cannot establish successful gameplay. A full playthrough, graphics/audio, in-game saving, and performance with commercial game data are not verified in this environment.

## Sharing and moving between devices

Lite Files → Share sends a copy through the device's file share sheet when supported, with Download as a fallback. LiteOS does not upload the file or create a public share link. Copies sent to other people cannot be revoked. Local policies govern the Share action, not the device's Downloads folder or other apps.

**Settings → Privacy → Your data** exports and restores `.litebackup` workspace files. Backups contain files and appearance settings encrypted with AES-256-GCM and a separate password you choose. They exclude account credentials and family permissions. Keep that password: there is no recovery service. Restore merges into the current workspace and renames conflicting files instead of overwriting them. Backups support 2,000 entries / 50 MB; download larger files separately. Per-file imports are limited to 20 MB (or the family's smaller limit); each profile has a 250 MB application allowance, also subject to the browser's own quota.

Local profiles and passwords exist only on their current browser and website origin. They **do not automatically sync to other devices**. Private-browsing modes, storage eviction, clearing site data, or changing the website's domain can make local data unavailable. Export backups of important work. Existing guest files in `liteos-local` remain compatible. Earlier D1/R2 accounts do not automatically become local profiles: export their files from the earlier version before switching if needed. Deployment does not delete the old cloud database or bucket.

## Import the repository into Cloudflare

Choose **Workers & Pages → Create application → Import a repository**, select this repository as a Worker, and use:

| Setting | Value |
| --- | --- |
| Branch | `main` |
| Root | Leave blank |
| Build command | `npm run build` |
| Deploy command | `npm run deploy` |
| Node.js | 22 or newer |

The build verifies the pinned sizes and SHA-256 hashes of the open-source Heroes III engine and Linux boot files. The runtime binaries and Heroes III source archives are deployed as Cloudflare static assets (each file below 25 MB). No commercial game files are part of the repository or build. Keep the build command configured so these assets exist before deployment. The deploy command publishes the Worker directly. It does not provision storage, apply database migrations, or access R2. No database IDs or bucket names are required. This removes the prior `liteos-files` missing-bucket (10085) dependency. If you manually added DB/BUCKET bindings in the Cloudflare dashboard, remove those bindings from this Worker; you can retain the underlying resources. Worker hosting quotas still belong to your Cloudflare account. See [Workers Free limits](https://developers.cloudflare.com/workers/platform/limits/).

## Optional connected AI

Built-in LiteOS help works locally without an API or payment. Connected AI is optional and subject to the provider's own quota or charges. The previously supplied Ollama key remains a server secret in the hosted review copy; its last live response was HTTP 402 because the provider account has no inference credits. No key is included in this public repository.

On a separate Cloudflare deployment, reuse an existing `OLLAMA_API_KEY` (or `GROQ_API_KEY` / `GEMINI_API_KEY`) secret. Set a private `AI_ACCESS_CODE` secret as well: local profiles are not trusted server identities, so the shared provider key stays disabled until that code exists. Sign into a local profile and choose **Connect optional AI** in Lite Assistant to enter the code for the current session. The access code stays in memory and is cleared on sign-out. `AI_MODEL` defaults to `gemma4:31b`; change it for other providers.

Install secrets through hidden Wrangler prompts, never in source or command-line values:

```sh
npx wrangler secret put OLLAMA_API_KEY
npx wrangler secret put AI_ACCESS_CODE
```

The Worker accepts same-origin AI requests with the access code, fixes provider destinations, bounds request size, and applies best-effort throttling of 20 requests per IP/hour per Worker instance. This throttle is not a durable spending cap; configure spending limits with the AI provider if you enable it. Accounts and files never go to the AI server automatically.

## Development

```sh
npm ci
npm run dev
```

Open `http://localhost:3000`. There are no migrations or local cloud database dependencies. Optional development secrets belong in ignored `.dev.vars` files.

```sh
npm test
npm run build
npm run validate
```

GitHub Actions runs these checks on pushes. `linux-runtime.json`, `runtime-manifest.json`, and `source-archives.json` pin the runtime downloads. `.runtime-cache` and generated `dist` assets are ignored by Git. Engine credits, licenses, and corresponding-source links are available under `public/open-source` and on each game launcher.

The build packages the frontend and server together; the frontend itself can also run from static hosting with local profiles and built-in help. The optional AI route requires the Worker. The app is a browser desktop prototype, not a bootable kernel or a native Windows virtual machine.

## Visual update

Mobs now use animated, volumetric cuboid geometry adapted from Mojang’s published Bedrock samples, with the owner-supplied default Minecraft skins. Both WebGL and the software fallback draw the same UV-mapped 3D models, including the dragon. Movement poses are LiteCraft approximations. See `public/litecraft/textures/LICENSE.txt` for provenance. New generator-3 worlds retain the 13 biomes and add connected ore lenses, deepslate variants, dimension-correct Nether gold/quartz, blackstone/basalt and contrasting stone/gravel patches. Previous generator-1/2 terrain remains intact; renderers also display old Nether gold with its dimension-correct texture. Furnace, crafting-table and chest faces now use their correct textures, and grass sides have the vanilla tinted overlay.

## System optimization update (0.9.0)

Settings → System → Performance offers Balanced, Efficiency and Quality modes. Efficiency caps LiteCraft rendering at 30 FPS, lowers pixel density and disables desktop transparency; the simulation remains paused while minimized or in a hidden tab. Visible paused worlds draw at 5 FPS and the title preview at 15 FPS. This is a rendering cap, not a guaranteed frame rate. WebGL resources are released when leaving the game.

Static assets receive build-time SHA-256 validators and private conditional caching. Unchanged GETs return 304 without decoding/transferring asset bytes; HEAD requests skip binary decoding entirely. Missing routes retain security headers. The desktop opens without waiting for the optional status service, with bounded network timeouts and parallel initial storage reads.

Lite Files displays at most 100 entries per page and filters across the whole folder. Window movement coalesces pointer updates into animation frames; double-clicking a desktop shortcut opens one window. Paint canvases survive unrelated desktop renders. OS reduced-motion changes are respected, and clocks avoid redundant text writes.

Storage diagnostics show the browser's estimated origin usage/quota and persistent-storage grant, with a user-triggered request button. Transaction aborts, failed/blocked database opens and quota failures report actionable errors. World-save revision tracking keeps edits made during a save marked as pending. Existing local databases and worlds need no migration. Workspace backup preferences include the selected performance mode.

LiteCraft caches mob poses between animation ticks, skips unchanged mesh uploads and coalesces block-edit rebuilds into a bounded chunk queue. Twenty repeated edits to one block queue five affected chunks instead of immediately rebuilding 100 meshes. A frame budget limits starting additional chunk work; a single heavy chunk can still exceed the budget.

AI requests retain bounded recent context, counting UTF-8 and JSON-escape bytes. Account feature/policy checks reject inherited object keys. Guest and profile text writes share path and size validation. These changes preserve existing app sandboxes and family controls. No paid database, public access change or new external runtime dependency is introduced.
