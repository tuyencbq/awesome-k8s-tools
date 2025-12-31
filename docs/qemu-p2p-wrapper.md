# QEMU P2P Wrapper (NVIDIA GPUDirect clique injection)

This repository includes a QEMU wrapper script at `scripts/qemu-p2p-wrapper.sh` that can **inject** the QEMU device property `x-nv-gpudirect-clique` for **VFIO-passthrough NVIDIA GPUs**, based on a static PCI address → clique map.

## What it modifies

- It only modifies `-device` arguments that are **JSON objects** and contain:
  - `"driver":"vfio-pci"`
  - `"host":"<PCI BDF>"`
- Non-JSON `-device` specs (example: `-device vfio-pci,host=0000:05:00.0`) are passed through unchanged.

## Configure the clique map

Edit the `GPU_CLIQUE_MAP` associative array in `scripts/qemu-p2p-wrapper.sh`.

To inspect P2P support and topology, NVIDIA commonly recommends:

```bash
nvidia-smi topo -p2p r
```

GPUs that report `"OK"` for P2P with each other should typically share the same clique id.

## Install / use with libvirt

One common pattern is to rename the real QEMU binary and replace it with the wrapper:

```bash
sudo mv /usr/bin/qemu-system-x86_64 /usr/bin/qemu-system-x86_64.real
sudo install -m 0755 scripts/qemu-p2p-wrapper.sh /usr/bin/qemu-system-x86_64
```

If you do this, ensure your distro/libvirt packages won’t overwrite the wrapper on upgrade.

## Logging

Logging is **disabled by default**.

- Enable logging:

```bash
export QEMU_P2P_WRAPPER_LOG=1
```

- Override log file path (useful if QEMU runs unprivileged and can’t write `/var/log`):

```bash
export QEMU_P2P_WRAPPER_LOG_FILE=/tmp/qemu-p2p-wrapper.log
```

## Overrides

- **Real QEMU path**:

```bash
export QEMU_P2P_WRAPPER_REAL_QEMU=/usr/bin/qemu-system-x86_64.real
```

