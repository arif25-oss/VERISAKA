# Suite Pengujian Otomatis VERISAKA

Folder `tests/` menyimpan seluruh berkas pengujian otomatis untuk aplikasi **VERISAKA — Web Murni** secara terpisah dari direktori publik `web/`. Pemisahan ini memastikan berkas uji tetap terdokumentasi dan dapat dijalankan ulang kapan saja di repositori publik, tanpa ikut terpublikasi ke situs produksi GitHub Pages maupun dilayani oleh `server.mjs`.

## Daftar Berkas Uji

| Berkas | Jenis Pengujian | Cakupan Utama |
| --- | --- | --- |
| `tests/data-scoring.test.js` | Unit Test (`node:test`) — **19 skenario** | Pengelompokan tingkat kematangan, integritas 20 soal A–E pada 5 pilar, mesin hitung skor & opsi kustom, pengelompokan rekomendasi, kebijakan kata sandi, validasi input & sanitasi teks, segel integritas kriptografi `VERISAKA-SHA256-V2` + deteksi *tampering* + audit konsistensi matematis (termasuk deteksi hash palsu) + kompatibilitas V1/LEGACY, pemetaan rute hash, ketahanan `decodeURIComponent` terhadap URL rusak, penolakan nilai `NaN`/`Infinity`, penolakan opsi/skor palsu dari *draft* lokal, jeda anti-submit ganda 30 detik, *pagination merge* Admin, serta evaluasi & persistensi *timestamp* sesi idle lintas *refresh*. |
| `tests/firestore.rules.test.js` | Security Rules Test (`@firebase/rules-unit-testing`) — **5 kelompok skenario** | Penolakan pengguna anonim & belum verifikasi email, pengikatan email token & larangan *self-admin* pada koleksi `users`, isolasi PII, CRUD bank soal khusus Admin (`2–5` opsi & batas nilai), kewajiban segel `integrityHash` + jendela anti-*backdate* `sealedAtMillis` & sifat *immutable* pada koleksi `assessments`, serta validasi 5 pilar `skorDomain` dan pemeriksaan jawaban O(1) berbatas ekspresi CEL (`isValidAnswersListBounded`). |

## Cara Menjalankan

### 1. Pengujian Unit & Pemeriksaan Sintaks / Build (Tanpa Dependensi Eksternal)
```bash
npm test          # Menjalankan 19 pengujian unit di tests/data-scoring.test.js
npm run lint      # Memeriksa sintaks seluruh 26 berkas JS (server.mjs, web/, dan tests/)
npm run build     # Menjalankan lint + verifikasi kelengkapan aset produksi web/
```

### 2. Pengujian Aturan Keamanan Firestore (Dengan Firebase Emulator)
Pasang paket uji emulator secara lokal (tanpa mengubah `package.json`), pastikan Firestore Emulator aktif pada port `8085`, lalu jalankan:
```bash
npm install --no-save @firebase/rules-unit-testing
FIRESTORE_EMULATOR_HOST="127.0.0.1:8085" npm run test:rules
```
