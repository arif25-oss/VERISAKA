# PRD: VERISAKA — Aplikasi Web Verifikasi 5 Pilar Keamanan Informasi

Dokumen Spesifikasi Produk dan Arsitektur Teknis **VERISAKA** (*Verification / Veritas* + *Saka Guru*), platform penilaian tingkat kematangan keamanan informasi berbasis **ISO/IEC 27001**. Dokumen ini sepenuhnya mengacu pada implementasi aktual **Aplikasi Web Murni (`web/`)** yang terhubung ke **Firebase Authentication**, **Cloud Firestore (Named Database)**, dan **Firebase App Check (reCAPTCHA Enterprise)**. Berkas proyek Android terdahulu disimpan utuh pada cabang terpisah `archive/android-native`.

---

## 1. Tujuan & Filosofi Produk

**VERISAKA** membantu organisasi maupun individu mengevaluasi kepatuhan keamanan informasi secara terstruktur pada **5 pilar (domain) kontrol utama** (*Saka Guru*): apabila satu pilar lemah, ketahanan keamanan informasi organisasi ikut terancam. Pengguna menjawab kuesioner terstruktur, sistem menghitung skor per pilar dan skor total, mengidentifikasi pilar terlemah dan terkuat, mengelompokkan rekomendasi perbaikan, menyegel hasil dengan **SHA-256 V2**, dan menyediakan ekspor laporan **PDF A4**.

---

## 2. Pengguna dan Peran (RBAC)

- **Pengguna (`pengguna`):**
  - Mendaftar dan masuk menggunakan Email/Kata Sandi (wajib verifikasi email) atau akun Google.
  - Mengisi kuesioner 5 pilar dengan dukungan auto-save draft, meninjau grafik perbandingan 5 pilar, analisis pilar terkuat/terlemah, rekomendasi perbaikan untuk skor `< 100`, memverifikasi status segel **SHA-256 V2**, mencetak/menyimpan laporan **PDF A4**, serta meninjau riwayat penilaian pribadinya.
- **Administrator (`admin`):**
  - Memiliki seluruh hak akses Pengguna ditambah **Panel Admin** untuk memantau ringkasan organisasi, menelusuri direktori akun terdaftar, menyaring rekap seluruh penilaian dengan pencarian & filter terpadu, mengekspor **PDF A4 Rekap Semua Hasil Audit & Temuan Rekomendasi** (cakupan terfilter atau seluruh akun), menghapus riwayat penilaian, serta mengelola bank soal (CRUD pertanyaan + 2–5 opsi kustom + muat/sinkronkan 20 soal standar A–E via `writeBatch`).
  - Penetapan peran Admin bersumber murni dari field `users/{uid}.role == "admin"` pada dokumen Firestore tanpa email admin *hardcoded* di kode maupun `firestore.rules`.

---

## 3. Spesifikasi Fitur Terverifikasi (Web Murni)

1. **Autentikasi Terverifikasi, Anti-Enumerasi & Penjaga Sesi Idle 15 Menit**
   - Pendaftaran dan masuk menggunakan **Email & Kata Sandi** (minimal 8 karakter, mengandung huruf besar, huruf kecil, dan angka; dilengkapi validasi kecocokan konfirmasi sandi *live* serta tombol lihat/sembunyikan sandi yang otomatis kembali tersembunyi saat berpindah form/submit) dan **Google Sign-In Popup**.
   - **Gerbang Verifikasi Email Wajib:** akun dengan `email_verified == false` ditahan di layar verifikasi dan ditolak seluruh pembacaan/penulisannya di `firestore.rules`.
   - **Reset Kata Sandi Anti-Enumerasi:** menampilkan pesan netral (tidak membocorkan apakah email terdaftar) disertai jeda anti-spam 60 detik.
   - **Persistensi Sesi Tab (`browserSessionPersistence`) & Batas Sesi Idle 15 Menit Lintas Refresh:** sesi login terikat pada tab aktif (`sessionStorage`) sehingga menutup tab atau browser Chrome secara otomatis mengeluarkan Pengguna maupun Admin. Peringatan hitung mundur 60 detik muncul pada menit ke-14; *timestamp* aktivitas terakhir disimpan di `sessionStorage` agar *refresh* (`F5`) melanjutkan sisa waktu idle secara akurat dan langsung memaksa keluar bila sudah ≥ 15 menit (draft jawaban di tab aktif tetap dipertahankan saat idle timeout).
2. **Kuesioner 5 Pilar (20 Soal Pilihan Ganda A–E Bawaan, Dinamis hingga 50 Soal)**
   - Bank soal standar terdiri dari **20 butir pilihan ganda A–E** (4 soal per pilar × 5 pilar ISO/IEC 27001) dengan bobot linier kelipatan 20 (`20, 40, 60, 80, 100`).
   - Angka skor opsi **tidak ditampilkan** di layar kuesioner agar mencegah kebocoran kunci jawaban.
   - Mendukung 2–5 opsi kustom per soal (`score: 0–100`, `label <= 60` karakter, `description <= 140` karakter) serta kompatibilitas mundur terhadap riwayat lama berformat `Ya = 100`, `Sebagian = 50`, `Tidak = 0`.
   - **Auto-Save Draft (`sessionStorage`):** progres disimpan otomatis per `uid` (hanya `{ key, label, score }`, tanpa token/PII), dilindungi peringatan `beforeunload` saat meninggalkan halaman dengan draft belum disimpan, dan dibersihkan otomatis apabila opsi soal diperbarui Admin.
   - **Pembaruan DOM Terarah (*Targeted DOM Patching*):** memilih opsi hanya memperbarui node terkait sehingga fokus keyboard (`ARIA radiogroup` + tombol panah) dan posisi gulir tetap terjaga.
   - **Konfirmasi Final Sebelum Penyegelan:** sebelum mengirim penilaian ke Firestore, modal konfirmasi memperingatkan bahwa hasil akan disegel permanen (tidak dapat diubah) setelah disimpan; dilengkapi batas tunggu simpan (*timeout*) 15 detik.
   - Pada tampilan Mobile/Tablet Web (`<= 1023px`), bilah bawah kuesioner tetap ringkas hingga 100% soal terjawab, lalu menampilkan tombol **Simpan & Hitung Skor**.
3. **Perhitungan Skor & Kategori Kematangan**
   - Skor domain = rata-rata skor seluruh pertanyaan terjawab pada domain tersebut (dibulatkan 1 desimal).
   - Skor total = rata-rata skor seluruh domain aktif.
   - Kategori kematangan (ditegakkan konsisten di klien dan `firestore.rules`):
     - `0 – 39.9` → **Rendah**
     - `40 – 69.9` → **Sedang**
     - `70 – 100` → **Tinggi**
4. **Analisis Pilar, Grafik Domain & Rekomendasi Otomatis**
   - Cincin skor SVG animasi, ringkasan distribusi kepatuhan (*Terpenuhi ≥ 70 / Sebagian 40–69 / Belum < 40*), identifikasi *Saka Terlemah* & *Pilar Terkuat*, grafik batang 5 domain dengan garis ambang 40% dan 70%, serta daftar rekomendasi perbaikan terkelompok untuk setiap butir berskor `< 100`.
5. **Segel Integritas Kriptografi `VERISAKA-SHA256-V2`**
   - Menghitung digest SHA-256 (64 karakter hex huruf kecil) melalui Web Crypto API (`crypto.subtle`) atas payload kanonis `VERISAKA-SHA256-V2` yang mengikat `userId`, `userNama`, `sealedAtMillis`, `skorTotal`, `tingkat`, `skorDomain`, dan snapshot penuh seluruh jawaban (`questionId`, `domainId`, `domainNama`, `urutan`, `teksPertanyaan`, `jawaban`, `skor`, `rekomendasi`).
   - Diverifikasi melalui pembandingan *constant-time* menghasilkan status **Terverifikasi Utuh**, **Terdeteksi Perubahan Data**, atau **Dokumen Pra-Segel** (kompatibel mundur dengan `V1` dan `LEGACY`).
6. **Ekspor Laporan PDF A4 (Individu & Rekap Organisasi)**
   - Mencetak/menyimpan PDF A4 melalui `@media print` (`window.print()`) untuk laporan individu maupun lembar cetak khusus `#admin-print-sheet` (Ringkasan Eksekutif, Tabel Rekap Seluruh User & Skor 5 Pilar, serta Daftar Temuan Rekomendasi Lengkap Per Audit).
7. **Pengalaman Web Natif (SPA Tanpa Build Step)**
   - **Hash URL Router:** `#/masuk`, `#/verifikasi`, `#/beranda`, `#/kuesioner`, `#/hasil/:id`, `#/admin/rekap`, `#/admin/soal` dengan validasi ID dokumen (`^[a-zA-Z0-9_-]{1,128}$`) dan penanganan aman *percent-encoding* rusak (`try/catch` pada `decodeURIComponent`) agar tidak mengganggu inisialisasi sesi.
   - **Tema Manual:** pengalih **Sistem / Terang / Gelap** disertai `web/js/theme-init.js` pra-render bebas kedipan (*FOUC*).
   - **Deteksi Jaringan Real-Time:** banner offline otomatis saat koneksi browser terputus.
   - **Aksesibilitas Penuh:** *skip-link*, *skeleton loaders*, isolasi latar `inert` + kunci gulir + *focus trap* keyboard dan pemulihan fokus pada seluruh modal, serta dukungan `prefers-reduced-motion`.

---

## 4. Lima Pilar (Domain) Keamanan Informasi

| ID | Nama Pilar | Fokus Kontrol (ISO/IEC 27001) | Soal Bawaan |
| :---: | :--- | :--- | :---: |
| 1 | **Kebijakan Keamanan** | *Security Policy & Governance* | 4 soal (`default_01`–`default_04`) |
| 2 | **Akses dan Password** | *Access Control & Authentication* | 4 soal (`default_05`–`default_08`) |
| 3 | **Keamanan Data dan Backup** | *Data Protection & Recovery* | 4 soal (`default_09`–`default_12`) |
| 4 | **Keamanan Fisik** | *Physical & Environmental Security* | 4 soal (`default_13`–`default_16`) |
| 5 | **Penanganan Insiden** | *Incident Response & Continuity* | 4 soal (`default_17`–`default_20`) |

---

## 5. Arsitektur Teknis & Deployment

- **Frontend Web Murni (`web/`):** HTML5 semantik, 9 berkas CSS3 modular paralel (`styles/tokens.css`, `base.css`, `layout.css`, `views-dashboard.css`, `views-questionnaire.css`, `views-result.css`, `views-admin.css`, `views-modals.css`, `print.css`), JavaScript ES Modules murni (`app.js`, `data-scoring.js`, `ui-render.js`, `firebase-config.js`, `js/*.js`, `js/controllers/*.js`, `js/core/*.js`, `js/data/*.js`, `js/views/*.js`), dan `manifest.json` — tanpa proses kompilasi bundler. Detail diagram visual dan peta seluruh berkas tersedia di [`docs/PANDUAN-ARSITEKTUR-DAN-ALUR-KODE.md`](./docs/PANDUAN-ARSITEKTUR-DAN-ALUR-KODE.md).
- **Layanan Cloud (Firebase):**
  - **Firebase Authentication** (Email/Password + Google OAuth Popup dengan `initializeAuth` berbasis `browserSessionPersistence`).
  - **Cloud Firestore (Named Database)** dengan 3 koleksi (`users`, `questions`, `assessments`) dan pembatasan kuota kueri (`limit` 50 soal, 50 riwayat pengguna, 100 rekap Admin, 200 akun Admin).
  - **Firebase App Check** menggunakan **reCAPTCHA Enterprise (Google Cloud Fraud Defense)** (`isTokenAutoRefreshEnabled: true`) dengan kredensial Web App terpisah dari Android.
- **Server Pengembang Lokal (`server.mjs`):** Server HTTP Node.js ringan (port 3000) dengan proteksi *path traversal*, pemblokiran *dotfile* & *null byte*, serta header `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, dan `Cross-Origin-Opener-Policy: same-origin-allow-popups`.
- **CI/CD:** `.github/workflows/deploy-web.yml` menerbitkan isi folder `web/` ke GitHub Pages pada setiap push ke `main` dengan izin *least-privilege*.

---

## 6. Standar Desain UI/UX (Flat Arsitektural — VERISAKA Emerald)

- **Identitas Visual Terverifikasi (`web/styles/tokens.css`):**
  - Mode Terang: kanvas `--bg: #f5f7f6`, kartu `--surface: #ffffff`, batas tegas `1px` (`--border: #dce3e0`), gaya permukaan *flat* tanpa bayangan kabur (`--shadow-card: none`), aksen primer tunggal **VERISAKA Emerald** berstandar **WCAG AA** (`--primary: #047857` dan `--primary-solid: #047857` untuk teks aksen serta tombol utama berteks putih; `--quiz-accent: #059669` khusus elemen non-teks seperti ikon, border, dan indikator progres).
  - Mode Gelap: kanvas `--bg: #0b0f13`, kartu `--surface: #11171e`, batas `--border: #222d38`, permukaan *flat* (`--shadow-card: none`), aksen `--primary: #34d399`, `--primary-solid: #047857`.
  - Sudut presisi (`6px–10px`), tanpa dot-grid, tanpa gradasi hero dekoratif, tanpa kartu bertumpuk, dan mempertahankan logo asli VERISAKA (`web/verisaka-logo.png`).
- **Tipografi & Hierarki:** *Plus Jakarta Sans* (`tabular-nums`) untuk keterbacaan antarmuka, angka skor, progres, dan statistik; *JetBrains Mono* dibatasi khusus untuk digest kriptografi `SHA-256` serta kode/ID laporan verifikasi.
- **Kontras & Tata Letak Responsif (Desktop & Mobile):**
  - Seluruh kombinasi warna teks, tombol, dan status semantik (*Emerald / Amber / Rose*) memenuhi kontras **WCAG AA ≥ 4.5:1** pada Mode Terang dan Gelap.
  - **Desktop (`>= 1024px`):** Layar autentikasi *split-screen* 40/60 minimalis; kerangka aplikasi memakai sidebar navigasi kiri penuh (`244px`) dengan menu pop-up profil & tema 3-arah di kaki sidebar tanpa topbar kosong; strip metrik bersekat garis tipis di Beranda & Panel Admin; sub-grid 2 kolom otomatis menumpuk menjadi 1 kolom pada layar `< 1080px` agar ruang konten tetap lega.
  - **Mobile / Tablet (`<= 1023px`):** Topbar ringkas (`54px`), bilah navigasi bawah 4 tab (`58px`), strip progres kuesioner sticky 1-baris, hero skor hasil horizontal rata kiri, form autentikasi *above-the-fold* dengan footer alur normal, serta tata letak 1 kolom penuh tanpa duplikasi ID DOM.

---

## 7. Jaminan Keamanan, Batasan Objektif & Pengujian Terverifikasi

### Kontrol Terpasang
1. **Firestore Security Rules (*Default-Deny*):** Wajib `email_verified == true`, isolasi PII (`users/{uid}`), penolakan eskalasi peran, validasi menyeluruh seluruh pilar `skorDomain` (`isValidDomainScores`) dan validasi berbatas ekspresi CEL atas daftar jawaban (`isValidAnswersListBounded`: elemen awal penuh, perwakilan 5 pilar, dan elemen akhir agar tetap di bawah batas 1.000 ekspresi Firestore), batas panjang & tipe seluruh field, kewajiban `integrityHash` (64-hex) + `sealedAtMillis` (-24 jam s.d. +10 menit dari jam server), serta dokumen `assessments` bersifat *immutable* (`allow update: if false`).
2. **Keamanan Sisi Klien Web:** Nol `innerHTML`/`outerHTML`, nol skrip *inline*, CSP ketat pada `<meta>` dengan `connect-src` terbatas ke origin spesifik proyek Firebase & reCAPTCHA (tanpa wildcard luas), penolakan nilai `NaN`/`Infinity` serta opsi *draft* tak resmi pada `computeAssessment`, penanganan aman URL rusak pada *hash router*, penjaga peran Admin sisi klien (*defense-in-depth*), pemisahan berkas uji ke folder `tests/` di luar `web/`, serta atestasi klien via Firebase App Check (reCAPTCHA Enterprise).

### Keterbatasan Arsitektur yang Dicatat Secara Jujur
1. **Komputasi Sisi Klien:** Karena arsitektur berupa SPA statis tanpa *backend* kustom (Cloud Functions / server API sendiri), perhitungan skor dan pembentukan hash SHA-256 V2 dilakukan di browser. Risiko manipulasi dimitigasi oleh validasi skema/rentang atas seluruh pilar & perwakilan jawaban serta konsistensi `skorTotal`↔`tingkat` di `firestore.rules`, audit matematis ganda saat laporan dibuka, *immutability* dokumen penilaian, serta App Check; namun validasi ulang skor kriptografis di sisi server tetap menjadi peluang peningkatan tahap berikutnya.
2. **Status App Check:** **Cloud Firestore** telah beroperasi pada mode **Enforced** di Firebase App Check, sementara **Authentication** berjalan pada mode **Monitoring** untuk memastikan kelancaran seluruh alur login/reset sandi lintas browser sebelum ditegakkan penuh.
3. **Header Keamanan HTTP pada Hosting Statis:** Header respons HTTP (`Permissions-Policy`, `X-Content-Type-Options`, `COOP`) diterapkan oleh `server.mjs` saat berjalan lokal/Node, sedangkan pada GitHub Pages kebijakan sisi klien mengandalkan tag `<meta http-equiv="Content-Security-Policy">` dan `<meta name="referrer">` karena GitHub Pages tidak mendukung kustomisasi header respons HTTP.

### Pengujian Otomatis Terverifikasi (`tests/`)
- **Unit Test Web (`tests/data-scoring.test.js` — 19/19 lulus via `npm test`):** menguji batas kematangan, validitas 20 soal A–E terhadap batasan `firestore.rules`, skor sempurna 100 Tinggi, rata-rata opsi kustom, pengelompokan rekomendasi, 4 aturan kebijakan sandi, validasi nama/ID/sanitasi, penyegelan & deteksi *tampering* `VERISAKA-SHA256-V2`/`V1`/`LEGACY`, audit konsistensi matematis (termasuk deteksi hash palsu), router hash URL + ketahanan *percent-encoding* rusak, penolakan nilai skor `NaN`/`Infinity`, penolakan opsi/skor palsu dari *draft* lokal, jeda anti-submit ganda 30 detik, penggabungan pagination Admin tanpa duplikasi, serta evaluasi/persistensi *timestamp* sesi idle lintas *refresh*.
- **Uji Aturan Keamanan (`tests/firestore.rules.test.js` — 5 kelompok skenario via `npm run test:rules`):** memverifikasi penolakan akses *unauthenticated*/*unverified*, isolasi PII & anti-eskalasi peran pada `users`, kontrol CRUD & batas opsi pada `questions`, kewajiban segel & *immutability* pada `assessments`, serta validasi ketat seluruh pilar `skorDomain` dan pemeriksaan jawaban berbatas ekspresi CEL (`isValidAnswersListBounded`).
