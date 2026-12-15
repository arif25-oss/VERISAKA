package com.example.data

import com.example.model.AuditQuestion
import com.example.model.SecurityDomain

/**
 * Bank 20 pertanyaan default (4 pertanyaan per domain) berbasis praktik terbaik ISO/IEC 27001.
 * Digunakan sebagai starter bank ketika koleksi Firestore `questions` masih kosong atau untuk seed Admin.
 */
object DefaultQuestions {

    val starterList: List<AuditQuestion> = listOf(
        // Domain 1: Kebijakan Keamanan
        AuditQuestion(
            id = "default_01",
            domainId = 1,
            domainNama = SecurityDomain.KEBIJAKAN.nama,
            urutan = 1,
            teksPertanyaan = "Apakah organisasi memiliki dokumen Information Security Policy yang disahkan pimpinan?",
            rekomendasi = "Susun dokumen Information Security Policy formal sesuai ISO/IEC 27001 dan sahkan bersama manajemen puncak."
        ),
        AuditQuestion(
            id = "default_02",
            domainId = 1,
            domainNama = SecurityDomain.KEBIJAKAN.nama,
            urutan = 2,
            teksPertanyaan = "Apakah kebijakan keamanan informasi ditinjau dan diperbarui minimal satu kali setiap tahun?",
            rekomendasi = "Tetapkan jadwal review kebijakan tahunan serta catat log perubahan setiap kali ada pembaruan risiko atau regulasi."
        ),
        AuditQuestion(
            id = "default_03",
            domainId = 1,
            domainNama = SecurityDomain.KEBIJAKAN.nama,
            urutan = 3,
            teksPertanyaan = "Apakah seluruh karyawan dan pengguna sistem telah mendapatkan Security Awareness Training?",
            rekomendasi = "Adakan program Security Awareness Training berkala mengenai phishing, social engineering, dan kepatuhan kebijakan."
        ),
        AuditQuestion(
            id = "default_04",
            domainId = 1,
            domainNama = SecurityDomain.KEBIJAKAN.nama,
            urutan = 4,
            teksPertanyaan = "Apakah terdapat pembagian peran dan tanggung jawab keamanan informasi (Data Owner & Security PIC) yang jelas?",
            rekomendasi = "Tunjuk PIC keamanan informasi dan tetapkan matriks tanggung jawab (RACI) untuk pengelolaan aset dan risiko."
        ),

        // Domain 2: Akses dan Password
        AuditQuestion(
            id = "default_05",
            domainId = 2,
            domainNama = SecurityDomain.AKSES.nama,
            urutan = 5,
            teksPertanyaan = "Apakah setiap pengguna memiliki akun unik dan dilarang berbagi akun (no shared account)?",
            rekomendasi = "Terapkan akun individual untuk setiap pengguna agar seluruh aktivitas dapat diaudit melalui Audit Trail."
        ),
        AuditQuestion(
            id = "default_06",
            domainId = 2,
            domainNama = SecurityDomain.AKSES.nama,
            urutan = 6,
            teksPertanyaan = "Apakah Multi-Factor Authentication (MFA) diwajibkan untuk akses sistem kritikal dan akun Administrator?",
            rekomendasi = "Aktifkan Multi-Factor Authentication (MFA) berbasis aplikasi autentikator atau hardware token pada seluruh akun sensitif."
        ),
        AuditQuestion(
            id = "default_07",
            domainId = 2,
            domainNama = SecurityDomain.AKSES.nama,
            urutan = 7,
            teksPertanyaan = "Apakah hak akses diberikan berdasarkan prinsip Least Privilege dan Role-Based Access Control (RBAC)?",
            rekomendasi = "Lakukan review hak akses triwulanan dan batasi akses pengguna hanya pada data yang diperlukan pekerjaannya."
        ),
        AuditQuestion(
            id = "default_08",
            domainId = 2,
            domainNama = SecurityDomain.AKSES.nama,
            urutan = 8,
            teksPertanyaan = "Apakah akses pengguna yang resign atau berpindah divisi langsung dicabut dalam waktu maksimal 24 jam?",
            rekomendasi = "Integrasikan proses offboarding HR dengan tim IT untuk pencabutan akses otomatis pada hari terakhir kerja."
        ),

        // Domain 3: Keamanan Data dan Backup
        AuditQuestion(
            id = "default_09",
            domainId = 3,
            domainNama = SecurityDomain.DATA_BACKUP.nama,
            urutan = 9,
            teksPertanyaan = "Apakah data sensitif organisasi telah diklasifikasikan (Publik, Internal, Rahasia) dan dilindungi enkripsi?",
            rekomendasi = "Buat pedoman klasifikasi data serta aktifkan enkripsi data-at-rest (AES-256) dan data-in-transit (TLS 1.2/1.3)."
        ),
        AuditQuestion(
            id = "default_10",
            domainId = 3,
            domainNama = SecurityDomain.DATA_BACKUP.nama,
            urutan = 10,
            teksPertanyaan = "Apakah sistem melakukan Backup otomatis secara berkala sesuai prinsip 3-2-1 Backup Strategy?",
            rekomendasi = "Jadwalkan backup otomatis harian dan simpan salinan terpisah secara off-site atau immutable cloud storage."
        ),
        AuditQuestion(
            id = "default_11",
            domainId = 3,
            domainNama = SecurityDomain.DATA_BACKUP.nama,
            urutan = 11,
            teksPertanyaan = "Apakah uji pemulihan data (Restore Test) dari hasil Backup dilakukan dan didokumentasikan secara rutin?",
            rekomendasi = "Laksanakan simulasi Restore Test minimal setiap kuartal untuk memastikan integritas data backup dan target RTO/RPO."
        ),
        AuditQuestion(
            id = "default_12",
            domainId = 3,
            domainNama = SecurityDomain.DATA_BACKUP.nama,
            urutan = 12,
            teksPertanyaan = "Apakah perangkat kerja dan server memiliki proteksi Endpoint Security (Antivirus/EDR) serta Patch Management rutin?",
            rekomendasi = "Pasang solusi Endpoint Detection and Response (EDR) terpusat dan terapkan jadwal patching bulanan untuk OS serta aplikasi."
        ),

        // Domain 4: Keamanan Fisik
        AuditQuestion(
            id = "default_13",
            domainId = 4,
            domainNama = SecurityDomain.FISIK.nama,
            urutan = 13,
            teksPertanyaan = "Apakah ruang server dan perangkat jaringan dikunci menggunakan kontrol akses fisik (kartu akses, biometrik, atau kunci terbatas)?",
            rekomendasi = "Batasi akses fisik ruang server hanya untuk personel berwenang menggunakan access door dan pencatatan log masuk."
        ),
        AuditQuestion(
            id = "default_14",
            domainId = 4,
            domainNama = SecurityDomain.FISIK.nama,
            urutan = 14,
            teksPertanyaan = "Apakah area kerja penting dan ruang server diawasi oleh CCTV yang aktif merekam serta menyimpan rekaman minimal 30 hari?",
            rekomendasi = "Pasang CCTV pada titik masuk utama serta ruang server dengan retensi rekaman minimal 30–90 hari."
        ),
        AuditQuestion(
            id = "default_15",
            domainId = 4,
            domainNama = SecurityDomain.FISIK.nama,
            urutan = 15,
            teksPertanyaan = "Apakah tamu atau vendor eksternal wajib registrasi di Visitor Log dan didampingi saat berada di area sensitif?",
            rekomendasi = "Terapkan prosedur Visitor Management dengan kartu pengenal tamu, buku tamu, dan pendampingan staf internal."
        ),
        AuditQuestion(
            id = "default_16",
            domainId = 4,
            domainNama = SecurityDomain.FISIK.nama,
            urutan = 16,
            teksPertanyaan = "Apakah ruang server dilengkapi proteksi lingkungan (UPS, AC redundan, sensor suhu, dan APAR non-air)?",
            rekomendasi = "Lengkapi ruang server dengan UPS teruji, pemantau suhu otomatis, serta alat pemadam api ringan khusus perangkat listrik."
        ),

        // Domain 5: Penanganan Insiden
        AuditQuestion(
            id = "default_17",
            domainId = 5,
            domainNama = SecurityDomain.INSIDEN.nama,
            urutan = 17,
            teksPertanyaan = "Apakah organisasi memiliki prosedur tertulis Incident Response Plan untuk menangani kebocoran data atau serangan siber?",
            rekomendasi = "Susun Incident Response Plan yang mencakup tahapan deteksi, isolasi (containment), pemulihan, dan pelaporan."
        ),
        AuditQuestion(
            id = "default_18",
            domainId = 5,
            domainNama = SecurityDomain.INSIDEN.nama,
            urutan = 18,
            teksPertanyaan = "Apakah tersedia jalur pelaporan insiden keamanan yang cepat dan diketahui oleh seluruh karyawan?",
            rekomendasi = "Sediakan saluran pelaporan khusus (email/tiket/hotline keamanan) dan sosialisasikan SLA respon insiden."
        ),
        AuditQuestion(
            id = "default_19",
            domainId = 5,
            domainNama = SecurityDomain.INSIDEN.nama,
            urutan = 19,
            teksPertanyaan = "Apakah log aktivitas sistem (Audit Trail) dicatat secara terpusat dan dilindungi dari modifikasi tidak sah?",
            rekomendasi = "Kirimkan log autentikasi dan sistem ke server log terpusat (SIEM) dengan retensi minimal 6–12 bulan."
        ),
        AuditQuestion(
            id = "default_20",
            domainId = 5,
            domainNama = SecurityDomain.INSIDEN.nama,
            urutan = 20,
            teksPertanyaan = "Apakah organisasi melakukan evaluasi pasca-insiden (Post-Incident Review) atau simulasi Business Continuity Plan (BCP)?",
            rekomendasi = "Adakan evaluasi pasca-insiden dan latihan tabletop Business Continuity Plan minimal sekali dalam setahun."
        )
    )
}
