#!/usr/bin/env bash
#
# QEMU Wrapper Script for NVIDIA GPU P2P (GPUDirect) Support
#
# How it works:
# 1. Intercepts all QEMU calls from libvirt/Nova (via a symlink or config)
# 2. Scans for GPU passthrough devices (-device { ... "driver":"vfio-pci" ... })
# 3. Injects x-nv-gpudirect-clique parameter based on PCIe topology
# 4. Executes the real QEMU with modified arguments
#
# Notes:
# - This wrapper only modifies JSON-style `-device` specs (common with libvirt).
# - Non-JSON `-device driver=vfio-pci,host=...` specs are passed through.
#

set -euo pipefail

REAL_QEMU="${QEMU_P2P_WRAPPER_REAL_QEMU:-/usr/bin/qemu-system-x86_64.real}"
LOG_FILE="${QEMU_P2P_WRAPPER_LOG_FILE:-/var/log/qemu-p2p-wrapper.log}"
ENABLE_LOGGING="${QEMU_P2P_WRAPPER_LOG:-0}"

# ============================================================
# GPU CLIQUE MAPPING - CUSTOMIZE THIS FOR YOUR HARDWARE
# ============================================================
# Run `nvidia-smi topo -p2p r` to find your GPU PCIe addresses.
# GPUs that show "OK" for P2P should share the same clique ID.
declare -A GPU_CLIQUE_MAP=(
  ["0000:05:00.0"]="0"
  ["0000:06:00.0"]="0"
  ["0000:76:00.0"]="0"
  ["0000:77:00.0"]="0"
  ["0000:85:00.0"]="0"
  ["0000:86:00.0"]="0"
  ["0000:f4:00.0"]="0"
  ["0000:f5:00.0"]="0"
)

# ============================================================
# HELPER FUNCTIONS
# ============================================================
log_message() {
  if [[ "${ENABLE_LOGGING}" == "1" ]]; then
    # Logging must never break QEMU startup; ignore append errors.
    {
      printf '[%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$1" >> "${LOG_FILE}"
    } || true
  fi
}

get_clique_id() {
  local pcie_addr="$1"

  # Normalize address format
  if [[ ! "${pcie_addr}" =~ ^0000: ]]; then
    pcie_addr="0000:${pcie_addr}"
  fi

  if [[ -v GPU_CLIQUE_MAP["${pcie_addr}"] ]]; then
    echo "${GPU_CLIQUE_MAP[${pcie_addr}]}"
  else
    echo ""
  fi
}

modify_vfio_device() {
  local device_json="$1"

  # Only process vfio-pci devices (GPU passthrough)
  if [[ "${device_json}" =~ \"driver\":\"vfio-pci\" ]]; then
    if [[ "${device_json}" =~ \"host\":\"([0-9a-fA-F:\.]+)\" ]]; then
      local pcie_addr="${BASH_REMATCH[1]}"
      local clique_id
      clique_id="$(get_clique_id "${pcie_addr}")"

      if [[ -n "${clique_id}" ]]; then
        log_message "Found GPU at ${pcie_addr} -> clique ${clique_id}"

        # Inject clique parameter if not already present.
        if [[ ! "${device_json}" =~ x-nv-gpudirect-clique ]]; then
          if [[ "${device_json}" == *"}" ]]; then
            device_json="${device_json%?},\"x-nv-gpudirect-clique\":${clique_id}}"
            log_message "Modified device JSON: ${device_json}"
          else
            log_message "Device JSON did not end with '}', skipping injection: ${device_json}"
          fi
        fi
      else
        log_message "GPU at ${pcie_addr} not in clique map, skipping"
      fi
    fi
  fi

  echo "${device_json}"
}

# ============================================================
# MAIN: Parse arguments and inject clique parameters
# ============================================================
log_message "=== QEMU P2P Wrapper started ==="
log_message "Original args: $*"

if [[ ! -x "${REAL_QEMU}" ]]; then
  log_message "ERROR: REAL_QEMU is not executable: ${REAL_QEMU}"
  echo "qemu-p2p-wrapper: REAL_QEMU is not executable: ${REAL_QEMU}" >&2
  exit 127
fi

new_args=()

while [[ $# -gt 0 ]]; do
  arg="$1"

  case "${arg}" in
    -device)
      shift
      if [[ $# -gt 0 ]]; then
        device_spec="$1"

        # QEMU device specs come as JSON objects
        if [[ "${device_spec}" =~ ^\{.*\}$ ]]; then
          modified_spec="$(modify_vfio_device "${device_spec}")"
          new_args+=("-device" "${modified_spec}")
        else
          new_args+=("-device" "${device_spec}")
        fi
      else
        new_args+=("-device")
      fi
      ;;
    *)
      new_args+=("${arg}")
      ;;
  esac
  shift
done

log_message "Modified args: ${new_args[*]}"
log_message "Executing: ${REAL_QEMU} ${new_args[*]}"

# Hand off to real QEMU
exec "${REAL_QEMU}" "${new_args[@]}"

