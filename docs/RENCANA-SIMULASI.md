# Rencana Pekerjaan — Simulasi Instalasi Listrik dari Komponen Material

> Pertanyaan awal: *“Bisa tidak komponen-komponen ini dipakai untuk simulasi instalasi listrik?”*
> **Jawaban: bisa.** Semua komponen sudah memancarkan event perubahan dan bisa diatur
> dari JavaScript (`state`, `energize()`, `trip()`, `lit`, `loadWatt`, …).
> Yang perlu dibuat adalah **lapisan simulator** di atasnya: solver rangkaian yang membaca
> event komponen, menghitung siapa yang bertegangan, lalu mengatur komponen output.
> Audit lengkapnya di [`AUDIT.md`](AUDIT.md).

Dokumen ini adalah rencana kerjanya: tahap, tugas, deliverable, dan cara memeriksa bahwa tiap tahap selesai.

---

## Arsitektur yang dipilih

```
┌────────────────────────────── Halaman panel (HTML) ──────────────────────────────┐
│  <pln-kwh-meter> <mitsubishi-mccb> <abb-mcb-3p> <schneider-contactor> <schneider-tor> │
│  <three-phase-motor> <industrial-push-button> <industrial-pilot-lamp> <omron-timer>  │
│  <skun-wire> (visual kabel, Phase 3)                                                │
└───────────────▲───────────────────────────────────────────┬───────────────────────┘
    event *-change │ (detail: id, state, kontak tertutup)   │ state / energize() / lit / loadWatt
┌────────────────┴───────────────────────────────────────────▼───────────────────────┐
│  ADAPTER per jenis komponen: petakan terminal & kontak tiap tag ke model rangkaian  │
│  mis. abb-mcb → kontak daya `line⇄load` bila isConducting;                         │
│       schneider-tor → NC 95-96 & NO 97-98;  timer → pasangan soket 1-9,5-9,8-12…   │
└───────────────────────────────▲───────────────────────────────────────────────────┘
                                 │ netlist (titik simpul + kontak yang bisa buka/tutup)
┌───────────────────────────────┴───────────────────────────────────────────────────┐
│  SOLVER: mulai dari sumber (R/S/T atau L/N), telusuri kontak yang TERTUTUP,         │
│  kontak-kontak koil yang mendapat tegangan ikut menutup, ulangi sampai stabil      │
│  (fixed-point). Hitung juga arus total per pengaman dari beban yang bertegangan.   │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

Dua tingkat solver dipakai bertahap:

1. **Event-chain (Phase 1, sudah jadi PoC)** — untuk skenario tetap: dengarkan semua `*-change`,
   hariung ulang dengan rumus seri/paralel eksplisit per skenario. Cepat, mudah diaudit kebenarannya.
2. **Netlist graph (Phase 2)** — untuk panel bebas: rangkaian dinyatakan sebagai daftar titik
   (“net”) dan kontak bersyarat; solver BFS dari sumber. Satu mesin untuk semua skenario,
   dan bisa dipakai juga untuk mode “pasang kabel sendiri” (Phase 3).

---

## Phase 0 — Fondasi repo (0,5–1 hari)

Tujuan: komponen bisa dimuat sebagai library, bukan halaman demo.

- [ ] Ekstrak `<script>` tiap file demo menjadi `packages/komponen-listrik/<tag>.js` — **sudah dibuat**:
      `tools/extract-components.py` + 12 file hasil extract (syntax check `node --check` lulus).
- [ ] Tambah `README.md` (daftar tag + cara menjalankan demo & simulasi) — **sudah dibuat**.
- [ ] (Opsional, jangan buru-buru) Rename file demo jadi `nama-komponen.html` agar bisa dibuka langsung;
      pertahankan isi, jangan ubah kode komponennya.
- [ ] Buang listener demo `console.log` dari hasil extract untuk halaman produksi, atau pisahkan
      sebagai `packages/komponen-listrik/<tag>.demo.js`.

**Kriteria selesai:** halaman kosong mana pun bisa memuat `<abb-mcb>` hanya dengan satu `<script src>`.

## Phase 1 — Kontrak & adapter simulasi (1–2 hari)

Tujuan: satu cara resmi menggerakkan semua komponen, tanpa klik manual yang bentrok.

- [ ] Tetapkan untuk tiap komponen: cara **membaca** (`isConducting`, `isNoClosed`, `isNcClosed`, …)
      dan cara **mengatur** (`state=`, `energize(bool)`, `tor.trip()`, `lamp.lit=`, `meter.loadWatt=`).
      Tabelnya sudah terverifikasi di `AUDIT.md` §2 — jadikan `apps/simulasi-statis/adapter.js` satu fungsi per jenis.
- [ ] Tambahkan **mode driven** pada komponen output bila perlu diubah: atribut baru `interactive="false"`
      mematikan handler klik internal (motor, pilot lamp, kontaktor, meter, MCB).
      Tanpa mengubah komponen: solver cukup tidak mendengarkan event output tsb. (cara PoC sekarang).
- [ ] Parser rating: `parseRating("K 50A")` → `{kurva:'K', ampere:50}` untuk MCB;
      MCCB sudah angka (`ampere`).
- [ ] Saklar mute global untuk suara WebAudio (`window.SIM_SOUND = false` dibaca komponen bila tersedia),
      atau bungkus `AudioContext` bersama.

**Kriteria selesai:** tidak ada komponen yang berubah sendiri kecuali oleh solver atau klik pengguna
yang memang dimaksudkan sebagai input (push button, MCB/MCCB saklar utama, dial timer, setting TOR).

## Phase 2 — Mesin netlist (2–4 hari)

Tujuan: rangkaian dinyatakan sebagai data, bukan rumus tempel per skenario.

- [ ] Model: *net* (`L1 L2 L3 N`, `CTRL+`, `A1`, …), *kontak* = {dari, ke, syarat():
      baca adapter}, *koil* = {net+, net−, aktifkan komponen}.
- [ ] Solver iteratif: bertegangan = BFS dari sumber lewat kontak tertutup; koil yang kakinya
      bertegangan → komponen aktif → kontaknya berubah → BFS ulang; berhenti saat stabil (maks. mis. 20 iterasi).
      Inilah yang membuat **seal-in** dan rantai STOP/TOR bekerja secara umum.
- [ ] Perhitungan arus sederhana: tiap beban punya daya (W) / arus (A); jumlahkan per jalur pengaman;
      bila melebihi rating MCCB/MCB/TOR-setting → picu `trip()` / set `state='trip'` (MCCB) atau OFF + tandai MCB.
- [ ] Validasi netlist saat dimuat: terminal tidak dikenal, net menggantung, koil tanpa jalur pulang (N) → tampilkan peringatan di panel.

**Kriteria selesai:** skenario Phase 4 yang sama menghasilkan keadaan akhir yang sama persis
antara cara event-chain dan netlist (tes regresi manual/otomatis).

## Phase 3 — Kanvas & perkabelan bebas ✅ SELESAI

Tujuan: dari “panel tetap” menjadi “meja praktikum”.

- [x] Tata letak panel tetap dipertahankan (`apps/simulasi-statis/index.html` panel 1 & 2), kabel bebas ditambahkan
      sebagai lapisan di atasnya (panel 3) tanpa mengubah komponen.
- [x] Mode bebas (`apps/simulasi-statis/kabel-bebas.js`): 4 `<skun-wire>` (R/S/T/N) bisa ditarik ujungnya;
      snap ke titik terminal (`data-terminal` + `getBoundingClientRect` dari shadow DOM terbuka,
      koordinat viewport yang sama dengan sistem koordinat skun-wire), dicatat sebagai pasangan
      terminal → link `kabel-bebas:<id>` di netlist solver. Event `wire-drag`/`wire-drop` + `endpoints`
      dipakai apa adanya; ujung yang tercolok di-reposisi otomatis saat scroll/resize.
- [x] Validasi sebelum masuk netlist: terminal kandidat ditandai valid (hijau) / tidak valid (merah)
      selama drag; korsleting fasa–netral, fasa–fasa, langsung maupun tidak langsung lewat terminal
      bersama diblokir berdasarkan net aktual kedua ujung (union potensial atas link kabel permanen);
      ujung yang ditolak kembali ke posisi sebelum drag.
- [x] Pewarnaan bertegangan: solver meletakkan `energized` pada kabel yang kedua ujungnya tercolok
      dan kedua net-nya hidup (alur cahaya komponen), daftar kabel aktif tampil di panel 3.
- [x] Terminal atas TOR **tidak** diubah di komponen: dipakai offset logis dari rect host
      (baris pin tembaga 84% terpusat, pin 14px) via `SimAdapter.terminalSnapPoint()` —
      `packages/komponen-listrik/*.js` tetap tidak berubah.

**Kriteria selesai:** ✅ pengguna bisa melepas & memasang kabel bebas antar-terminal lalu keadaan motor
mengikuti sambungan terakhir (bahkan bypass STOP); teruji `npm test` — **91 PASS, 0 FAIL**
(62 uji Phase 2 tetap lulus + 29 uji Phase 3 baru).

## Phase 4 — Skenario bawaan (2–3 hari per skenario)

### 4A. DOL starter motor 3-phase — **sudah jadi (PoC)**
Meter → MCCB 75A → MCB 3P 50A → KM1 → TOR → Motor 5,5 kW (star);
kontrol: STOP (NC) seri, START (NO) ∥ seal-in KM 13–14, TOR 95–96 seri ke koil A1–A2;
lampu RUN/STOP dari koil, TRIP dari TOR 97–98; beban meter ±5.800 W saat jalan.
File: `apps/simulasi-statis/index.html` + `apps/simulasi-statis/simulasi.js` (`evaluasi()`).

### 4B. + Timer ON-delay — **sudah jadi di PoC yang sama**
Centang “Pakai timer”: menahan START menyuplai koil timer (sesudah STOP); kontak NO timer
(5–9/8–12 sesudah jeda `set-sec`, default 3 dtk, maksimal 10 dtk) ikut seri sebelum koil KM1,
sehingga motor berputar setelah jeda habis dan sesudah itu seal-in yang menahan rangkaian.
Melepas START sebelum jeda selesai membatalkan timer — sama seperti rangkaian fisiknya.
Catatan: timer fisiknya 12 V DC (pin 13–14) — di panel digambar sebagai kotak logika kontrol;
di Phase 5 bisa ditambah komponen catu daya kontrol 220 V AC → 12 V DC agar gambarnya utuh.

### 4C. Instalasi listrik rumah 1-phase ✅ SELESAI (cabang rumah di solver utama)

Yang terhubung di halaman (bukan pajangan): keluaran meter `M.R/M.N` → **ELCB** (`H.EIN*→H.L/H.N`) →
**saklar** (`H.L→H.SW`) → **lampu beban** (load `house-lamp`, `lit` digerakkan solver) dan
**stopkontak** (load `house-socket` terhadap `H.L/H.N`, daya mengikuti `loadWatt` yang disetel);
**PSU** gerbang terisolasi `H.L/H.N → DC.P/DC.N`, **E-stop** NC memutus `DC.CTL`.
`meter.loadWatt` = motor (5800 bila jalan) + lampu + stopkontak bertegangan; baris status
ELCB/saklar-lampu/stopkontak/DC tampil di panel monitor.
Perbedaan dari sketsa awal: MCB utama 2P + grup MCB 1P belum dipakai di cabang ini
(ELCB bertindak sebagai pengaman utama rumah) — grup-grup MCB adalah pengembangan lanjutan.

Skenario uji (terotomatisasi di `npm test`, bagian [11]): saklar on/off menghidupkan/memadamkan
lampu via solver; stopkontak 350 W terbaca di meter; ELCB trip mematikan seluruh jalur rumah
termasuk DC; E-stop memutus DC.CTL saja; PSU off mematikan DC saja; meter off mematikan rumah.
Total: **143 PASS, 0 FAIL** (127 uji sebelumnya tetap lulus).

### 4D. Star-delta starter
Butuh KM utama + KM star + KM delta (pakai ulang `<schneider-contactor>` 3× dan
`three-phase-motor connection=star|delta`) + timer perpindahan. Tanpa komponen baru —
hanya netlist/penjadwalan baru. Ini alasan motor dibuat punya mode `star/delta` sejak awal.

### 4E. Skenario gangguan
Beban lebih → TOR trip (sudah bisa: tombol PoC memanggil `tor.trip()`); hubung singkat →
MCCB `state='trip'`; satu fase hilang → motor berhenti + lampu STOP. Semua dipicu solver, bukan klik komponen.

**Kriteria selesai tiap skenario:** daftar langkah uji tertulis (nyalakan X → harapkan Y) yang
bisa dijalankan orang lain tanpa membaca kode.

## Phase 5 — Komponen material baru ⚠️ SEBAGIAN (dasar rumah & kontrol selesai)

Urutan kebutuhan untuk skenario 4C/4D, mengikuti pola komponen yang ada
(shadow DOM, atribut `state`, event `*-change` dengan `detail.id`, `data-terminal`):

- [x] **Selesai:** `wall-toggle-switch` (saklar tunggal, in→out), `load-lamp` (lampu beban, X1/X2, atribut `watt`),
      `wall-socket` (stopkontak L/PE/N, atribut `load-watt`), `elcb-rcb` (in-L/in-N→out-L/out-N, tombol TEST,
      `trip()/reset()`), `emergency-stop` (NC 11–12 + NO 13–14, latching), `control-psu`
      (L/N → DC+/DC−, gerbang **terisolasi** `kind:'isolated-gate'` di netlist — menghantar di BFS
      tanpa ditandai korslet antar-domain). Semua dengan `data-terminal` di **semua** terminal
      (termasuk atas), terdaftar di `adapter.js` (`TERMINALS`, `contactsFor`, `NET_BARU`/
      `NET_POTENTIALS_BARU` untuk net H.* rumah & DC.* kontrol) dan bisa dicolok kabel bebas
      (`kabel-bebas.js` memakai potensial net baru sebagai fallback + mendaftarkannya ke netlist).
      Terpajang di panel 4 `apps/simulasi-statis/index.html`; **chip demo lama di `packages/komponen-listrik/*.js` tidak diubah**
      (file baru digenerate via `tools/extract-components.py` dari file demo baru di root).
- [ ] **Belum:** `pln-3phase-source` / busbar R-S-T-N-PE, saklar tukar (two-way), beban generik
      berkatalog watt (kipas/setrika/AC), `main-switch`, `fuse`, `selector-switch`,
      `phase-sequence-lamp` (R-S-T), dan skenario rumah penuhnya (Phase 4C) yang memakai
      komponen-komponen di atas sebagai rangkaian utuh di halaman.

Semua komponen baru wajib lolos “kontrak Phase 1” (adapter + event + terminal bernama) sejak hari pertama. ✅

## Phase 6 — Uji, aksesibilitas, dokumentasi (2–3 hari)

### SELESAI sebagian (2026, polish & mode belajar dasar)
- ✅ **Beban DC nyata dari DC.CTL**: pilot-lamp 12V (`<industrial-pilot-lamp id="demoDcLamp">`, panel 4)
  sebagai load solver `dc-indicator` (DC.CTL–DC.N); menyala hanya bila PSU on + ELCB sehat + E-stop lepas.
- ✅ **Preset beban stopkontak** di UI: dropdown (`SelPresetStopkontak`) 0/60/120/350/800/1500 W,
  tersinkron dua arah dengan `demoStopkontak.loadWatt`.
- ✅ **Praktikum Terpandu**: checklist 8 langkah (D1–D4 DOL, R1–R4 rumah/DC) tercentang otomatis
  oleh solver + bar progres + tombol reset (`BtnResetPraktik`). D2/D3 kini **tetap tercatat selesai**
  sesudah motor berhenti (jejak `pernahJalan`/`pernahSealIn`), dengan label terpisah
  **“● AKTIF SAAT INI”** untuk keadaan sesaatnya.
- ✅ **Troubleshooting**: tombol injeksi gangguan ELCB trip / TOR trip / suplai putus (meter off)
  + Reset Gangguan, dengan kotak diagnosis otomatis mengikuti gejala solver. Bila lebih dari
  satu gejala aktif, diagnosis merinci **semua** gejala sekaligus (daftar “N gejala aktif”),
  bukan hanya satu penyebab berprioritas.
- ✅ Uji otomatis [12] di `npm test` (+27 uji sejak Phase 6 awal): **170 PASS, 0 FAIL**
  (143 uji sebelum Phase 6 tetap lulus).
- Sisa Phase 6 lama (di bawah) belum dikerjakan: keyboard/ARIA, `disconnectedCallback` pada
  komponen lama, panduan bergambar per skenario, dan skenario 4D (star-delta).

- [ ] Uji regresi per skenario (4A–4E) sebagai checklist; idealnya uji otomatis headless
      (klik/atur state komponen di DOM, baca keadaan akhir) karena komponen bekerja tanpa server.
- [ ] Keyboard: `tabindex` + `Enter/Space` pada MCB, push button, kontaktor; `aria-label` keadaan
      (on/off/trip) pada tiap komponen interaktif.
- [ ] `disconnectedCallback` pada 8 file yang belum punya (daftar di AUDIT temuan no. 7), terutama Push Button.
- [ ] Saklar suara global; bentrok `AudioContext` per klik diperhalus.
- [ ] Dokumentasi pengguna: panduan “cara menjalankan tiap skenario” + gambar rangkaian tiap skenario.

---

## Estimasi waktu & urutan kerjakan

| Phase | Isi | Perkiraan | Sudah |
|---|---|---|---|
| 0 | Fondasi repo + extract | 0,5–1 hari | ✅ sebagian besar (tool + README) |
| 1 | Kontrak & adapter | 1–2 hari | ✅ terbukti di PoC, tinggal formalisasi |
| 2 | Mesin netlist | 2–4 hari | ✅ selesai (`apps/simulasi-statis/netlist.js` + `adapter.js`) |
| 3 | Kanvas + kabel bebas | 3–5 hari | ✅ selesai (`apps/simulasi-statis/kabel-bebas.js`) |
| 4A/4B | DOL + timer | — | ✅ `apps/simulasi-statis/` |
| 4C | Rumah 1-phase | 2–3 hari + komponen Phase 5 | ✅ selesai (cabang rumah terhubung solver; grup MCB 1P/2P belum) |
| 4D | Star-delta | 2–3 hari | ❌ |
| 4E | Skenario gangguan | 1 hari | ⚠️ TOR trip sudah bisa |
| 5 | Komponen baru | 2–4 hari/kelompok | ⚠️ sebagian: 6 komponen dasar rumah & kontrol selesai; sisanya (sumber 3F, saklar tukar, beban katalog, dll.) belum |
| 6 | Uji & polish | 2–3 hari | ⚠️ sebagian besar (scope simulasi+docs): beban DC nyata, preset stopkontak, Praktikum Terpandu (D2/D3 lengket + indikator aktif), Troubleshooting multi-gejala, uji otomatis 170 PASS selesai; keyboard/ARIA, `disconnectedCallback` komponen lama & panduan bergambar belum |

**Risiko utama & mitigasinya**

- *Klik manual komponen output bentrok dengan solver* → mode driven (Phase 1).
- *Koordinat `<skun-wire>` absolut* → snap dari luar memakai rect terminal; jangan ubah fisika kabelnya.
- *Timer 12 V DC di dunia 220 V AC* → gambar sebagai kontrol logika, atau tambah PSU kontrol (Phase 5).
- *Suara WebAudio berisik di kelas* → mute global (Phase 1/6).
- *Rating MCB string & TOR tanpa setter `tripped`* → parse di adapter; pakai `tor.trip()/reset()`.

## Status final seluruh fase (penutupan Phase 6)

| Phase | Isi | Status akhir |
|---|---|---|
| 0 | Fondasi repo + extract komponen | ✅ `tools/extract-components.py`, README, `docs/AUDIT.md` |
| 1 | Kontrak & adapter terminal | ✅ `apps/simulasi-statis/adapter.js` (terminal, kontak, driver, scheduler) |
| 2 | Mesin netlist | ✅ `apps/simulasi-statis/netlist.js` — BFS iteratif, koil, load, deteksi korslet |
| 3 | Kanvas kabel bebas | ✅ `apps/simulasi-statis/kabel-bebas.js` — snap terminal, validasi potensial, link ke solver |
| 4A | DOL starter motor 3-phase | ✅ skenario utama di `apps/simulasi-statis/index.html` |
| 4B | Timer ON-delay | ✅ mode timer H3Y-2 di skenario yang sama |
| 4C | Rumah 1-phase terhubung solver | ✅ ELCB → saklar/lampu/stopkontak + PSU/E-stop/DC.CTL (grup MCB 1P/2P belum dipakai) |
| 4D | Star-delta starter | ❌ belum dikerjakan |
| 4E | Skenario gangguan | ⚠️ sebagian terwujud: TOR trip, korslet F–N, ELCB trip, suplai putus (mode Troubleshooting) |
| 5 | Komponen material baru | ⚠️ sebagian: 6 dasar rumah & kontrol selesai (saklar, lampu beban, stopkontak, ELCB, E-stop, PSU); sumber 3-fasa/busbar, saklar tukar, beban katalog, dst. belum |
| 6 | Uji, polish & mode belajar | ⚠️ sebagian besar untuk scope simulasi+docs: beban DC nyata, preset stopkontak, Praktikum Terpandu (D2/D3 lengket + indikator aktif), diagnosis multi-gejala, uji otomatis selesai; keyboard/ARIA, `disconnectedCallback` komponen lama, saklar suara global & panduan bergambar belum |

**Status branch & PR:** seluruh rangkaian fase di atas berada di branch
`arena/044c56aa-componen` di atas `main`. Saat penutupan ini diperiksa,
`gh pr list --head arena/044c56aa-componen --state all` menghasilkan daftar kosong —
**belum ada pull request untuk branch ini, dan belum ada merge ke `main`**. Perubahan
penutupan Phase 6 hanya menyentuh `apps/simulasi-statis/` dan dokumentasi; tidak ada file
`packages/komponen-listrik/*.js` yang diubah.

**Verifikasi penutupan:** `node --check` bersih untuk file JS di `apps/simulasi-statis/` dan `tests/`;
`npm test` → **170 PASS, 0 FAIL** (seluruh regresi Phase 2–6).

## Cara menjalankan PoC sekarang

```bash
python3 -m http.server 8000
# buka http://localhost:8000/simulasi/
```

Jalankan juga bila komponen berubah: `python3 tools/extract-components.py` untuk memperbarui `packages/komponen-listrik/`.
62
**62**
