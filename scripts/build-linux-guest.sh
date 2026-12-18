#!/bin/bash
set -euo pipefail

source_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
output=${1:?Supply an output directory}
work=$(mktemp -d "${RUNNER_TEMP:-/tmp}/liteos-alpine.XXXXXXXX")
trap 'rm -rf -- "$work"' EXIT
base=https://dl-cdn.alpinelinux.org/alpine/v3.25/releases
version=3.25.1

download_root() {
    local arch=$1 checksum=$2 target=$3 tarball="$work/$1.tar.gz"
    curl --fail --silent --show-error --retry 3 --proto '=https' \
        "$base/$arch/alpine-minirootfs-$version-$arch.tar.gz" -o "$tarball"
    printf '%s  %s\n' "$checksum" "$tarball" | sha256sum --check
    mkdir -p "$target"
    tar --no-same-owner -xzf "$tarball" -C "$target"
}

root="$work/root"
tool="$work/tool"
download_root x86 791a9ba30055c227a16aa05a0a21fc8c5c25c148861b0ce238c6082ca892d17e "$root"
download_root x86_64 b1382140c8e6c1b83d2aa7a1e2f1ea96d049110e9e75f79ea64af63ec0fa5a53 "$tool"
"$tool/lib/ld-musl-x86_64.so.1" --library-path "$tool/lib:$tool/usr/lib" "$tool/sbin/apk" \
    --root "$root" --arch x86 --no-interactive --no-scripts --no-cache \
    add 'linux-virt=7.3.9-r0' 'ca-certificates=20261020-r0' 'links-graphics=2.30-r1' \
        'xorg-server=21.1.26-r0' 'xf86-video-fbdev=0.5.0-r6' 'xf86-input-evdev=2.11.0-r0' \
        'font-misc-misc=1.1.3-r1'
python3 "$source_dir/scripts/linux-initrd.py" "$root" "$source_dir/linux-guest" "$output"
sha256sum "$output/vmlinuz" "$output/initramfs.gz"
