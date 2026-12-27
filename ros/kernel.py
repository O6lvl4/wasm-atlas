"""An Almide module in wasmtime. Python here because the ROS 2 client libraries are C++,
C and Python only: Almide 0.71.3 has no rcl or DDS binding, and a module has no sockets
to speak DDS over. These files move messages; every number comes from the module."""
import struct
from wasmtime import Engine, Linker, Module, Store, WasiConfig


class Kernel:
    def __init__(self, path):
        self.store = Store(Engine())
        wasi = WasiConfig()
        wasi.inherit_stderr()
        self.store.set_wasi(wasi)
        linker = Linker(self.store.engine)
        linker.define_wasi()
        self.exports = linker.instantiate(self.store, Module.from_file(self.store.engine, path)).exports(self.store)
        if "__almide_init" in self.exports:
            self("__almide_init")

    def __call__(self, name, *args):
        return self.exports[name](self.store, *args)

    def nearest(self, scan):
        data = struct.pack(f"<{len(scan.ranges)}f", *scan.ranges)
        self.exports["memory"].write(self.store, data, self("scan_buf", len(data)))
        return self("nearest", scan.angle_min, scan.angle_increment, scan.range_min, scan.range_max)
