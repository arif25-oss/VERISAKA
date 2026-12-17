# VERISAKA — Verifikasi 5 Pilar Keamanan Informasi

**VERISAKA** (*Verification / Veritas + Saka Guru*) adalah platform penilaian tingkat kematangan keamanan informasi berbasis **ISO/IEC 27001** yang berjalan lintas platform (**Android Natif** & **Web Pendamping**) dengan basis data bersama **Cloud Firestore** dan segel integritas kriptografi **SHA-256 V2**.

---

## Fitur Utama

- **Autentikasi Terverifikasi & Anti-Enumerasi**
  - Pendaftaran dan masuk menggunakan **Email & Kata Sandi** (kebijakan minimal 8 karakter dengan huruf besar, huruf kecil, dan angka) serta **Masuk dengan Google** (Jetpack Credential Manager di Android dan Firebase Auth Popup di Web).
  - Gerbang **Verifikasi Email Wajib**: akun baru tidak dapat mengakses Dashboard maupun membaca/menulis Firestore sebelum `email_verified == true`.
  - Fitur **Lupa Kata Sandi** dengan pesan netral anti-enumerasi dan jeda anti-spam 60 detik; pesan galat login juga netral agar tidak membocorkan status pendaftaran email.
- **Kuesioner 5 Pilar Keamanan Informasi (20 Soal Bawaan, Dinamis hingga 50 Soal)**
  - Mencakup 5 domain utama: *Kebijakan Keamanan*, *Akses dan Password*, *Keamanan Data dan Backup*, *Keamanan Fisik*, dan *Penanganan Insiden*.
  - Setiap pertanyaan mendukung **2 hingga 5 opsi jawaban kustom** dengan bobot skor `0–100` (bawaan: `Ya = 100`, `Sebagian = 50`, `Tidak = 0`).
  - Proteksi keluar di tengah pengisian kuesioner (dialog konfirmasi di Android & Web), batas tunggu *timeout* 15 detik saat menyimpan penilaian dalam kondisi offline, serta tombol **Simpan & Hitung Skor** pada Android & Web Mobile yang hanya muncul setelah 100% soal terjawab.
- **Perhitungan Skor, Analisis Pilar & Rekomendasi Otomatis**
  - Kategori tingkat kematangan: `0 – 39` (**Rendah**), `40 – 69` (**Sedang**), `70 – 100` (**Tinggi**).
  - Visualisasi cincin skor animasi, grafik batang perbandingan 5 domain, analisis pilar terkuat/terlemah, distribusi kepatuhan, dan rekomendasi perbaikan terkelompok per domain.
- **Segel Integritas Kriptografi `VERISAKA-SHA256-V2`**
  - Setiap laporan penilaian disegel dengan digest **SHA-256** kanonis lintas platform (identik byte-per-byte antara Kotlin Android dan Web Crypto API) yang mengikat `userId`, `userNama`, `sealedAtMillis` (waktu penyegelan), `skorTotal`, `tingkat`, `skorDomain`, serta rincian lengkap seluruh jawaban (`domainNama`, `teksPertanyaan`, `jawaban`, `skor`, `rekomendasi`).
  - Verifikasi dilakukan secara *constant-time* dengan dukungan mundur otomatis untuk laporan lama versi `V1` dan `LEGACY`.
- **Ekspor Laporan PDF Resmi (Individu & Rekap Organisasi)**
  - **Laporan Individu (Android & Web):** Cetak/simpan laporan multi-halaman A4 natif di Android (`PrintedPdfDocument` & `PrintManager` tanpa izin penyimpanan tambahan) dan cetak A4 melalui `@media print` (`window.print()`) di Web.
  - **Ekspor PDF Rekap Semua Pengguna (Khusus Admin — Android, Web Mobile, & Web Desktop):** Mengekspor ringkasan eksekutif organisasi, tabel seluruh akun terdaftar beserta skor 5 pilarnya, dan daftar temuan rekomendasi lengkap per audit pengguna (mendukung pilihan cakupan data terfilter maupun seluruh data).
- **Panel Admin Terpadu (`role == "admin"`)**
  - **Rekap Penilaian & Direktori Akun:** Pencarian terpadu (nama, email, atau ID) dengan filter kategori kematangan dan peran dalam satu aksi, daftar akun pengguna & admin terdaftar/aktif, statistik organisasi, ekspor PDF rekap lintas pengguna, dan hapus riwayat.
  - **Manajemen Bank Soal:** Tambah, ubah (termasuk 2–5 opsi jawaban kustom), hapus, dan muat 20 soal standar ke Firestore (tampilan kartu vertikal & filter domain di Android & Web Mobile, tabel penuh di Web Desktop).

---

## Arsitektur Sistem

| Lapisan | Implementasi |
| :--- | :--- |
| **Aplikasi Android** | Kotlin, Jetpack Compose, Material Design 3, Navigation Compose (`@Serializable` routes), MVVM (`ViewModel` + `StateFlow`), tata letak responsif (`NavigationBar` / `NavigationRail`). |
| **Aplikasi Web (`web/`)** | HTML5 + CSS3 responsif (Light/Dark otomatis) + JavaScript ES Modules murni tanpa proses build npm, Firebase Web SDK v11 CDN, rendering DOM aman (`createElement`/`textContent`, nol `innerHTML`), dilengkapi CSP ketat. |
| **Backend & Database** | Firebase Authentication + Cloud Firestore (`users`, `questions`, `assessments`) dengan pembatasan kueri (*limit*) pada seluruh listener Android & Web. |
| **Keamanan Server** | `firestore.rules` *default-deny*, wajib `email_verified == true`, isolasi PII, email profil terikat token autentikasi, peran Admin murni dari dokumen Firestore (tanpa email *hardcoded*), penilaian bersifat *immutable* (`allow update: if false`), serta wajib `integrityHash` + `sealedAtMillis`. |
| **CI/CD** | GitHub Actions: `.github/workflows/deploy-web.yml` (publikasi otomatis folder `web/` ke GitHub Pages saat push ke `main`). |

---

## Pengelolaan Peran Admin

Aplikasi **tidak menanamkan alamat email admin di kode sumber maupun aturan Firestore**. Seluruh akun baru otomatis dibuat dengan peran `pengguna`. Untuk menetapkan Admin, ubah field `role` pada dokumen `users/{uid}` di Firebase Console menjadi `"admin"`.

---

## Verifikasi & Pengujian

- **Kompilasi Android:** `./gradlew :app:compileDebugKotlin` atau `./gradlew :app:assembleDebug`
- **Cek Sintaks Modul Web:** `node --check web/app.js web/data-scoring.js web/ui-render.js web/firebase-config.js`
- **Pengujian Aturan Firestore (Emulator Lokal):** `FIRESTORE_EMULATOR_HOST="127.0.0.1:8085" node --test firestore.test.js`
