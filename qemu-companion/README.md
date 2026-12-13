# LiteVM QEMU Companion

LiteVM displays a real QEMU guest inside LiteOS. Its firmware, browser, installers, and Steam client run on the computer hosting the VM. The guest disk, UEFI variables, and optional TPM state stay in the host's VM workspace.

## Start on a Windows PC

1. Install [QEMU for Windows](https://www.qemu.org/download/#windows), [Node.js 22 or newer](https://nodejs.org/en/download), and [cloudflared](https://developers.cloudflare.com/cloudflare-one/downloads/). QEMU can be on `PATH` or in `C:\Program Files\qemu`. Enable Windows Hypervisor Platform for [hardware acceleration](https://www.qemu.org/docs/master/system/whpx.html) if supported. Software emulation is the fallback and starts modern guests more slowly.
2. Extract the companion ZIP. Drag a BIOS-compatible installer ISO onto **Start-LiteVM.cmd** to attach it, or double-click the launcher to start from an existing virtual disk. The first run installs the pinned noVNC and WebSocket packages. The launcher prints a temporary **Companion address** and a **Pairing code**.
3. Sign in to LiteOS. Open **LiteVM**, paste the address, and pair. Choose **Installer ISO** for setup or **Virtual disk** to boot a saved OS. For browsing and Steam, select **Internet (NAT)**. Choose **Prepare VM**, then **Power on** when the display connects.

The default disk is a dynamically allocated 96 GB QCOW2 image. Keep the `litevm-data` directory between launches. Power down the guest before moving or backing up that directory. For a separate disk, choose a different `--workspace` on the host. The companion runs one VM and one paired viewer at a time.

## UEFI and Windows 11

Plain launch uses QEMU's SeaBIOS firmware. Windows 11 requires a compatible CPU and configuration, Secure Boot-capable UEFI, and TPM 2.0. A Linux host, or a WSL 2 distribution that supports running QEMU, can use the companion's EDK II and swtpm path. Install `qemu-system-x86`, `qemu-utils`, `ovmf`, and `swtpm` with the distribution's package manager. Install Node.js and cloudflared in that environment as well.

Run these commands from the extracted companion folder. Use your own [Windows ISO](https://www.microsoft.com/software-download/windows11) and a matching firmware pair. The firmware paths shown are the Debian/Ubuntu OVMF package layout.

```sh
npm ci --omit=dev --ignore-scripts
node cli.mjs --tunnel --internet --iso /path/to/Windows.iso \
  --uefi-code /usr/share/OVMF/OVMF_CODE_4M.secboot.fd \
  --uefi-vars /usr/share/OVMF/OVMF_VARS_4M.ms.fd \
  --secure-boot --swtpm swtpm --workspace ~/litevm-windows
```

After installation, reuse the workspace and firmware arguments. Boot the virtual disk. `--swtpm` starts a managed TPM 2.0 emulator on Linux. The guest needs its own Windows license where applicable. The companion package contains the launcher and viewer.

In the **BIOS & boot** panel, use **Esc**, **F2**, or **F12** during startup as prompted by the guest firmware. The key depends on the installed firmware. The panel also has arrow keys, Enter, reset, and ACPI shutdown. The live display shows the firmware menu itself. On a phone, choose **Zoom** to show the guest at native size and drag to pan. Use **Type into the guest** for text entry.

## Google, Steam, and program downloads

In the guest OS, open Edge or [install Chrome](https://www.google.com/chrome/) and visit `google.com`. Websites and downloads use the guest's real browser. Install [Steam](https://store.steampowered.com/about/) on that guest, sign in there, and install games from its Library. Steam manages game data on the virtual disk. Ordinary installers download to the guest's Downloads folder and run in the guest OS when you open them there. Windows user accounts, defender settings, game requirements, and licensing are managed inside the guest.

The VNC viewer carries the guest display and controls. This configuration provides a standard virtual display for browsing, installers, and firmware. Games that depend on fast 3D graphics, audio streaming, or specific anti-cheat support require a compatible workload and display setup.

### Save an individual guest download to LiteOS

1. In the connected LiteVM console, open **File transfer → Create one-time code**.
2. Enter the displayed transfer address in the guest's browser, enter the code, and choose the downloaded file. The transfer code works once and expires after five minutes.
3. Check the filename, size, and SHA-256 in the LiteVM viewer. Choose **Save to LiteOS**, then confirm **Save file** in the desktop. The file goes into your account's `L:/Home/Downloads`.

The transfer is a copy and supports the family's file-size limit up to 20 MB. A transferred executable is stored as a file in LiteOS. Open the original inside the VM to install it in the guest. The host holds a single staged file in memory until it is saved, discarded, or the viewer disconnects. SHA-256 verifies transfer integrity and can be compared to a publisher's checksum.

## Host access and networking

- The browser console uses a short-lived display ticket, a single bearer-authenticated viewer, and a pairing code entered separately from the HTTPS address. The pairing code rotates after pairing. The raw VNC socket binds to loopback and uses its own random password. The QEMU monitor uses a private process pipe.
- The VM has a dedicated disk, read-only install media, and no shared host folders or USB passthrough. **Offline** boots with no guest network interface. **Internet (NAT)** uses QEMU user networking and the host's outbound access, which can include LAN destinations. Use Offline when you want to cut network access before opening an unfamiliar installer. Keep the guest OS and its security software updated.
- For private testing, the launcher can create a temporary Cloudflare Quick Tunnel. Treat its address and pairing code as private. For regular access use your own HTTPS tunnel to `http://127.0.0.1:8793` and start with `--public-url https://vm.example.com` instead of `--tunnel`. Set `--site https://your-liteos.example` if you host LiteOS on a different origin. For ArcLink embedding, also pass `--parent https://redmontarchives.com`.
- LiteOS checks sign-in and family permissions before connecting and again before saving a file. It keeps the host pairing independent of its local-only account system. A forgotten bearer or display ticket expires. Disconnecting the viewer leaves the guest available for the next pair. The host terminal prints a fresh pairing code for each new connection.

### Host options

| Option | Purpose |
| --- | --- |
| `--iso <path>` | Attach an installer ISO as a read-only CD-ROM. |
| `--workspace <path>` | Choose a directory for one VM's disk, firmware state, and optional TPM state. |
| `--internet` | Allow the viewer to select Internet (NAT) at boot. |
| `--network-card e1000e\|virtio-net-pci` | Choose the guest network adapter. Intel e1000e is the default. Use VirtIO for guests that include a VirtIO network driver, such as Alpine's standard virtual-machine image. |
| `--accelerator auto\|kvm\|whpx\|tcg` | Select the host acceleration mode. |
| `--bios <path>` | Use a trusted custom legacy BIOS image. |
| `--uefi-code <path> --uefi-vars <path>` | Choose matching OVMF code and a variables template. |
| `--secure-boot --swtpm swtpm` | Configure Secure Boot-capable firmware and software TPM, using a Linux host for swtpm. |
| `--memory <MB> --cpus <n> --disk <GB>` | Configure guest memory, CPU count, and initial virtual disk capacity. |
| `--qemu <path> --qemu-img <path>` | Select binaries from a host QEMU installation. |
| `--port <number> --display <number>` | Select the local web service port and QEMU VNC display number. |

Host prerequisites and additional technical references are available in the [QEMU system manual](https://www.qemu.org/docs/master/system/invocation.html), [QEMU TPM documentation](https://www.qemu.org/docs/master/specs/tpm.html), and [Windows 11 requirements](https://www.microsoft.com/windows/windows-11-specifications).
