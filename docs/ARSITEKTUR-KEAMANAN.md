# Arsitektur Keamanan & Alur Data Sistem — VERISAKA (Web Murni)

Dokumen teknis ini disusun sebagai **referensi faktual** untuk penyusunan laporan mata kuliah Keamanan Informasi. Seluruh komponen, aturan, angka, dan mekanisme di bawah ini bersumber langsung dari kode sumber aktif aplikasi **Web Murni (`web/`)**, **`firestore.rules`**, **`server.mjs`**, dan hasil pengujian otomatis dalam repositori ini—tanpa klaim rekayasa. Untuk diagram visual Mermaid lengkap, peta seluruh berkas (*dari apa ke mana*), dan bedah potongan kode nyata, lihat [`docs/PANDUAN-ARSITEKTUR-DAN-ALUR-KODE.md`](./PANDUAN-ARSITEKTUR-DAN-ALUR-KODE.md).

---

## 1. Ringkasan Sistem & Ruang Lingkup

- **Nama Sistem:** VERISAKA (*Verification / Veritas* + *Saka Guru*) — Aplikasi Web Verifikasi 5 Pilar Keamanan Informasi berbasis **ISO/IEC 27001**.
- **Ruang Lingkup Pembahasan:** Implementasi **Aplikasi Web Murni (`web/`)** pada cabang `main` yang berjalan sebagai *Single-Page Application* (SPA) statis di browser Desktop maupun Mobile dan dipublikasikan melalui GitHub Pages. *(Berkas proyek Android terdahulu disimpan utuh sebagai arsip pada cabang terpisah `archive/android-native` dan tidak dibahas sebagai bagian dari layanan Web aktif).*
- **Domain Evaluasi (5 Pilar × 4 Soal Bawaan = 20 Soal Pilihan Ganda A–E):**
  1. Kebijakan Keamanan (`default_01`–`default_04`)
  2. Akses dan Password (`default_05`–`default_08`)
  3. Keamanan Data dan Backup (`default_09`–`default_12`)
  4. Keamanan Fisik (`default_13`–`default_16`)
  5. Penanganan Insiden (`default_17`–`default_20`)

---

## 2. Bahasa Pemrograman, Format Data & Protokol

| Lapisan | Teknologi / Bahasa | Peran dalam Sistem |
| :--- | :--- | :--- |
| **Struktur & Tampilan** | HTML5 Semantik + CSS3 Modular (`web/styles/`) | Kerangka halaman, sistem desain *flat arsitektural* *VERISAKA Emerald* (WCAG AA `#047857`, tanpa `--shadow-card`), tata letak responsif Desktop (`>= 1024px`) & Mobile (`<= 1023px`), serta `@media print` PDF A4. |
| **Logika Klien** | Vanilla JavaScript (ES Modules, tanpa bundler) | Manajemen state, autentikasi, perenderan DOM aman, router hash tahan URL rusak, skor anti-`NaN`/anti-opsi palsu, dan verifikasi SHA-256. |
| **Kriptografi Browser** | Web Crypto API (`crypto.subtle`) | Perhitungan digest SHA-256 kanonis `VERISAKA-SHA256-V2` secara native di browser. |
| **Pertukaran & Penyimpanan Data** | JSON, Document NoSQL (Cloud Firestore), `sessionStorage`, `localStorage` | Dokumen koleksi `users`, `questions`, `assessments`; sesi auth (`browserSessionPersistence`), auto-draft & timestamp idle per UID (`sessionStorage`); preferensi tema (`localStorage`). |
| **Autentikasi & Atestasi** | Firebase Auth (`initializeAuth` + `browserSessionPersistence`, JWT ID Token, OAuth 2.0 Google) + Firebase App Check (reCAPTCHA Enterprise) | Verifikasi identitas pengguna (`email_verified == true`), sesi terikat tab (auto-logout saat browser ditutup), dan atestasi permintaan klien anti-bot. |
| **Otorisasi Server-Side** | Firestore Security Rules v2 (CEL — *Common Expression Language*) | Kontrol akses *default-deny*, isolasi PII, validasi 5 pilar & pemeriksaan jawaban O(1) (`isValidAnswersListBounded`, jauh di bawah batas 1.000 ekspresi CEL Firestore), jendela waktu segel (-24 jam s.d. +10 menit), serta *immutability* hasil audit. |
| **Server Lokal & Pengujian** | Node.js v20+ (`server.mjs`, `tests/`, `node:test`, `@firebase/rules-unit-testing`) | Server pengembang lokal ber-header keamanan, 19 unit test logika (`tests/data-scoring.test.js`), dan 5 kelompok uji emulator Firestore (`tests/firestore.rules.test.js`) terisolasi di luar `web/`. |
| **CI/CD Publikasi** | YAML (`.github/workflows/deploy-web.yml`) | Gerbang kualitas wajib (`npm run build` + `npm test`) sebelum publikasi otomatis folder `web/` ke GitHub Pages dengan izin *least-privilege*. |

---

## 3. Alur Data Lengkap (Dari Awal hingga Akhir & Kembali ke Awal)

```text
[1. Buka URL Web]
        │
        ▼
[2. Pra-Render & Boot]
   • web/js/theme-init.js baca preferensi tema (localStorage, tanpa FOUC)
   • web/firebase-config.js inisialisasi Firebase App + App Check (reCAPTCHA Enterprise)
   • web/app.js pasang onAuthStateChanged() → tampilkan Boot Screen
        │
        ├─ Belum Login ──────────────────► [3a. Layar Masuk / Daftar (#/masuk)]
        │                                     • Email+Sandi (4 aturan + cek konfirmasi live)
        │                                     • Google Sign-In Popup / Reset Sandi anti-enumerasi
        │                                     │
        ├─ Login & email_verified == false ──► [3b. Gerbang Verifikasi Email (#/verifikasi)]
        │                                     • Akses Firestore ditolak hingga email terverifikasi
        │                                     │
        └─ Login & email_verified == true ───► [4. Sinkronisasi Profil & Data Awal]
                                              • Baca/buat users/{uid} (role default: "pengguna")
                                              • Pasang listener real-time Firestore berbatas kuota:
                                                questions (limit 50), assessments (limit 50),
                                                serta rekap (100) & users (200) khusus Admin
                                              • Aktifkan Idle Session Guard 15 menit
                                              │
                                              ▼
                                      [5. Beranda (#/beranda)]
                                        • Ringkasan skor terakhir, pilar terkuat/terlemah,
                                          indikator Lanjutkan Draft, dan riwayat audit
                                              │
                                              ▼ (Klik "Mulai Penilaian" / "Lanjutkan Draft")
                                      [6. Kuesioner 5 Pilar (#/kuesioner)]
                                        • 20 soal pilihan ganda A-E (skor opsi disembunyikan)
                                        • Setiap klik: Targeted DOM Patch + Auto-Save Draft
                                          ke sessionStorage (hanya {key, label, score})
                                        • Penjaga beforeunload aktif selama draft belum tersimpan
                                              │
                                              ▼ (Terjawab 100% → Klik "Simpan & Hitung Skor")
                                      [7. Konfirmasi Final & Penyegelan SHA-256 V2]
                                        • Modal Konfirmasi Final memperingatkan sifat permanen
                                        • computeAssessment(): hitung skor per domain & total
                                        • computeAssessmentIntegrityHash(): hitung digest SHA-256 V2
                                          atas payload kanonis + sealedAtMillis
                                        • setDoc(doc(collection(db, "assessments")), payload):
                                          divalidasi oleh firestore.rules (wajib hash 64-hex,
                                          rentang skor, seluruh butir jawaban, & konsistensi tingkat)
                                        • Hapus draft di sessionStorage
                                              │
                                              ▼
                                      [8. Halaman Hasil & Laporan (#/hasil/:id)]
                                        • Verifikasi ulang SHA-256 secara constant-time
                                        • Cincin skor, grafik 5 pilar, rekomendasi skor < 100
                                        • Opsi Cetak / Simpan PDF A4 (@media print)
                                              │
                                              ▼
                                      [9. Kembali ke Awal (Siklus Berulang)]
                                        • Kembali ke Beranda (#/beranda) untuk audit baru, ATAU
                                        • Keluar manual / Idle timeout 15 menit → signOut(),
                                          putus seluruh listener Firestore, kembali ke #/masuk
```

---

## 4. Arsitektur Keamanan Berlapis (Pemetaan CIA Triad)

### A. Kerahasiaan (*Confidentiality*)
1. **Isolasi PII pada `users/{userId}`:** Pengguna biasa hanya dapat membaca dokumen profil miliknya sendiri (`request.auth.uid == userId`). Permintaan daftar seluruh akun (`allow list`) hanya diizinkan untuk `isAdmin()`.
2. **Isolasi Riwayat pada `assessments/{assessmentId}`:** Baik `get` maupun `list` dibatasi pada pemilik dokumen (`resource.data.userId == request.auth.uid`) atau `isAdmin()`.
3. **Gerbang Verifikasi Email Wajib:** Fungsi `isSignedIn()` di `firestore.rules` mensyaratkan `request.auth != null && request.auth.token.email_verified == true`. Akun yang belum memverifikasi email tidak dapat membaca bank soal maupun menyimpan penilaian.
4. **Anti-Enumerasi Akun:** Fitur *Lupa Kata Sandi* menampilkan pesan netral yang sama baik email terdaftar maupun tidak, dilengkapi jeda (*cooldown*) 60 detik.
5. **Pengurangan Jejak Data Lokal:** `sessionStorage` hanya menyimpan *draft* `{ key, label, score }` serta angka *timestamp* aktivitas idle per UID (tanpa token autentikasi, email, atau nama lengkap) dan dibersihkan otomatis saat keluar atau menutup tab.
6. **Persistensi Sesi Tab (`browserSessionPersistence`) & Penjaga Sesi Idle 15 Menit Lintas Refresh:** `web/firebase-config.js` menginisialisasi Firebase Auth dengan `browserSessionPersistence` sehingga menutup tab atau browser Chrome secara otomatis mengakhiri sesi Pengguna maupun Admin. Selama tab terbuka, sistem memaksa keluar otomatis setelah 15 menit tanpa aktivitas (peringatan hitung mundur menit ke-14) dan menyimpan *timestamp* aktivitas terakhir di `sessionStorage` sehingga *refresh* halaman (`F5`) tidak me-reset timer dan langsung memaksa keluar bila batas 15 menit telah terlewati.

### B. Integritas (*Integrity*)
1. **Penyegelan Kriptografi `VERISAKA-SHA256-V2` & Verifikasi Matematis Ganda:**
   - Saat hasil penilaian dibuat, browser membangun string payload kanonis dipisahkan baris baru (`\n`):
     `VERISAKA-SHA256-V2\nuid=<userId>\nnama=<userNama>\nsealedAt=<sealedAtMillis>\nskor=<skorTotal>\ntingkat=<tingkat>\ndomains=<urut>\nanswers=<urut_lengkap>`
   - Digest dihitung menggunakan `crypto.subtle.digest("SHA-256", bytes)` menghasilkan 64 karakter heksadesimal huruf kecil.
   - Saat halaman hasil dibuka, hash dihitung ulang dan dibandingkan dengan `integrityHash` tersimpan secara *constant-time* (XOR tiap karakter) **sekaligus** diaudit konsistensi matematisnya (`verifyAssessmentMathConsistency`: rata-rata skor tiap jawaban ↔ skor 5 pilar ↔ skor total ↔ kategori tingkat) untuk mendeteksi manipulasi nilai sekecil apa pun.
2. **Audit Trail *Immutable* & Validasi Menyeluruh di Server (`firestore.rules`):**
   - Koleksi `assessments` menerapkan `allow update: if false;` — bahkan akun **Admin sekalipun tidak dapat mengubah** skor atau jawaban setelah penilaian disegel.
   - Aturan `isValidNewAssessmentBody()` memverifikasi kesesuaian matematis kategori tingkat (`< 40` Rendah, `40–69.9` Sedang, `>= 70` Tinggi), validasi **seluruh 5 pilar** `skorDomain` (`isValidDomainScores`, maks 10 pilar, masing-masing `0..100`), validasi jawaban berbatas ekspresi CEL (`isValidAnswersListBounded`: validasi penuh elemen awal, perwakilan 5 pilar, dan elemen akhir agar tetap jauh di bawah batas 1.000 ekspresi Firestore), format `integrityHash` (`^[a-f0-9]{64}$`), dan keabsahan `sealedAtMillis` (-24 jam s.d. +10 menit dari `request.time`).
3. **Anti-Eskalasi Peran (*Privilege Escalation Prevention*):**
   - Saat `create` profil di `users/{uid}`, `firestore.rules` mewajibkan `role == 'pengguna'` dan `email` cocok dengan token autentikasi (`matchesAuthEmail`).
   - Saat `update` profil sendiri, pengguna hanya dapat mengubah `nama`, `email` (harus cocok token), dan `updatedAt`; perubahan `role` ditolak server.
   - Tidak ada alamat email admin yang ditanamkan (*hardcoded*) di kode maupun aturan keamanan; seluruh handler aksi Admin di `web/app.js` juga dilengkapi pemeriksaan peran eksplisit (*defense-in-depth*).
4. **Anti-XSS, CSP Spesifik Origin & Ketahanan Input:**
   - Seluruh pembuatan elemen UI menggunakan `document.createElement` + `textContent` / `createTextNode` (`web/js/dom-utils.js`); nol penggunaan `innerHTML`, `outerHTML`, atau `eval`.
   - `web/index.html` menetapkan `<meta http-equiv="Content-Security-Policy">` yang membatasi `connect-src` hanya ke endpoint spesifik proyek Firebase & reCAPTCHA (tanpa wildcard luas `*.googleapis.com`/`*.firebaseio.com`), serta `object-src 'none'`, `base-uri 'self'`, dan `form-action 'self'`.
   - `parseHashRoute()` membungkus `decodeURIComponent` dengan `try/catch` agar URL rusak (`#/hasil/%E0%A4%A`) tidak memicu `URIError` yang mengganggu inisialisasi `Idle Session Guard`, sementara `computeAssessment()` menolak nilai `NaN`/`Infinity` serta opsi *draft* tak resmi di luar bank soal.

### C. Ketersediaan (*Availability*)
1. **Atestasi Anti-Bot (Firebase App Check — Fraud Defense):**
   - `web/firebase-config.js` mengaktifkan `initializeAppCheck` dengan `ReCaptchaEnterpriseProvider` dan `isTokenAutoRefreshEnabled: true` menggunakan Web App ID dan API Key terpisah dari Android (serta pembatasan HTTP Referrer & 25 API Firebase di Google Cloud Console).
   - Widget reCAPTCHA Enterprise bekerja di latar belakang (*invisible*) tanpa mengganggu antarmuka pengguna; **Cloud Firestore** telah beroperasi pada mode **Enforced** di Firebase App Check (sedangkan **Authentication** berada pada mode Monitoring).
2. **Pembatasan Kuota Kueri & Pagination Admin:** Seluruh kueri dan *listener* Firestore menerapkan batas eksplisit (`limit(50)` untuk bank soal & riwayat pengguna termasuk aksi sinkronisasi Admin, `limit(100)` per halaman untuk rekap Admin dengan *pagination* kursor `startAfter()`, dan `limit(200)` untuk direktori akun) agar mencegah lonjakan pembacaan tak terbatas.
3. **Ketahanan Jaringan & Batas Waktu:** Banner status *offline/online* real-time (`theme-network.js`), penyimpanan draft lokal saat jaringan putus, serta *timeout* 15 detik saat menyimpan penilaian agar antarmuka tidak pernah macet permanen.

---

## 5. Pemetaan Terhadap Risiko OWASP Top 10 (Relevan)

| Kategori Risiko OWASP | Mitigasi Terverifikasi di VERISAKA | Bukti Implementasi |
| :--- | :--- | :--- |
| **A01: Broken Access Control** | *Default-deny* catch-all, RBAC `isAdmin()`, isolasi kepemilikan `uid`, blokir update `assessments`, anti-eskalasi `role`, penjaga peran Admin sisi klien, validasi *path traversal* & *dotfile* di `server.mjs`. | `firestore.rules`, `tests/firestore.rules.test.js`, `web/app.js`, `web/js/controllers/`, `server.mjs`. |
| **A02: Cryptographic Failures** | Seluruh komunikasi melalui HTTPS/TLS (Firebase & GitHub Pages); penyegelan integritas SHA-256 V2 via Web Crypto API; nol penyimpanan sandi/token di `localStorage`/`sessionStorage`. | `web/js/core/integrity-crypto.js`, `web/data-scoring.js`, `web/js/draft-router.js`. |
| **A03: Injection (XSS & Input Rusak)** | Nol `innerHTML`/`outerHTML`, seluruh teks di-render via `textContent`, sanitasi panjang & karakter kontrol (`sanitizeText`), validasi ID dokumen `^[a-zA-Z0-9_-]{1,128}$`, `decodeURIComponent` aman di *hash router*, dan CSP ber-origin spesifik. | `web/js/dom-utils.js`, `web/js/draft-router.js`, `web/data-scoring.js`, `web/index.html`. |
| **A05: Security Misconfiguration** | Header keamanan pada `server.mjs` (`nosniff`, `Permissions-Policy`, `COOP`, `Referrer-Policy`), isolasi berkas uji ke `tests/` di luar `web/`, izin *least-privilege* pada workflow GitHub Actions, pemisahan API Key Web vs Android. | `server.mjs`, `tests/`, `.github/workflows/deploy-web.yml`, `web/firebase-config.js`. |
| **A07: Identification & Authentication Failures** | Kebijakan sandi 4 aturan (min. 8 char, huruf besar/kecil, angka), wajib `email_verified == true` secara ketat di klien & server, `browserSessionPersistence` (auto-logout saat tab/browser ditutup), reset sandi anti-enumerasi + cooldown 60 dtk, dan idle logout 15 menit lintas *refresh*. | `web/firebase-config.js`, `web/js/draft-router.js`, `web/js/controllers/session-idle.js`, `web/app.js`, `firestore.rules`. |
| **A08: Software & Data Integrity Failures** | Segel SHA-256 V2 terikat timestamp `sealedAtMillis`, pembandingan *constant-time*, audit matematis ganda, dokumen penilaian *immutable*, validasi 5 pilar & jawaban berbatas CEL di Firestore Rules, penolakan `NaN` & opsi *draft* palsu di klien. | `web/js/core/integrity-crypto.js`, `web/data-scoring.js`, `tests/data-scoring.test.js`, `firestore.rules`, `tests/firestore.rules.test.js`. |

---

## 6. Transparansi Kunci Publik vs Data Sensitif

Pertanyaan yang sering muncul saat meninjau repositori publik berbasis Firebase adalah keberadaan `apiKey` dan *Site Key* di `web/firebase-config.js`. Secara arsitektur resmi Google Cloud & Firebase:

1. **Yang Aman & Memang Publik (Bukan Rahasia):**
   - `firebaseConfig` (`apiKey`, `projectId`, `appId`, `authDomain`) hanya berfungsi sebagai **pengenal proyek** agar browser tahu ke proyek Firebase mana permintaan dikirim.
   - `RECAPTCHA_ENTERPRISE_SITE_KEY` adalah **Site Key publik** (bukan *Secret Key*) yang memang wajib dimuat di browser untuk meminta token atestasi.
   - Perlindungan atas pengenal publik ini ditegakkan oleh tiga lapis: **Firestore Security Rules**, **pembatasan HTTP Referrer** di Google Cloud Credentials, dan **Firebase App Check**.
2. **Yang Dijamin Tidak Ada di Repositori Publik:**
   - Nol *Service Account / Firebase Admin SDK JSON*, nol *reCAPTCHA Secret Key*, nol berkas `.env`, nol keystore Android (`.jks`/`.keystore`), nol data/email pribadi pengguna nyata. Seluruh pola berkas sensitif tersebut juga diblokir di `.gitignore`.

---

## 7. Model Ancaman & Keterbatasan Objektif *(Honest Threat Model)*

Sebagai prinsip kejujuran akademis dalam evaluasi keamanan informasi, berikut keterbatasan aktual arsitektur SPA statis VERISAKA beserta rekomendasi pengembangannya:

1. **Perhitungan Skor & Hash di Sisi Klien:**
   - *Fakta:* Karena aplikasi berjalan 100% statis tanpa backend API/Cloud Functions sendiri, perhitungan skor (`computeAssessment`) dan pembentukan segel (`computeAssessmentIntegrityHash`) dieksekusi di browser.
   - *Risiko Residu:* Pengguna yang memodifikasi skrip di DevTools sebelum menekan simpan secara teoritis dapat menyusun payload jawaban dengan skor buatan yang tetap valid secara skema dan memiliki hash SHA-256 yang cocok dengan payload buatan tersebut.
   - *Mitigasi Saat Ini:* `firestore.rules` tetap memaksa struktur lengkap, batas skor `0–100`, konsistensi `skorTotal`↔`tingkat`, *timestamp* segel valid, kepemilikan `uid`, dan melarang perubahan pasca-simpan (*immutable*).
   - *Rekomendasi Lanjutan:* Memindahkan kalkulasi skor dan penandatanganan HMAC/JWT ke **Cloud Functions / Cloud Run** pada tahap produksi tingkat organisasi.
2. **Status App Check Saat Ini (`Enforced` di Firestore, `Monitoring` di Auth):**
   - *Fakta:* Firebase App Check telah **Enforced** pada **Cloud Firestore** sehingga permintaan database tanpa token reCAPTCHA Enterprise yang sah langsung ditolak di level server Google, sementara **Authentication** masih pada mode Monitoring.
   - *Rekomendasi Lanjutan:* Mengaktifkan mode **Enforce** pada Authentication setelah seluruh alur login/reset sandi lintas browser dipastikan stabil 100%.
3. **Header Keamanan HTTP di GitHub Pages:**
   - *Fakta:* Header respons HTTP (`X-Content-Type-Options`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`, serta opsi `ENFORCE_FRAME_DENY=1` untuk `X-Frame-Options: DENY` & `frame-ancestors 'none'`) hanya dikirim ketika aplikasi dijalankan lewat `server.mjs`. GitHub Pages tidak mendukung kustomisasi header respons HTTP, sehingga pada lingkungan GitHub Pages proteksi browser mengandalkan `<meta http-equiv="Content-Security-Policy">`, `<meta name="referrer">`, dan penjaga *frame-busting* pra-render khusus domain produksi (`web/js/theme-init.js`).
   - *Rekomendasi Lanjutan:* Bila memerlukan kontrol penuh atas HTTP Security Headers di produksi, folder `web/` dapat di-deploy langsung ke **Firebase Hosting** atau **Cloudflare Pages** tanpa mengubah kode aplikasi.

---

## 8. Ringkasan Bukti Pengujian Terverifikasi

| Jenis Pengujian | Perintah | Cakupan & Status Terverifikasi |
| :--- | :--- | :--- |
| **Pemeriksaan Sintaks (Linter)** | `npm run lint` | Memeriksa sintaks seluruh **26 berkas JavaScript** (`server.mjs`, seluruh modul `web/`, dan seluruh berkas uji `tests/`). |
| **Verifikasi Build Statis** | `npm run build` | Memastikan kelengkapan linter + 6 berkas inti (`server.mjs`, `web/index.html`, `web/app.js`, `web/styles/tokens.css`, `web/styles/layout.css`, `web/manifest.json`). |
| **Unit Test Web (`node:test`)** | `npm test` | **19/19 uji lulus** pada `tests/data-scoring.test.js`: batas kematangan, validasi 20 soal A–E terhadap aturan `firestore.rules`, skor 100 Tinggi, rata-rata opsi kustom, pengelompokan rekomendasi, 4 aturan sandi, sanitasi/ID, penyegelan & deteksi *tampering* SHA-256 V2/V1/LEGACY, audit konsistensi matematis (termasuk deteksi hash palsu), Hash Router + ketahanan *percent-encoding* rusak, penolakan `NaN`/`Infinity`, penolakan opsi *draft* tak resmi, jeda anti-submit ganda 30 detik, *pagination merge* Admin, serta persistensi & kedaluwarsa timer sesi idle lintas *refresh*. |
| **Uji Aturan Firestore (Emulator)** | `FIRESTORE_EMULATOR_HOST="127.0.0.1:8085" npm run test:rules` | **5 kelompok skenario keamanan** pada `tests/firestore.rules.test.js`: penolakan *unauthenticated*/*unverified*, isolasi PII & anti-eskalasi peran (`users`), kontrol CRUD Admin & batas 2–5 opsi (`questions`), kewajiban segel SHA-256 V2 + jendela anti-*backdate* `sealedAtMillis` & *immutability* (`assessments`), serta validasi ketat 5 pilar `skorDomain` dan pemeriksaan jawaban berbatas ekspresi CEL (`isValidAnswersListBounded`, termasuk indeks perwakilan 8, 12, dan elemen akhir). |
| **Verifikasi App Check Live** | Pengamatan Firebase Console | **Cloud Firestore** telah beroperasi pada mode **Enforced** dengan token reCAPTCHA Enterprise terverifikasi di domain `arif25-oss.github.io` (API Key dibatasi ke domain resmi & 25 API Firebase). |
