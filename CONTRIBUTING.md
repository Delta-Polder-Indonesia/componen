# Panduan Kontribusi

## Struktur repo

```
apps/
  kanvas-simulator/    aplikasi kanvas perakit (React + Vite)
  simulasi-statis/     halaman simulasi statis + solver netlist
packages/
  komponen-listrik/    Web Components material listrik (satu file per komponen)
tests/                 tes otomatis regresi
docs/                  audit & rencana pengembangan
.github/workflows/     CI dan deploy GitHub Pages
```

## Alur kerja

- Kerjakan perubahan di branch `arena/044c56aa-componen`, lalu usulkan
  lewat pull request ke `main`. Jangan commit langsung ke `main`.
- Semua job CI harus hijau sebelum merge: tes otomatis, build aplikasi,
  validasi sintaks, dan pemeriksaan identitas commit.
- Perubahan tampilan UI wajib menyertakan screenshot pada deskripsi PR.

## Identitas commit (wajib)

Setiap commit **harus** memakai identitas user repo:

```
Delta-Polder-Indonesia <159487648+Delta-Polder-Indonesia@users.noreply.github.com>
```

Commit dengan identitas agent/bot (mengandung kata `agent`, `arena`,
`bot`, `copilot`, `chatgpt`, `claude`, `assistant`, `automation`) **dilarang**
dan ditolak oleh CI. Gerbang lokal yang sama tersedia di
`.githooks/pre-commit` — aktifkan sekali per clone:

```
git config core.hooksPath .githooks
```

## Konvensi pesan commit

Bahasa Indonesia, satu baris imperatif singkat, diawali kata kerja atau
benda yang diubah. Contoh dari riwayat repo:

- `Skun menempel ikut bergerak saat komponen pemilik baut digeser`
- `Panel kiri full sampai bawah; bottom bar mulai dari tepi kanannya`
- `CI lengkap: npm test, npm run build, validasi sintaks, gerbang identitas commit user`
