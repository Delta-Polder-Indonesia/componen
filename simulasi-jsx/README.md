# Simulasi Listrik — Versi JSX/React

Folder ini adalah konversi halaman `simulasi/index.html` ke **JSX/React**.
Struktur halamannya sekarang ditulis sebagai komponen JSX:

- `src/App.jsx` — panel Daya, Kontrol, Kabel Bebas, Rumah, Mode Belajar, dan Monitor.
- `src/KomponenListrik.jsx` — wrapper JSX untuk material listrik (`PlnMeter`, `MCCB`, `Motor3Phase`, `ELCB`, `ControlPSU`, dan seterusnya).
- `src/main.jsx` — React root; mengimpor registrasi Web Components lama dan CSS simulasi.

Material listriknya masih memakai Web Components yang sama dari folder `components/`, sehingga kontrak terminal/event dan mesin solver yang sudah teruji tidak berubah. `simulasi/simulasi.js`, `adapter.js`, `netlist.js`, dan `kabel-bebas.js` dimuat setelah DOM React terpasang. Halaman HTML statis lama di `../simulasi/index.html` dipertahankan sebagai fallback dan tetap menjadi dasar uji regresi jsdom.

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
- Jangan mengubah ID elemen pada JSX tanpa menyesuaikan `simulasi.js`, karena solver/skenario lama membaca elemen berdasarkan ID tersebut.
