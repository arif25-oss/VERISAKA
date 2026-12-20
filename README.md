# VERISAKA — Verifikasi 5 Pilar Keamanan Informasi (Web Murni)

**VERISAKA** (*Verification / Veritas* + *Saka Guru*) adalah aplikasi web evaluasi dan verifikasi tingkat kematangan keamanan informasi berbasis **5 Pilar ISO/IEC 27001**. Sistem ini dibangun sebagai **Single-Page Application (SPA) Web Murni** tanpa *bundler* npm, menggunakan **Firebase Authentication**, **Cloud Firestore (Named Database)**, **Firebase App Check (Google Cloud Fraud Defense / reCAPTCHA Enterprise)**, serta segel integritas kriptografi **SHA-256 V2** di sisi klien melalui Web Crypto API.

> **Status Repositori & Arsip Android:**
> - **Cabang Utama (`main`):** Berfokus 100% pada **Aplikasi Web Murni (`web/`)** yang responsif Desktop & Mobile Browser dan dipublikasikan otomatis ke GitHub Pages melalui `.github/workflows/deploy-web.yml`.
> - **Arsip Android (`archive/android-native`):** Kode sumber proyek Android native (Kotlin/Gradle) terdahulu disimpan utuh pada cabang terpisah **`archive/android-native`** agar cabang `main` tetap bersih khusus Web.

---

## Dokumentasi Akademis & Referensi

Repositori ini dilengkapi dokumentasi terverifikasi untuk kebutuhan pembacaan mahasiswa, evaluasi dosen, penyusunan laporan akhir, dan presentasi (PPT) mata kuliah Keamanan Informasi:

| Dokumen | Kegunaan |
| :--- | :--- |
| [`PRD.md`](./PRD.md) | Spesifikasi produk, standar desain *VERISAKA Emerald*, kontrak keamanan, dan batas arsitektur. |
| [`docs/PANDUAN-ARSITEKTUR-DAN-ALUR-KODE.md`](./docs/PANDUAN-ARSITEKTUR-DAN-ALUR-KODE.md) | **Panduan Visual & Bedah Kode (Mahasiswa & Dosen):** 5 diagram/flowchart Mermaid (arsitektur, ketergantungan modul, autentikasi & idle 15 menit, sequence SHA-256 V2, panel Admin), peta lengkap seluruh berkas (*dari apa ke mana*), dan bedah potongan kode nyata. |
| [`docs/ARSITEKTUR-KEAMANAN.md`](./docs/ARSITEKTUR-KEAMANAN.md) | **Bahan Laporan:** bahasa & format data, alur lengkap sistem (awal hingga kembali ke awal), matriks kontrol keamanan (CIA Triad & OWASP), *threat model* objektif, serta bukti pengujian. |
| [`docs/OUTLINE-LAPORAN-PPT.md`](./docs/OUTLINE-LAPORAN-PPT.md) | **Bahan Presentasi (PPT):** kerangka 12 slide terurut, poin bicara ringkas, diagram alur siap salin, dan antisipasi tanya-jawab dosen. |
| [`firestore.rules`](./firestore.rules) & [`firebase-blueprint.json`](./firebase-blueprint.json) | Aturan keamanan *server-side* Firestore (*default-deny*) dan skema koleksi resmi. |
| [`tests/`](./tests/README.md) | Suite pengujian otomatis terisolasi (`tests/data-scoring.test.js` & `tests/firestore.rules.test.js`), terpisah dari `web/` agar tidak ikut dipublikasikan ke situs produksi. |

---

## Fitur Terverifikasi Aplikasi Web (`web/`)

- **Kuesioner 5 Pilar ISO/IEC 27001 (20 Soal Pilihan Ganda A–E)**
  - Mencakup 5 domain kontrol (*Kebijakan Keamanan*, *Akses dan Password*, *Keamanan Data dan Backup*, *Keamanan Fisik*, *Penanganan Insiden*), masing-masing 4 soal bawaan dengan 5 opsi pilihan ganda **A–E** berskor linier kelipatan 20 (`20, 40, 60, 80, 100`).
  - Angka bobot skor **disembunyikan** selama pengerjaan kuesioner agar tidak membocorkan kunci jawaban.
  - Mendukung bank soal dinamis hingga 50 soal (2–5 opsi kustom `0–100`) serta kompatibilitas mundur untuk riwayat lama berformat `Ya / Sebagian / Tidak`.
  - **Auto-Save Draft (`sessionStorage`)** per `uid` (hanya menyimpan `{ key, label, score }` tanpa token/PII), penjaga keluar tab (`beforeunload`) bila ada draft belum disimpan, pembaruan DOM terarah (*targeted DOM patching*), navigasi keyboard ARIA `radiogroup`, serta **Modal Konfirmasi Final** sebelum penyegelan permanen.
- **Autentikasi Terverifikasi & Perlindungan Sesi**
  - Masuk dan pendaftaran menggunakan **Email & Kata Sandi** (4 syarat: minimal 8 karakter, huruf besar, huruf kecil, angka; dilengkapi cek kecocokan konfirmasi sandi *live* dan pengalih visibilitas sandi yang otomatis tersembunyi kembali saat pindah form/submit) serta **Google Sign-In Popup**.
  - **Gerbang Verifikasi Email Wajib:** akun belum terverifikasi (`email_verified == false`) ditahan pada layar verifikasi dan ditolak oleh `firestore.rules`.
  - **Lupa Kata Sandi Anti-Enumerasi** dengan pesan netral dan jeda anti-spam 60 detik.
  - **Persistensi Sesi Tab (`browserSessionPersistence`) & Idle Session Guard 15 Menit Lintas Refresh:** menutup tab atau browser Chrome secara otomatis mengakhiri sesi Pengguna maupun Admin sehingga wajib masuk ulang; peringatan hitung mundur 60 detik muncul pada menit ke-14, dan *timestamp* aktivitas terakhir disimpan di `sessionStorage` (tanpa token/PII) sehingga *refresh* (`F5`) melanjutkan sisa waktu idle secara akurat dan langsung memaksa keluar bila sudah ≥ 15 menit (draft kuesioner di tab aktif tetap aman).
- **Segel Integritas Kriptografi `VERISAKA-SHA256-V2` & Laporan PDF A4**
  - Setiap hasil penilaian disegel menggunakan Web Crypto API (`crypto.subtle.digest("SHA-256")`) atas payload kanonis `VERISAKA-SHA256-V2` (mengikat `userId`, `userNama`, `sealedAtMillis`, `skorTotal`, `tingkat`, `skorDomain`, dan rincian jawaban lengkap), diverifikasi dengan pembandingan *constant-time* **serta** audit konsistensi matematis (skor jawaban ↔ 5 pilar ↔ skor total ↔ kategori tingkat).
  - Cincin skor kematangan (`0–39` Rendah, `40–69` Sedang, `70–100` Tinggi), analisis *Saka Terlemah* & *Pilar Terkuat*, grafik batang 5 pilar (ambang 40% & 70%), rekomendasi perbaikan terkelompok untuk seluruh skor `< 100`, ekspor **PDF A4** melalui `@media print`, serta **Modal Privasi & Ekspor Data Pribadi (JSON)**.
- **Panel Administrator (`role == "admin"`)**
  - Rekap penilaian lintas pengguna dengan pencarian, filter terpadu, dan *pagination* berbasis kursor (**Muat Lebih Banyak**), direktori akun terdaftar, ekspor PDF A4 rekap seluruh audit, penghapusan riwayat penilaian, manajemen CRUD bank soal (Desktop & Mobile), serta tombol **Sinkronkan 20 Soal Baru** berbasis transaksi `writeBatch`.
- **Desain Arsitektural Flat — VERISAKA Emerald**
  - Permukaan datar (*flat*) berbingkai `1px` tegas tanpa bayangan kabur (`--shadow-card: none`): Mode Terang memakai kanvas `#f5f7f6`, permukaan kartu `#ffffff`, batas `#dce3e0`, dan aksen hijau **WCAG AA** `#047857` untuk teks aksen serta tombol utama berteks putih (`#059669` khusus elemen non-teks); Mode Gelap memakai kanvas `#0b0f13`, permukaan `#11171e`, batas `#222d38`, dan aksen `#34d399` (tombol solid `#047857`).
  - Tipografi *Plus Jakarta Sans* (`tabular-nums`) untuk antarmuka dan angka metrik/skor biasa, serta *JetBrains Mono* khusus untuk digest `SHA-256` dan ID laporan/verifikasi.
  - Tata letak responsif Desktop (`>= 1024px`: autentikasi *split-screen* 40/60, sidebar navigasi kiri penuh `244px` dengan menu pop-up profil & tema di kaki sidebar tanpa topbar kosong, sub-grid 2 kolom otomatis menumpuk 1 kolom di `< 1080px`) dan Mobile/Tablet (`<= 1023px`: topbar ringkas `54px`, navigasi bawah 4 tab `58px`, strip progres sticky ringkas, hero hasil rata kiri, serta form autentikasi *above-the-fold*).
  - Pengalih tema **Sistem / Terang / Gelap** bebas kedipan (`web/js/theme-init.js`), *Hash URL Router* (`#/beranda`, `#/kuesioner`, `#/hasil/:id`, `#/admin/rekap`, `#/admin/soal`), banner deteksi *offline* real-time, serta isolasi modal (`inert`, kunci gulir latar, *focus trap* keyboard).

---

## Ringkasan Keamanan Berlapis

1. **Proteksi Klien (Browser):** *Content Security Policy* (CSP) ketat pada `web/index.html` dengan `connect-src` terbatas ke origin spesifik proyek Firebase & reCAPTCHA (tanpa wildcard luas `*.googleapis.com`/`*.firebaseio.com`), nol `innerHTML`/`outerHTML`, nol skrip *inline*, penjaga anti-*Clickjacking* (*frame-busting*) pra-render khusus domain produksi, jeda anti-kirim beruntun, audit matematis ganda pada verifikasi SHA-256, pengamanan *hash router* terhadap URL *percent-encoding* rusak, penolakan nilai skor `NaN`/`Infinity` serta opsi *draft* tak resmi, penjaga peran Admin sisi klien (*defense-in-depth*), serta `Referrer-Policy: strict-origin-when-cross-origin`.
2. **Atestasi Aplikasi (Anti-Bot):** **Firebase App Check** terintegrasi dengan **Google Cloud Fraud Defense (reCAPTCHA Enterprise)** melalui `ReCaptchaEnterpriseProvider` (`isTokenAutoRefreshEnabled: true`) serta konfigurasi Web App terpisah dari Android dan pembatasan HTTP Referrer di Google Cloud Credentials. *(Status aktual: **Cloud Firestore Enforced**, Authentication pada mode Monitoring).*
3. **Otorisasi & Integritas Basis Data (`firestore.rules`):** *Default-deny catch-all*, wajib `email_verified == true`, isolasi PII (`users/{uid}`), anti-eskalasi peran (*role* tidak dapat diubah sendiri), validasi menyeluruh atas **seluruh pilar** `skorDomain` (`isValidDomainScores`) serta validasi berbatas ekspresi CEL (`isValidAnswersListBounded`: validasi penuh elemen awal, perwakilan 5 pilar, dan elemen akhir agar tetap jauh di bawah batas 1.000 ekspresi Cloud Firestore), jendela waktu `sealedAtMillis` ketat anti-*backdate*, kewajiban segel `integrityHash` 64-hex, serta koleksi `assessments` bersifat *immutable* (`allow update: if false`).
4. **Server Lokal (`server.mjs`) & Isolasi Pengujian:** Menyajikan hanya folder `web/` (berkas uji berada terpisah di `tests/` sehingga tidak pernah terekspos ke publik) dengan proteksi *path traversal*, pemblokiran *dotfile* & *null byte*, pembatasan metode `GET`/`HEAD`, serta header `X-Content-Type-Options: nosniff`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, dan dukungan `ENFORCE_FRAME_DENY=1`.

---

## Transparansi Data Publik & Privasi Repositori

Repositori ini diaudit agar **tidak mengandung data sensitif atau rahasia server**:

- **Tidak ada** *Secret Key*, *Firebase Admin SDK / Service Account JSON*, berkas `.env`, keystore Android (`.jks`/`.keystore`), *token* sesi, maupun data pribadi/email pengguna nyata di dalam repositori.
- **Konfigurasi klien publik yang sengaja ditampilkan:**
  - `firebaseConfig` pada `web/firebase-config.js` (`apiKey`, `projectId`, `appId`, `authDomain`) dan `RECAPTCHA_ENTERPRISE_SITE_KEY` adalah **pengenal klien publik** yang memang wajib dibaca browser sesuai desain resmi Firebase Web SDK dan reCAPTCHA Enterprise.
  - Keamanan proyek **tidak** bergantung pada kerahasiaan `apiKey` klien tersebut, melainkan ditegakkan melalui **Firestore Security Rules**, **pembatasan HTTP Referrer** di Google Cloud Console, dan **Firebase App Check**.
- **Penetapan Peran Admin:** Tidak ada alamat email admin yang ditanamkan (*hardcoded*) di kode sumber maupun `firestore.rules`. Seluruh akun baru otomatis dibuat dengan `role: "pengguna"`; promosi ke `"admin"` dilakukan langsung melalui Firebase Console pada dokumen `users/{uid}`.

---

## Peta Struktur Repositori

| Jalur | Peran Utama |
| :--- | :--- |
| `web/index.html` & `web/manifest.json` | Shell HTML5 semantik (1 `<main>` aktif, skip-link adaptif), CSP ketat, muat CSS paralel 1-hop, banner offline, 8 modal aksesibel (termasuk Privasi & Ekspor JSON), dan manifest Web App. |
| `web/styles/` | 9 berkas CSS modular (`tokens.css` VERISAKA Emerald WCAG AA, `base.css`, `layout.css`, `views-dashboard.css`, `views-questionnaire.css`, `views-result.css`, `views-admin.css`, `views-modals.css`, `print.css`) yang dimuat paralel langsung dari `web/index.html`. |
| `web/firebase-config.js` | Inisialisasi Firebase Web SDK v11.6.0 (`initializeAuth` + `browserSessionPersistence`, Named Firestore DB, dan App Check reCAPTCHA Enterprise). |
| `web/data-scoring.js`, `web/js/data/` & `web/js/core/` | Facade mesin hitung skor & validasi input yang memisahkan bank 20 soal A–E (`default-questions.js`) dan kriptografi `VERISAKA-SHA256-V2` + audit matematis (`integrity-crypto.js`). |
| `web/app.js` & `web/js/controllers/` | Orkestrator utama SPA (`app.js`) bersama 5 modul pengendali: `app-state.js`, `auth-ui.js`, `session-idle.js`, `firestore-assessment.js`, dan `admin-controller.js`. |
| `web/ui-render.js` & `web/js/views/` | Perender tampilan DOM aman (`dashboard-view.js`, `questionnaire-view.js`, `result-view.js`, serta `admin-view.js` bersama `admin-recap-tab.js`, `admin-questions-tab.js`, `admin-print-sheet.js`). |
| `web/js/` | Utilitas modular: `dom-utils.js`, `draft-router.js` (router, draft, cooldown submit, pagination merge & timestamp idle), `modal-focus.js`, `theme-init.js` (tema & frame-busting domain produksi), dan `theme-network.js`. |
| `server.mjs` | Server HTTP statis Node.js lokal (port 3000) dengan header keamanan, opsi `ENFORCE_FRAME_DENY=1`, dan proteksi *path traversal*. |
| `firestore.rules` | Aturan keamanan *server-side* Cloud Firestore (*default-deny*, validasi 5 pilar, validasi jawaban O(1) `isValidAnswersListBounded`, dan jendela timestamp segel ketat). |
| `tests/` | Suite pengujian terisolasi di luar `web/`: `data-scoring.test.js` (19 uji unit), `firestore.rules.test.js` (5 kelompok uji aturan Firestore), dan `README.md`. |
| `docs/` | Dokumentasi akademis terverifikasi: Panduan Arsitektur Visual & Bedah Kode (`PANDUAN-ARSITEKTUR-DAN-ALUR-KODE.md`), Laporan (`ARSITEKTUR-KEAMANAN.md`), dan Slide (`OUTLINE-LAPORAN-PPT.md`). |
| Cabang `archive/android-native` *(Arsip)* | Cadangan utuh proyek Android native terdahulu pada cabang Git terpisah (tidak berada di cabang `main`). |

---

## Menjalankan & Memverifikasi Secara Lokal

Membutuhkan **Node.js v20+** (tanpa instalasi *bundler* frontend).

```bash
# 1. Jalankan server pengembangan lokal (http://localhost:3000)
npm run dev

# 2. Periksa sintaks seluruh 26 berkas JavaScript (server.mjs + web/ + tests/)
npm run lint

# 3. Verifikasi kelengkapan build statis Web
npm run build

# 4. Jalankan 19 uji unit logika skor, 20 soal A-E, ketahanan router/draft/sesi idle, audit matematis & SHA-256 V2
npm test
```

Untuk menguji 5 kelompok aturan keamanan Firestore terhadap emulator lokal (membutuhkan Firebase CLI, Java, dan `npm install --no-save @firebase/rules-unit-testing`):

```bash
FIRESTORE_EMULATOR_HOST="127.0.0.1:8085" npm run test:rules
```

Publikasi ke GitHub Pages berjalan otomatis setiap push ke cabang `main` yang menyentuh `web/**` melalui `.github/workflows/deploy-web.yml` (dengan gerbang wajib `npm run build` + `npm test`, izin *least-privilege*, dan `persist-credentials: false`).
