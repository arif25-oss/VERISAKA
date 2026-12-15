# Audit Keamanan Informasi (Android)

Aplikasi Android natif berbasis **Kotlin** dan **Jetpack Compose** (Material Design 3) untuk mengukur tingkat kematangan keamanan informasi organisasi melalui kuesioner 5 domain (20 pertanyaan), perhitungan skor otomatis, grafik perbandingan antar-domain, rekomendasi perbaikan, ekspor laporan PDF natif, serta Panel Admin.

## Fitur Utama

- **Autentikasi Google Sign-In**: Menggunakan Jetpack Credential Manager (`GetSignInWithGoogleOption` & auto sign-in) dengan sinkronisasi profil ke Cloud Firestore (`users/{uid}`).
- **Kuesioner 5 Domain (20 Pertanyaan)**: Mencakup *Kebijakan Keamanan*, *Akses dan Password*, *Keamanan Data dan Backup*, *Keamanan Fisik*, dan *Penanganan Insiden* dengan bobot jawaban `Ya (100)`, `Sebagian (50)`, dan `Tidak (0)`.
- **Perhitungan Skor & Tingkat Kematangan**:
  - `0 – 39`: **Rendah**
  - `40 – 69`: **Sedang**
  - `70 – 100`: **Tinggi**
- **Rekomendasi Perbaikan & Grafik Domain**: Grafik batang perbandingan skor antar-domain menggunakan Compose `Canvas` dan daftar rekomendasi perbaikan yang dikelompokkan per domain untuk jawaban *Tidak* dan *Sebagian*.
- **Ekspor Laporan PDF Natif**: Mencetak atau menyimpan laporan audit multi-halaman berformat A4 melalui `PdfDocument` dan Android `PrintManager` tanpa izin penyimpanan tambahan.
- **Riwayat Penilaian (Snapshot Permanen)**: Menyimpan salinan teks pertanyaan, jawaban, skor, dan rekomendasi pada saat audit selesai.
- **Panel Admin (`role == "admin"`)**: Memantau rekap hasil penilaian seluruh pengguna serta menambah, mengedit, menghapus, atau memuat 20 soal bawaan ke koleksi `questions`.

## Arsitektur & Keamanan

- **UI & Navigasi**: Jetpack Compose + Material 3 (tema adaptif Terang/Gelap mengikuti sistem) dengan Navigation Compose (`@Serializable` routes) dan tata letak responsif (`NavigationBar` / `NavigationRail`).
- **Database & Security Rules**: Cloud Firestore dengan aturan keamanan terverifikasi (`firestore.rules`) untuk isolasi data per pengguna, validasi skema, dan perlindungan terhadap *privilege escalation*.
