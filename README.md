# Electric Circuits Simulator — Komponen Material Listrik

Simulator perakit rangkaian listrik berbasis web: pengguna menaruh komponen listrik
di kanvas, menggesernya bebas, lalu menyambungkan kabel sendiri antar-terminal —
persis seperti merakit di meja kerja, langsung dari browser tanpa backend.

🌐 **Demo langsung:** https://delta-polder-indonesia.github.io/componen/
(setiap push ke `main` otomatis ter-deploy lewat GitHub Actions + GitHub Pages)

Material listriknya sendiri adalah pustaka **Web Components** (Custom Elements +
Shadow DOM) yang digambar dan berinteraksi apa adanya — terminal kabel menempel
langsung pada baut gambar komponennya, tanpa lapisan tombol di atasnya.

## Fitur kanvas perakit (`apps/kanvas-simulator/`)

- **Kanvas penuh** model viewport referensi: pan lewat latar, zoom berjangkar
  kursor, pinch dua jari, tombol **Paskan**. Papan 12000×12000, grid titik 20px
  dengan snap, kabel siku-siku satu sudut ala referensi.
- **Palet 24 komponen** berkelompok (Sumber & Proteksi, Daya & Motor, Kontrol,
  Rumah & Beban, DC Kontrol, Aksesoris & Skun) lengkap dengan pencarian, plus
  **Sirkuit Contoh**: Rumah (MCB, saklar, lampu LED, stopkontak) dan DOL
  (kontaktor, TOR, motor 3 fasa).
- **Kabel wajib lewat skun.** Kabel tidak bisa langsung ke baut: pasang skun
  garpu-Y pada baut (skun lengket magnetis, besinya di bawah baut, dan ikut
  bergerak saat komponen pemilik baut digeser), lalu **klik dua kali skun**
  untuk mengeluarkan kabel dan klik skun tujuan untuk menyambung. Kabel
  berlabuh di bibir barrel skun — skun menjadi jembatan dari kabel ke baut.
  Klik satu kali pada skun berarti menggesernya. Klik ganda pada kabel membalik
  tikungannya; Delete/Backspace menghapus pilihan.
- **Panel Pengaturan Komponen** di kiri bawah kanvas muncul saat komponen
  diklik: label dapat diedit, baris Waveform (DC/AC/Pulse) untuk sumber,
  nilai parameter utama, atribut lain, dan daftar terminal beserta status
  terkabelnya. Untuk kabel terpilih panel yang sama menampilkan kedua ujungnya.
- **Dial putar nilai** di kanan layar untuk komponen berparameter angka
  (watt lampu, ampere MCCB/TOR, rpm motor, set-sec timer, kWh meter,
  sensitivitas ELCB): digit 1–9 melingkar, tombol −/+ dengan pengali
  otomatis 1/10/100.
- **Bottom bar simulasi**: tombol aksi komponen (redupkan, putar 90°, balik,
  hapus), tombol **Simulation**, area status, dan unduhan gambar rangkaian (SVG).
- Panel kiri full sampai dasar layar dengan scrollbar vertikal tipis yang
  melayang di atas konten.

## Cara Menggunakan

1. Taruh komponen dari palet kiri: klik komponen lalu klik kanvas, seret dari
   palet, atau klik dua kali untuk langsung menaruh.
2. Geser komponen dengan menarik badannya; scroll untuk zoom, seret latar
   untuk menggeser pandangan.
3. Pasang skun pada baut tujuan: seret skun ke baut — skun akan lengket
   magnetis tepat pada bautnya.
4. Sambungkan kabel: klik dua kali skun untuk mengeluarkan kabel, arahkan
   kursor (klik untuk titik perantara, klik ganda untuk membalik tikungan),
   lalu klik skun tujuan.
5. Klik satu komponen untuk mengatur propertinya di panel kiri bawah;
   putar dial di kanan layar untuk mengubah nilai numeriknya.
6. Tombol **Simulation** di bottom bar menjalankan solver netlist atas
   rangkaian rakitan Anda — motor dan lampu mengikuti kabel yang terpasang,
   hubung singkat men-trip pengaman, dan TOR trip otomatis saat beban lebih.
   Ikon kamera mengunduh gambar rangkaian.

## Komponen yang tersedia

| Tag | Komponen | File demo asli | Versi JS (`packages/komponen-listrik/`) |
|---|---|---|---|
| `<skun-wire>` | Kabel skun lentur (drag, glow bertegangan) | `Kabel` | `packages/komponen-listrik/skun-wire.js` |
| `<pln-kwh-meter>` | Meteran PLN (kWh, `load-watt`) | `Meteran listrik` | `packages/komponen-listrik/pln-kwh-meter.js` |
| `<three-phase-transformer>` | Trafo distribusi 3-phase + netral R/S/T/N (klik tangki ON/OFF) | `Trafo Distribusi 3-Phase` | `packages/komponen-listrik/three-phase-transformer.js` |
| `<rotary-value-dial>` | Dial putar penyetel nilai (kanvas kanan bawah) | HTML contoh pengguna | `packages/komponen-listrik/rotary-value-dial.js` |
| `<multi-kabel-wire>` | Kabel berisolasi berwarna + label (ujung tembaga terbuka, belokan membulat) | HTML contoh pengguna | `packages/komponen-listrik/multi-kabel-wire.js` |
| `<mitsubishi-mccb>` | MCCB Mitsubishi NF125-CV 75A | `MCCB Mitsubishi NF125-CV 75A` | `packages/komponen-listrik/mitsubishi-mccb.js` |
| `<abb-mcb>` | MCB 1-phase ABB S201 | `MCB 1-Phase ABB S201 K16A` | `packages/komponen-listrik/abb-mcb.js` |
| `<abb-mcb-2p>` | MCB 2-pole ABB S202M | `MCB 2-ABB S202M` | `packages/komponen-listrik/abb-mcb-2p.js` |
| `<abb-mcb-3p>` | MCB 3-phase ABB S203M | `MCB 3-Phase ABB S203M K50A` | `packages/komponen-listrik/abb-mcb-3p.js` |
| `<schneider-contactor>` | Kontaktor Schneider LC1D32 | `Kontaktor Magnetik Schneider Electric TeSys D LC1D32` | `packages/komponen-listrik/schneider-contactor.js` |
| `<schneider-tor>` | Thermal Overload Relay Schneider LRD | `Thermal Overload Relay /Thermal Overload Relay` | `packages/komponen-listrik/schneider-tor.js` |
| `<three-phase-motor>` | Motor listrik 3-phase (star/delta) | `Motor Listrik 3-Phase` | `packages/komponen-listrik/three-phase-motor.js` |
| `<industrial-push-button>` | Push button NO/NC | `Push Button` | `packages/komponen-listrik/industrial-push-button.js` |
| `<industrial-pilot-lamp>` | Pilot lamp X1-X2 | `Pilot Lamp` | `packages/komponen-listrik/industrial-pilot-lamp.js` |
| `<omron-timer-h3y2>` | Timer delay Omron H3Y-2 | `TIMER DELAY RELAY H3Y-2 12V` | `packages/komponen-listrik/omron-timer-h3y2.js` |
| `<wall-toggle-switch>` | Saklar tunggal rumah (Phase 5) | `Saklar Tunggal` | `packages/komponen-listrik/wall-toggle-switch.js` |
| `<load-lamp>` | Lampu beban (Phase 5) | `Lampu Beban` | `packages/komponen-listrik/load-lamp.js` |
| `<wall-socket>` | Stopkontak (Phase 5) | `Stopkontak` | `packages/komponen-listrik/wall-socket.js` |
| `<elcb-1p>` | ELCB/RCD 1P 30 mA | `ELCB1P` | `packages/komponen-listrik/elcb-1p.js` |
| `<elcb-2p>` | ELCB/RCD 2P 30 mA | `ELCB2P` | `packages/komponen-listrik/elcb-2p.js` |
| `<elcb-3p>` | ELCB/RCD 3P 30 mA | `ELCB3P` | `packages/komponen-listrik/elcb-3p.js` |
| `<elcb-4p>` | ELCB/RCD 4P 30 mA | `ELCB4P` | `packages/komponen-listrik/elcb-4p.js` |
| `<huyu-rcbo>` | RCBO HUYU EXB3LE-63 C16 (MCB + RCD 30 mA) | `RCBO` | `packages/komponen-listrik/huyu-rcbo.js` |
| `<busbar-terminal>` | Busbar terminal tembaga 1 batang, 11 baut (warna selongsong bisa diganti seperti kabel) | `BusbarTerminal` | `packages/komponen-listrik/busbar-terminal.js` |
| `<emergency-stop>` | E-Stop jamur latching (Phase 5) | `E-Stop` | `packages/komponen-listrik/emergency-stop.js` |
| `<control-psu>` | PSU kontrol AC→DC (Phase 5) | `PSU Kontrol DC` | `packages/komponen-listrik/control-psu.js` |
| `<led-bulb-fitting>` | Lampu LED fiting ulir (L/N timbul di bodi) | `Lampu LED` | `packages/komponen-listrik/led-bulb-fitting.js` |
| `<fork-skun-lug>` | Skun kabel garpu-Y 4 warna (kuning/hitam/biru/merah) | `Skun Garpu` | `packages/komponen-listrik/fork-skun-lug.js` |

Detail atribut, event, terminal, dan API tiap komponen: [`docs/AUDIT.md`](docs/AUDIT.md).

## Simulasi instalasi listrik (`apps/simulasi-statis/`)

Halaman simulasi lama di [`apps/simulasi-statis/`](apps/simulasi-statis/) sudah jauh melampaui bukti
konsep awal: DOL starter motor 3-phase + timer ON-delay, kabel bebas
antar-terminal, rangkaian rumah 1-fasa (ELCB → saklar/lampu/stopkontak) dan
jalur DC kontrol (PSU → E-stop → indikator beban DC) semuanya dihitung oleh
mesin netlist (`apps/simulasi-statis/netlist.js`) yang membaca kontak komponen asli
lewat `apps/simulasi-statis/adapter.js`. Ada juga panel **Mode Belajar**: Praktikum
Terpandu (checklist DOL & rumah) dan Troubleshooting (injeksi gangguan
ELCB/TOR/suplai putus, diagnosis multi-gejala). Rencana & status tiap fase
ada di [`docs/RENCANA-SIMULASI.md`](docs/RENCANA-SIMULASI.md).

Cara main di halaman simulasi: ON-kan MCCB → MCB 3-Phase, tahan START (hijau)
sesaat sampai motor jalan (seal-in 13-14 mengunci kontaktor), tekan STOP
(merah) untuk berhenti. Aktifkan centang timer untuk melihat motor menunggu
jeda, atau paksa beban lebih untuk melihat TOR trip. Di panel rumah, klik
saklar/ELCB/E-stop/PSU dan pilih preset beban stopkontak (0–1500 W) — daya
rumah ikut terbaca di meter.

## Struktur proyek

```
apps/
  kanvas-simulator/    aplikasi kanvas perakit (React + Vite)
    src/canvas/        CircuitCanvas.jsx / .css — viewport, palet, panel, dial, bottom bar
    src/components/    wrapper JSX untuk custom elements
    src/main.jsx       registrasi semua elemen komponen
  simulasi-statis/     halaman simulasi statis + solver netlist
packages/
  komponen-listrik/    satu file satu Web Component material listrik
tests/                 tes otomatis regresi (170 asersi)
docs/                  audit & rencana pengembangan
.github/workflows/     CI (tes + build + identitas commit) dan deploy GitHub Pages
.githooks/             gerbang identitas commit lokal (pre-commit)
```

## Teknologi

- **React 19 + Vite 6** untuk aplikasi kanvas (`apps/kanvas-simulator/`).
- **Web Components** (Custom Elements + Shadow DOM) untuk setiap komponen
  listrik — tanpa dependensi eksternal, CSS/JS inline di dalam tiap komponen.
- Kanvas DOM + SVG (bukan `<canvas>`) dengan model viewport
  `translate(pan) · scale(zoom)`, snap grid 20px, dan rute kabel siku-siku.
- **GitHub Actions**: CI menjalankan tes otomatis, build, validasi sintaks, dan pemeriksaan
  identitas commit (commit wajib memakai identitas user repo — identitas
  agent/bot ditolak) pada setiap
  pull request; deploy ke **GitHub Pages** otomatis setiap push ke `main`.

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

Lapisan kanvas JSX di atas halaman simulasi statis terus dikembangkan di
branch `arena/044c56aa-componen` melalui **PR #1** yang terbuka; setelah
di-merge ke `main`, GitHub Pages langsung ter-deploy dari workflow Actions.

## Memakai komponen di halaman sendiri

Setiap komponen adalah file JS mandiri yang mendaftarkan satu custom element:

```html
<script src="packages/komponen-listrik/abb-mcb.js"></script>
<abb-mcb id="mcb1" rating="C 16A" state="off" width="95px"></abb-mcb>

<script>
  document.getElementById('mcb1').addEventListener('breaker-change', (e) => {
    console.log(e.detail); // { id, type, state, isConducting, rating }
  });
</script>
```

File di `packages/komponen-listrik/` adalah hasil extract otomatis dari halaman demo asli per
komponen (file demo di root kini telah dihapus; salinannya tetap ada di
riwayat git) — jangan edit manual kecuali benar-benar perlu mengubah
materialnya.

> ⚠️ Simulasi edukasi tanpa tegangan asli. Instalasi listrik nyata hanya
> boleh dikerjakan oleh orang yang berkompeten dan berizin.

## Deploy & preview Vercel

Repo ini terhubung ke Vercel (integrasi GitHub) dengan konfigurasi di
`vercel.json` (root): yang dibangun adalah aplikasi kanvas
(`apps/kanvas-simulator/`, Vite + React). Alurnya:

- **Push ke `main`** → production deployment otomatis.
- **Push ke branch / buka PR** → preview deployment otomatis; URL preview
  muncul sebagai check/comment di PR untuk review cepat tanpa menjalankan
  dev server lokal.

Tidak ada environment variable yang dibutuhkan. Halaman simulasi statis
lama (`apps/simulasi-statis/`) tetap dilayani GitHub Pages seperti biasa.
