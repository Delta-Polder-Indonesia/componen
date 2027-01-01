# Komponen Material Listrik (Web Components)

Kumpulan komponen material instalasi/control listrik dalam bentuk **Web Component**
(Custom Elements + Shadow DOM), siap dirangkai menjadi halaman simulasi instalasi listrik.
Tanpa dependensi eksternal — semua CSS/JS inline di dalam tiap komponen.

## Komponen yang tersedia

| Tag | Komponen | File demo asli | Versi JS (`components/`) |
|---|---|---|---|
| `<skun-wire>` | Kabel skun lentur (drag, glow bertegangan) | `Kabel` | `components/skun-wire.js` |
| `<pln-kwh-meter>` | Meteran PLN (kWh, `load-watt`) | `Meteran listrik` | `components/pln-kwh-meter.js` |
| `<mitsubishi-mccb>` | MCCB Mitsubishi NF125-CV 75A | `MCCB Mitsubishi NF125-CV 75A` | `components/mitsubishi-mccb.js` |
| `<abb-mcb>` | MCB 1-phase ABB S201 | `MCB 1-Phase ABB S201 K16A` | `components/abb-mcb.js` |
| `<abb-mcb-2p>` | MCB 2-pole ABB S202M | `MCB 2-ABB S202M` | `components/abb-mcb-2p.js` |
| `<abb-mcb-3p>` | MCB 3-phase ABB S203M | `MCB 3-Phase ABB S203M K50A` | `components/abb-mcb-3p.js` |
| `<schneider-contactor>` | Kontaktor Schneider LC1D32 | `Kontaktor Magnetik Schneider Electric TeSys D LC1D32` | `components/schneider-contactor.js` |
| `<schneider-tor>` | Thermal Overload Relay Schneider LRD | `Thermal Overload Relay /Thermal Overload Relay` | `components/schneider-tor.js` |
| `<three-phase-motor>` | Motor listrik 3-phase (star/delta) | `Motor Listrik 3-Phase` | `components/three-phase-motor.js` |
| `<industrial-push-button>` | Push button NO/NC | `Push Button` | `components/industrial-push-button.js` |
| `<industrial-pilot-lamp>` | Pilot lamp X1-X2 | `Pilot Lamp` | `components/industrial-pilot-lamp.js` |
| `<omron-timer-h3y2>` | Timer delay Omron H3Y-2 | `TIMER DELAY RELAY H3Y-2 12V` | `components/omron-timer-h3y2.js` |
| `<wall-toggle-switch>` | Saklar tunggal rumah (Phase 5) | `Saklar Tunggal` | `components/wall-toggle-switch.js` |
| `<load-lamp>` | Lampu beban (Phase 5) | `Lampu Beban` | `components/load-lamp.js` |
| `<wall-socket>` | Stopkontak (Phase 5) | `Stopkontak` | `components/wall-socket.js` |
| `<elcb-rcb>` | ELCB/RCD 30 mA (Phase 5) | `ELCB` | `components/elcb-rcb.js` |
| `<emergency-stop>` | E-Stop jamur latching (Phase 5) | `E-Stop` | `components/emergency-stop.js` |
| `<control-psu>` | PSU kontrol AC→DC (Phase 5) | `PSU Kontrol DC` | `components/control-psu.js` |

Detail atribut, event, terminal, dan API tiap komponen: [`docs/AUDIT.md`](docs/AUDIT.md).

## Simulasi instalasi listrik

Simulasi di [`simulasi/`](simulasi/) sudah jauh melampaui bukti konsep awal: DOL starter
motor 3-phase + timer ON-delay, kabel bebas antar-terminal, rangkaian rumah 1-fasa
(ELCB → saklar/lampu/stopkontak) dan jalur DC kontrol (PSU → E-stop → indikator beban DC)
semuanya dihitung oleh mesin netlist (`simulasi/netlist.js`) yang membaca kontak komponen
asli lewat `simulasi/adapter.js`. Ada juga panel **Mode Belajar**: Praktikum Terpandu
(checklist DOL & rumah; D2/D3 tetap tercatat selesai sesudah motor berhenti, dengan label
“AKTIF SAAT INI” terpisah) dan Troubleshooting (injeksi gangguan ELCB/TOR/suplai putus,
diagnosis multi-gejala). Rencana & status tiap fase ada di
[`docs/RENCANA-SIMULASI.md`](docs/RENCANA-SIMULASI.md).

```bash
python3 -m http.server 8000
# buka http://localhost:8000/simulasi/
npm test   # regresi jsdom: 170 PASS, 0 FAIL (penutupan Phase 6)
```

Versi kanvas JSX/React tersedia di [`simulasi-jsx/`](simulasi-jsx/): pengguna menaruh
material dari palet, menggesernya di papan kanvas, lalu menyambungkan kabel sendiri pada
lubang sekrup terminal komponen (`src/canvas/CircuitCanvas.jsx`, melalui wrapper JSX di
`src/components/KomponenListrik.jsx`). Materialnya tetap Web Components yang sama dari `components/`;
solver panel tetap berada di halaman HTML statis. Jalankan dengan:

```bash
cd simulasi-jsx
npm install
npm run dev
# buka http://localhost:5173/
```

Cara main: ON-kan MCCB → MCB 3-Phase, tahan START (hijau) sesaat sampai motor jalan
(seal-in 13-14 mengunci kontaktor), tekan STOP (merah) untuk berhenti.
Aktifkan centang timer untuk melihat motor menunggu jeda, atau paksa beban lebih untuk melihat TOR trip.
Di panel rumah, klik saklar/ELCB/E-stop/PSU dan pilih preset beban stopkontak
(0–1500 W) — daya rumah ikut terbaca di meter.

## Status pengembangan

Ringkasan penutupan Phase 6 (detail di [`docs/RENCANA-SIMULASI.md`](docs/RENCANA-SIMULASI.md)):

| Phase | Status |
|---|---|
| 0 Fondasi + extract | ✅ |
| 1 Kontrak & adapter terminal | ✅ |
| 2 Mesin netlist | ✅ |
| 3 Kabel bebas (kanvas) | ✅ |
| 4A DOL · 4B Timer · 4C Rumah 1-phase | ✅ |
| 4D Star-delta | ❌ belum |
| 4E Skenario gangguan | ⚠️ sebagian (TOR trip, korslet, ELCB/suplai via Troubleshooting) |
| 5 Komponen baru (6 dasar rumah & kontrol) | ⚠️ sebagian; sisanya belum |
| 6 Uji otomatis, beban DC, preset, Praktikum, Troubleshooting | ⚠️ sebagian besar selesai — `npm test` **170 PASS, 0 FAIL**; keyboard/ARIA & panduan bergambar belum |

Semua fase itu berada di branch `arena/044c56aa-componen` di atas `main` dan sedang
diusulkan lewat **PR #1** yang masih terbuka; branch tersebut **belum di-merge ke `main`**.

## Memakai komponen di halaman sendiri

Setiap komponen adalah file JS mandiri yang mendaftarkan satu custom element:

```html
<script src="components/abb-mcb.js"></script>
<abb-mcb id="mcb1" rating="C 16A" state="off" width="95px"></abb-mcb>

<script>
  document.getElementById('mcb1').addEventListener('breaker-change', (e) => {
    console.log(e.detail); // { id, type, state, isConducting, rating }
  });
</script>
```

File di `components/` adalah hasil extract otomatis dari halaman demo asli per komponen
(file demo di root kini telah dihapus; salinannya tetap ada di riwayat git) — jangan edit
manual kecuali benar-benar perlu mengubah materialnya.

> ⚠️ Simulasi edukasi tanpa tegangan asli. Instalasi listrik nyata hanya boleh dikerjakan
> oleh orang yang berkompeten dan berizin.
