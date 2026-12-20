# Panduan Arsitektur Visual, Peta Berkas & Bedah Kode — VERISAKA (Web Murni)

Dokumen ini merupakan **peta belajar dan referensi audit kode menyeluruh** bagi **mahasiswa** maupun **dosen pengampu** untuk memahami secara utuh bagaimana **VERISAKA (Web Murni)** bekerja—mulai dari arsitektur sistem, ketergantungan antar-modul (*import/export*), alur keamanan sesi dan kriptografi, hingga **bedah potongan kode nyata** pada setiap berkas di repositori publik ini.

> **Kesesuaian Fakta:** Seluruh diagram, nama berkas, fungsi, dan contoh kode pada dokumen ini disusun 100% sesuai kode sumber aktif pada cabang `main` (`26` berkas JavaScript terverifikasi `npm run lint` + `9` berkas CSS modular paralel + `firestore.rules`).

---

## Daftar Isi

1. [Diagram 1 — Arsitektur Sistem Menyeluruh](#1-diagram-1--arsitektur-sistem-menyeluruh)
2. [Diagram 2 — Peta Ketergantungan Antar-Modul (JS & CSS)](#2-diagram-2--peta-ketergantungan-antar-modul-js--css)
3. [Diagram 3 — Flowchart Autentikasi, Verifikasi Email & Idle Guard 15 Menit](#3-diagram-3--flowchart-autentikasi-verifikasi-email--idle-guard-15-menit)
4. [Diagram 4 — Sequence Diagram Penilaian, Segel SHA-256 V2 & PDF A4](#4-diagram-4--sequence-diagram-penilaian-segel-sha-256-v2--pdf-a4)
5. [Diagram 5 — Flowchart Panel Administrator & RBAC](#5-diagram-5--flowchart-panel-administrator--rbac)
6. [Peta Lengkap Seluruh Berkas ("Dari Apa ke Mana" & Fungsi Inti)](#6-peta-lengkap-seluruh-berkas-dari-apa-ke-mana--fungsi-inti)
7. [Bedah Kode Nyata End-to-End (*Code Walkthrough*)](#7-bedah-kode-nyata-end-to-end-code-walkthrough)
8. [Panduan Cepat Verifikasi Mandiri (Mahasiswa & Dosen)](#8-panduan-cepat-verifikasi-mandiri-mahasiswa--dosen)

---

## 1. Diagram 1 — Arsitektur Sistem Menyeluruh

Diagram berikut menggambarkan seluruh komponen runtime VERISAKA: aplikasi **SPA Web Murni (`web/`)** di browser pengguna, penyimpanan lokal berbatas tab, **Web Crypto API**, layanan **Google Firebase Cloud**, server pengembang lokal (`server.mjs`), serta pipeline publikasi **GitHub Pages**.

```mermaid
flowchart TB
    subgraph DEV["Pengembangan Lokal & CI/CD"]
        SRV["server.mjs<br/>HTTP Statis Port 3000 + Security Headers"]
        GHA[".github/workflows/deploy-web.yml<br/>Publikasi Otomatis Folder web/"]
        TST["tests/<br/>19 Unit Test + 5 Rules Test<br/>(Terisolasi di luar web/)"]
    end

    subgraph BROWSER["Browser Klien (Desktop & Mobile — SPA Web Murni)"]
        HTML["web/index.html + CSP Ketat<br/>+ 9 CSS Modular Paralel (web/styles/)"]
        APP["web/app.js (Orkestrator SPA)<br/>+ 5 Modul web/js/controllers/"]
        CORE["web/data-scoring.js<br/>+ default-questions.js + integrity-crypto.js"]
        VIEW["web/ui-render.js<br/>+ 7 Modul web/js/views/ (Anti-XSS el())"]
        CRYPTO["Web Crypto API<br/>crypto.subtle.digest SHA-256"]
        SESS["sessionStorage (Per Tab)<br/>• Sesi Firebase Auth (browserSessionPersistence)<br/>• Auto-Draft Kuesioner per UID<br/>• Timestamp Aktivitas Idle"]
        LOCAL["localStorage<br/>• Preferensi Tema (system/light/dark)"]
        PRINT["window.print() + @media print<br/>Ekspor PDF A4 (Individu & Rekap Admin)"]
    end

    subgraph CLOUD["Google Cloud & Firebase Backend"]
        AUTH["Firebase Authentication<br/>Email+Sandi & Google OAuth<br/>Wajib email_verified == true"]
        APPCHECK["Firebase App Check<br/>reCAPTCHA Enterprise (Fraud Defense)"]
        RULES["firestore.rules (Server-Side)<br/>Default-Deny · RBAC isAdmin()<br/>Validasi 5 Pilar & 20 Jawaban · Immutable"]
        DB[("Cloud Firestore<br/>Named Database<br/>• users/{uid}<br/>• questions/{id}<br/>• assessments/{id}")]
    end

    SRV -- "Menyajikan web/ (Lokal)" --> HTML
    GHA -- "Deploy web/ ke GitHub Pages" --> HTML
    HTML --> APP
    APP <--> CORE
    APP <--> VIEW
    CORE <--> CRYPTO
    APP <--> SESS
    APP <--> LOCAL
    VIEW --> PRINT

    APP -- "Sign-In / Verifikasi / Reset" --> AUTH
    APP -- "Token Atestasi Otomatis" --> APPCHECK
    APP -- "Read/Write + JWT + App Check" --> RULES
    RULES -- "Lolos Validasi" --> DB
```

**Ringkasan untuk Mahasiswa & Dosen:**
- Tidak ada server API kustom (*serverless SPA*). Seluruh logika tampilan berjalan di browser, sedangkan **batas kepercayaan (*trust boundary*)** berada di **Firebase Authentication**, **Firebase App Check**, dan **`firestore.rules`** di server Google Cloud.
- Berkas pengujian berada di `tests/` (di luar `web/`) agar tidak ikut terpublikasi ke GitHub Pages maupun dilayani oleh `server.mjs`.

---

## 2. Diagram 2 — Peta Ketergantungan Antar-Modul (JS & CSS)

Pasca pemecahan berkas besar, seluruh modul JavaScript menganut arah ketergantungan **satu arah (bebas siklus/*zero circular imports*)** menggunakan pola *facade* dan *controller factory*, sehingga dapat dijalankan langsung di browser modern sebagai ES Modules murni tanpa *bundler*.

```mermaid
flowchart LR
    IDX["web/index.html"] --> TINIT["web/js/theme-init.js<br/>(Pra-render Tema & Frame-Busting)"]
    IDX --> APP["web/app.js<br/>(Orkestrator SPA)"]

    subgraph CSS["Lapisan Gaya Paralel 1-Hop (web/styles/)"]
        IDX --> C1["styles/tokens.css"]
        IDX --> C2["styles/base.css"]
        IDX --> C3["styles/layout.css"]
        IDX --> V1["styles/views-dashboard.css"]
        IDX --> V2["styles/views-questionnaire.css"]
        IDX --> V3["styles/views-result.css"]
        IDX --> V4["styles/views-admin.css"]
        IDX --> V5["styles/views-modals.css"]
        IDX --> C5["styles/print.css"]
    end

    subgraph CTRL["5 Modul Pengendali (web/js/controllers/)"]
        APP --> CSTATE["app-state.js<br/>State, DOM Refs, Toast, Confirm"]
        APP --> CAUTH["auth-ui.js<br/>Form Auth, Checklist, Cooldown"]
        APP --> CSESS["session-idle.js<br/>Idle 15m, Logout, Mobile Sheet"]
        APP --> CFS["firestore-assessment.js<br/>Listeners, Deep-Link, Submit V2"]
        APP --> CADM["admin-controller.js<br/>CRUD Soal, Batch Sync, PDF Admin"]
    end

    subgraph DATA["Inti Data, Skor & Kriptografi"]
        DS["web/data-scoring.js (Facade)"] --> DQ["js/data/default-questions.js<br/>20 Soal A-E ISO 27001"]
        DS --> IC["js/core/integrity-crypto.js<br/>SHA-256 V2/V1 & Constant-Time"]
    end

    subgraph VIEWS["Lapisan Perender DOM Anti-XSS (web/js/views/)"]
        UIR["web/ui-render.js (Facade)"] --> VD["dashboard-view.js"]
        UIR --> VQ["questionnaire-view.js"]
        UIR --> VR["result-view.js"]
        UIR --> VA["admin-view.js (Facade)"]
        VA --> VAR["admin-recap-tab.js"]
        VA --> VAQ["admin-questions-tab.js"]
        VA --> VAP["admin-print-sheet.js"]
    end

    subgraph UTILS["Utilitas & Koneksi Cloud"]
        FB["web/firebase-config.js"]
        DOMU["js/dom-utils.js"]
        DRT["js/draft-router.js"]
        MF["js/modal-focus.js"]
        TN["js/theme-network.js"]
    end

    APP --> FB
    APP --> DS
    APP --> UIR
    APP --> DRT
    APP --> TN
    CFS --> FB
    CFS --> DS
    CFS --> DRT
    CADM --> FB
    CADM --> DS
    CADM --> UIR
    CSESS --> FB
    CSESS --> DRT
    UIR --> DOMU
    DOMU --> DS
    CSTATE --> MF
```

---

## 3. Diagram 3 — Flowchart Autentikasi, Verifikasi Email & Idle Guard 15 Menit

Diagram ini menjawab langsung pertanyaan keamanan sesi: apa yang terjadi saat pengguna masuk, menutup tab/Chrome, berpindah tab, atau menekan *refresh* (`F5`) setelah diam beberapa lama.

```mermaid
flowchart TD
    START(["Pengguna Membuka URL VERISAKA"]) --> INIT["firebase-config.js:<br/>initializeAuth(browserSessionPersistence)<br/>+ initializeAppCheck(reCAPTCHA Enterprise)"]
    INIT --> AUTHCB["app.js: onAuthStateChanged(auth)"]

    AUTHCB --> HASUSER{"Ada sesi user aktif<br/>di tab saat ini?"}
    HASUSER -- "Tidak (Baru buka / Tab baru /<br/>Chrome sempat ditutup)" --> LOGIN["Tampilkan Layar Masuk/Daftar (#/masuk)<br/>+ Bersihkan state & listener"]
    LOGIN --> ACT{"Aksi Pengguna"}
    ACT -- "Daftar Email+Sandi" --> REG["Validasi Nama + 4 Aturan Sandi<br/>createUserWithEmailAndPassword()<br/>sendEmailVerification()"]
    ACT -- "Masuk Email+Sandi" --> SIGNIN["signInWithEmailAndPassword()"]
    ACT -- "Masuk Google" --> GSIGN["signInWithPopup(googleProvider)"]
    ACT -- "Lupa Sandi" --> RESET["sendPasswordResetEmail()<br/>Pesan Netral Anti-Enumerasi + Cooldown 60d"]
    REG --> AUTHCB
    SIGNIN --> AUTHCB
    GSIGN --> AUTHCB

    HASUSER -- "Ya (Refresh F5 di tab yang sama)" --> LOADTS["draft-router.js:<br/>loadSessionLastActivity(uid, now)<br/>(Jepit timestamp masa depan ke now)"]
    LOADTS --> CHKIDLE{"Selisih waktu diam<br/>>= 15 menit (900.000 ms)?"}
    CHKIDLE -- "Ya (Sudah Kedaluwarsa)" --> FORCEOUT["triggerIdleLogout(true):<br/>1. Simpan draft kuesioner ke sessionStorage<br/>2. Hapus timestamp aktivitas<br/>3. Putus semua listener Firestore<br/>4. signOut(auth) -> tampilkan notifikasi idle"]
    FORCEOUT --> LOGIN

    CHKIDLE -- "Tidak (< 15 menit)" --> VERIFIED{"emailVerified === true?"}
    VERIFIED -- "Belum" --> VERIFYGATE["Tahan di Gerbang Verifikasi (#/verifikasi)<br/>Akses Firestore ditolak oleh firestore.rules<br/>Idle Guard tetap berjalan"]
    VERIFYGATE -- "Klik 'Saya Sudah Verifikasi'" --> RELOAD["user.reload() + getIdToken(true)"]
    RELOAD --> VERIFIED

    VERIFIED -- "Ya (Terverifikasi)" --> ENTER["enterVerifiedApp():<br/>1. Pulihkan draft tab (loadQuizDraft)<br/>2. ensureUserProfile() -> users/{uid}<br/>3. Buka rute dari Hash URL<br/>4. startIdleSessionGuard() (lanjutkan sisa waktu)<br/>5. Pasang listener Firestore berbatas kuota"]

    ENTER --> MONITOR["Pemantauan Idle Berkelanjutan (tiap 1 detik<br/>+ saat visibilitychange / focus tab)"]
    MONITOR --> WARN{"Diam >= 14 menit<br/>(840.000 ms)?"}
    WARN -- "Tidak (Ada interaksi)" --> RESETTS["resetIdleActivityTimer():<br/>Simpan epoch ms terbaru ke sessionStorage"]
    RESETTS --> MONITOR
    WARN -- "Ya (14–15 menit)" --> MODAL["Tampilkan Modal Peringatan<br/>Hitung Mundur 60 Detik"]
    MODAL -- "Klik 'Lanjutkan Sesi'" --> RESETTS
    MODAL -- "Habis 60 detik / Klik 'Keluar'" --> FORCEOUT
```

---

## 4. Diagram 4 — Sequence Diagram Penilaian, Segel SHA-256 V2 & PDF A4

Diagram urutan berikut memperlihatkan perjalanan data dari setiap klik jawaban di Kuesioner 5 Pilar hingga tersimpan permanen di Firestore, diverifikasi ulang secara kriptografis, dan dicetak ke PDF A4.

```mermaid
sequenceDiagram
    actor User as Pengguna Terverifikasi
    participant QV as questionnaire-view.js
    participant APP as app.js & firestore-assessment.js
    participant SS as sessionStorage (Tab)
    participant DS as data-scoring.js & integrity-crypto.js
    participant WC as Web Crypto API (SHA-256)
    participant FSR as Cloud Firestore + firestore.rules
    participant RV as result-view.js

    User->>QV: Pilih opsi A–E pada butir kontrol
    QV->>APP: Event click [data-action="select-answer"]
    APP->>DS: resolveQuestionOptions(q) (cocokkan opsi resmi)
    APP->>SS: saveQuizDraft(uid, {key, label, score})
    APP->>QV: patchQuestionnaireSelection() (DOM terarah, jaga fokus)

    Note over User,APP: Ketika 100% soal terjawab & klik "Simpan & Hitung Skor"
    User->>APP: Klik [data-action="submit-assessment"]
    APP->>User: Tampilkan Modal Konfirmasi Final (permanen)
    User->>APP: Konfirmasi "Segel & Simpan"

    APP->>DS: computeAssessment(questions, selectedAnswers)
    Note over DS: Tolak NaN/Infinity & opsi palsu<br/>Hitung skorDomain, skorTotal, tingkat
    DS-->>APP: {skorTotal, tingkat, skorDomain, answers[]}

    APP->>DS: computeAssessmentIntegrityHash(baseData + sealedAtMillis)
    DS->>WC: crypto.subtle.digest("SHA-256", canonicalBytesV2)
    WC-->>DS: 64-hex digest SHA-256 V2
    DS-->>APP: integrityHash

    APP->>FSR: setDoc(assessments/{id}, payload + serverTimestamp)
    Note over FSR: Cek isSignedIn(), userId==uid,<br/>isValidDomainScores(), isValidAnswersListBounded(),<br/>integrityHash 64-hex, sealedAtMillis, immutable
    FSR-->>APP: Tersimpan Permanen (200 OK)

    APP->>SS: clearQuizDraft(uid)
    APP->>RV: navigateTo("result", {assessmentId})
    APP->>DS: verifyAssessmentIntegrity(assessment)
    DS->>WC: Hitung ulang SHA-256 + constantTimeHexEqual()
    WC-->>RV: Status VERIFIED / TAMPERED / LEGACY
    RV-->>User: Tampilkan Cincin Skor, 5 Pilar, Rekomendasi & Segel V2

    User->>RV: Klik "Cetak / Simpan PDF"
    RV-->>User: window.print() (@media print A4 rapi)
```

---

## 5. Diagram 5 — Flowchart Panel Administrator & RBAC

Diagram berikut menjelaskan alur otorisasi ganda (*defense-in-depth* di klien dan server) serta seluruh fitur Panel Administrator pada tab **Rekap Penilaian** dan **Bank Soal**.

```mermaid
flowchart TD
    REQ(["Pengguna Membuka #/admin atau Aksi Admin"]) --> CLIENTCHK{"Cek Klien:<br/>appState.profile.role === 'admin'?"}
    CLIENTCHK -- "Bukan Admin" --> REDIR["Arahkan ke #/beranda<br/>Tolak aksi & hentikan listener Admin"]
    CLIENTCHK -- "Admin" --> SERVERCHK{"Cek Server (firestore.rules):<br/>isSignedIn() && users/{uid}.role == 'admin'?"}
    SERVERCHK -- "Tidak Sah" --> DENY["Firestore Permission Denied"]
    SERVERCHK -- "Sah" --> PANEL["admin-view.js<br/>Render Header + Tab Switcher"]

    PANEL --> TAB{"Tab Aktif"}
    TAB -- "Rekap Penilaian (#/admin/rekap)" --> RECAP["admin-recap-tab.js:<br/>• Strip KPI Organisasi Bersekat Garis Tipis<br/>• Direktori Akun (limit 200)<br/>• Pencarian debounce 160ms + Filter Tingkat & Peran<br/>• Tabel Desktop / Kartu Mobile (limit 100 + pagination)"]
    RECAP --> RACT{"Aksi Rekap"}
    RACT -- "Ekspor PDF" --> EXP{"Ada filter aktif?"}
    EXP -- "Ya" --> EXPMOD["Modal Pilih Cakupan:<br/>Terfilter vs Semua User"]
    EXP -- "Tidak" --> PRNT["admin-print-sheet.js -> window.print() A4"]
    EXPMOD --> PRNT
    RACT -- "Hapus Riwayat" --> DELASS["Modal Konfirmasi -> deleteDoc(assessments/{id})"]

    TAB -- "Bank Soal (#/admin/soal)" --> QTAB["admin-questions-tab.js:<br/>• Filter 5 Pilar<br/>• Daftar Soal Desktop / Mobile<br/>• Ringkasan Bobot Opsi Datar Tabular"]
    QTAB --> QACT{"Aksi Bank Soal"}
    QACT -- "Tambah / Ubah Soal" --> QMOD["admin-controller.js:<br/>Editor Opsi Dinamis (2–5 pilihan, skor 0–100)<br/>Validasi panjang teks & sanitasi"]
    QMOD --> QSAVE["setDoc / updateDoc ke questions/{id}<br/>(Divalidasi isValidQuestion di firestore.rules)"]
    QACT -- "Sinkronkan 20 Soal Baru" --> SYNC["Modal Konfirmasi -> writeBatch:<br/>update default_01..20 (jaga createdAt)<br/>atau set bila belum ada"]
    QACT -- "Hapus Soal" --> DELQ["Modal Konfirmasi -> deleteDoc(questions/{id})"]
```

---

## 6. Peta Lengkap Seluruh Berkas ("Dari Apa ke Mana" & Fungsi Inti)

Tabel berikut memetakan **setiap berkas penting** dalam repositori publik agar mahasiswa dan dosen dapat langsung melacak alur panggilan (*caller → callee*).

### A. Shell HTML, Manifest & Gaya CSS Modular (`web/` & `web/styles/`)

| Berkas | Dipanggil Oleh (Dari Mana) | Memanggil / Mengarah Ke (Ke Mana) | Fungsi Inti & Alasan Desain |
| :--- | :--- | :--- | :--- |
| `web/index.html` | Browser (titik masuk SPA) | `web/js/theme-init.js`, 9 berkas `web/styles/*.css`, `web/app.js`, `web/manifest.json` | Menyediakan CSP ketat (`connect-src` spesifik proyek), shell aksesibel (Auth, Verifikasi, Sidebar + Pop-up Profil Desktop, Topbar + Bottom Nav Mobile), 8 modal, dan slot cetak `#admin-print-sheet`. |
| `web/manifest.json` | `web/index.html` | `web/verisaka-logo.png` | Metadata Web App (nama, warna tema Emerald, ikon). |
| `web/styles/tokens.css` | `web/index.html` | Variabel CSS seluruh halaman | Token warna *VERISAKA Emerald* WCAG AA (`#047857` Terang, `#34d399` Gelap), permukaan *flat* (`--shadow-card: none`), dan skala tipografi/spasi. |
| `web/styles/base.css` | `web/index.html` | Elemen dasar & komponen global | Reset, tipografi *Plus Jakarta Sans* & *JetBrains Mono*, tombol, lencana status, kartu, input formulir, `prefers-reduced-motion`, dan *skeleton loader*. |
| `web/styles/layout.css` | `web/index.html` | Kerangka Desktop & Mobile | Layar autentikasi *split-screen* 40/60 (footer alur normal di Mobile), sidebar kiri `244px` + pop-up profil Desktop tanpa topbar kosong, serta topbar `54px` & bilah bawah Mobile `58px`. |
| `web/styles/views-dashboard.css` | `web/index.html` | Halaman Beranda | Strip metrik bersekat garis tipis, grid 5 pilar SAKA, dan ledger riwayat audit. |
| `web/styles/views-questionnaire.css` | `web/index.html` | Halaman Kuesioner | Tata letak Desktop 2-kolom (`1fr + 296px`), strip progres sticky 1-baris Mobile, chip pilar non-sticky, kartu soal, dan opsi radio ringan. |
| `web/styles/views-result.css` | `web/index.html` | Halaman Hasil Penilaian | Cincin skor SVG (hero horizontal rata kiri di Mobile), grafik batang 5 domain (garis 40% & 70%), rekomendasi terkelompok, dan kartu segel SHA-256. |
| `web/styles/views-admin.css` | `web/index.html` | Panel Administrator | Header tab, strip KPI organisasi bersekat garis tipis, pencarian & popover filter, direktori akun, tabel Desktop, kartu Mobile, dan metadata bobot opsi datar. |
| `web/styles/views-modals.css` | `web/index.html` | 8 Modal & Breakpoint Responsif | Gaya modal aksesibel, editor opsi dinamis, bottom-sheet akun mobile, dan penyesuaian breakpoint responsif. |
| `web/styles/print.css` | `web/index.html` | Mode cetak `@media print` | Mengatur kertas A4 bersih untuk laporan individu maupun lembar cetak rekap organisasi Admin. |

### B. Konfigurasi Cloud, Orkestrator & 5 Pengendali (`web/` & `web/js/controllers/`)

| Berkas | Dipanggil Oleh (Dari Mana) | Memanggil / Mengarah Ke (Ke Mana) | Fungsi Inti & Alasan Desain |
| :--- | :--- | :--- | :--- |
| `web/firebase-config.js` | `app.js`, `session-idle.js`, `firestore-assessment.js`, `admin-controller.js` | Firebase Web SDK v11.6.0 (App, App Check, Auth, Firestore) | Satu-satunya titik koneksi Cloud: `initializeAuth` dengan `browserSessionPersistence`, Named Firestore DB, dan App Check reCAPTCHA Enterprise. |
| `web/app.js` | `web/index.html` | 5 controller, `firebase-config.js`, `data-scoring.js`, `ui-render.js`, `draft-router.js`, `theme-network.js` | Orkestrator utama: `navigateTo()`, `renderActivePage()`, `ensureActiveAssessmentIntegrity()`, `applyQuestionnaireChoice()`, `handleAppClick()`, `bindStaticEvents()`, `enterVerifiedApp()`, `initAuthListener()`. |
| `web/js/controllers/app-state.js` | `app.js` & 4 controller lainnya | `web/js/modal-focus.js` | Pusat `appState`, `dom`, `runtimeState`, `activeListeners`, `idleGuard`, konstanta kebijakan (idle 15 menit, batas kuota Firestore), `showToast()`, `openConfirmModal()`, dan utilitas avatar/scroll. |
| `web/js/controllers/auth-ui.js` | `app.js`, `session-idle.js` | `data-scoring.js`, `dom-utils.js`, `app-state.js` | Kontrol UI Masuk/Daftar/Verifikasi/Reset: `isUserEmailVerified()`, `setAuthMode()`, `updatePasswordChecklistUi()`, `updateConfirmPasswordFeedback()`, `setPasswordVisibility()`, serta cooldown 60 detik. |
| `web/js/controllers/session-idle.js` | `app.js` | Firebase Auth (`signOut`), `draft-router.js`, `modal-focus.js`, `app-state.js`, `auth-ui.js` | Penjaga sesi idle 15 menit (`startIdleSessionGuard`, `evaluateIdleSession`, `resetIdleActivityTimer`, `triggerIdleLogout`), `performManualLogout`, `requestLogoutConfirmation`, dan bottom-sheet akun mobile. |
| `web/js/controllers/firestore-assessment.js` | `app.js` | Firebase Firestore SDK, `data-scoring.js`, `draft-router.js`, `app-state.js` | Seluruh listener real-time berbatas kuota (`subscribeUserProfile`, `subscribeQuestions`, `subscribeUserHistory`, `subscribeAdminRecap`, `subscribeAdminUsers`), `ensureUserProfile()`, `hydrateAssessmentById()`, `focusFirstUnansweredQuestion()`, dan `handleSubmitAssessment()` (segel SHA-256 V2 + timeout 15d). |
| `web/js/controllers/admin-controller.js` | `app.js` | Firebase Firestore SDK, `data-scoring.js`, `ui-render.js`, `modal-focus.js`, `app-state.js` | Operasi khusus Admin: `handleSeedDefaultQuestions()`, `handleSyncDefaultQuestions()` (`writeBatch` 20 soal), `openQuestionModal()`, `renderQuestionOptionsEditor()`, `handleQuestionFormSubmit()`, `computeFilteredAdminData()`, dan `printAdminRecapPdf()`. |

### C. Inti Data, Skor & Kriptografi (`web/data-scoring.js`, `web/js/data/`, `web/js/core/`)

| Berkas | Dipanggil Oleh (Dari Mana) | Memanggil / Mengarah Ke (Ke Mana) | Fungsi Inti & Alasan Desain |
| :--- | :--- | :--- | :--- |
| `web/data-scoring.js` | `app.js`, controller, views, `draft-router.js`, `tests/data-scoring.test.js` | `js/data/default-questions.js`, `js/core/integrity-crypto.js` | Facade kompatibel-mundur sekaligus mesin `resolveQuestionOptions()`, `computeAssessment()`, `groupRecommendations()`, `getMaturityMeta()`, `sanitizeText()`, `evaluatePasswordPolicy()`, `isValidFullName()`, `isValidDocId()`, dan `translateFirebaseError()`. |
| `web/js/data/default-questions.js` | `web/data-scoring.js` | — (data statis murni) | Menyimpan definisi `SECURITY_DOMAINS` (5 pilar ISO/IEC 27001), `ANSWER_OPTIONS` (kompatibilitas lama), `DEFAULT_QUESTION_OPTIONS`, dan `DEFAULT_QUESTIONS` (20 soal A–E). |
| `web/js/core/integrity-crypto.js` | `web/data-scoring.js` | Web Crypto API (`crypto.subtle`) | Kanonisasi payload `VERISAKA-SHA256-V2` & `V1`, `computeAssessmentIntegrityHash()`, `verifyAssessmentIntegrity()`, `formatVerificationCode()`, dan pembandingan *constant-time* `constantTimeHexEqual()`. |

### D. Lapisan Perender DOM & Utilitas Klien (`web/ui-render.js`, `web/js/views/`, `web/js/`)

| Berkas | Dipanggil Oleh (Dari Mana) | Memanggil / Mengarah Ke (Ke Mana) | Fungsi Inti & Alasan Desain |
| :--- | :--- | :--- | :--- |
| `web/ui-render.js` | `app.js`, `admin-controller.js` | `dashboard-view.js`, `questionnaire-view.js`, `result-view.js`, `admin-view.js` | Titik masuk facade seluruh view perender DOM aman. |
| `web/js/views/dashboard-view.js` | `web/ui-render.js` | `data-scoring.js`, `dom-utils.js` | `renderDashboardView()`: ringkasan skor terakhir, tren, *Saka Terlemah*, kartu 5 pilar, tombol lanjutkan draft, dan riwayat audit. |
| `web/js/views/questionnaire-view.js` | `web/ui-render.js` | `data-scoring.js`, `dom-utils.js` | `renderQuestionnaireView()` (Desktop 2-kolom & Mobile 1-kolom) serta `patchQuestionnaireSelection()` (update DOM terarah tanpa kehilangan fokus). |
| `web/js/views/result-view.js` | `web/ui-render.js` | `data-scoring.js`, `dom-utils.js` | `renderResultView()`, `buildScoreRingSvg()`, dan `renderIntegritySealCard()` untuk cincin skor, grafik 5 pilar, rekomendasi `< 100`, dan kartu segel SHA-256. |
| `web/js/views/admin-view.js` | `web/ui-render.js` | `admin-recap-tab.js`, `admin-questions-tab.js`, `admin-print-sheet.js` | Facade Panel Admin: merender header, tab switcher, dan mendelegasikan konten tab & lembar cetak PDF. |
| `web/js/views/admin-recap-tab.js` | `web/js/views/admin-view.js` | `data-scoring.js`, `dom-utils.js` | `renderAdminRecapTab()`: 4 KPI organisasi, direktori akun, bilah cari & filter, serta tabel Desktop / kartu Mobile. |
| `web/js/views/admin-questions-tab.js` | `web/js/views/admin-view.js` | `data-scoring.js`, `dom-utils.js` | `renderAdminQuestionsTab()`: filter 5 pilar, tombol muat/sinkron 20 soal, dan daftar soal CRUD lengkap dengan chip opsi. |
| `web/js/views/admin-print-sheet.js` | `web/js/views/admin-view.js` | `data-scoring.js`, `dom-utils.js` | `renderAdminRecapPrintSheet()`: menyusun lembar cetak PDF A4 rekapitulasi organisasi & temuan rekomendasi. |
| `web/js/dom-utils.js` | Seluruh views, `auth-ui.js`, `theme-network.js`, `app.js` | `data-scoring.js` | Pembuat node aman `el()`, ikon SVG `svgIcon()`, `renderSectionError()`, `renderSkeletonRows()`, `analyzePillars()`, dan `summarizeCompliance()`. |
| `web/js/draft-router.js` | `app.js`, `session-idle.js`, `firestore-assessment.js`, `tests/data-scoring.test.js` | `data-scoring.js` | Router Hash URL (`parseHashRoute`, `buildHashRoute`, `syncBrowserHash`), auto-draft `sessionStorage` (`load/save/clearQuizDraft`), dan persistensi timestamp idle lintas *refresh* (`load/save/clearSessionLastActivity`, `evaluatePersistedIdleState`). |
| `web/js/modal-focus.js` | `app.js`, `app-state.js`, `session-idle.js`, `admin-controller.js` | DOM browser | Focus trap keyboard (`Tab`/`Shift+Tab`), tombol `Escape`, isolasi `inert`, kunci gulir latar, dan pemulihan fokus elemen pemicu. |
| `web/js/theme-init.js` | `web/index.html` (sinkron pra-render) | `localStorage` | Menerapkan `data-theme` sebelum halaman digambar (anti-FOUC, eksternal agar patuh CSP tanpa inline script). |
| `web/js/theme-network.js` | `web/app.js` | `dom-utils.js`, `localStorage`, `navigator.onLine` | Pengalih tema manual (`Sistem / Terang / Gelap`) dan banner deteksi *offline/online* real-time. |

### E. Server Lokal, Aturan Server-Side, Pengujian & CI/CD

| Berkas | Dipanggil Oleh (Dari Mana) | Memanggil / Mengarah Ke (Ke Mana) | Fungsi Inti & Alasan Desain |
| :--- | :--- | :--- | :--- |
| `server.mjs` | `npm run dev` / `npm start` | Menyajikan berkas di folder `web/` | Server HTTP statis Node.js (port 3000) dengan validasi `realpath` anti *path traversal*, pemblokiran dotfile/null-byte, metode `GET`/`HEAD` saja, dan HTTP Security Headers. |
| `firestore.rules` | Cloud Firestore Server & Emulator | Koleksi `users`, `questions`, `assessments` | Otorisasi *default-deny*, wajib `email_verified == true`, RBAC `isAdmin()`, isolasi PII, validasi 5 pilar `skorDomain` & jawaban O(1) `isValidAnswersListBounded`, segel V2 wajib, dan *immutability* audit. |
| `tests/data-scoring.test.js` | `npm test` | `web/data-scoring.js`, `web/js/draft-router.js` | 19 uji unit terisolasi di luar `web/` (skor, 20 soal A–E, kebijakan sandi, SHA-256 V2/V1/LEGACY, audit matematis ganda, hash router, anti-`NaN`, anti-opsi palsu, jeda submit 30d, pagination merge Admin, timer idle lintas refresh). |
| `tests/firestore.rules.test.js` | `npm run test:rules` | `firestore.rules` via Firestore Emulator | 5 kelompok uji keamanan server-side untuk membuktikan setiap aturan `allow/deny` berjalan sesuai spesifikasi. |
| `.github/workflows/deploy-web.yml` | Push ke cabang `main` (`web/**`) | GitHub Pages | Publikasi statis folder `web/` saja dengan izin *least-privilege* dan `persist-credentials: false`. |

---

## 7. Bedah Kode Nyata End-to-End (*Code Walkthrough*)

Bagian ini menampilkan **6 cuplikan kode asli** dari repositori untuk menjelaskan *mengapa* setiap kontrol ditulis seperti itu.

### 1. Sesi Terikat Tab (`browserSessionPersistence`) & App Check (`web/firebase-config.js`)

```javascript
export const appCheck =
  typeof window !== "undefined" && RECAPTCHA_ENTERPRISE_SITE_KEY
    ? initializeAppCheck(firebaseApp, {
        provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_ENTERPRISE_SITE_KEY),
        isTokenAutoRefreshEnabled: true
      })
    : null;

export const auth = initializeAuth(firebaseApp, {
  persistence: browserSessionPersistence,
  popupRedirectResolver: browserPopupRedirectResolver
});
```

- **Kenapa penting:** Alih-alih memakai `getAuth()` standar (yang menyimpan sesi permanen di `IndexedDB`/`localStorage` meski browser ditutup), VERISAKA memakai `initializeAuth` dengan **`browserSessionPersistence`**. Akibatnya, saat Pengguna atau Admin menutup tab atau Chrome pada komputer bersama, sesi login otomatis hangus dan tidak bisa dilanjutkan pihak lain.

### 2. Penjaga Sesi Idle 15 Menit Lintas *Refresh* (`web/js/draft-router.js`)

```javascript
export function loadSessionLastActivity(uid, nowMs = Date.now(), storage = getDefaultSessionStorage()) {
  if (!uid || !isValidDocId(uid) || !storage) return null;
  const raw = storage.getItem(`${SESSION_ACTIVITY_KEY_PREFIX}${uid}`);
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  const safeNow = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();
  return Math.min(Math.floor(parsed), safeNow); // Jepit timestamp masa depan palsu
}

export function evaluatePersistedIdleState(lastActivityAt, nowMs, timeoutMs = 900_000, warningMs = 840_000) {
  const safeNow = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();
  const effectiveLastActivityAt =
    Number.isFinite(lastActivityAt) && lastActivityAt > 0
      ? Math.min(Math.floor(lastActivityAt), safeNow)
      : safeNow;
  const elapsedMs = Math.max(0, safeNow - effectiveLastActivityAt);
  const remainingMs = Math.max(0, timeoutMs - elapsedMs);
  return { effectiveLastActivityAt, elapsedMs, remainingMs, expired: elapsedMs >= timeoutMs, warning: !expired && elapsedMs >= warningMs };
}
```

- **Kenapa penting:** Tanpa penyimpanan timestamp di `sessionStorage`, pengguna yang diam 14 menit lalu menekan `F5` akan kembali mendapat jatah 15 menit baru. Dengan fungsi ini, `initAuthListener()` di `web/app.js` mengevaluasi selisih waktu sebelum membuka Beranda: bila sudah ≥ 15 menit, sesi langsung dipaksa keluar; bila 12 menit, sisa waktu tetap tepat 3 menit. Pemotongan `Math.min(parsed, safeNow)` juga mencegah manipulasi waktu ke masa depan lewat DevTools.

### 3. Perenderan DOM Anti-XSS Tanpa `innerHTML` (`web/js/dom-utils.js`)

```javascript
export function el(tag, attrs = null, ...children) {
  const node = document.createElement(tag);
  // ... atribut diset eksplisit melalui properti/setAttribute aman ...
  for (const child of children.flat()) {
    if (child === undefined || child === null || child === false) continue;
    node.appendChild(
      child instanceof Node ? child : document.createTextNode(String(child))
    );
  }
  return node;
}
```

- **Kenapa penting:** Seluruh teks dari Firestore (`nama`, `teksPertanyaan`, `rekomendasi`, `jawaban`) masuk melalui `document.createTextNode()`. Kalaupun sebuah dokumen berisi `<script>alert(1)</script>`, browser hanya menampilkannya sebagai teks polos—bukan kode eksekusi—sehingga kebal terhadap *DOM-based* & *Stored XSS*.

### 4. Mesin Skor Anti-`NaN` & Anti-Opsi *Draft* Palsu (`web/data-scoring.js`)

```javascript
// Pencocokan ketat terhadap daftar opsi resmi bank soal (menolak kunci/skor palsu dari draft)
let matchedOpt = null;
if (rawChoice && typeof rawChoice === "object") {
  matchedOpt =
    qOptions.find((o) => rawChoice.key && o.key === rawChoice.key) ||
    qOptions.find((o) => rawChoice.label && o.label === rawChoice.label) ||
    null;
} else if (typeof rawChoice === "string") {
  matchedOpt =
    qOptions.find((o) => o.key === rawChoice || o.label === rawChoice) ||
    null;
}
const chosenOpt = matchedOpt ?? { key: "TIDAK", label: "Tidak", score: 0 };
```

- **Kenapa penting:** Aplikasi tidak pernah mempercayai angka `score` mentah yang tersimpan di `sessionStorage`. Skor selalu diambil ulang dari definisi resmi bank soal (`qOptions`) yang cocok dengan `key`/`label`; bila kunci tidak dikenali (misalnya hasil suntingan paksa di DevTools), skor otomatis jatuh ke `0`.

### 5. Penyegelan Kanonis `VERISAKA-SHA256-V2` & Pembandingan *Constant-Time* (`web/js/core/integrity-crypto.js`)

```javascript
export async function computeAssessmentIntegrityHash(record) {
  const payload = buildCanonicalIntegrityPayload(record);
  const bytes = new TextEncoder().encode(payload);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function constantTimeHexEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
```

- **Kenapa penting:** Pengurutan kanonis berbasis *code-point* menjamin urutan properti JSON yang berbeda antar-browser tetap menghasilkan digest identik, sementara `constantTimeHexEqual` membandingkan seluruh 64 karakter digest tanpa berhenti dini (*short-circuit*) untuk membiasakan praktik kriptografi yang tahan *timing side-channel*.

### 6. Validasi Menyeluruh Seluruh Pilar & 20 Butir Jawaban + *Immutability* (`firestore.rules`)

```cel
// Hasil penilaian: wajib segel SHA-256 V2, bersifat immutable (tidak dapat di-update), hanya admin dapat menghapus
match /assessments/{assessmentId} {
  allow get: if isSignedIn() && isValidId(assessmentId) && (resource.data.userId == request.auth.uid || isAdmin());
  allow list: if isSignedIn() && (resource.data.userId == request.auth.uid || isAdmin());

  allow create: if isSignedIn()
    && isValidId(assessmentId)
    && request.resource.data.userId == request.auth.uid
    && request.resource.data.keys().hasAll(['userId', 'userNama', 'skorTotal', 'tingkat', 'skorDomain', 'answers', 'integrityHash', 'sealedAtMillis', 'createdAt'])
    && request.resource.data.keys().hasOnly(['userId', 'userNama', 'skorTotal', 'tingkat', 'skorDomain', 'answers', 'integrityHash', 'sealedAtMillis', 'createdAt'])
    && request.resource.data.createdAt is timestamp && request.resource.data.createdAt <= request.time
    && isValidAssessment(request.resource.data);

  allow update: if false;

  allow delete: if isSignedIn() && isValidId(assessmentId) && isAdmin();
}
```

- **Kenapa penting:** Di dalam `isValidNewAssessmentBody()`, server Firestore memeriksa **seluruh 5 pilar** pada `skorDomain` (`isValidDomainScores`, hingga 10 pilar) dan validasi jawaban berbatas ekspresi CEL (`isValidAnswersListBounded`: validasi 8-field penuh pada butir pertama, perwakilan 5 pilar pada indeks 4, 8, 12, 16, serta elemen terakhir agar selalu jauh di bawah batas 1.000 ekspresi Cloud Firestore), kesesuaian matematis `skorTotal`↔`tingkat`, keabsahan `sealedAtMillis`, serta memblokir segala upaya `update` setelah laporan tersimpan (`allow update: if false`).

---

## 8. Panduan Cepat Verifikasi Mandiri (Mahasiswa & Dosen)

Seluruh struktur modular dan kontrol keamanan pada panduan ini dapat diverifikasi ulang secara lokal dalam hitungan detik (membutuhkan Node.js v20+):

```bash
# 1. Verifikasi sintaks seluruh 26 berkas JavaScript (server.mjs + web/ + tests/)
npm run lint

# 2. Jalankan 19 unit test (skor, 20 soal A-E, SHA-256 V2, audit matematis, hash router, anti-NaN, idle guard)
npm test

# 3. Verifikasi kelengkapan build statis Web
npm run build

# 4. Jalankan server lokal http://localhost:3000 untuk uji langsung di browser
npm run dev

# 5. (Opsional, dengan Firebase Firestore Emulator aktif di port 8085)
FIRESTORE_EMULATOR_HOST="127.0.0.1:8085" npm run test:rules
```
