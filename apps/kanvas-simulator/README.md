# Aplikasi Kanvas Simulator

Aplikasi **React + Vite** Electric Circuits Simulator: pengguna menaruh
material dari palet, menggesernya di papan kanvas bebas, mengaturnya lewat
panel kiri bawah + dial nilai, dan menyambungkan kabel **lewat skun**
(klik dua kali skun untuk mengeluarkan kabel, klik skun tujuan untuk
menyambung; kabel tidak bisa langsung ke baut).

## Struktur

- `src/main.jsx` — React root; mengimpor registrasi semua Web Component
  dari `packages/komponen-listrik/` dan CSS bersama dari
  `apps/simulasi-statis/`.
- `src/App.jsx` — merender kanvas perakit.
- `src/canvas/CircuitCanvas.jsx` (+ `.css`) — papan kanvas (viewport
  pan/zoom/pinch, snap grid), palet komponen & contoh, kabel antar-skun,
  panel pengaturan, dial nilai, dan bottom bar simulasi.
- `src/components/KomponenListrik.jsx` — wrapper JSX untuk material
  listrik (`PlnMeter`, `MCCB`, `Motor3Phase`, `LedBulbFitting`,
  `ForkSkunLug`, dan seterusnya).

Materialnya tetap Web Components yang sama dari
`packages/komponen-listrik/`; solver panel berada di halaman statis
`apps/simulasi-statis/`. Hasil build aplikasi ini yang ter-deploy ke
GitHub Pages oleh GitHub Actions.
