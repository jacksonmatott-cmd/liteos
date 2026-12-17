#!/bin/bash
set -Eeuo pipefail

here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
work=$(mktemp -d "${RUNNER_TEMP:-/tmp}/liteos-desktop.XXXXXXXX")
root="$work/root"
loop=
cleanup() {
    if mountpoint -q "$root"; then sudo umount -R "$root"; fi
    if [[ -n "$loop" ]]; then sudo losetup --detach "$loop"; fi
    sudo rm -rf -- "$work"
}
trap cleanup EXIT

sudo apt-get update
sudo apt-get install -y --no-install-recommends debootstrap ca-certificates gnupg parted \
    e2fsprogs dosfstools qemu-utils qemu-system-x86 seabios ovmf zip unzip

archive="$work/LiteOS-Desktop-2.0-Source.zip"
base64 --decode "$here/LiteOS-Desktop-2.0-Source.zip.base64" > "$archive"
printf '858991177a2aa635084348d8947ac36a54cfb544dd398b736466bc766768763e  %s\n' "$archive" | sha256sum --check
unzip -q "$archive" -d "$work"
project="$work/LiteOS-Desktop-2.0-Source"
mkdir -p "$project/build/export" "$root" "$work/bin"

deb_key() {
    local name=$1 expected=$2 actual
    curl --fail --silent --show-error --location --retry 3 --proto '=https' \
        "https://ftp-master.debian.org/keys/$name.asc" -o "$work/$name.asc"
    actual=$(gpg --batch --show-keys --with-colons "$work/$name.asc" | awk -F: '$1 == "fpr" && !found {print $10; found=1}')
    [[ "$actual" == "$expected" ]]
    gpg --batch --dearmor < "$work/$name.asc" >> "$work/archive-keys.gpg"
}
deb_key archive-key-13 04B54C3CDCA79751B16BC6B5225629DF75B188BD
deb_key release-13 41587F7DB8C774BCCF131416762F67A0B2C39DE4
cp -a /usr/share/debootstrap "$work/debootstrap"
if [[ ! -f "$work/debootstrap/scripts/trixie" ]]; then
    ln -s sid "$work/debootstrap/scripts/trixie"
fi
cat > "$work/bin/debootstrap" <<'BOOTSTRAP'
#!/bin/sh
exec /usr/sbin/debootstrap --force-check-gpg --keyring="$LITEOS_RELEASE_KEYRING" "$@"
BOOTSTRAP
chmod 0755 "$work/bin/debootstrap"

raw="$work/system.raw"
truncate -s 32G "$raw"
parted --script "$raw" mklabel gpt mkpart BIOS 1MiB 3MiB set 1 bios_grub on \
    mkpart EFI fat32 3MiB 259MiB set 2 esp on mkpart LiteOS ext4 259MiB 100%
loop=$(sudo losetup --find --show --partscan "$raw")
[[ "$loop" =~ ^/dev/loop[0-9]+$ ]]
sudo udevadm settle --timeout=30
sudo mkfs.vfat -F32 -n LITEOS_EFI "${loop}p2"
sudo mkfs.ext4 -q -F -L LITEOS "${loop}p3"
sudo mount "${loop}p3" "$root"
sudo env PATH="$work/bin:/usr/sbin:/usr/bin:/sbin:/bin" \
    DEBOOTSTRAP_DIR="$work/debootstrap" LITEOS_RELEASE_KEYRING="$work/archive-keys.gpg" \
    bash "$project/source/build/assemble-root.sh" "$project" "$root"
sudo bash "$project/source/build/configure-root.sh" "$project" "$root"
rm -f "$project/build/export/rootfs.tar"

# Install GRUB on the exclusively allocated image while the root is mounted.
sudo sync
sudo bash "$here/finalize-guest.sh" "$project/source/build/finish-disk.sh" "$root" "$loop" "$work"
firmware=$(sudo cat "$root/boot/liteos-release-firmware")
sudo rm -f "$root/boot/liteos-release-firmware" "$root/boot/grub/device.map"
sudo sync
sudo umount "$root"
sudo losetup --detach "$loop"
loop=

python3 "$project/source/tools/compact-disk.py" "$raw" "$work/compact.raw" /usr/sbin/e2image
bundle="$work/package/LiteOS-Desktop-2"
mkdir -p "$bundle/Source" "$here/output"
qemu-img convert -f raw -O vdi "$work/compact.raw" "$bundle/LiteOS-Desktop-2.vdi"
qemu-img check -f vdi "$bundle/LiteOS-Desktop-2.vdi"
python3 "$here/check-vm.py" "$bundle/LiteOS-Desktop-2.vdi" "$firmware" "$work/tested-firmware"
firmware=$(cat "$work/tested-firmware")
python3 - "$here/LiteOS-Desktop-2.vbox" "$bundle" "$firmware" <<'PYTHON'
from pathlib import Path
from struct import unpack_from
import sys
from uuid import UUID
from xml.etree import ElementTree

template, bundle = (Path(value) for value in sys.argv[1:3])
template_text = template.read_text()
disk = ElementTree.fromstring(template_text).find(".//{*}HardDisk")
assert disk is not None and disk.get("location") == "LiteOS-Desktop-2.vdi"
with (bundle / disk.get("location")).open("rb") as file:
    header = file.read(408)
assert unpack_from("<I", header, 64)[0] == 0xBEDA107F
identifier = str(UUID(bytes_le=header[392:408]))
vm = template_text.replace(disk.get("uuid"), "{" + identifier + "}")
if sys.argv[3] == "efi":
    vm = vm.replace("<Firmware/>", '<Firmware type="EFI"/>')
(bundle / "LiteOS-Desktop-2.vbox").write_text(vm)
PYTHON
cp "$archive" "$bundle/Source/"
cat > "$bundle/README.txt" <<'README'
LiteOS Desktop 2.0 for VirtualBox

Extract the ZIP. In VirtualBox Manager, click Add and choose
LiteOS-Desktop-2.vbox. Keep the VDI in the same folder. Start the VM
and choose your LiteOS password on the first desktop screen.
README
(
    cd "$work/package"
    zip -6 -r "$here/output/LiteOS-Desktop-2.0-VirtualBox.zip" LiteOS-Desktop-2
)
unzip -t "$here/output/LiteOS-Desktop-2.0-VirtualBox.zip"
