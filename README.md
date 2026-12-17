# VERISAKA — Verifikasi 5 Pilar Keamanan Informasi (Web Murni)

**VERISAKA** (*Verification / Veritas + Saka Guru*) adalah aplikasi web penilaian dan verifikasi tingkat kematangan keamanan informasi berbasis **ISO/IEC 27001** dengan arah visual **Swiss Utilitarian Modern**, didukung **Firebase Authentication**, **Cloud Firestore**, dan segel integritas kriptografi **SHA-256 V2**.

> **Catatan Fokus Repositori:** Pengembangan aktif repositori ini berfokus penuh pada **Aplikasi Web Murni (`web/`)** yang ringan, responsif (Desktop & Mobile Browser), tanpa proses build npm, dan langsung terpublikasi melalui GitHub Pages. Berkas proyek Android lama tetap disimpan utuh sebagai arsip di folder `app/`.

---

## Fitur Utama Web Murni

- **Desain Swiss Utilitarian Modern & Tema Terang / Gelap / Sistem**
  - Kanvas monokrom bersih (*Paper White* `#fafafa` / *Graphite Neutral* `#09090b`), garis batas tipis (*hairline borders*), geometri tajam, satu aksen utama **Swiss Cobalt Ink**, serta seluruh kombinasi warna terverifikasi kontras **WCAG AA ≥ 4.5:1**.
  - Pengalih tema manual **Sistem / Terang / Gelap** di bilah atas & layar autentikasi, dilengkapi inisialisasi pra-render bebas kedipan (`web/js/theme-init.js`) tanpa skrip *inline* sehingga tetap patuh CSP ketat.
- **Autentikasi Terverifikasi & Anti-Enumerasi**
  - Pendaftaran dan masuk menggunakan **Email & Kata Sandi** (minimal 8 karakter: huruf besar, huruf kecil, angka) serta **Masuk dengan Google**.
  - **Gerbang Verifikasi Email Wajib:** akun belum terverifikasi ditahan hingga `email_verified == true`.
  - **Lupa Kata Sandi** dengan pesan netral anti-enumerasi dan jeda anti-spam 60 detik.
  - **Batas Sesi Idle 15 Menit** (peringatan hitung mundur 60 detik pada menit ke-14) yang menjaga keamanan akun tanpa menghilangkan draft jawaban kuesioner di tab aktif.
- **Kuesioner 5 Pilar Interaktif + Auto-Save Draft + Pembaruan DOM Terarah**
  - Mencakup 5 domain ISO/IEC 27001 (*Kebijakan Keamanan*, *Akses dan Password*, *Keamanan Data dan Backup*, *Keamanan Fisik*, *Penanganan Insiden*) dengan 20 soal bawaan (dinamis hingga 50 soal, masing-masing 2–5 opsi jawaban kustom).
  - **Auto-Save Draft (`sessionStorage`):** progres jawaban disimpan otomatis per `uid` (tanpa token/PII) dan dapat dilanjutkan langsung lewat tombol *Lanjutkan Draft* di Beranda.
  - **Targeted DOM Patching & ARIA Keyboard Radio:** memilih opsi hanya memperbarui elemen yang berubah tanpa kehilangan fokus keyboard atau posisi gulir; mendukung navigasi panah (`ArrowUp`/`ArrowDown`/`ArrowLeft`/`ArrowRight`).
  - Pada tampilan Mobile Web (`<= 820px`), footer tetap bersih selama kuesioner belum terisi 100%, lalu memunculkan tombol **Simpan & Hitung Skor** saat seluruh butir terjawab.
- **Routing Hash URL, Skeleton Loading, Deteksi Offline & Aksesibilitas**
  - Mendukung tombol *Back/Forward* browser dan *deep-link* (`#/beranda`, `#/kuesioner`, `#/hasil/:id`, `#/admin/rekap`, `#/admin/soal`).
  - Indikator status jaringan *offline/online* real-time, *skeleton loaders* pencegah *layout shift*, *skip-to-content link*, serta *keyboard focus trap* dan pemulihan fokus pada seluruh modal.
- **Laporan Hasil Audit, Segel `VERISAKA-SHA256-V2` & Ekspor PDF A4**
  - Cincin skor kematangan (`0–39` Rendah, `40–69` Sedang, `70–100` Tinggi), analisis pilar terlemah/terkuat, grafik batang perbandingan 5 domain (ambang 40% & 70%), rekomendasi perbaikan terkelompok, dan segel integritas **SHA-256 V2** (diverifikasi secara *constant-time*).
  - **Cetak / Simpan PDF A4** baik untuk laporan individu maupun **Ekspor PDF Rekap Semua Hasil Audit** khusus Admin (mendukung cakupan data terfilter maupun seluruh akun terdaftar).
- **Panel Administrator Terpadu (`role == "admin"`)**
  - Rekap penilaian lintas pengguna dengan pencarian & filter terpadu, direktori akun terdaftar/aktif, ekspor PDF rekap organisasi, hapus riwayat, serta manajemen CRUD bank soal (Desktop tabel & Mobile kartu vertikal).

---

## Arsitektur Modular Web (`web/`)

| Berkas / Folder | Tanggung Jawab |
| :--- | :--- |
| `web/index.html` & `web/manifest.json` | Shell semantik HTML5, CSP ketat, *skip-link*, banner offline, 6 modal aksesibel, dan manifest Web App. |
| `web/style.css` + `web/styles/` | CSS modular terpisah: `tokens.css`, `base.css`, `layout.css`, `views.css`, dan `print.css`. |
| `web/app.js` | Pengendali utama: Firebase Auth, listener real-time Firestore berbatas kuota, Hash Router, idle guard 15 menit, dan delegasi aksi. |
| `web/data-scoring.js` | Bank 20 soal ISO/IEC 27001, mesin perhitungan skor, validasi input, dan kriptografi `VERISAKA-SHA256-V2` (kompatibel V1). |
| `web/ui-render.js` + `web/js/views/` | Perender tampilan modular aman (nol `innerHTML`): `dashboard-view.js`, `questionnaire-view.js` (+ `patchQuestionnaireSelection`), `result-view.js`, `admin-view.js`. |
| `web/js/` | Utilitas inti: `theme-init.js`, `theme-network.js`, `modal-focus.js`, `draft-router.js`, dan `dom-utils.js`. |
| `web/firebase-config.js` | Konfigurasi inisialisasi Firebase Web SDK v11 (tanpa kredensial rahasia server). |
| `firestore.rules` & `firestore.test.js` | Aturan keamanan Firestore *default-deny* (wajib `email_verified`, isolasi PII, *immutable* assessments, wajib segel SHA-256 V2) + uji emulator otomatis. |

---

## Pengelolaan Peran Admin

Aplikasi **tidak menanamkan alamat email admin di kode sumber maupun aturan Firestore**. Seluruh akun baru otomatis dibuat dengan peran `pengguna`. Untuk menetapkan Admin, ubah field `role` pada dokumen `users/{uid}` di Firebase Console menjadi `"admin"`.

---

## Menjalankan & Memverifikasi Secara Lokal

- **Cek Sintaks Seluruh Modul Web:**
  ```bash
  node --check web/app.js web/data-scoring.js web/ui-render.js web/firebase-config.js web/js/*.js web/js/views/*.js
  ```
- **Uji Unit Logika Skor, Validasi, SHA-256 V2 & Router:**
  ```bash
  node --test web/data-scoring.test.js
  ```
- **Uji Aturan Keamanan Firestore (Emulator Lokal):**
  ```bash
  FIRESTORE_EMULATOR_HOST="127.0.0.1:8085" node --test firestore.test.js
  ```
- **Publikasi Otomatis:** Push ke cabang `main` otomatis menerbitkan isi folder `web/` ke GitHub Pages melalui `.github/workflows/deploy-web.yml`.
