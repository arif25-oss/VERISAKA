# PRD: VERISAKA — Aplikasi Web Verifikasi 5 Pilar Keamanan Informasi

Dokumen Spesifikasi Produk dan Arsitektur Teknis **VERISAKA** (*Verification / Veritas* + *Saka Guru*), platform penilaian tingkat kematangan keamanan informasi berbasis **ISO/IEC 27001**. Dokumen ini berfokus pada implementasi utama **Aplikasi Web Murni (`web/`)** dengan arah visual **Swiss Utilitarian Modern** yang terhubung ke **Firebase Authentication** dan **Cloud Firestore** (berkas Android lama tetap tersimpan utuh sebagai arsip di folder `app/`).

---

## 1. Tujuan & Filosofi Produk

**VERISAKA** membantu organisasi mengevaluasi kepatuhan keamanan informasi secara objektif pada **5 pilar (domain) kontrol utama** (*Saka Guru*): jika satu pilar rapuh, keseluruhan tata kelola keamanan organisasi menjadi rentan. Pengguna mengisi kuesioner terstruktur, sistem menghitung skor per pilar dan skor total, memetakan pilar prioritas, menyusun rekomendasi perbaikan terkelompok, menyegel laporan dengan **SHA-256 V2**, dan menerbitkan laporan **PDF A4** resmi.

---

## 2. Pengguna dan Peran (Role)

- **Pengguna (`pengguna`):**
  - Mendaftar dan masuk dengan Email/Kata Sandi (wajib verifikasi email) atau akun Google.
  - Mengisi kuesioner 5 pilar dengan dukungan auto-save draft, meninjau grafik perbandingan domain, analisis pilar terkuat/terlemah, rekomendasi perbaikan, memverifikasi segel integritas SHA-256 V2, mencetak/menyimpan laporan PDF A4, dan melihat riwayat pribadinya.
- **Admin (`admin`):**
  - Memiliki seluruh hak akses Pengguna ditambah **Panel Admin** untuk memantau ringkasan organisasi, menelusuri direktori akun terdaftar/aktif, menyaring rekap seluruh penilaian dalam satu pencarian & filter terpadu, mengekspor **PDF A4 Rekap Semua Hasil Audit & Temuan Rekomendasi** (cakupan terfilter atau seluruh akun), menghapus riwayat penilaian, serta mengelola bank soal (CRUD pertanyaan + 2–5 opsi jawaban kustom + muat 20 soal standar).
  - Penetapan peran Admin dikelola murni melalui field `users/{uid}.role == "admin"` di Firebase Console tanpa email *hardcoded* di kode maupun `firestore.rules`.

---

## 3. Fitur Utama Web Murni

1. **Autentikasi Terverifikasi, Anti-Enumerasi & Sesi Idle 15 Menit:**
   - Email & Kata Sandi (minimal 8 karakter: huruf besar, huruf kecil, angka) serta Google Sign-In Popup.
   - Gerbang verifikasi email wajib (`email_verified == true`) sebelum akses Beranda & Firestore.
   - Reset kata sandi berpesan netral anti-enumerasi dengan cooldown 60 detik.
   - Penjaga sesi idle **15 menit** (peringatan hitung mundur 60 detik pada menit ke-14) yang otomatis mempertahankan draft kuesioner pada tab sesi aktif bila pengguna harus masuk kembali.
2. **Kuesioner 5 Pilar (20 Soal Bawaan, Dinamis hingga 50 Soal):**
   - Setiap butir mendukung 2–5 pilihan jawaban berskor `0–100` (bawaan: `Ya = 100`, `Sebagian = 50`, `Tidak = 0`).
   - **Auto-Save Draft (`sessionStorage`):** jawaban tersimpan otomatis per `uid` (hanya `{ key, label, score }`, tanpa PII/token) sehingga aman saat *reload* atau *timeout* sesi.
   - **Pembaruan DOM Terarah (*Targeted DOM Patching*):** perubahan pilihan jawaban hanya menambal node terkait tanpa menghancurkan fokus keyboard atau menggulir ulang layar; mendukung tombol panah ARIA `radiogroup`/`radio`.
   - Pada tampilan Mobile Web (`<= 820px`), footer tetap bersih hingga 100% soal terjawab, lalu menampilkan tombol **Simpan & Hitung Skor**; batas tunggu simpan (*timeout*) 15 detik mencegah UI macet saat offline.
3. **Perhitungan Skor & Kategori Kematangan:**
   - Skor domain = rata-rata skor seluruh pertanyaan terjawab pada domain tersebut (dibulatkan 1 desimal).
   - Skor total = rata-rata skor seluruh domain aktif.
   - Kategori: `0 – 39` (**Rendah**), `40 – 69` (**Sedang**), `70 – 100` (**Tinggi**).
4. **Analisis Pilar, Grafik Domain & Rekomendasi Otomatis:**
   - Menampilkan cincin skor SVG animasi, distribusi kepatuhan (*Terpenuhi / Sebagian / Belum*), identifikasi *Saka Terlemah* & *Pilar Terkuat*, grafik batang 5 domain dengan garis ambang 40% dan 70%, serta daftar rekomendasi perbaikan terkelompok untuk seluruh kontrol berskor `< 100`.
5. **Segel Integritas Kriptografi `VERISAKA-SHA256-V2`:**
   - Menghitung digest SHA-256 kanonis melalui Web Crypto API (`crypto.subtle`) atas `userId`, `userNama`, `sealedAtMillis`, `skorTotal`, `tingkat`, `skorDomain`, dan rincian penuh jawaban (`questionId`, `domainId`, `domainNama`, `urutan`, `teksPertanyaan`, `jawaban`, `skor`, `rekomendasi`).
   - Diverifikasi secara *constant-time* dengan status *Terverifikasi Utuh*, *Terdeteksi Perubahan Data*, atau *Dokumen Pra-Segel* (kompatibel mundur dengan `V1` & `LEGACY`).
6. **Ekspor Laporan PDF A4 (Individu & Rekap Organisasi):**
   - Cetak/simpan PDF A4 melalui `@media print` (`window.print()`) untuk laporan individu maupun lembar cetak khusus `#admin-print-sheet` (Ringkasan Eksekutif, Tabel Seluruh User & Skor 5 Pilar, serta Daftar Temuan Rekomendasi Lengkap Per Audit).
7. **Pengalaman Web Natif (SPA Profesional Tanpa Build Step):**
   - **Hash URL Router:** `#/masuk`, `#/verifikasi`, `#/beranda`, `#/kuesioner`, `#/hasil/:id`, `#/admin/rekap`, `#/admin/soal` mendukung *Back/Forward* browser dan *deep-link*.
   - **Tema Manual:** pengalih **Sistem / Terang / Gelap** disertai `theme-init.js` pra-render bebas FOUC.
   - **Deteksi Jaringan Real-Time:** banner offline otomatis saat koneksi terputus.
   - **Aksesibilitas Penuh:** *skip-link*, *skeleton loaders*, *focus trap* + pemulihan fokus pada seluruh modal, serta dukungan `prefers-reduced-motion`.

---

## 4. Lima Pilar (Domain) Keamanan Informasi

1. **Kebijakan Keamanan** (*Security Policy & Governance*)
2. **Akses dan Password** (*Access Control & Authentication*)
3. **Keamanan Data dan Backup** (*Data Protection & Recovery*)
4. **Keamanan Fisik** (*Physical & Environmental Security*)
5. **Penanganan Insiden** (*Incident Response & Continuity*)

---

## 5. Arsitektur Teknis & Struktur Berkas Web

- **Frontend Web Murni (`web/`):** HTML5 semantik, CSS3 modular (`styles/tokens.css`, `base.css`, `layout.css`, `views.css`, `print.css`), JavaScript ES Modules murni (`app.js`, `data-scoring.js`, `ui-render.js`, `js/*.js`, `js/views/*.js`), dan `manifest.json` — nol dependensi bundler npm, siap langsung dijalankan di GitHub Pages.
- **Backend & Database:** Firebase Authentication + Cloud Firestore (`users`, `questions`, `assessments`) dengan pembatasan kuota kueri (`limit` 50 soal, 50 riwayat pengguna, 100 rekap Admin, 200 akun Admin).
- **CI/CD:** `.github/workflows/deploy-web.yml` otomatis menerbitkan folder `web/` ke GitHub Pages pada setiap push ke `main`.

---

## 6. Standar Desain UI/UX (Swiss Utilitarian Modern)

- **Identitas Visual Non-Template:** Kanvas netral murni (`#fafafa` terang / `#09090b` gelap), tanpa dot-grid, tanpa gradasi hero dekoratif, tanpa kartu bertumpuk, sudut presisi (`6px–10px`), dan aksen tunggal **Swiss Cobalt Ink** (`#1d4ed8` / `#60a5fa`).
- **Tipografi & Hierarki:** *Plus Jakarta Sans* untuk keterbacaan antarmuka dan *JetBrains Mono* (`tabular-nums`) untuk seluruh angka skor, kode verifikasi, dan metrik audit.
- **Kontras & Responsivitas:** Seluruh pasangan warna teks, tombol, dan badge memenuhi **WCAG AA ≥ 4.5:1** pada Mode Terang dan Mode Gelap; tata letak adaptif dari ponsel sempit (`<= 820px`, navigasi bawah + kartu vertikal) hingga layar desktop lebar (rel navigasi kiri + tata letak 2 kolom kuesioner & panel admin).

---

## 7. Jaminan Keamanan & Pengujian Terverifikasi

1. **Firestore Security Rules *Default-Deny*:** Wajib `email_verified == true`, isolasi PII pengguna, penolakan eskalasi peran (`role` hanya bisa diubah via konsol admin), dokumen `assessments` bersifat *immutable* (`allow update: if false`), serta wajib `integrityHash` (64-hex) dan `sealedAtMillis`.
2. **Keamanan Sisi Klien Web:** Nol `innerHTML`/`outerHTML`, nol skrip *inline*, *Content Security Policy* (CSP) ketat, `referrer` `strict-origin-when-cross-origin`, serta validasi sanitasi input sebelum penulisan Firestore.
3. **Pengujian Otomatis:**
   - `web/data-scoring.test.js`: menguji perhitungan skor, batas kematangan, pengelompokan rekomendasi, kebijakan sandi, validasi input, penyegelan & deteksi *tampering* `VERISAKA-SHA256-V2`/`V1`/`LEGACY`, serta router hash URL.
   - `firestore.test.js`: memvalidasi aturan keamanan Firestore pada emulator lokal (`4/4` skenario).
