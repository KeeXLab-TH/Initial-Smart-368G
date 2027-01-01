#!/usr/bin/env python3
"""
Extract real Zontes 368G OEM Settings UI PNGs (SET_NIGHT_B_*.png) from Qt5 RCC resource tables
inside /opt/zontes_rootfs/usr/bin/Launcher into bike-sim/oem_set/.
"""
import os
import struct
import zlib

BIN = "/opt/zontes_rootfs/usr/bin/Launcher"
OUT = "/mnt/d/Zontes368GV2/initial-zontes-smart/bike-sim/oem_set"
os.makedirs(OUT, exist_ok=True)

data = open(BIN, "rb").read()

# Parse ELF64 sections to locate .rodata and .symtab
shoff = struct.unpack_from("<Q", data, 40)[0]
shentsize = struct.unpack_from("<H", data, 58)[0]
shnum = struct.unpack_from("<H", data, 60)[0]
shstrndx = struct.unpack_from("<H", data, 62)[0]
shstr_off = struct.unpack_from("<Q", data, shoff + shstrndx * shentsize + 24)[0]

def get_cstr(base, off):
    end = data.find(b"\x00", base + off)
    return data[base + off:end].decode("utf-8", errors="ignore")

secs = []
for i in range(shnum):
    o = shoff + i * shentsize
    name = get_cstr(shstr_off, struct.unpack_from("<I", data, o)[0])
    stype = struct.unpack_from("<I", data, o + 4)[0]
    addr, off, size = struct.unpack_from("<QQQ", data, o + 16)
    link = struct.unpack_from("<I", data, o + 40)[0]
    entsize = struct.unpack_from("<Q", data, o + 56)[0]
    secs.append((name, stype, addr, off, size, link, entsize))

def va_to_off(va):
    for _, _, addr, off, size, _, _ in secs:
        if addr <= va < addr + size:
            return off + (va - addr)
    return None

# Find qt_resource_data / qt_resource_name / qt_resource_struct symbols
groups = {}
for name, stype, addr, off, size, link, entsize in secs:
    if stype in (2, 11):
        str_off = secs[link][3]
        for p in range(0, size, entsize):
            no = struct.unpack_from("<I", data, off + p)[0]
            val = struct.unpack_from("<Q", data, off + p + 8)[0]
            sz = struct.unpack_from("<Q", data, off + p + 16)[0]
            nm = get_cstr(str_off, no)
            for kind in ("qt_resource_data", "qt_resource_name", "qt_resource_struct"):
                if kind in nm:
                    # group by suffix or address proximity
                    groups.setdefault(kind, []).append((val, sz, nm))

for k, v in groups.items():
    print(k, len(v), [(hex(x[0]), x[1], x[2][:40]) for x in v[:4]])

# Match each qt_resource_name containing SET_NIGHT_B_ with its corresponding struct & data
saved = 0
for n_va, n_sz, n_nm in groups.get("qt_resource_name", []):
    n_off = va_to_off(n_va)
    if not n_off:
        continue
    chunk = data[n_off:n_off + n_sz]
    if "SET_NIGHT_B_".encode("utf-16-be") not in chunk:
        continue
    # Find matching suffix in struct & data
    suf = n_nm.split("qt_resource_name", 1)[1]
    s_match = [x for x in groups.get("qt_resource_struct", []) if x[2].endswith(suf)]
    d_match = [x for x in groups.get("qt_resource_data", []) if x[2].endswith(suf)]
    if not s_match or not d_match:
        continue
    s_off = va_to_off(s_match[0][0])
    s_sz = s_match[0][1]
    d_off = va_to_off(d_match[0][0])
    print(f"Found RCC bundle '{suf}': name={n_sz}B struct={s_sz}B data={d_match[0][1]}B")

    # Qt RCC v2/v3 struct entry size: detect 14 bytes (v1/v2) vs 22 bytes (v3 with mtime)
    # Check root node (entry 0): flags at offset 4..6 should be 0x0002 (Directory)
    ent_sz = 14
    if s_sz % 22 == 0 and s_sz % 14 != 0:
        ent_sz = 22
    elif s_sz >= 22 and struct.unpack_from(">H", data, s_off + 4)[0] == 2:
        # Check if second entry at +14 has valid flags (0..3)
        f14 = struct.unpack_from(">H", data, s_off + 14 + 4)[0]
        f22 = struct.unpack_from(">H", data, s_off + 22 + 4)[0]
        ent_sz = 22 if (f14 > 3 and f22 <= 3) else 14
    print("  entry size:", ent_sz)

    for idx in range(s_sz // ent_sz):
        eo = s_off + idx * ent_sz
        name_off, flags = struct.unpack_from(">IH", data, eo)
        if flags & 0x02:  # Directory
            continue
        if name_off + 6 >= n_sz:
            continue
        nl = struct.unpack_from(">H", data, n_off + name_off)[0]
        if nl <= 0 or nl > 120 or name_off + 6 + nl * 2 > n_sz:
            continue
        fname = data[n_off + name_off + 6:n_off + name_off + 6 + nl * 2].decode("utf-16-be", errors="ignore")
        if not fname.startswith("SET_NIGHT_B_") or not fname.endswith(".png"):
            continue
        country, lang, data_off = struct.unpack_from(">HHI", data, eo + 6)
        raw_len = struct.unpack_from(">I", data, d_off + data_off)[0]
        raw = data[d_off + data_off + 4:d_off + data_off + 4 + raw_len]
        if flags & 0x01:  # Compressed (zlib with 4-byte uncompressed size prefix)
            raw = zlib.decompress(raw[4:])
        if raw.startswith(b"\x89PNG"):
            with open(os.path.join(OUT, fname), "wb") as f:
                f.write(raw)
            saved += 1

print(f"DONE! Extracted {saved} real Zontes 368G OEM Settings PNGs to {OUT}")
