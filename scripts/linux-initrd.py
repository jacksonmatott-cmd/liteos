"""Package the Alpine shell, search browser, and its virtio network driver."""

from gzip import GzipFile
from pathlib import Path
import shutil
import stat
import sys


def place(root, relative, body, mode):
    destination = root / relative
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_bytes(body)
    destination.chmod(mode)


def assemble(root, guest, output):
    output.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(root / "boot/vmlinuz-virt", output / "vmlinuz")
    for source, destination, mode in (
        ("init", "liteos-init", 0o755),
        ("inittab", "etc/inittab", 0o644),
        ("hosts", "etc/hosts", 0o644),
        ("shell", "usr/local/bin/liteos-shell", 0o755),
        ("duckduckgo", "usr/local/bin/liteos-duckduckgo", 0o755),
        ("xorg.conf", "etc/liteos-browser.conf", 0o644),
    ):
        place(root, destination, (guest / source).read_bytes(), mode)

    modules, = (root / "lib/modules").iterdir()
    dependency_file = (modules / "modules.dep").read_text().splitlines()
    dependencies = dict(line.split(":", 1) for line in dependency_file)
    include = ("virtio_net", "bochs", "psmouse", "evdev")
    paths = set()
    for name in include:
        path, = (path for path in dependencies if Path(path).name == f"{name}.ko.gz")
        paths.update([path, *dependencies[path].split()])

    with (output / "initramfs.gz").open("wb") as raw, GzipFile(fileobj=raw, mode="wb", mtime=0) as archive:
        def entry(index, name, mode, content):
            path = name.encode() + b"\0"
            fields = (index, mode, 0, 0, 2 if stat.S_ISDIR(mode) else 1,
                      0, len(content), 0, 0, 0, 0, len(path), 0)
            header = b"070701" + "".join(f"{field:08x}" for field in fields).encode()
            archive.write(header + path)
            archive.write(b"\0" * (-(len(header) + len(path)) % 4))
            archive.write(content)
            archive.write(b"\0" * (-len(content) % 4))

        index = 1
        for path in sorted(root.rglob("*")):
            name = path.relative_to(root).as_posix()
            # The guest uses a software framebuffer with the Xorg fbdev driver.
            if name.startswith(("usr/lib/libLLVM", "usr/lib/libgallium", "usr/lib/libSPIRV", "usr/lib/dri/")):
                continue
            if name.startswith("lib/modules/") and path.is_file():
                if path.relative_to(modules).as_posix() not in paths and not path.name.startswith("modules."):
                    continue
            if name == "boot" or name.startswith(("boot/", "var/cache/apk/")):
                continue
            mode = path.lstat().st_mode
            if stat.S_ISLNK(mode):
                content = str(path.readlink()).encode()
            elif stat.S_ISREG(mode):
                content = path.read_bytes()
            elif stat.S_ISDIR(mode):
                content = b""
            else:
                continue
            entry(index, name, mode, content)
            index += 1
        entry(index, "TRAILER!!!", 0, b"")


if __name__ == "__main__":
    assemble(*(Path(argument) for argument in sys.argv[1:]))
