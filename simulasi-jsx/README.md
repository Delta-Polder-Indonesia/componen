# Simulasi Listrik — Versi JSX/React

Folder ini adalah versi **JSX/React** yang meniru Electric Circuits Simulator:
pengguna merakit listrik sendiri di kanvas bebas.

- `src/canvas/CircuitCanvas.jsx` (+ `.css`) — papan kanvas, palet material, komponen yang dapat digeser,
  titik sekrup terminal, kabel antar-sekrup, preset, dan daftar kabel terpasang.
- `src/components/KomponenListrik.jsx` — wrapper JSX untuk material listrik (`PlnMeter`, `MCCB`, `Motor3Phase`, `ELCB`, `ControlPSU`, dan seterusnya).
- `src/main.jsx` — React root; mengimpor registrasi Web Components lama dan CSS simulasi.

Cara merakit: klik material di palet untuk menaruhnya di kanvas, seret langsung dari
badan komponennya, lalu klik lubang sekrup terminal pertama dan lubang sekrup tujuan. Kabel
dapat dilepas dari daftar “Kabel Terpasang” atau dengan mengklik kabelnya di papan.

Material listriknya masih memakai Web Components yang sama dari folder `components/`.
Halaman HTML statis lama di `../simulasi/index.html` dipertahankan sebagai simulasi
solver tetap dan sebagai dasar uji regresi jsdom.

## Menjalankan

```bash
cd simulasi-jsx
npm install
npm run dev
```

Lalu buka URL Vite yang ditampilkan terminal (default: `http://localhost:5173/`).

Build produksi:

```bash
npm run build
npm run preview
```

## Catatan

- Tambahkan material listrik baru sebagai Web Component di `components/`, lalu bungkus/pakai dari JSX bila perlu.
- Titik sekrup di kanvas diukur dari elemen `[data-terminal]` pada shadow DOM komponen; terminal logis tanpa elemen DOM memakai titik cadangan.
