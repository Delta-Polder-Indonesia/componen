# Audit Repository `componen` — Review Seluruh File

> Tanggal audit: 2027-01-01 · Cabang: `arena/044c56aa-componen` (dari `main` @ `efb7fe8`)
> Hasil akhir: **BISA dipakai sebagai material komponen simulasi instalasi listrik** —
> semua file sudah Web Component mandiri yang memancarkan event dan bisa diatur dari luar.
> Yang belum ada adalah *lapisan penghubungnya* (solver rangkaian + halaman panel),
> bukan komponennya. Bukti konsepnya sudah dibuat di `apps/simulasi-statis/` (lihat `docs/RENCANA-SIMULASI.md`).

---

## 1. Inventaris file

Repo hanya berisi **12 file, semuanya file HTML demo tanpa ekstensi `.html`**, total ±7.984 baris / ±340 KB.
Tidak ada `README`, `index`, `package.json`, test, atau lisensi. Tiap file bersifat *self-contained*:
`<style>` + markup demo + `<script>` berisi definisi Web Component (`customElements.define`) +
(biasanya) listener demo yang hanya `console.log`.

| # | File asli (persis di repo) | Tag custom element | Ukuran | Terminal (`data-terminal` di shadow DOM) |
|---|---|---|---|---|
| 1 | `Kabel` | `<skun-wire>` | 481 baris | — (ujung bebas: `x1 y1 x2 y2`) |
| 2 | `Kontaktor Magnetik Schneider Electric TeSys D LC1D32` | `<schneider-contactor>` | 658 baris | `1-L1 2-T1 3-L2 4-T2 5-L3 6-T3 A1 A2 13-NO 14-NO 21-NC 22-NC` |
| 3 | `MCB 1-Phase ABB S201 K16A` | `<abb-mcb>` | 564 baris | `line`, `load` |
| 4 | `MCB 2-ABB S202M` | `<abb-mcb-2p>` | 628 baris | `line-1 line-2 load-1 load-2` |
| 5 | `MCB 3-Phase ABB S203M K50A` | `<abb-mcb-3p>` | 644 baris | `line-1..3`, `load-1..3` |
| 6 | `MCCB Mitsubishi NF125-CV 75A` | `<mitsubishi-mccb>` | 858 baris | `line-1..3`, `load-1..3` |
| 7 | `Meteran listrik` | `<pln-kwh-meter>` | 933 baris | `1 2 3 4` |
| 8 | `Motor Listrik 3-Phase` | `<three-phase-motor>` | 683 baris | `U1 V1 W1 U2 V2 W2` |
| 9 | `Pilot Lamp` | `<industrial-pilot-lamp>` | 513 baris | `X1 X2` |
| 10 | `Push Button` | `<industrial-push-button>` | 579 baris | dinamis: `1-2` (NC) / `3-4` (NO), mengikuti atribut `contact` |
| 11 | `TIMER DELAY RELAY H3Y-2 12V` | `<omron-timer-h3y2>` | 672 baris | soket: koil `13(-) 14(+)`, COM `9 12`, NC `1 4`, NO `5 8` |
| 12 | `Thermal Overload Relay /Thermal Overload Relay` | `<schneider-tor>` | 771 baris | bawah `2T1 4T2 6T3`; bantu `95 96 97 98` (terminal atas 1L1/3L2/5L3 **tanpa** `data-terminal`) |

Semua file: **0 referensi eksternal** (tidak ada CDN/font/library) — bagus, bisa jalan offline.
Semua memakai `attachShadow({ mode: 'open' })` — bagus, halaman induk bisa membaca posisi
terminal di dalam shadow DOM (penting untuk fitur tarik-kabel Phase 3).

## 2. Kontrak tiap komponen (yang dipakai simulator)

Semua event bersifat `bubbles: true, composed: true` dan `detail` selalu berisi `id`.
Atribut `state`-lah yang menjadi “kenop” dari luar; nilai sahnya tidak seragam:

| Komponen | Atribut utama | Getter/Setter publik | Method penting | Event → `detail` |
|---|---|---|---|---|
| `<skun-wire>` | `color lug-type x1 y1 x2 y2 energized` | `energized`, `endpoints`, `setEndpoints(x1,y1,x2,y2)` | — | `wire-drag`, `wire-drop` → `{id, activeHandle/releasedHandle, start, end, length}` |
| `<schneider-contactor>` | `state=off/on`, `model`, `width` | `state`, `isConducting`, `isNcClosed` (21-22) | **`energize(bool)`** | `contactor-change` → `{id,type:'CONTACTOR',model,state,isEnergized,mainContactsClosed,noContactClosed,ncContactClosed}` |
| `<abb-mcb>` | `state`, `rating="K 16A"`, `width` | `state`, `isConducting` | — (klik = `toggle()`) | `breaker-change` → `{id,type:'MCB',state,isConducting,rating}` |
| `<abb-mcb-2p>` | `state`, `rating`, `width` | sama | sama | `breaker-change` → `{…,type:'MCB-2P',poles:2,…}` |
| `<abb-mcb-3p>` | `state`, `rating="K 50A"`, `width` | sama | sama | `breaker-change` → `{…,type:'MCB-3P',poles:3,…}` |
| `<mitsubishi-mccb>` | `state=off/on/trip`, `ampere`, `width` | `state`, `isConducting` | `changeState(newState)` | `breaker-change` → `{id,state,isConducting,ampere}` ⚠️ **tanpa field `type`** |
| `<pln-kwh-meter>` | `kwh state load-watt width` | `state`, `kwh`, `loadWatt`, `isConducting` | keypad internal | `meter-change` → `{id,reason,state,isConducting,kwh,loadWatt}` |
| `<three-phase-motor>` | `state=stop/forward/reverse`, `connection=none/star/delta`, `power rpm color width` | `state`, `connection` | `runForward() runReverse() stop()` | `motor-change` → `{id,state,connection,isRunning,direction}` |
| `<industrial-pilot-lamp>` | `color label voltage lit width` | `lit` | — | `lamp-change` → `{id,label,color,lit}` |
| `<industrial-push-button>` | `color label contact=no/nc/both width` | `isPressed`, `isNoClosed`, `isNcClosed` | `setPressed(bool)` | `button-change` → `{id,label,isPressed,noClosed,ncClosed}` |
| `<omron-timer-h3y2>` | `voltage max-sec set-sec width` | `isEnergized`, `isTimedOut`, `isNoClosed`, `isNcClosed`, `setSeconds` | **`energize(bool)`**, `stopCountdown()` | `timer-change` → `{id,reason,isEnergized,isTimedOut,noClosed,ncClosed,setSeconds}` |
| `<schneider-tor>` | `model min-amp max-amp current-amp tripped width` | `isTripped`, `isNc95_96Closed`, `isNo97_98Closed`, `settingAmpere` | **`trip()`**, **`reset()`** | `tor-change` → `{id,model,action,isTripped,nc95_96Closed,no97_98Closed,settingAmpere}` |

Catatan pasangan kontak yang sudah benar secara listrik di dalam komponen:

- Kontaktor: kontak utama 1-2/3-4/5-6, NO 13-14, NC 21-22 **semua mengikuti satu `state`** — benar untuk satu kontaktor.
- Timer H3Y-2: NO = 5-9 & 8-12 sesudah timeout; NC = 1-9 & 4-12 sebelum timeout; koil 13(-)-14(+).
- TOR: NC 95-96 tertutup saat normal, terbuka saat trip; NO 97-98 sebaliknya.
- Push button: NO tertutup hanya saat ditekan; NC sebaliknya (momentary, lepas = kembali).

## 3. Temuan audit (urut dampak ke simulasi)

### 🔴 Harus dibereskan sebelum simulasi “serius”

1. **Repo belum berbentuk library.** File tanpa ekstensi, nama berisi spasi, satu-satunya folder
   bernama `Thermal Overload Relay ` (dengan spasi ujung). Tidak bisa di-`<script src>` apa adanya;
   URL & tooling akan sering merepotkan. → Phase 0: ekstrak `<script>` ke `packages/komponen-listrik/<tag>.js`
   (sudah dibuatkan tool-nya: `tools/extract-components.py`, hasilnya terbukti `node --check` bersih),
   dan/atau rename demo menjadi `*.html`.
2. **Tidak ada README/index.** Orang baru tidak tahu daftar tag/atribut/event tanpa membedah 8.000 baris.
   → `README.md` repo ini sudah ditambah pada perubahan yang sama.
3. **Komponen output bisa diklik dan mengubah dirinya sendiri** — bentrok dengan solver:
   MCB/MCCB (`toggle()` saat klik), kontaktor (klik plunger), motor (klik poros: stop→forward→reverse
   — SUDAH DIHAPUS; star/delta kini lewat klik sekrup terminal saja, tanpa teks tombol),
   pilot lamp (klik = toggle `lit` — juga sudah dihapus), meter (klik LCD/optical).
   Di mode simulasi, solver harus jadi sumber kebenaran; klik manual pada output harus diabaikan/dikembalikan.
   → tambahkan mode `driven`/`interactive=false` per komponen (Phase 1), atau tangani di lapisan simulator (PoC sekarang: tidak mendengarkan `motor-change`/`lamp-change`).
4. **`rating` MCB berupa string** (`"K 16A"`, `"C 50A"`), MCCB `ampere` angka — solver arus harus
   me-*parse* regex `(\d+)\s*A`. Belum ada logika trip-oleh-arus di MCB/MCCB mana pun
   (MCCB punya keadaan `trip`, tapi hanya dari klik internal) — pemicu beban-lebih harus datang dari solver.
5. **Setter `state` yang “diam” pada MCB/MCCB/kontaktor.** Pada `<abb-mcb>`, `<abb-mcb-2p>`,
   `<abb-mcb-3p>`, `<mitsubishi-mccb>`, dan `<schneider-contactor>`, kode `el.state = 'on'`
   hanya memanggil `setAttribute` — `attributeChangedCallback` memperbarui tampilan **tanpa**
   memancarkan `breaker-change`/`contactor-change`. Event hanya keluar dari klik internal
   (`toggle()`, `changeState()`, `energize()`). Ini berbeda dengan `<three-phase-motor>.state`,
   `<pln-kwh-meter>.state`, dan `<industrial-pilot-lamp>.lit` yang setter-nya ikut memancarkan event.
   → Adapter simulator wajib: (a) menggerakkan kontaktor lewat `energize(bool)` (bukan `state=`),
   dan (b) mengamati perubahan atribut `state` MCB/MCCB lewat `MutationObserver` atau memanggil
   evaluasi manual setelah set dari program. PoC di `apps/simulasi-statis/simulasi.js` memakai cara (b).
6. **Nama terminal tidak seragam & sebagian tak terjangkau**:
   timer memakai nomor soket (`1 4 5 8 9 12 13 14`), meter hanya `1..4`, TOR terminal atas
   (`1L1 3L2 5L3`) tidak punya `data-terminal` sehingga *snap* kabel tidak bisa menemukannya,
   kontaktor NO tidak punya getter (hanya ada di `detail.noContactClosed` dan tersirat dari `state==='on'`).

### 🟡 Kualitas & pemeliharaan

7. **Tanpa `disconnectedCallback` di 8 file**: Kontaktor, MCB 1P/2P/3P, MCCB, Pilot Lamp, Push Button, TOR.
   Push Button paling berisiko: ia memasang listener `window` (mouseup/touchend) per instance tanpa melepasnya —
   jika elemen dihapus dari halaman saat tombol tertahan, handler bocor & `isPressed` bisa nyangkut.
   Empat file lain sudah benar: Meter & Timer (`clearInterval`), Motor (`cancelAnimationFrame`),
   Kabel (`cancelAnimationFrame`).
8. **Suara WebAudio tanpa mute**: 8 komponen berbunyi saat toggle (`playSnapSound`, `playClackSound`,
   `playClickSound`, `playRelayClick`, `playBeep`, `playTripSound`). Di kelas bisa mengganggu;
   perlu saklar mute global / hormati satu `AudioContext` bersama.
9. **Tidak aksesibel keyboard**: semua interaksi klik mouse/sentuh; tidak ada `tabindex`/`role`/`aria-*`
   di file mana pun. Untuk keperluan belajar ini belum fatal, tapi dicatat sebagai utang Phase 6.
10. **`breaker-change` dipakai bersama** oleh 4 komponen pengaman; pembeda `detail.type` tidak ada di MCCB
   — adapter simulator wajib membedakan dari `detail.id` (semua komponen memang selalu mengirim `id`).
11. **Timer adalah koil 12 V DC** (`voltage="12V DC"`, pin 13-14) sementara konteks panel 220 V AC.
    Di PoC ini timer diperlakukan sebagai kontak logika (NO-nya diserikan di jalur koil) —
    untuk gambar rangkaian yang persis, perlu komponen catu daya kontrol / penyesuaian dokumentasi.
12. **`<skun-wire>` memakai koordinat absolut halaman** (`x1..y2`, loop fisika `requestAnimationFrame`)
    dan hanya menampilkan kabel yang “bertegangan” secara visual (`energized`) — ia tidak tahu
    terminal mana yang ia sambungkan. Fitur “tarik kabel antar-terminal” tetap bisa dibangun
    dari luar (baca `data-terminal` + `getBoundingClientRect()`), tapi butuh lapisan kanvas sendiri.
13. Detail kecil: demo di file TOR menyebut `<schneider-contactor>` hanya dalam komentar —
    tidak masalah, tapi saat disatukan sehalaman dengan file kontaktor, pastikan tidak ada
    `customElements.define` ganda untuk tag yang sama (saat ini semua tag unik, aman).

### 🟢 Yang sudah bagus (fondasi kuat)

14. **Kontrak event konsisten**: `bubbles + composed`, `detail.id` selalu ada, nama event per keluarga
    (`breaker-change`, `contactor-change`, dst.) — persis pola yang dibutuhkan rantai simulasi.
15. **Sudah ada “pintu belakang” untuk digerakkan program**: `contactor.energize(bool)`,
    `timer.energize(bool)`, `tor.trip()/reset()`, `motor.state/runForward()/stop()`,
    `lamp.lit`, `meter.loadWatt/state`, `pb.setPressed(bool)` — dengan pengecualian setter diam no. 5 di atas.
16. **Nol dependensi eksternal** dan shadow DOM `open` — mudah disematkan ke halaman mana pun.
17. Meter PLN sudah mensimulasikan konsumsi kWh dari `load-watt` (interval internal + `disconnectedCallback` bersih),
    motor sudah punya visual star/delta & arah putar — keduanya tinggal diberi makan angka oleh solver.

## 4. Kekosongan material untuk simulasi instalasi listrik

Untuk **DOL starter 3-phase**, material yang ada sudah nyaris lengkap. Yang belum ada sama sekali:

| Kebutuhan | Status | Rencana |
|---|---|---|
| Sumber 3-phase (PLN 3F / trafo) | ❌ belum ada (meter = 1-phase) | Komponen baru `pln-3phase-source` / bus R-S-T (Phase 5) |
| MCB 1P & 2P untuk instalasi rumah | ✅ ada (`abb-mcb`, `abb-mcb-2p`) | Tinggal skenario rumah (Phase 4C) |
| Saklar (tunggal/tukar/tunggal ganda), fitting & lampu rumah, stopkontak | ❌ belum ada | Komponen baru (Phase 5) |
| Beban rumah (lampu, kipas, setrika, AC, rice cooker) sebagai nilai watt | ❌ belum ada | Komponen beban generik + katalog watt (Phase 5) |
| ELCB/RCD, sekring, saklar utama, bus N/PE | ❌ belum ada | Komponen baru (Phase 5) |
| E-Stop mushroom, selector switch, kontaktor ke-2/ke-3 (star-delta) | ❌ belum ada (kontaktornya sendiri bisa dipakai ulang) | Phase 4D/5 |
| Kabel warna fase/netral/tanah | ⚠️ visual ada (`skun-wire`) tapi belum “tercolok” ke terminal | Phase 3 |

## 5. Rekomendasi struktur repo ke depan

```
packages/komponen-listrik/*.js            hasil extract (sudah ada, digenerate tools/extract-components.py)
simulasi/                  halaman panel + solver per skenario (PoC DOL ada di sini)
docs/AUDIT.md              dokumen ini
docs/RENCANA-SIMULASI.md   rencana kerja bertahap + kriteria penerimaan
(Kabel, MCB ..., ...)      file demo asli tetap dipertahankan sebagai sumber kebenaran visual
```

Prinsip: **jangan edit komponen demi simulator** kecuali perbaikan kecil di atas
(`disconnectedCallback`, `data-terminal` TOR atas, mode `driven`, mute);
semua logika rangkaian tinggal di lapisan simulator sebagai *adapter* per jenis komponen.

## 6. Audit perilaku listrik menyeluruh (2027-01-01)

Audit ulang seluruh komponen dari sisi **cara kerja listriknya** (bukan tampilan),
termasuk menghubungkan solver netlist ke kanvas bebas. Suite baru permanen:
`tests/audit-komponen.test.mjs` (100 asersi) — kini bagian dari `npm test`
bersama `tests/jsdom-phase2.test.mjs` (170 asersi).

### Bug logika yang ditemukan & diperbaiki

| # | Komponen | Masalah | Perbaikan |
|---|----------|---------|-----------|
| 1 | Meter PLN | `isConducting` mensyaratkan `kwh > 0`: meter baru (0 kWh) yang ON tidak menghantar | Menghantar hanya dari saklar ON/OFF (`pln-kwh-meter.js`) |
| 2 | Motor 3P | Setter `state` memaksa `'stop'` untuk nilai tak valid (mis. gangguan sesaat membuang arah putar) | Nilai tak valid diabaikan, keadaan dipertahankan |
| 3 | LED fitting | Tidak ada getter `watt` → `loadWattOf` adapter membaca 0 | Getter `watt` publik ditambahkan |
| 4 | MCB ABB (1P/2P/3P) | Setter `state` hanya menerima `on/off` — solver tidak bisa men-trip via setter | `adapter.tripBreaker()` (jalur `changeState`/atribut terverifikasi) |
| 5 | TOR | Tidak ada trip otomatis beban lebih (hanya tombol injeksi gangguan) | Halaman statis & solver kanvas: arus motor (estimasi √3·380·cosφ·η dari daya) > setting selama 2,5 dtk (jeda termal) → trip |
| 6 | Trafo, LED fitting, fork skun | Belum terdaftar di `TERMINALS` adapter | Entri `TERMINALS` + `loadWattOf(LED)` + helper `motorPowerWatt`/`motorCurrentAmp` di adapter |
| 7 | Wrapper kanvas (`KomponenListrik.jsx`) | Ref memasang ulang semua atribut tiap render → klik saklar/MCB & output solver ter-reset render berikutnya | Diffing atribut: hanya atribut yang berubah dari props yang ditulis |
| 8 | (baru) Solver kanvas | Kontak koil sempat dimasukkan sebagai link daya → terbaca korslet fasa-netral kontrol | Koil hanya syarat energize (bukan link), sesuai model netlist |

### Perilaku terverifikasi (sesuai komponen nyata)

- MCB 1P/2P/3P & MCCB: setter, klik tuas, trip; kontaktor: energize menutup
  daya + aux NO (13-14) dan membuka aux NC (21-22); TOR: 95-96/97-98 saat
  trip/reset; push button NO/NC sesaat via `setPressed`/mousedown asli;
  timer ON-delay berpindah NC→NO sesudah tunda dan reset saat koil lepas;
  ELCB trip/reset/tombol test; E-stop latch (NC buka, NO tutup);
  PSU gate AC→DC terisolasi (tidak memicu deteksi korslet); motor jumper
  star/delta mengikuti `connection`; trafo punya pelat saklar besar
  yang menempel di tengah tangki, isinya langsung tombol hijau besar
  `I ON` / merah besar `O OFF` + LED status (tombol aktif terang,
  satunya redup; klik tombol = ON/OFF pasti, klik tangki tetap
  toggle — ketiganya dibedakan dari drag: genggaman yang bergeser
  > 6px saat trafo di-drag tidak mengubah ON/OFF) dengan terminal
  R/S/T/N; meter membaca total watt beban hidup.

### Solver kanvas bebas (`solverKanvas.js`)

Tombol **Simulation** di kanvas kini menjalankan mesin netlist yang sama
dengan halaman statis atas rangkaian rakitan pengguna: kabel = link,
kontak dibaca dari komponen asli via adapter, koil kontaktor/timer
di-energize iteratif (seal-in & rantai seri muncul alami), motor/lampu
digerakkan solver. Kabel bertegangan tampil biasa (warna kabelnya
sendiri, tanpa efek) — efek merah hanya menandai kabel bermasalah:
salah pasang input meter, terlibat hubung singkat, atau terlalu
kecil/panas. Hubung singkat men-trip pengaman terlibat, TOR trip
otomatis saat beban lebih.
Ujung kabel pada skun diselesaikan ke baut pemiliknya. Mematikan
Simulation membersihkan output (motor berhenti, koil lepas, lampu padam).

### Batasan yang masih disadari (belum dimodelkan)

- **ELCB**: trip hanya manual (tuas/tombol test). Trip otomatis oleh arus
  bocor tanah belum dimodelkan karena simulator belum punya jalur
  gangguan ke tanah (PE) — nilai `sensitivity-ma` saat ini informatif.
- **Meter PLN** di solver kanvas bukan sumber: tanpa sambungan
  input (1:L-IN / 3:N-IN) yang benar ke trafo yang ON, meter padam
  total (LCD & LED mati) dan keluarannya mati; bila benar, meter
  membaca tegangan fasa-netral + Hz trafo dan keluaran 2:L-OUT /
  4:N-OUT bertegangan — termasuk padam sejak awal di kanvas
  (atribut `solver-driven`) sebelum solver berjalan. Deteksi suplai memakai
  union-find jalur kabel + kontak internal (status kontak
  diabaikan), jadi MCB di antara trafo dan meter yang OFF tidak
  terdeteksi sebagai pemutus suplai tampilan. Deteksi korslet hanya
  memakai potensial terminal sumber, sehingga tukar fasa sah (balik
  putaran) tidak disalahartikan sebagai korslet. Sinkronisasi
  tampilan meter di kanvas berjalan pada setiap perubahan kabel
  walau simulasi berhenti (lepas kabel = padam seketika). Saat
  play, solver menampilkan pesan penyebab meter padam (belum
  terhubung / trafo OFF / salah pasang).
- **Arus kabel & trip MCB**: arus per kabel/pengaman dihitung dari
  penelusuran pohon BFS (bukan solusi mesh eksak), jadi jalur paralel
  berbagi arus secara pendekatan jalan terpendek. Panas kabel hanya
  ambang KHA per ukuran (0,75→10A … 16→76A); jatuh tegangan dari
  tahanan hanya ditampilkan informatif di panel kabel, belum
  mengecilkan nyala beban. Trip arus lebih MCB/MCCB/RCBO: magnetik
  >5x rating seketika, termal 1 detik di atas rating (ELCB tidak
  ikut — RCCB murni).
- **E-stop** terlepas dengan klik kedua (bukan twist-release fisik);
  **push button 'both'** tetap diekspos logis dua pasangan di adapter
  padahal render komponen menggambar satu pasangan (kanvas memakai
  entri NO dan NC terpisah, jadi tidak terdampak).
- **Panel pengaturan kanvas** menampilkan nilai dari state React;
  keadaan hasil solver hidup di atribut DOM komponen (konsisten dengan
  perilaku klik manual komponen).
