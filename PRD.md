# PRD: Aplikasi Penilaian Keamanan Informasi

Proyek UAS Mata Kuliah Keamanan Sistem Informasi (Kelompok 4 Orang). Dokumen ini merupakan spesifikasi teknis, arsitektur kode, dan standar desain utama yang wajib dipatuhi sepenuhnya saat membangun aplikasi di Google AI Studio.

## 1. Tujuan Aplikasi
Aplikasi web untuk mengukur tingkat kematangan keamanan informasi suatu organisasi melalui kuesioner terstruktur. Pengguna menjawab 20 pertanyaan dari 5 domain keamanan, lalu sistem menghitung skor per domain, skor total, menentukan tingkat kematangan, dan menghasilkan rekomendasi perbaikan otomatis.

## 2. Pengguna dan Peran (Role)
* **Pengguna (`pengguna`):** Mendaftar dan login menggunakan email serta password, mengisi kuesioner penilaian, melihat grafik hasil, membaca rekomendasi perbaikan, mencetak laporan PDF, dan melihat riwayat penilaian miliknya sendiri.
* **Admin (`admin`):** Memiliki seluruh akses pengguna biasa ditambah tab **Panel Admin** khusus di Dashboard untuk memantau rekap hasil penilaian semua pengguna serta mengelola (tambah/ubah/hapus) daftar pertanyaan dan rekomendasi.

## 3. Fitur Utama
1. **Autentikasi (Firebase Auth):** Registrasi akun baru (otomatis tersimpan ke Firestore dengan role `pengguna`), login, dan logout dengan penanganan pesan error berbahasa Indonesia yang jelas.
2. **Kuesioner 5 Domain (20 Pertanyaan):** Setiap domain terdiri dari 4 pertanyaan dengan 3 pilihan jawaban berbentuk kartu radio yang mudah ditekan: **Ya**, **Sebagian**, dan **Tidak**.
3. **Logika Perhitungan Skor:**
   * Bobot nilai jawaban: `Ya = 100`, `Sebagian = 50`, `Tidak = 0`.
   * Skor domain = rata-rata nilai dari 4 pertanyaan pada domain tersebut.
   * Skor total = rata-rata dari keseluruhan 5 skor domain.
4. **Kategori Tingkat Kematangan:**
   * `0 – 39`: **Rendah** (status merah / rose)
   * `40 – 69`: **Sedang** (status kuning / amber)
   * `70 – 100`: **Tinggi** (status hijau / emerald)
5. **Rekomendasi Perbaikan Otomatis:** Menampilkan daftar tindakan perbaikan yang dikelompokkan per domain khusus untuk setiap pertanyaan yang dijawab **Tidak** atau **Sebagian**.
6. **Visualisasi Hasil & Cetak PDF:** Halaman hasil menampilkan ringkasan skor total, badge tingkat kematangan, grafik perbandingan skor antar-domain, dan tombol **Cetak / Simpan PDF** berbasis CSS `@media print` (`window.print()`) yang menyembunyikan tombol navigasi saat dicetak.
7. **Riwayat Penilaian (Snapshot Permanen):** Menyimpan hasil penilaian beserta salinan teks pertanyaan, jawaban, skor, dan rekomendasi pada saat tes dilakukan agar data riwayat lama tidak berubah meskipun master soal diubah di kemudian hari.
8. **Manajemen Soal Admin:** Admin dapat menambah, mengedit, dan menghapus soal pada koleksi `questions` melalui antarmuka web tanpa harus membuka Firebase Console.

## 4. Lima Domain Keamanan Informasi
1. **Kebijakan Keamanan**
2. **Akses dan Password**
3. **Keamanan Data dan Backup**
4. **Keamanan Fisik**
5. **Penanganan Insiden**

## 5. Spesifikasi Teknis & Hosting
* **Frontend:** React + Vite + Tailwind CSS.
* **Routing:** Wajib menggunakan `HashRouter` (atau navigasi berbasis state) agar tidak terjadi error `404 Not Found` saat halaman di-refresh di GitHub Pages.
* **Konfigurasi Vite:** Wajib mengatur `base: '/penilaian-keamanan-informasi/'` pada `vite.config.js` (atau `vite.config.ts`) agar seluruh aset CSS dan JS termuat dengan benar di sub-path GitHub Pages.
* **Backend & Database:** Firebase Authentication (Email/Password) dan Cloud Firestore.
* **Deploy:** GitHub Pages secara otomatis melalui workflow GitHub Actions setiap kali ada perubahan di branch `main`.

## 6. Struktur Database (Cloud Firestore)
Menggunakan 3 koleksi utama yang terstruktur dan hemat kuota pembacaan (*read*):

* **Koleksi `users/{uid}`**
  * `nama`: string
  * `email`: string
  * `role`: string (`"pengguna"` atau `"admin"`, default `"pengguna"` saat registrasi)
  * `createdAt`: timestamp
* **Koleksi `questions/{questionId}`**
  * `domainId`: number (`1` sampai `5`)
  * `domainNama`: string
  * `urutan`: number (`1` sampai `20`)
  * `teksPertanyaan`: string
  * `rekomendasi`: string
* **Koleksi `assessments/{assessmentId}`**
  * `userId`: string (UID pemilik)
  * `userNama`: string
  * `skorTotal`: number
  * `tingkat`: string (`"Rendah"`, `"Sedang"`, atau `"Tinggi"`)
  * `skorDomain`: map/object (contoh: `{"Kebijakan Keamanan": 75, "Akses dan Password": 50, ...}`)
  * `answers`: array of objects (`questionId`, `domainNama`, `teksPertanyaan`, `jawaban`, `skor`, `rekomendasi`)
  * `createdAt`: timestamp

## 7. Standar Arsitektur Kode, Dokumentasi & Isolasi Error (Wajib)
* **Komentar Penjelasan di Setiap Fungsi:**
  * Bagian paling atas setiap file wajib diawali komentar ringkas yang menjelaskan fungsi utama file tersebut.
  * **Setiap fungsi, custom hook, dan komponen utama wajib memiliki komentar dokumentasi berbahasa Indonesia (`/** ... */`)** yang menjelaskan kegunaan fungsi, parameter yang diterima, dan nilai kembaliannya.
  * Sertakan komentar baris (`//`) pada bagian logika penting (seperti rumus rata-rata domain, pengelompokan rekomendasi, dan validasi input) agar mudah dipahami dan diaudit.
* **Kerapian & Batas Panjang File (Modularitas Ketat):**
  * Dilarang keras menumpuk logika, tampilan UI, dan panggilan database dalam satu file besar.
  * Terapkan *Single Responsibility Principle*: setiap file hanya menangani satu tugas spesifik dan dijaga tetap ringkas (**maksimal 150–200 baris per file**). Jika komponen halaman mulai panjang, wajib dipecah menjadi sub-komponen kecil.
  * Gunakan struktur folder terpisah yang konsisten:
    * `src/services/`: konfigurasi Firebase (`firebase.js`), layanan autentikasi (`authService.js`), dan operasi Firestore (`firestoreService.js`).
    * `src/utils/`: fungsi murni perhitungan skor (`scoring.js`), validasi form (`validation.js`), dan format tanggal (`formatter.js`).
    * `src/hooks/`: custom hooks terpisah untuk state autentikasi (`useAuth.js`), kuesioner (`useQuestionnaire.js`), dan riwayat/admin (`useAssessments.js`).
    * `src/components/common/`: komponen ulang-pakai (`ErrorBoundary.jsx`, `SectionErrorFallback.jsx`, `LoadingState.jsx`, `StatusBadge.jsx`).
    * `src/components/dashboard/`, `src/components/questionnaire/`, `src/components/result/`, `src/components/admin/`: sub-komponen khusus masing-masing fitur.
    * `src/pages/`: halaman utama yang bertugas merangkai komponen tanpa menulis logika mentah secara langsung.
* **Isolasi Error / Fault Isolation (Anti-Crash Total):**
  * **Isolasi Render UI (`ErrorBoundary`):** Buat komponen `ErrorBoundary.jsx` dan bungkus setiap bagian fitur independen secara terpisah (misalnya: kartu ringkasan skor, grafik domain, daftar rekomendasi, tabel riwayat, dan panel admin). Jika terjadi error render di salah satu bagian, hanya kotak bagian tersebut yang menampilkan pesan error beserta tombol *Muat Ulang Bagian Ini*—bagian halaman lainnya tetap tampil normal dan aplikasi tidak boleh mengalami *white screen crash*.
  * **Isolasi Proses Asinkron (`try-catch-finally` Terpisah):** Setiap operasi Firebase (`login`, `register`, `fetchQuestions`, `saveAssessment`, `fetchHistory`, `manageQuestion`) wajib ditangani dalam blok `try-catch-finally` sendiri-sendiri dengan state `loading` dan `error` terpisah. Kegagalan memuat riwayat tidak boleh memblokir fungsi pengisian kuesioner baru.
  * **Defensive Coding:** Seluruh pembacaan properti objek/array dari Firestore wajib menggunakan *optional chaining* (`?.`) dan nilai bawaan (*fallback* `??` / `|| []`) agar data kosong atau dokumen tidak lengkap tidak memicu error `Cannot read properties of undefined`.

## 8. Standar Desain UI/UX (Anti-Template & Anti-AI Slop)
* **Tampilan Profesional & Bersih:** Dilarang menggunakan desain generik khas template AI (seperti gradasi warna mencolok berlebihan, kartu mengambang dengan bayangan tebal, atau teks promosi basa-basi). Gunakan gaya visual *Enterprise Security Audit* yang datar (*flat surface*), tegas dengan garis batas tipis (`border-slate-200`), dan fokus pada keterbacaan data.
* **Sistem Warna & Tipografi:** Gunakan latar belakang netral (`slate-50` dan `white`) dengan teks gelap (`slate-900` dan `slate-600`). Gunakan aksen warna fungsional hanya untuk status skor (emerald untuk Tinggi, amber untuk Sedang, rose untuk Rendah). Terapkan kelas `tabular-nums` pada seluruh angka skor agar sejajar presisi.
* **Ikonografi Vektor:** Wajib menggunakan library ikon **`lucide-react`** dengan ukuran dan ketebalan garis konsisten. Dilarang keras menggunakan emoji sebagai ikon menu, tombol, maupun indikator status.
* **Ergonomi Mobile:** Seluruh tombol dan pilihan jawaban kuesioner wajib memiliki tinggi minimal `44px` agar nyaman ditekan di layar HP.

## 9. Aspek Keamanan Aplikasi (Materi Presentasi & Demo UAS)
1. **Firestore Security Rules (Server-Side Authorization):** Membatasi akses di sisi server Google sehingga pengguna hanya dapat membaca dan membuat dokumen `assessments` dengan `userId` miliknya sendiri, sedangkan `admin` memiliki izin baca menyeluruh.
2. **Mitigasi Privilege Escalation:** Aturan keamanan memaksa pendaftaran baru selalu berstatus `role == "pengguna"` dan menolak permintaan pembaruan (*update*) pada field `role` di dokumen `users/{uid}` dari sisi klien.
3. **Password Hashing:** Kredensial autentikasi dikelola sepenuhnya oleh Firebase Authentication (menggunakan algoritma hashing *scrypt*), tidak pernah disimpan sebagai teks biasa di Firestore.
4. **Pembatasan Domain & Kredensial Klien:** Hanya objek konfigurasi klien publik (`firebaseConfig`) yang dimuat di frontend tanpa kunci privat Admin SDK, disertai pembatasan *Authorized Domains* di Firebase Console hanya untuk `localhost` dan `arif25-oss.github.io`.
5. **Enkripsi Transport (HTTPS/TLS):** Seluruh lalu lintas data antara browser pengguna, GitHub Pages, dan server Cloud Firestore berjalan melalui koneksi terenkripsi HTTPS.

## 10. Alur Utama Pengguna
Login / Register → Dashboard (Ringkasan Riwayat & Tombol Mulai Penilaian; plus Tab Rekap Admin jika `role == "admin"`) → Halaman Kuesioner (20 Pertanyaan dikelompokkan per Domain) → Validasi & Simpan ke Firestore → Halaman Hasil (Grafik Skor per Domain, Tingkat Kematangan, Daftar Rekomendasi, & Tombol Cetak PDF) → Kembali ke Dashboard / Logout.

## 11. Pembagian Tugas Kelompok
* **Pengembang (Lead Teknis):** Setup proyek Firebase & Security Rules, generate dan audit kode di AI Studio, deploy GitHub Pages, pembuatan diagram alur & struktur database, serta penulisan Laporan Bab 3 (Perancangan) dan Bab 4 (Implementasi).
* **Teman 1 (Konten Kuesioner & Dokumentasi UI):** Menyusun 20 pertanyaan (4 per domain) dan 20 rekomendasi perbaikan dalam format tabel (`Domain | Pertanyaan | Rekomendasi`), serta mengambil tangkapan layar (*screenshot*) hasil aplikasi untuk lampiran Bab 4.
* **Teman 2 (Laporan Teori & Kesimpulan):** Menyusun Laporan Bab 1 (Latar Belakang, Tujuan, Manfaat), Bab 2 (Konsep Keamanan Informasi, CIA Triad, Ringkasan ISO/IEC 27001), dan Bab 5 (Kesimpulan & Saran).
* **Teman 3 (Presentasi & Pengujian QA):** Menyusun slide PPT (8–10 slide) dan melakukan pengujian fungsional di perangkat mobile (HP) untuk mencatat bug atau alur antarmuka yang membingungkan.

## 12. Checklist Kelulusan Proyek UAS
* [ ] Aplikasi berjalan live dan dapat diakses publik melalui tautan GitHub Pages.
* [ ] Fitur registrasi, login, pengisian 20 soal, perhitungan skor, riwayat, cetak PDF, dan panel Admin berjalan tanpa error.
* [ ] Seluruh file kode terpisah modular dengan komentar fungsi dan dilindungi `ErrorBoundary` per bagian.
* [ ] Firestore Security Rules terpasang dan teruji menolak akses tidak sah.
* [ ] Laporan lengkap (Bab 1–5) dan file presentasi (PPT) siap.
* [ ] Seluruh anggota tim memahami alur sistem dan poin keamanan untuk sesi demo.
