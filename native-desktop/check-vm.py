"""Install the bootloader in a guest and smoke-test the resulting VDI."""

import json
import os
from pathlib import Path
import re
import selectors
import subprocess
import sys
import tempfile
import time


QEMU = [
    "qemu-system-x86_64", "-machine", "pc,i8042=off", "-accel", "tcg,thread=multi",
    "-cpu", "max", "-smp", "2", "-m", "4096", "-display", "none",
    "-monitor", "none", "-nic", "user,model=e1000,ipv6=off",
    "-no-reboot", "-vga", "std",
]
TERMINAL_CONTROL = re.compile(rb"\x1b\[[0-?]*[ -/]*[@-~]")
ROOT_PROMPT = re.compile(rb"(?:^|[\r\n])(?:root@[^\r\n#]+|bash-[0-9.]+)# $")


def finalize(disk, export):
    args = QEMU + [
        "-serial", "stdio", "-drive", f"if=virtio,format=raw,file={disk}",
        "-kernel", str(export / "vmlinuz"), "-initrd", str(export / "initrd.img"),
        "-append", "root=/dev/vda3 rw init=/bin/bash console=ttyS0,115200 TERM=dumb",
    ]
    with subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT) as guest:
        try:
            with selectors.DefaultSelector() as reader:
                reader.register(guest.stdout, selectors.EVENT_READ)
                seen = b""
                launched = False
                deadline = time.monotonic() + 240
                while time.monotonic() < deadline:
                    if not reader.select(min(5, max(0, deadline - time.monotonic()))):
                        continue
                    block = os.read(guest.stdout.fileno(), 65536)
                    if not block:
                        break
                    sys.stdout.buffer.write(block)
                    sys.stdout.buffer.flush()
                    seen = (seen + block)[-8192:]
                    if not launched and ROOT_PROMPT.search(TERMINAL_CONTROL.sub(b"", seen)):
                        guest.stdin.write(b"exec /bin/bash /.liteos-release-finalize\n")
                        guest.stdin.flush()
                        launched = True
                    if b"Kernel panic - not syncing" in seen or b"LITEOS_RELEASE_FINALIZE_FAILED" in seen:
                        raise RuntimeError("The builder guest failed before installing the bootloader.")
                    if b"\nLITEOS_RELEASE_DISK_READY" in seen:
                        return
            raise RuntimeError("Guest bootloader installation did not finish.")
        finally:
            if guest.poll() is None:
                guest.terminate()


def qmp(guest, execute, **arguments):
    guest.stdin.write((json.dumps({"execute": execute, "arguments": arguments}) + "\n").encode())
    guest.stdin.flush()
    for line in guest.stdout:
        message = json.loads(line)
        if "error" in message:
            raise RuntimeError(message["error"])
        if "return" in message:
            return message["return"]
    raise RuntimeError("The desktop test VM stopped unexpectedly.")


def desktop(disk):
    with tempfile.TemporaryDirectory() as directory:
        frame = Path(directory) / "desktop.ppm"
        log = Path(directory) / "serial.log"
        args = QEMU + [
            "-snapshot", "-qmp", "stdio", "-serial", f"file:{log}",
            "-device", "pci-ohci,id=usb", "-device", "usb-kbd,bus=usb.0",
            "-device", "usb-tablet,bus=usb.0", "-device", "ich9-ahci,id=sata",
            "-drive", f"if=none,id=system,format=vdi,file={disk}",
            "-device", "ide-hd,drive=system,bus=sata.0", "-boot", "order=c",
        ]
        with subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE) as guest:
            try:
                guest.stdout.readline()
                qmp(guest, "qmp_capabilities")
                for _ in range(72):
                    qmp(guest, "screendump", filename=str(frame))
                    header, dimensions, maximum, pixels = frame.read_bytes().split(b"\n", 3)
                    colors = {pixels[i:i + 3] for i in range(0, len(pixels), 303)}
                    if header == b"P6" and maximum == b"255" and len(colors) > 500:
                        print("Graphical disk boot passed", dimensions.decode(), flush=True)
                        return
                    time.sleep(5)
                print(log.read_text(errors="replace")[-5000:])
                raise RuntimeError("The disk did not reach the graphical desktop.")
            finally:
                if guest.poll() is None:
                    guest.terminate()


if __name__ == "__main__":
    mode, disk, *parameters = sys.argv[1:]
    if mode == "finalize" and len(parameters) == 1:
        finalize(Path(disk), Path(parameters[0]))
    elif mode == "desktop" and not parameters:
        desktop(Path(disk))
    else:
        raise SystemExit("Expected finalize DISK KERNEL_DIRECTORY or desktop DISK")
