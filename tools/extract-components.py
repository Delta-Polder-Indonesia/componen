#!/usr/bin/env python3
"""Ekstrak <script> dari file demo HTML (tanpa ekstensi) menjadi modul JS.

File asli di root repo adalah halaman demo lengkap:
<!DOCTYPE html> ... <style> ... demo markup ... <script>Web Component</script>

Script untuk dipakai ulang di halaman simulasi harus dipisah menjadi
file .js biasa agar bisa dimuat dengan <script src="components/...js">.

Tool ini hanya membaca file asli (tidak mengubahnya) dan menulis:
  components/<tag>.js   satu file per custom element

Penggunaan:
  python3 tools/extract-components.py
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "components"

# file sumber -> tag custom element yang didefinisikan di dalamnya
SOURCES = {
    "Kabel": "skun-wire",
    "Kontaktor Magnetik Schneider Electric TeSys D LC1D32": "schneider-contactor",
    "MCB 1-Phase ABB S201 K16A": "abb-mcb",
    "MCB 2-ABB S202M": "abb-mcb-2p",
    "MCB 3-Phase ABB S203M K50A": "abb-mcb-3p",
    "MCCB Mitsubishi NF125-CV 75A": "mitsubishi-mccb",
    "Meteran listrik": "pln-kwh-meter",
    "Motor Listrik 3-Phase": "three-phase-motor",
    "Pilot Lamp": "industrial-pilot-lamp",
    "Push Button": "industrial-push-button",
    "TIMER DELAY RELAY H3Y-2 12V": "omron-timer-h3y2",
    "Thermal Overload Relay /Thermal Overload Relay": "schneider-tor",
    # Phase 5: komponen dasar instalasi rumah & kontrol
    "Saklar Tunggal": "wall-toggle-switch",
    "Lampu Beban": "load-lamp",
    "Stopkontak": "wall-socket",
    "ELCB": "elcb-rcb",
    "E-Stop": "emergency-stop",
    "PSU Kontrol DC": "control-psu",
}

SCRIPT_RE = re.compile(r"<script>(.*?)</script>", re.S | re.I)


def main() -> int:
    OUT.mkdir(exist_ok=True)
    errors = []
    for source, tag in SOURCES.items():
        path = ROOT / source
        if not path.is_file():
            errors.append(f"TIDAK ADA: {source}")
            continue
        html = path.read_text(encoding="utf-8", errors="ignore")
        match = SCRIPT_RE.search(html)
        if not match:
            errors.append(f"<script> tidak ditemukan di: {source}")
            continue
        if f"customElements.define('{tag}'" not in match.group(1) and \
           f'customElements.define("{tag}"' not in match.group(1):
            errors.append(f"define('{tag}') tidak ditemukan di: {source}")
            continue
        body = match.group(1).strip("\n")
        header = (
            f"// <{tag}> — diekstrak otomatis dari file demo \"{source}\"\n"
            f"// Jangan edit manual: ubah file sumbernya, lalu jalankan\n"
            f"//   python3 tools/extract-components.py\n"
        )
        dest = OUT / f"{tag}.js"
        dest.write_text(header + body + "\n", encoding="utf-8")
        print(f"OK  {source}  ->  components/{tag}.js ({dest.stat().st_size} byte)")

    if errors:
        print("\nERROR:")
        for e in errors:
            print(f"  - {e}")
        return 1
    print(f"\nSelesai: {len(SOURCES)} komponen diekstrak ke {OUT.relative_to(ROOT)}/")
    return 0


if __name__ == "__main__":
    sys.exit(main())
