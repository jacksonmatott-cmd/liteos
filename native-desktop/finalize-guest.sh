#!/bin/bash
set -Eeuo pipefail

recipe=${1:?Supply the desktop disk recipe}
root=${2:?Supply the mounted desktop root}
disk=${3:?Supply the release loop device}
work=${4:?Supply the release workspace}

[[ "$disk" =~ ^/dev/loop[0-9]+$ ]]
[[ "$(losetup --list --noheadings --output BACK-FILE "$disk")" == "$work/system.raw" ]]
mountpoint -q "$root"
mkdir -p "$root/boot/grub"
printf '(hd0) %s\n' "$disk" > "$root/boot/grub/device.map"

python3 - "$recipe" "$work/finish-loop.sh" <<'PYTHON'
import sys
from pathlib import Path

original, updated = map(Path, sys.argv[1:])
source = original.read_text()
guard = '[[ "$disk" =~ ^/dev/vd[a-z]$'
assert source.count(guard) == 1
source = source.replace(guard, '[[ "$disk" =~ ^/dev/loop[0-9]+$')
source = source.replace('${disk}2', '${disk}p2').replace('${disk}3', '${disk}p3')
bootloader = """chrun grub-install --target=i386-pc "$disk"
chrun grub-install --target=x86_64-efi --efi-directory=/boot/efi --no-nvram --removable
chrun update-grub"""
assert source.count(bootloader) == 1
source = source.replace(bootloader, r'''firmware=bios
if ! chrun grub-install --target=i386-pc "$disk"; then
    firmware=efi
fi
if ! chrun grub-install --target=x86_64-efi --efi-directory=/boot/efi --bootloader-id=LiteOS --no-nvram --removable; then
    mkdir -p "$target/boot/efi/EFI/BOOT"
    printf 'search --no-floppy --fs-uuid --set=root %s\nset prefix=($root)/boot/grub\nconfigfile /boot/grub/grub.cfg\n' \
        "$root_uuid" > "$target/boot/liteos-efi.cfg"
    chrun grub-mkstandalone --format=x86_64-efi \
        --output=/boot/efi/EFI/BOOT/BOOTX64.EFI \
        --modules="part_gpt ext2 fat search_fs_uuid normal linux configfile" \
        "boot/grub/grub.cfg=/boot/liteos-efi.cfg"
    rm -f "$target/boot/liteos-efi.cfg"
fi
if ! chrun update-grub; then
    kernel=$(find "$target/boot" -maxdepth 1 -name 'vmlinuz-*' -printf '%f\n' | sort -V | tail -n 1)
    initrd="initrd.img-${kernel#vmlinuz-}"
    [[ -n "$kernel" && -s "$target/boot/$initrd" ]]
    cat > "$target/boot/grub/grub.cfg" <<GRUB
set timeout=2
menuentry 'LiteOS Desktop 2.0' {
    search --no-floppy --fs-uuid --set=root $root_uuid
    linux /boot/$kernel root=UUID=$root_uuid ro quiet
    initrd /boot/$initrd
}
GRUB
fi
printf '%s\n' "$firmware" > "$target/boot/liteos-release-firmware"''')
updated.write_text(source)
PYTHON
bash "$work/finish-loop.sh" "$root" "$disk"
