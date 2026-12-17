# PRD: VERISAKA — Aplikasi Verifikasi 5 Pilar Keamanan Informasi

Dokumen Spesifikasi Produk dan Arsitektur Teknis proyek UAS Mata Kuliah Keamanan Sistem Informasi (Kelompok 4 Orang). Dokumen ini mencerminkan implementasi aktual **VERISAKA** pada platform **Android (Kotlin / Jetpack Compose)** dan **Web Pendamping (`web/`)** yang terhubung ke satu backend **Firebase Authentication** dan **Cloud Firestore**.

---

## 1. Tujuan & Filosofi Aplikasi

**VERISAKA** (*Verification / Veritas* + *Saka Guru*) adalah platform penilaian tingkat kematangan keamanan informasi organisasi berbasis **ISO/IEC 27001**. Pengguna menjawab kuesioner terstruktur pada **5 pilar (domain) keamanan informasi**, kemudian sistem menghitung skor tiap pilar, skor kematangan total, menentukan kategori kematangan, menghasilkan rekomendasi perbaikan terkelompok, menyegel laporan dengan **SHA-256 V2**, dan menyediakan ekspor laporan **PDF** resmi.

---

## 2. Pengguna dan Peran (Role)

- **Pengguna (`pengguna`):**
  - Mendaftar dan masuk menggunakan Email/Kata Sandi (wajib verifikasi email) atau akun Google.
  - Mengisi kuesioner 5 pilar keamanan informasi, meninjau grafik perbandingan domain, analisis pilar terlemah/terkuat, rekomendasi perbaikan, memverifikasi segel SHA-256, mencetak/menyimpan laporan PDF, dan melihat riwayat penilaian miliknya sendiri.
- **Admin (`admin`):**
  - Memiliki seluruh hak akses Pengguna ditambah **Panel Admin** khusus untuk memantau statistik organisasi, menelusuri direktori akun pengguna & admin terdaftar/aktif, menyaring rekap seluruh penilaian dalam satu kolom pencarian & filter terpadu, mengekspor laporan PDF rekap lengkap seluruh hasil audit & temuan rekomendasi dari semua pengguna terdaftar (data terfilter atau seluruh data), menghapus riwayat penilaian, serta mengelola bank soal (tambah, ubah beserta 2–5 opsi jawaban kustom, hapus, dan muat 20 soal bawaan).
  - Penetapan peran Admin dikelola murni di sisi database (`users/{uid}.role == "admin"` melalui Firebase Console) tanpa menanamkan email pribadi di kode sumber maupun aturan keamanan.

---

## 3. Fitur Utama

1. **Autentikasi Terverifikasi & Anti-Enumerasi (Firebase Auth):**
   - Mendukung **Email & Kata Sandi** (minimal 8 karakter: huruf besar, huruf kecil, dan angka, tanpa simbol wajib) serta **Masuk dengan Google** (Jetpack Credential Manager di Android dan Popup OAuth di Web).
   - **Gerbang Verifikasi Email Wajib:** Akun email yang belum terverifikasi ditahan di layar verifikasi dan ditolak oleh aturan Firestore hingga tautan verifikasi dikonfirmasi.
   - **Anti-Enumerasi & Anti-Spam:** Pesan galat login bersifat netral untuk akun tidak ditemukan maupun kata sandi keliru; fitur *Lupa Kata Sandi* menampilkan pesan netral disertai jeda kirim ulang 60 detik.
2. **Kuesioner 5 Pilar (20 Pertanyaan Standar, Dapat Dikelola hingga 50 Soal):**
   - Setiap butir mendukung **2 hingga 5 pilihan jawaban** dengan skor `0–100` (bawaan: `Ya = 100`, `Sebagian = 50`, `Tidak = 0`).
   - Dilengkapi dialog konfirmasi keluar kuesioner di Android (`BackHandler`) maupun Web agar progres jawaban tidak hilang tidak sengaja, proteksi *timeout* 15 detik saat menyimpan dalam kondisi offline, serta tombol **Simpan & Hitung Skor** di Android & Web Mobile yang hanya ditampilkan setelah 100% pertanyaan terjawab.
3. **Logika Perhitungan Skor & Kategori Kematangan:**
   - Skor domain = rata-rata skor seluruh pertanyaan terjawab pada domain tersebut.
   - Skor total = rata-rata skor seluruh domain yang memiliki pertanyaan.
   - Kategori tingkat kematangan:
     - `0 – 39`: **Rendah** (Rose)
     - `40 – 69`: **Sedang** (Amber)
     - `70 – 100`: **Tinggi** (Emerald)
4. **Rekomendasi Perbaikan Otomatis & Analisis Pilar:**
   - Mengelompokkan rekomendasi perbaikan per domain untuk setiap kontrol dengan skor di bawah 100, dilengkapi ringkasan pilar terlemah, pilar terkuat, dan distribusi kepatuhan (*Terpenuhi / Sebagian / Belum*).
5. **Segel Integritas Kriptografi `VERISAKA-SHA256-V2`:**
   - Setiap laporan penilaian baru disegel dengan digest **SHA-256** kanonis yang identik byte-per-byte antara Kotlin (`MessageDigest`) dan Web (`crypto.subtle`), mengikat `userId`, `userNama`, `sealedAtMillis`, `skorTotal`, `tingkat`, `skorDomain`, serta seluruh isi jawaban (`questionId`, `domainId`, `domainNama`, `urutan`, `teksPertanyaan`, `jawaban`, `skor`, `rekomendasi`).
   - Verifikasi menggunakan perbandingan *constant-time* untuk mendeteksi perubahan data pasca-terbit (*Terverifikasi Utuh* / *Terdeteksi Perubahan Data*), dengan kompatibilitas mundur untuk laporan lama (`V1` dan `LEGACY`).
6. **Visualisasi Hasil & Ekspor Laporan PDF (Individu & Rekap Organisasi):**
   - **Android:** Laporan PDF multi-halaman A4 natif menggunakan `PrintedPdfDocument` & `PrintManager` tanpa izin penyimpanan eksternal, baik untuk laporan individu maupun rekap lengkap seluruh pengguna (Admin).
   - **Web:** Cetak/simpan PDF A4 berbasis CSS `@media print` (`window.print()`) untuk laporan individu maupun lembar rekap A4 khusus seluruh pengguna terdaftar & temuan rekomendasinya di Panel Admin (Mobile & Desktop).
7. **Riwayat Penilaian (Snapshot Permanen & *Immutable*):**
   - Menyimpan salinan penuh teks pertanyaan, nama domain, jawaban, skor, rekomendasi, `sealedAtMillis`, dan `integrityHash` sehingga laporan sejarah tidak berubah walau bank soal disunting di kemudian hari.
8. **Panel Admin Terpadu:**
   - Pencarian tunggal (nama, email, UID) yang terhubung dengan filter tingkat kematangan, filter peran, daftar akun terdaftar/aktif, serta tombol **Ekspor PDF** rekap semua hasil audit pengguna (mendukung pilihan cakupan *Terfilter* atau *Semua*).
   - Editor soal responsif (lega di layar kecil, dua kolom/terstruktur di layar besar) dengan dukungan tambah/hapus/ubah 2–5 opsi jawaban; tampilan kartu vertikal & filter domain di Android serta Web Mobile, dan tabel penuh di Web Desktop.

---

## 4. Lima Pilar (Domain) Keamanan Informasi

1. **Kebijakan Keamanan**
2. **Akses dan Password**
3. **Keamanan Data dan Backup**
4. **Keamanan Fisik**
5. **Penanganan Insiden**

---

## 5. Spesifikasi Teknis & Hosting

- **Aplikasi Android:** Kotlin + Jetpack Compose + Material Design 3 + Navigation Compose (`@Serializable` routes) + MVVM (`ViewModel`, `StateFlow`) + minifikasi R8 & *resource shrinking* pada build rilis.
- **Aplikasi Web (`web/`):** HTML5 + CSS3 responsif (HP, tablet, laptop, desktop; Light & Dark otomatis) + JavaScript ES Modules murni tanpa proses build npm, menggunakan Firebase Web SDK v11 melalui CDN resmi.
- **Backend & Database:** Firebase Authentication dan Cloud Firestore (database bernama dari konfigurasi proyek).
- **CI/CD & Publikasi:**
  - GitHub Actions otomatis mempublikasikan folder `web/` ke **GitHub Pages** (`.github/workflows/deploy-web.yml`) setiap kali ada pembaruan di cabang `main`.
  - Build APK Android (Debug/Release) dilakukan melalui Gradle (`./gradlew :app:assembleDebug` / `./gradlew :app:assembleRelease`).

---

## 6. Struktur Database (Cloud Firestore)

Menggunakan 3 koleksi utama dengan pembatasan jumlah dokumen (*limit*) pada seluruh kueri untuk efisiensi kuota baca:

- **Koleksi `users/{uid}`**
  - `userId` (string), `nama` (string, 1–100), `email` (string, wajib cocok dengan `request.auth.token.email`), `role` (`"pengguna"` atau `"admin"`), `createdAt` (timestamp), `updatedAt` (timestamp).
- **Koleksi `questions/{questionId}`**
  - `domainId` (int 1–5), `domainNama` (string), `urutan` (int 1–50), `teksPertanyaan` (string 5–500), `rekomendasi` (string 5–800), `options` (array 2–5 objek `{key, label, description, score}`), `createdAt` (timestamp), `updatedAt` (timestamp).
- **Koleksi `assessments/{assessmentId}`**
  - `userId` (string), `userNama` (string), `skorTotal` (number 0–100), `tingkat` (`"Rendah"` | `"Sedang"` | `"Tinggi"`), `skorDomain` (map skor per domain), `answers` (array 1–50 snapshot jawaban lengkap), `integrityHash` (string wajib 64-hex SHA-256 V2), `sealedAtMillis` (int wajib epoch milidetik dalam rentang wajar terhadap waktu server), `createdAt` (server timestamp).

---

## 7. Standar Arsitektur Kode, Dokumentasi & Isolasi Error

- **Modularitas & Dokumentasi:** Seluruh file dipisahkan berdasarkan tanggung jawab (model, repositori/autentikasi/kriptografi, ViewModel, layar UI, komponen ulang-pakai, serta modul Web terpisah antara konfigurasi, logika skor/kriptografi, renderer DOM, dan pengendali utama) dengan dokumentasi KDoc/JSDoc berbahasa Indonesia di setiap kelas dan fungsi utama.
- **Isolasi Error (*Fault Isolation*):** Setiap aliran data (profil, bank soal, riwayat pengguna, rekap Admin, direktori akun Admin) memiliki status `Loading`, `Success`, dan `Error` independen dengan tombol muat ulang per bagian. Kegagalan satu bagian tidak memblokir fitur lainnya.
- **Keandalan Offline & Kuota:** Kueri dibatasi (*limit* 50 soal, 50 riwayat pengguna, 100 rekap Admin, 200 akun Admin), dan penyimpanan penilaian dilindungi batas tunggu 15 detik agar UI tidak membeku saat offline.

---

## 8. Standar Desain UI/UX & Aksesibilitas

- **Estetika *Enterprise Security Audit*:** Permukaan datar (*flat surface*), garis batas tipis tegas, tanpa kartu bertumpuk maupun dekorasi berlebihan, tipografi *Plus Jakarta Sans* & angka tabular *JetBrains Mono*.
- **Kontras WCAG AA (≥ 4.5:1):** Seluruh kombinasi teks utama, teks sekunder, tombol, dan badge status kematangan (*Tinggi / Sedang / Rendah*) telah diverifikasi memiliki rasio kontras ≥ `4.5:1` di Mode Terang dan Mode Gelap pada Android maupun Web.
- **Ergonomi, Keselarasan Lintas Platform & Responsivitas:** Target sentuh minimum `48dp` untuk seluruh kontrol interaktif Android, tata letak adaptif dari layar ponsel sempit hingga desktop lebar (`NavigationBar` ↔ `NavigationRail` di Android; sinkronisasi UI/UX Android ↔ Web Mobile pada `<= 820px` dengan tata letak Web Desktop `>= 821px` tetap terisolasi).

---

## 9. Aspek Keamanan Aplikasi (Materi Presentasi & Demo UAS)

1. **Firestore Security Rules *Default-Deny*:** Seluruh jalur selain skema resmi ditolak otomatis; seluruh baca/tulis mewajibkan login terverifikasi (`email_verified == true`).
2. **Mitigasi *Privilege Escalation* & Tanpa Email *Hardcoded*:** Registrasi selalu memaksa `role == "pengguna"`; pengguna tidak dapat mengubah `role` sendiri maupun memalsukan `email` profil di luar email token autentikasi. Tidak ada alamat email admin yang ditulis keras di kode atau rules.
3. **Rekaman Audit *Immutable* & Segel SHA-256 V2:** Dokumen `assessments` mengunci `allow update: if false` dan mewajibkan `integrityHash` serta `sealedAtMillis` saat pembuatan, sehingga perubahan isi laporan (termasuk teks pertanyaan, rekomendasi, domain, dan waktu) langsung terdeteksi oleh verifikasi SHA-256 V2.
4. **Anti-Enumerasi & Pesan Error Aman:** Pesan login dan lupa kata sandi tidak membocorkan apakah alamat email terdaftar; galat teknis mentah disaring ke pesan generik Bahasa Indonesia.
5. **Keamanan DOM Web & Platform Android:** Web bebas `innerHTML` (seluruh elemen dibuat dengan `document.createElement` & `textContent`) disertai *Content Security Policy* (CSP) ketat; Android menerapkan izin minimal (`INTERNET`, `ACCESS_NETWORK_STATE`), `allowBackup="false"`, `usesCleartextTraffic="false"`, serta R8 obfuscation.
6. **Pengujian Otomatis Aturan Keamanan:** Skrip `firestore.test.js` memvalidasi isolasi PII, larangan eskalasi peran, kewajiban segel SHA-256 V2 + `sealedAtMillis`, serta imutabilitas penilaian pada emulator Firestore lokal.

---

## 10. Alur Utama Pengguna

Masuk / Daftar (Email atau Google) → Verifikasi Email (jika belum terverifikasi) → Beranda (Ringkasan Kematangan Terakhir, Riwayat Penilaian, & Panel Admin bagi `role == "admin"`) → Kuesioner 5 Pilar (dengan konfirmasi keluar, tombol simpan muncul saat 100% terjawab, & timeout simpan 15 detik) → Halaman Hasil (Cetak/Simpan PDF, Skor Total, Analisis Pilar, Grafik Domain, Segel Integritas SHA-256 V2, & Rekomendasi Perbaikan) → Panel Admin / Navigasi Utama / Keluar.

---

## 11. Pembagian Tugas Kelompok

- **Pengembang (Lead Teknis):** Arsitektur Android & Web, konfigurasi Firebase Auth & Firestore Security Rules, implementasi segel integritas SHA-256 V2, pengujian aturan & CI/CD, serta penulisan Laporan Bab 3 (Perancangan) dan Bab 4 (Implementasi).
- **Anggota 1 (Konten Kuesioner & Dokumentasi UI):** Menyusun 20 pertanyaan (4 per pilar) beserta rekomendasi perbaikan dan mengambil tangkapan layar (*screenshot*) Android & Web untuk lampiran Bab 4.
- **Anggota 2 (Laporan Teori & Kesimpulan):** Menyusun Laporan Bab 1 (Latar Belakang, Tujuan, Manfaat), Bab 2 (Konsep Keamanan Informasi, CIA Triad, ISO/IEC 27001), dan Bab 5 (Kesimpulan & Saran).
- **Anggota 3 (Presentasi & Pengujian QA):** Menyusun slide presentasi (8–10 slide) dan melakukan pengujian end-to-end pada perangkat ponsel, tablet, serta peramban desktop.

---

## 12. Checklist Kelulusan & Kesiapan Demo

- [x] Aplikasi Android (Jetpack Compose) dan Web (`web/`) berjalan sinkron pada satu proyek Firebase.
- [x] Autentikasi Email/Password + verifikasi email wajib + Google Sign-In + anti-enumerasi berjalan konsisten.
- [x] Segel integritas kriptografi `VERISAKA-SHA256-V2` (mencakup teks pertanyaan, rekomendasi, domain, dan waktu) identik di Android & Web dengan dukungan mundur V1.
- [x] Aturan keamanan `firestore.rules` (tanpa email *hardcoded*, penilaian *immutable*, wajib segel V2, isolasi PII) terpasang dan selaras dengan `firestore.test.js`.
- [x] Seluruh warna badge memenuhi kontras WCAG AA (≥ 4.5:1) dan target sentuh Android minimal `48dp`.
- [ ] Rotasi *release keystore* baru & konfigurasi secret `GOOGLE_SERVICES_JSON` resmi di GitHub Secrets sebelum publikasi rilis.
- [ ] Laporan lengkap (Bab 1–5) dan materi presentasi (PPT) final.
