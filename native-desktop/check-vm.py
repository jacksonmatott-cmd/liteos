"""Boot the packaged virtual disk and check that the graphical desktop starts."""

import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time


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


def desktop(disk, firmware):
    with tempfile.TemporaryDirectory() as directory:
        work = Path(directory)
        frame = work / "desktop.ppm"
        log = work / "serial.log"
        args = [
            "qemu-system-x86_64", "-machine", "pc,i8042=off", "-accel", "tcg,thread=multi",
            "-cpu", "max", "-smp", "2", "-m", "4096", "-display", "none",
            "-monitor", "none", "-nic", "user,model=e1000,ipv6=off",
            "-no-reboot", "-vga", "std", "-snapshot", "-qmp", "stdio", "-serial", f"file:{log}",
            "-device", "pci-ohci,id=usb", "-device", "usb-kbd,bus=usb.0",
            "-device", "usb-tablet,bus=usb.0", "-device", "ich9-ahci,id=sata",
            "-drive", f"if=none,id=system,format=vdi,file={disk}",
            "-device", "ide-hd,drive=system,bus=sata.0", "-boot", "order=c",
        ]
        if firmware == "efi":
            ovmf = Path("/usr/share/OVMF")
            variables = work / "OVMF_VARS.fd"
            shutil.copyfile(ovmf / "OVMF_VARS_4M.fd", variables)
            args += [
                "-drive", f"if=pflash,format=raw,readonly=on,file={ovmf / 'OVMF_CODE_4M.fd'}",
                "-drive", f"if=pflash,format=raw,file={variables}",
            ]
        with subprocess.Popen(args, stdin=subprocess.PIPE, stdout=subprocess.PIPE) as guest:
            try:
                guest.stdout.readline()
                qmp(guest, "qmp_capabilities")
                for _ in range(54):
                    qmp(guest, "screendump", filename=str(frame))
                    header, dimensions, maximum, pixels = frame.read_bytes().split(b"\n", 3)
                    colors = {pixels[i:i + 3] for i in range(0, len(pixels), 303)}
                    if header == b"P6" and maximum == b"255" and len(colors) > 500:
                        print("Graphical disk boot passed", firmware, dimensions.decode(), flush=True)
                        return
                    time.sleep(5)
                print(log.read_text(errors="replace")[-5000:])
                raise RuntimeError(f"The disk did not reach the graphical desktop in {firmware} mode.")
            finally:
                if guest.poll() is None:
                    guest.terminate()


if __name__ == "__main__":
    disk, firmware, result_file = sys.argv[1:]
    if firmware not in {"bios", "efi"}:
        raise SystemExit("Expected BIOS or UEFI firmware")
    try:
        desktop(Path(disk), firmware)
    except RuntimeError:
        if firmware != "bios":
            raise
        print("Trying the built-in UEFI bootloader.", flush=True)
        firmware = "efi"
        desktop(Path(disk), firmware)
    Path(result_file).write_text(firmware + "\n")
