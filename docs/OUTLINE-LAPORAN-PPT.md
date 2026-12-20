# Panduan Penyusunan Laporan & Kerangka Slide PPT — VERISAKA

Dokumen ini berisi **struktur bab Laporan Akhir** dan **kerangka 12 slide PowerPoint / Google Slides** siap pakai untuk pengumpulan dan presentasi tugas mata kuliah Keamanan Informasi. Seluruh materi mengacu langsung pada fakta terverifikasi di repositori **VERISAKA (Web Murni)**.

---

## Bagian A: Struktur Rekomendasi Laporan Tertulis

| Bab | Judul Bab | Referensi Sumber di Repositori |
| :--- | :--- | :--- |
| **Bab I** | **Pendahuluan** (Latar Belakang 5 Pilar ISO/IEC 27001, Rumusan Masalah, Tujuan, Ruang Lingkup Web Murni) | `README.md`, `PRD.md` (Bagian 1 & 4) |
| **Bab II** | **Landasan Teori** (ISO/IEC 27001, CIA Triad, RBAC, SHA-256, CSP, App Check / reCAPTCHA Enterprise) | `docs/ARSITEKTUR-KEAMANAN.md` (Bagian 2, 4, 5) |
| **Bab III** | **Perancangan Sistem & Arsitektur Keamanan** (5 Diagram/Flowchart Mermaid, Peta Seluruh Berkas, Alur Data End-to-End, Skema 3 Koleksi Firestore, Desain Aturan *Default-Deny*) | `docs/PANDUAN-ARSITEKTUR-DAN-ALUR-KODE.md`, `docs/ARSITEKTUR-KEAMANAN.md` (Bagian 3), `firebase-blueprint.json`, `firestore.rules` |
| **Bab IV** | **Implementasi & Pengujian Keamanan** (Antarmuka 20 Soal A–E, Segel SHA-256 V2, Sesi `browserSessionPersistence`, App Check Fraud Defense, Hasil 19/19 Unit Test & 5 Kelompok Rules Test, Analisis Keterbatasan Jujur) | `docs/ARSITEKTUR-KEAMANAN.md` (Bagian 4–8), `tests/data-scoring.test.js`, `tests/firestore.rules.test.js` |
| **Bab V** | **Kesimpulan & Saran Pengembangan** (Ringkasan Kontrol Aktif + Rekomendasi Cloud Functions, Enforce App Check, dan Firebase Hosting) | `docs/ARSITEKTUR-KEAMANAN.md` (Bagian 7) |

---

## Bagian B: Kerangka Presentasi (12 Slide PPT)

### Slide 1 — Judul Presentasi
- **Judul:** VERISAKA — Aplikasi Web Verifikasi 5 Pilar Keamanan Informasi Berbasis ISO/IEC 27001
- **Subjudul:** Implementasi Keamanan Berlapis (*Defense-in-Depth*) pada Arsitektur Web SPA Murni
- **Isi:** Nama Mahasiswa / Kelompok, NIM, Mata Kuliah, Dosen Pengampu, Tahun, dan tautan repositori publik / GitHub Pages.

### Slide 2 — Latar Belakang & Masalah
- **Poin Inti:**
  - Evaluasi kematangan keamanan informasi sering dilakukan manual lewat spreadsheet yang rawan manipulasi data dan tidak terstandar.
  - Diperlukan sistem evaluasi mandiri berbasis **5 Pilar ISO/IEC 27001** (*Kebijakan Keamanan*, *Akses & Password*, *Keamanan Data & Backup*, *Keamanan Fisik*, *Penanganan Insiden*) yang aman, transparan, dan dapat diaudit.
- **Visual Disarankan:** Ikon 5 Pilar *Saka Guru* + logo VERISAKA (`web/verisaka-logo.png`).

### Slide 3 — Arsitektur Sistem & Teknologi (Web Murni)
- **Poin Inti:**
  - **Frontend:** HTML5 + CSS3 Modular (*VERISAKA Emerald*) + Vanilla JS ES Modules (tanpa bundler, di-host di GitHub Pages).
  - **Layanan Cloud:** Firebase Authentication (Email+Password & Google), Cloud Firestore (Named Database), dan Firebase App Check (reCAPTCHA Enterprise).
  - **Kriptografi Lokal:** Web Crypto API (`crypto.subtle`) untuk segel integritas **SHA-256 V2**.
- **Visual Disarankan:** Salin diagram arsitektur & peta ketergantungan modul Mermaid dari `docs/PANDUAN-ARSITEKTUR-DAN-ALUR-KODE.md`.

### Slide 4 — Alur Data End-to-End (Awal hingga Kembali ke Awal)
- **Poin Inti (Ringkas 6 Langkah):**
  1. **Masuk / Daftar** + Gerbang Verifikasi Email wajib (`email_verified == true`).
  2. **Beranda** memuat profil & riwayat via *listener* real-time berbatas kuota.
  3. **Kuesioner 20 Soal A–E** (bobot 20–100 disembunyikan) + auto-draft `sessionStorage`.
  4. **Konfirmasi Final** → hitung skor + segel **SHA-256 V2** → simpan *immutable* ke Firestore.
  5. **Laporan Hasil** → verifikasi ulang hash *constant-time* + grafik 5 pilar + ekspor **PDF A4**.
  6. **Kembali ke Beranda** untuk audit baru atau **Logout / Idle Timeout 15 Menit** → kembali ke `#/masuk`.

### Slide 5 — Keamanan Autentikasi & Sesi (Lapisan 1)
- **Poin Inti:**
  - Kebijakan kata sandi 4 aturan (min. 8 karakter, huruf besar, huruf kecil, angka) + cek konfirmasi sandi *live*.
  - Verifikasi email wajib sebelum akses data apa pun.
  - Reset kata sandi **anti-enumerasi** (pesan netral + jeda 60 detik).
  - **Persistensi Sesi Tab (`browserSessionPersistence`):** menutup tab atau Chrome otomatis mengakhiri sesi Pengguna & Admin.
  - **Idle Session Guard 15 Menit Lintas Refresh:** peringatan hitung mundur menit ke-14; *timestamp* aktivitas disimpan di `sessionStorage` sehingga menekan `F5` tidak me-reset timer idle dan langsung memaksa keluar bila ≥ 15 menit (draft tab aktif tetap aman).
- **Visual Disarankan:** Tangkapan layar halaman Masuk (`#/masuk`) tanpa data akun pribadi.

### Slide 6 — Otorisasi & Keamanan Basis Data (`firestore.rules`) (Lapisan 2)
- **Poin Inti:**
  - Kebijakan **Default-Deny** (`allow read, write: if false`) untuk semua jalur tak terdaftar.
  - **RBAC Tanpa Email Hardcoded:** peran `admin` murni dari `users/{uid}.role`; pendaftar baru wajib `role == "pengguna"` (anti-eskalasi peran).
  - **Isolasi PII:** pengguna hanya dapat membaca profil dan riwayat penilaiannya sendiri.
  - **Audit Trail Immutable & Validasi Terukur:** `assessments` melarang `update` (`allow update: if false`), memvalidasi **5 pilar** `skorDomain` (`0–100`) dan pemeriksaan jawaban O(1) berbatas ekspresi CEL (`isValidAnswersListBounded`), serta mewajibkan segel SHA-256 64-hex.

### Slide 7 — Integritas Kriptografi `VERISAKA-SHA256-V2` (Lapisan 3)
- **Poin Inti:**
  - Mengikat seluruh snapshot laporan (`userId`, `userNama`, `sealedAtMillis`, `skorTotal`, `tingkat`, `skorDomain`, dan 20 rincian jawaban/rekomendasi) menjadi digest 64-hex SHA-256.
  - Diverifikasi ulang saat dokumen dibuka menggunakan pembandingan *constant-time*.
  - Perubahan 1 huruf pada rekomendasi atau 1 angka pada skor langsung memicu status **Terdeteksi Perubahan Data**.
- **Visual Disarankan:** Tangkapan layar kartu Segel Integritas SHA-256 V2 pada halaman Hasil (`#/hasil/:id`).

### Slide 8 — Proteksi Klien, Anti-XSS & Firebase App Check (Lapisan 4)
- **Poin Inti:**
  - **Anti-XSS & Ketahanan Klien:** 100% pembuatan DOM menggunakan `document.createElement` + `textContent` (nol `innerHTML`, nol skrip *inline*), router hash tahan URL *percent-encoding* rusak, serta penolakan skor `NaN` & opsi *draft* tak resmi.
  - **CSP Ber-Origin Spesifik & Isolasi Uji:** `connect-src` dibatasi hanya ke endpoint spesifik Firebase & reCAPTCHA (tanpa wildcard luas), serta berkas uji dipisahkan ke `tests/` di luar folder publik `web/`.
  - **Firebase App Check (Fraud Defense):** integrasi `ReCaptchaEnterpriseProvider` berjalan *invisible* di latar belakang dengan API Key Web terpisah dari Android.
  - **Bukti Nyata:** **Cloud Firestore** telah beroperasi pada mode **Enforced** di Firebase App Check dengan token reCAPTCHA Enterprise terverifikasi di domain produksi `arif25-oss.github.io`.
- **Visual Disarankan:** Tangkapan layar grafik App Check Firebase Console (pastikan tidak menampilkan kredensial rahasia).

### Slide 9 — Transparansi Repositori Publik (Kunci Publik vs Rahasia)
- **Poin Inti:**
  - Mengapa `firebaseConfig.apiKey` dan *reCAPTCHA Site Key* boleh berada di repo publik? Karena keduanya **pengenal klien publik**, bukan rahasia server.
  - Keamanan ditegakkan di server oleh **Firestore Rules**, **pembatasan HTTP Referrer**, dan **App Check**.
  - Audit repositori memastikan **0** *Secret Key*, **0** *Service Account*, **0** berkas `.env`, dan **0** email/data pribadi pengguna nyata.

### Slide 10 — Bukti Pengujian Otomatis & Demo Singkat
- **Poin Inti (Data Faktual):**
  - `npm run lint` → **26 berkas JavaScript** (`server.mjs`, `web/`, dan `tests/`) lulus pemeriksaan sintaks.
  - `npm test` → **19/19 unit test lulus** di `tests/data-scoring.test.js` (20 soal A–E, skor, kebijakan sandi, deteksi *tampering* SHA-256 V2/V1/LEGACY, audit konsistensi matematis, Hash Router + URL rusak, anti-`NaN`, penolakan opsi *draft* palsu, jeda submit 30d, pagination merge Admin, serta timer sesi idle lintas *refresh*).
  - `npm run test:rules` (`tests/firestore.rules.test.js`) → **5 kelompok skenario keamanan Rules** (akses anonim/unverified, isolasi PII & anti-eskalasi, CRUD bank soal, *immutability* penilaian, serta validasi 5 pilar & pemeriksaan jawaban berbatas ekspresi CEL).
- **Catatan Demo:** Tunjukkan alur singkat login → 20 soal A–E → hasil + segel SHA-256 V2 → pratinjau cetak PDF A4.

### Slide 11 — Analisis Keterbatasan Jujur (*Threat Model*) & Saran
- **Poin Inti (Menunjukkan Kedewasaan Analisis Keamanan):**
  1. **Skor & hash dihitung di klien (SPA statis):** dimitigasi oleh validasi skema/rentang, audit matematis ganda & *immutability* di `firestore.rules`; disarankan migrasi kalkulasi ke **Cloud Functions** untuk produksi skala organisasi.
  2. **App Check Authentication masih mode *Monitoring*:** **Cloud Firestore** sudah **Enforced**, sedangkan Authentication dapat dinaikkan ke **Enforce** setelah periode pemantauan lintas browser stabil.
  3. **GitHub Pages tidak mendukung custom HTTP Headers:** header keamanan penuh (`Permissions-Policy`, `nosniff`, `COOP`) aktif di `server.mjs`, disarankan menggunakan **Firebase Hosting / Cloudflare Pages** bila memerlukan kontrol header produksi penuh.

### Slide 12 — Kesimpulan & Tanya Jawab
- **Poin Inti:**
  - VERISAKA Web Murni telah menerapkan keamanan berlapis (*Auth + Verifikasi Email + RBAC Default-Deny + Anti-XSS/CSP + SHA-256 V2 Immutable + App Check*).
  - Seluruh klaim dalam laporan dan presentasi dapat diverifikasi langsung melalui kode sumber terbuka dan pengujian otomatis pada repositori.

---

## Bagian C: Antisipasi Pertanyaan Dosen (Q&A Berbasis Fakta)

1. **Dosen:** *"Kenapa API Key Firebase terlihat di GitHub? Bukankah itu kebocoran kredensial?"*
   - **Jawaban Faktual:** Untuk Firebase Web SDK, `apiKey` bukan rahasia (*secret*) melainkan pengenal proyek publik yang selalu terlihat di browser pengguna mana pun. Keamanan tidak bertumpu pada menyembunyikan `apiKey`, melainkan pada **Firestore Security Rules** (yang menolak semua akses tanpa token autentikasi terverifikasi), **HTTP Referrer restriction** di Google Cloud, dan **Firebase App Check**. Yang tidak boleh ada di repo adalah *Service Account JSON* atau *Secret Key*, dan repositori ini telah diaudit nol kebocoran rahasia.
2. **Dosen:** *"Kalau penghitungan skor dan SHA-256 dilakukan di browser, apakah pengguna bisa mengakali skor lewat Inspect Element?"*
   - **Jawaban Jujur:** Secara teoritis, karena ini arsitektur SPA statis tanpa backend sendiri, pengguna mahir bisa memanipulasi payload sebelum tombol simpan dikirim—namun `firestore.rules` tetap menolak jika format hash salah, skor di luar `0–100`, kategori `tingkat` tidak cocok dengan `skorTotal`, atau waktu segel berada di luar jendela toleransi (`-24 jam` s.d. `+1 jam`); dan setelah tersimpan dokumen bersifat *immutable* (`allow update: if false`). Untuk menutup celah manipulasi pra-simpan sepenuhnya, tahap pengembangan berikutnya adalah memindahkan kalkulasi skor dan penandatanganan hash ke **Cloud Functions**.
3. **Dosen:** *"Bagaimana bukti kalau Firebase App Check benar-benar jalan padahal tidak muncul kotak centang captcha?"*
   - **Jawaban Faktual:** Integrasi menggunakan **reCAPTCHA Enterprise** via `ReCaptchaEnterpriseProvider` pada Firebase App Check v11 yang memang berjalan *invisible* (elemennya disembunyikan di DOM oleh SDK Firebase). Buktinya tervalidasi langsung di **Firebase Console → App Check**, di mana **Cloud Firestore** sudah berjalan pada mode **Enforced** dengan token terverifikasi pada domain produksi `arif25-oss.github.io`, serta *Verified requests* tercatat aktif saat login dan penyimpanan kuesioner.
4. **Dosen:** *"Bagaimana peran Admin ditentukan agar mahasiswa lain tidak bisa mendaftar langsung menjadi Admin?"*
   - **Jawaban Faktual:** Pada `firestore.rules` baris `users/{userId}`, aturan `allow create` secara eksplisit mengunci `request.resource.data.role == 'pengguna'` dan aturan `allow update` bagi pemilik akun menolak perubahan field `role`. Tidak ada email admin yang di-*hardcode* di kode; promosi Admin hanya bisa dilakukan langsung melalui Firebase Console.
