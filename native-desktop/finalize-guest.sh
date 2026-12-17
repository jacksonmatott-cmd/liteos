#!/bin/bash
set -Eeuo pipefail
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

mountpoint -q /proc || mount -t proc proc /proc
mountpoint -q /sys || mount -t sysfs sysfs /sys
mountpoint -q /dev || mount -t devtmpfs devtmpfs /dev
mountpoint -q /run || mount -t tmpfs tmpfs /run
grep -Fq 'init=/.liteos-release-finalize' /proc/cmdline

LITEOS_RESUME_IN_VM=1 bash /.liteos-finish-disk / /dev/vda
rm -- /.liteos-finish-disk /.liteos-release-finalize
sync
mount -o remount,ro /
printf '\nLITEOS_RELEASE_DISK_READY\n'
exec sleep infinity
