/**
 * ============================================================================
 * VERISAKA — Mesin Data, Bank 20 Soal A-E, Skor, Validasi & Kriptografi SHA-256 V2
 * ============================================================================
 * Peran Modul     : Menyimpan 5 pilar ISO/IEC 27001, 20 soal pilihan ganda A-E
 *                   berskor linier kelipatan 20 (20..100), perhitungan skor &
 *                   kategori kematangan, validasi/sanitasi input, kebijakan kata
 *                   sandi (4 aturan), serta penyegelan & verifikasi constant-time
 *                   `VERISAKA-SHA256-V2` (kompatibel mundur V1 & LEGACY).
 * Keterkaitan     : Diimpor oleh `web/app.js`, seluruh view di `web/js/views/`,
 *                   dan diuji langsung oleh `web/data-scoring.test.js` (9 uji unit).
 */

/** Daftar 5 pilar (domain) evaluasi keamanan informasi berbasis ISO/IEC 27001. */
export const SECURITY_DOMAINS = [
  {
    id: 1,
    nama: "Kebijakan Keamanan",
    subtitle: "Security Policy & Governance"
  },
  {
    id: 2,
    nama: "Akses dan Password",
    subtitle: "Access Control & Authentication"
  },
  {
    id: 3,
    nama: "Keamanan Data dan Backup",
    subtitle: "Data Protection & Recovery"
  },
  {
    id: 4,
    nama: "Keamanan Fisik",
    subtitle: "Physical & Environmental Security"
  },
  {
    id: 5,
    nama: "Penanganan Insiden",
    subtitle: "Incident Response & Continuity"
  }
];

/** Opsi jawaban standar ISO/IEC 27001 sebagai bawaan setiap pertanyaan baru/lama. */
export const ANSWER_OPTIONS = {
  YA: {
    key: "YA",
    label: "Ya",
    score: 100,
    description: "Diterapkan penuh & terdokumentasi"
  },
  SEBAGIAN: {
    key: "SEBAGIAN",
    label: "Sebagian",
    score: 50,
    description: "Diterapkan sebagian / belum konsisten"
  },
  TIDAK: {
    key: "TIDAK",
    label: "Tidak",
    score: 0,
    description: "Belum diterapkan sama sekali"
  }
};

export const DEFAULT_QUESTION_OPTIONS = Object.values(ANSWER_OPTIONS).map((o) => ({ ...o }));

/** Bank 20 soal pilihan ganda A–E bawaan (4 soal per domain, bobot linier ×20: 20–100). */
export const DEFAULT_QUESTIONS = [
  // Domain 1: Kebijakan Keamanan (Security Policy)
  {
    id: "default_01",
    domainId: 1,
    domainNama: "Kebijakan Keamanan",
    urutan: 1,
    teksPertanyaan: "Apa tujuan utama dari penetapan kebijakan keamanan informasi dalam suatu organisasi?",
    rekomendasi:
      "Susun dan sosialisasikan kebijakan keamanan informasi formal sebagai pedoman manajemen dalam melindungi seluruh aset informasi organisasi.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description: "Memberikan pedoman dan arahan manajemen terkait perlindungan aset informasi organisasi",
        score: 100
      },
      {
        key: "B",
        label: "Opsi B",
        description: "Mengatur pemakaian perangkat lunak dan perangkat keras hanya di departemen TI",
        score: 60
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Menggantikan peran teknologi firewall dan antivirus dalam jaringan",
        score: 40
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Membatasi seluruh karyawan agar tidak dapat mengakses internet sama sekali",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Menghilangkan sepenuhnya seluruh risiko keamanan siber secara instan",
        score: 80
      }
    ]
  },
  {
    id: "default_02",
    domainId: 1,
    domainNama: "Kebijakan Keamanan",
    urutan: 2,
    teksPertanyaan: "Seberapa sering idealnya kebijakan keamanan informasi ditinjau (review) oleh manajemen?",
    rekomendasi:
      "Tetapkan jadwal tinjauan kebijakan keamanan informasi minimal sekali setahun atau segera saat terjadi perubahan ancaman, regulasi, atau teknologi.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description: "Sekali saja saat perusahaan pertama kali didirikan",
        score: 20
      },
      {
        key: "B",
        label: "Opsi B",
        description: "Setiap 5 tahun sekali jika ada pergantian direksi",
        score: 60
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Secara berkala (misalnya setiap tahun) atau saat ada perubahan signifikan pada ancaman/teknologi",
        score: 100
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Hanya ketika perusahaan mengalami kebangkrutan atau insiden besar",
        score: 40
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Setiap kali ada karyawan baru yang magang",
        score: 20
      }
    ]
  },
  {
    id: "default_03",
    domainId: 1,
    domainNama: "Kebijakan Keamanan",
    urutan: 3,
    teksPertanyaan:
      "Siapa pihak yang paling bertanggung jawab dalam mengesahkan dan mendukung implementasi kebijakan keamanan informasi?",
    rekomendasi:
      "Pastikan pengesahan dan dukungan sumber daya kebijakan keamanan informasi berasal langsung dari manajemen puncak (Direksi) agar berlaku mengikat.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description: "Vendor penyedia koneksi internet eksternal",
        score: 20
      },
      {
        key: "B",
        label: "Opsi B",
        description: "Manajemen puncak (Board of Directors / Direksi)",
        score: 100
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Staf administrasi dan operasional umum",
        score: 60
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Tim kebersihan dan keamanan fisik gedung",
        score: 40
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Seluruh staf magang secara bergantian",
        score: 20
      }
    ]
  },
  {
    id: "default_04",
    domainId: 1,
    domainNama: "Kebijakan Keamanan",
    urutan: 4,
    teksPertanyaan:
      "Apa yang dimaksud dengan konsep \"Kepatuhan dan Sanksi\" (Compliance and Enforcement) dalam kebijakan keamanan informasi?",
    rekomendasi:
      "Cantumkan klausul kepatuhan yang tegas serta mekanisme sanksi terukur dan terdokumentasi bagi setiap pelanggaran kebijakan keamanan.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description: "Adanya kejelasan aturan yang wajib diikuti serta konsekuensi jika terjadi pelanggaran kebijakan",
        score: 100
      },
      {
        key: "B",
        label: "Opsi B",
        description: "Memberikan teguran lisan informal tanpa pencatatan jika terjadi pelanggaran berulang",
        score: 60
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Mengabaikan pelanggaran kecil selama target penjualan tercapai",
        score: 40
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Menyembunyikan insiden keamanan agar tidak diketahui auditor",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Memberikan kebebasan mutlak kepada karyawan untuk memilih aturan yang disukai",
        score: 20
      }
    ]
  },
  // Domain 2: Akses dan Password (Access Control & Authentication)
  {
    id: "default_05",
    domainId: 2,
    domainNama: "Akses dan Password",
    urutan: 5,
    teksPertanyaan:
      "Prinsip dasar manakah yang menyatakan bahwa pengguna hanya diberikan hak akses minimum yang esensial untuk menjalankan tugasnya?",
    rekomendasi:
      "Terapkan Principle of Least Privilege (PoLP) dengan membatasi hak akses setiap peran hanya pada sistem dan data yang benar-benar diperlukan.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description: "Defense in Depth",
        score: 60
      },
      {
        key: "B",
        label: "Opsi B",
        description: "Principle of Least Privilege (PoLP)",
        score: 100
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Segregation of Duties",
        score: 80
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Open Access Policy",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Bring Your Own Device (BYOD)",
        score: 40
      }
    ]
  },
  {
    id: "default_06",
    domainId: 2,
    domainNama: "Akses dan Password",
    urutan: 6,
    teksPertanyaan:
      "Mengapa penggunaan autentikasi multifaktor (MFA / 2FA) sangat dianjurkan dibandingkan hanya mengandalkan kata sandi tunggal?",
    rekomendasi:
      "Wajibkan autentikasi multifaktor (MFA/2FA) berbasis aplikasi autentikator atau kunci keamanan untuk menambah lapisan perlindungan jika kata sandi bocor.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description: "Menghilangkan kebutuhan pengguna untuk mengingat kata sandi selamanya",
        score: 40
      },
      {
        key: "B",
        label: "Opsi B",
        description: "Menambah lapisan verifikasi identitas sehingga akun tetap terlindungi meskipun kata sandi bocor",
        score: 100
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Mengurangi beban kerja server saat memproses permintaan login",
        score: 60
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Karena MFA membuat komputer berjalan 10 kali lebih cepat",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Meniadakan risiko serangan rekayasa sosial secara total",
        score: 80
      }
    ]
  },
  {
    id: "default_07",
    domainId: 2,
    domainNama: "Akses dan Password",
    urutan: 7,
    teksPertanyaan:
      "Tindakan apa yang paling tepat dilakukan terhadap akun milik karyawan yang telah resmi mengundurkan diri?",
    rekomendasi:
      "Integrasikan prosedur offboarding HR dan TI agar seluruh akun dan hak akses karyawan yang mengundurkan diri dicabut seketika pada hari terakhir kerja.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description: "Melakukan pencabutan akses (revocation/deactivation) seketika pada hari terakhir bekerja",
        score: 100
      },
      {
        key: "B",
        label: "Opsi B",
        description: "Menonaktifkan akun setelah 30 hari masa transisi selesai",
        score: 60
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Mengganti kata sandinya menjadi standar dan membagikannya ke rekan pengganti",
        score: 40
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Membiarkan akun tetap aktif selama 1 tahun untuk berjaga-jaga",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Mengubah nama pengguna saja tanpa mencabut hak akses grup",
        score: 40
      }
    ]
  },
  {
    id: "default_08",
    domainId: 2,
    domainNama: "Akses dan Password",
    urutan: 8,
    teksPertanyaan:
      "Praktik mana yang termasuk dalam manajemen kata sandi yang buruk dari sudut pandang audit?",
    rekomendasi:
      "Larang penggunaan ulang kata sandi (password reuse) antar akun kantor dan pribadi, serta sediakan Enterprise Password Manager yang terenkripsi.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description: "Menggunakan satu kata sandi yang sama untuk akun email kantor dan akun pribadi media sosial",
        score: 100
      },
      {
        key: "B",
        label: "Opsi B",
        description: "Menggunakan kata sandi sepanjang 8 karakter tanpa simbol khusus",
        score: 60
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Menyimpan kata sandi di Enterprise Password Manager yang terenkripsi",
        score: 20
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Menggunakan kata sandi unik yang panjang dan kompleks untuk setiap aplikasi",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Mengaktifkan kebijakan batasan percobaan login (account lockout)",
        score: 40
      }
    ]
  },
  // Domain 3: Keamanan Data dan Backup (Data Security & Backup)
  {
    id: "default_09",
    domainId: 3,
    domainNama: "Keamanan Data dan Backup",
    urutan: 9,
    teksPertanyaan:
      "Dalam praktik pencadangan data yang baik (aturan 3-2-1 backup), berapa jumlah salinan minimal yang harus disimpan?",
    rekomendasi:
      "Terapkan strategi backup 3-2-1: minimal 3 salinan data pada 2 jenis media berbeda dengan 1 salinan tersimpan terpisah di lokasi off-site.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description: "Minimal 3 salinan data",
        score: 100
      },
      {
        key: "B",
        label: "Opsi B",
        description: "2 salinan di dalam partisi harddisk yang berbeda pada server yang sama",
        score: 60
      },
      {
        key: "C",
        label: "Opsi C",
        description: "1 salinan utama di komputer operasional harian",
        score: 40
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Hanya di flashdisk pribadi milik admin jika diperlukan",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Tidak perlu backup asalkan koneksi internet kantor cepat",
        score: 20
      }
    ]
  },
  {
    id: "default_10",
    domainId: 3,
    domainNama: "Keamanan Data dan Backup",
    urutan: 10,
    teksPertanyaan:
      "Mengapa pengujian pemulihan data (restore test) secara berkala sangat krusial dalam pilar keamanan data?",
    rekomendasi:
      "Jadwalkan simulasi restore test secara berkala dan dokumentasikan hasilnya untuk memastikan cadangan data bebas korup dan siap dipulihkan saat darurat.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description: "Memastikan bahwa file backup tidak korup dan benar-benar dapat dipulihkan saat darurat",
        score: 100
      },
      {
        key: "B",
        label: "Opsi B",
        description: "Mengecek sisa kapasitas ruang penyimpanan di server backup",
        score: 60
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Untuk menghapus data lama agar kapasitas harddisk kosong",
        score: 40
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Agar penyedia layanan cloud menaikkan biaya langganan",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Untuk membuktikan kepada klien bahwa karyawan sibuk bekerja",
        score: 20
      }
    ]
  },
  {
    id: "default_11",
    domainId: 3,
    domainNama: "Keamanan Data dan Backup",
    urutan: 11,
    teksPertanyaan: "Apa perbedaan mendasar antara enkripsi data saat at-rest dan data saat in-transit?",
    rekomendasi:
      "Terapkan enkripsi menyeluruh baik saat data tersimpan (at-rest, mis. AES-256) maupun saat dikirimkan melalui jaringan (in-transit, mis. TLS 1.2/1.3).",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description:
          "At-rest melindungi data yang tersimpan di media/database, sedangkan in-transit melindungi data yang sedang dikirimkan via jaringan",
        score: 100
      },
      {
        key: "B",
        label: "Opsi B",
        description: "At-rest hanya mengenkripsi file sistem operasi, sedangkan in-transit hanya untuk email",
        score: 60
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Data at-rest hanya untuk dokumen PDF, sedangkan in-transit hanya untuk file Excel",
        score: 40
      },
      {
        key: "D",
        label: "Opsi D",
        description: "At-rest berarti data tidak boleh diakses sama sekali oleh aplikasi",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "In-transit hanya digunakan saat komputer dalam keadaan mati",
        score: 20
      }
    ]
  },
  {
    id: "default_12",
    domainId: 3,
    domainNama: "Keamanan Data dan Backup",
    urutan: 12,
    teksPertanyaan:
      "Manakah klasifikasi data yang umumnya memerlukan tingkat enkripsi dan kontrol akses paling ketat?",
    rekomendasi:
      "Klasifikasikan seluruh aset informasi dan terapkan enkripsi serta kontrol akses paling ketat pada data Rahasia/Sensitif seperti data finansial, medis, dan kredensial.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description: "Informasi Rahasia/Sensitif (misal: data finansial nasabah, rekam medis, atau kredensial sistem)",
        score: 100
      },
      {
        key: "B",
        label: "Opsi B",
        description: "Dokumen prosedur operasional internal divisi",
        score: 60
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Peta denah kafetaria dan fasilitas umum kantor",
        score: 40
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Jadwal libur nasional karyawan",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Siaran pers promosi produk publik di website utama",
        score: 20
      }
    ]
  },
  // Domain 4: Keamanan Fisik (Physical Security)
  {
    id: "default_13",
    domainId: 4,
    domainNama: "Keamanan Fisik",
    urutan: 13,
    teksPertanyaan:
      "Kontrol fisik apa yang paling efektif untuk mencegah orang tidak berwenang masuk ke ruang server utama?",
    rekomendasi:
      "Amankan ruang server utama dengan pintu terkunci berbasis kartu pintar atau biometrik yang mencatat log keluar-masuk secara otomatis.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description: "Pintu terkunci dengan sistem akses kartu pintar/biometrik dan pencatatan log kunjungan",
        score: 100
      },
      {
        key: "B",
        label: "Opsi B",
        description: "Pintu kayu biasa dengan kunci manual yang dipegang oleh resepsionis",
        score: 60
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Menaruh plang bertuliskan \"Dilarang Masuk\" tanpa kunci pintu",
        score: 40
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Membiarkan pintu sedikit terbuka agar sirkulasi udara lebih dingin",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Menaruh server di dekat jendela kaca lantai dasar yang menghadap jalan raya",
        score: 20
      }
    ]
  },
  {
    id: "default_14",
    domainId: 4,
    domainNama: "Keamanan Fisik",
    urutan: 14,
    teksPertanyaan:
      "Mengapa sistem pemadam kebakaran di ruang server modern umumnya menggunakan gas khusus (clean agent) daripada sistem berbasis air?",
    rekomendasi:
      "Lengkapi ruang server dengan sistem pemadam api non-air (clean agent) serta inspeksi berkala untuk mencegah kerusakan korsleting pada perangkat elektronik.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description: "Air dapat menyebabkan korsleting dan merusak perangkat keras elektronik sensitif",
        score: 100
      },
      {
        key: "B",
        label: "Opsi B",
        description: "Karena sprinkler air membutuhkan tekanan pipa yang terlalu tinggi untuk gedung bertingkat",
        score: 60
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Karena gas khusus dapat mendinginkan ruangan hingga minus 50 derajat Celsius",
        score: 40
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Karena air jauh lebih mahal dibandingkan tabung gas khusus",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Karena gas khusus dapat menambah kapasitas RAM server",
        score: 20
      }
    ]
  },
  {
    id: "default_15",
    domainId: 4,
    domainNama: "Keamanan Fisik",
    urutan: 15,
    teksPertanyaan:
      "Bagaimana organisasi harus menangani tamu, teknisi eksternal, atau vendor yang perlu masuk ke area terbatas (server room)?",
    rekomendasi:
      "Terapkan prosedur Visitor Management: setiap tamu atau vendor di area terbatas wajib melapor, tercatat di buku tamu, memakai tanda pengenal, dan didampingi staf.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description:
          "Wajib melapor, dicatat dalam buku tamu (visitor log), mengenakan tanda pengenal tamu, dan didampingi staf internal",
        score: 100
      },
      {
        key: "B",
        label: "Opsi B",
        description: "Cukup menitipkan KTP di pos satpam lalu dipersilakan masuk sendiri ke ruang server",
        score: 60
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Memberikan kartu akses permanen tanpa syarat apapun agar praktis",
        score: 40
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Membiarkan tamu berkeliaran bebas mencari sumber listrik sendiri",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Menutup pintu tanpa mendata identitas siapa saja yang masuk",
        score: 20
      }
    ]
  },
  {
    id: "default_16",
    domainId: 4,
    domainNama: "Keamanan Fisik",
    urutan: 16,
    teksPertanyaan:
      "Apa fungsi utama pemasangan CCTV di area luar dan dalam fasilitas pusat data (data center)?",
    rekomendasi:
      "Pasang CCTV aktif di titik masuk luar dan area dalam pusat data dengan retensi rekaman yang terjaga sebagai sarana pengawasan, pencegahan, dan bukti audit.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description: "Melakukan pengawasan, pencegahan, serta perekaman bukti jika terjadi insiden atau akses fisik ilegal",
        score: 100
      },
      {
        key: "B",
        label: "Opsi B",
        description: "Memantau jam kedatangan dan kepulangan staf kebersihan semata",
        score: 60
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Sebagai pengganti dokumen kebijakan keamanan tertulis",
        score: 40
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Meningkatkan kecepatan koneksi Wi-Fi kantor",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Mengurangi tagihan listrik perusahaan secara otomatis",
        score: 20
      }
    ]
  },
  // Domain 5: Penanganan Insiden (Incident Response)
  {
    id: "default_17",
    domainId: 5,
    domainNama: "Penanganan Insiden",
    urutan: 17,
    teksPertanyaan:
      "Urutan tahapan umum dalam siklus penanganan insiden keamanan informasi (Incident Response) adalah...",
    rekomendasi:
      "Dokumentasikan dan latih siklus penanganan insiden secara berurutan: Persiapan, Deteksi & Analisis, Penanganan/Eradikasi/Pemulihan, hingga Pembelajaran Pasca-Insiden.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description:
          "Persiapan (Preparation) -> Deteksi & Analisis -> Penanganan, Eradikasi, & Pemulihan -> Pembelajaran Pasca-Insiden",
        score: 100
      },
      {
        key: "B",
        label: "Opsi B",
        description: "Deteksi Masalah -> Langsung Format Server -> Buat Laporan Akhir Tahun",
        score: 60
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Menunggu 6 bulan sebelum melaporkan insiden kepada manajemen",
        score: 40
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Mengabaikan insiden sampai pelanggan komplain di media sosial",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Langsung menghapus seluruh log sistem lalu mematikan server permanen",
        score: 20
      }
    ]
  },
  {
    id: "default_18",
    domainId: 5,
    domainNama: "Penanganan Insiden",
    urutan: 18,
    teksPertanyaan:
      "Apa langkah cepat yang paling krusial ketika terdeteksi adanya perangkat yang terinfeksi ransomware dalam jaringan kantor?",
    rekomendasi:
      "Siapkan playbook containment ransomware yang mewajibkan isolasi segera perangkat terinfeksi dari LAN/Wi-Fi untuk menghentikan penyebaran ke jaringan lain.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description:
          "Melakukan isolasi (cabut kabel LAN/Wi-Fi) pada perangkat yang terinfeksi dari jaringan secepat mungkin",
        score: 100
      },
      {
        key: "B",
        label: "Opsi B",
        description: "Melakukan restart komputer berkali-kali sambil tetap terhubung ke jaringan lokal",
        score: 60
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Mematikan AC server agar penyebaran virus melambat",
        score: 40
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Menyebarkan file terinfeksi ke komputer lain untuk menguji ketahanan antivirus",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Membagikan password admin ke semua grup percakapan kantor",
        score: 20
      }
    ]
  },
  {
    id: "default_19",
    domainId: 5,
    domainNama: "Penanganan Insiden",
    urutan: 19,
    teksPertanyaan: "Apa perbedaan utama antara Incident Response Plan (IRP) dan Business Continuity Plan (BCP)?",
    rekomendasi:
      "Bedakan dan selaraskan dokumen IRP (penanganan ancaman keamanan siber) dengan BCP (keberlangsungan layanan bisnis selama dan setelah gangguan).",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description:
          "IRP fokus menghentikan ancaman keamanan, sedangkan BCP fokus menjaga layanan bisnis tetap berjalan selama atau setelah gangguan",
        score: 100
      },
      {
        key: "B",
        label: "Opsi B",
        description: "IRP digunakan untuk masalah perangkat lunak, sedangkan BCP hanya untuk kerusakan perangkat keras",
        score: 60
      },
      {
        key: "C",
        label: "Opsi C",
        description: "IRP hanya untuk bagian keuangan, sedangkan BCP hanya untuk tim keamanan fisik",
        score: 40
      },
      {
        key: "D",
        label: "Opsi D",
        description: "IRP dibuat setelah perusahaan tutup, sedangkan BCP dibuat sebelum perusahaan berdiri",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Tidak ada bedanya sama sekali, keduanya adalah dokumen yang sama",
        score: 20
      }
    ]
  },
  {
    id: "default_20",
    domainId: 5,
    domainNama: "Penanganan Insiden",
    urutan: 20,
    teksPertanyaan:
      "Mengapa evaluasi pasca-insiden (lessons learned / post-incident review) sangat penting dilakukan setelah insiden selesai ditangani?",
    rekomendasi:
      "Wajibkan sesi post-incident review terdokumentasi setelah setiap insiden untuk menutup celah yang dieksploitasi dan menyempurnakan prosedur pencegahan.",
    options: [
      {
        key: "A",
        label: "Opsi A",
        description:
          "Mengevaluasi kelemahan yang dieksploitasi penyerang dan memperbaiki prosedur agar insiden serupa tidak terulang",
        score: 100
      },
      {
        key: "B",
        label: "Opsi B",
        description: "Melengkapi arsip administrasi agar terlihat patuh saat audit eksternal berlangsung",
        score: 60
      },
      {
        key: "C",
        label: "Opsi C",
        description: "Untuk mencari kambing hitam dan memecat karyawan yang terlibat",
        score: 40
      },
      {
        key: "D",
        label: "Opsi D",
        description: "Menghapus seluruh log sistem agar auditor tidak bisa melihat jejak serangan",
        score: 20
      },
      {
        key: "E",
        label: "Opsi E",
        description: "Menunda pembaruan sistem hingga tahun anggaran berikutnya",
        score: 20
      }
    ]
  }
];

/**
 * Membersihkan karakter kontrol tersembunyi dan memangkas panjang teks sesuai batas aman.
 */
export function sanitizeText(value, maxLength = 500) {
  return String(value ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/**
 * Memvalidasi format ID dokumen Firestore agar sesuai aturan firestore.rules.
 */
export function isValidDocId(id) {
  return typeof id === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

/**
 * Mengambil informasi domain berdasarkan domainId (1..5).
 */
export function getDomainById(domainId) {
  return SECURITY_DOMAINS.find((d) => d.id === Number(domainId)) ?? SECURITY_DOMAINS[0];
}

/**
 * Membulatkan angka hingga 1 digit desimal sesuai perhitungan Android.
 */
export function roundOneDecimal(value) {
  return Math.round(Number(value) * 10) / 10;
}

/**
 * Memformat skor numerik untuk tampilan UI.
 */
export function formatScore(score) {
  const rounded = roundOneDecimal(score || 0);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/**
 * Menentukan tingkat kematangan keamanan berdasarkan skor total (0-100).
 */
export function getMaturityMeta(score) {
  const value = Number(score || 0);
  if (value >= 70) {
    return {
      label: "Tinggi",
      tone: "emerald",
      description: "Tingkat kematangan keamanan baik, terkendali, dan siap diaudit."
    };
  }
  if (value >= 40) {
    return {
      label: "Sedang",
      tone: "amber",
      description: "Sebagian kontrol telah berjalan, namun perlu standardisasi dan audit rutin."
    };
  }
  return {
    label: "Rendah",
    tone: "rose",
    description: "Kontrol keamanan dasar masih minim dan berisiko tinggi."
  };
}

/**
 * Mengembalikan opsi jawaban aktif untuk suatu pertanyaan; bila belum dikustomisasi,
 * otomatis memakai 3 opsi bawaan (Ya 100, Sebagian 50, Tidak 0).
 */
export function resolveQuestionOptions(question) {
  const raw = question?.options;
  if (!Array.isArray(raw) || raw.length < 2) {
    return DEFAULT_QUESTION_OPTIONS.map((o) => ({ ...o }));
  }
  const normalized = raw
    .slice(0, 5)
    .map((item, idx) => ({
      key: sanitizeText(item?.key || `opt_${idx + 1}`, 24) || `opt_${idx + 1}`,
      label: sanitizeText(item?.label || `Pilihan ${idx + 1}`, 60) || `Pilihan ${idx + 1}`,
      description: sanitizeText(item?.description || "", 140),
      score: Math.max(0, Math.min(100, Math.round(Number(item?.score ?? 0))))
    }));
  return normalized.length >= 2 ? normalized : DEFAULT_QUESTION_OPTIONS.map((o) => ({ ...o }));
}

/**
 * Mengembalikan label jawaban yang rapi untuk riwayat lama (`YA`/`SEBAGIAN`/`TIDAK`) maupun kustom.
 */
export function displayAnswerLabel(answerItem) {
  const raw = String(answerItem?.jawaban || "").trim();
  const upper = raw.toUpperCase();
  if (upper === "YA") return "Ya";
  if (upper === "SEBAGIAN") return "Sebagian";
  if (upper === "TIDAK") return "Tidak";
  return raw || "Tidak";
}

/**
 * Menghitung skor per domain, skor total, tingkat kematangan, dan daftar snapshot jawaban.
 */
export function computeAssessment(questions, selectedAnswers) {
  const sortedQuestions = [...(questions ?? [])].sort((a, b) => {
    const dDiff = Number(a.domainId) - Number(b.domainId);
    return dDiff !== 0 ? dDiff : Number(a.urutan) - Number(b.urutan);
  });

  const answers = sortedQuestions.slice(0, 50).map((q) => {
    const availableOptions = resolveQuestionOptions(q);
    const rawChoice = selectedAnswers?.[q.id];
    let chosenOption = null;

    if (rawChoice && typeof rawChoice === "object") {
      chosenOption =
        availableOptions.find(
          (o) =>
            (rawChoice.key && o.key === rawChoice.key) ||
            (rawChoice.label && o.label === rawChoice.label)
        ) ?? {
          key: sanitizeText(rawChoice.key || "opt", 24),
          label: sanitizeText(rawChoice.label || "Tidak", 60) || "Tidak",
          score: Math.max(0, Math.min(100, Math.round(Number(rawChoice.score ?? 0))))
        };
    } else if (typeof rawChoice === "string" && rawChoice.trim()) {
      const needle = rawChoice.trim();
      chosenOption =
        availableOptions.find(
          (o) => o.key === needle || o.label.toLowerCase() === needle.toLowerCase()
        ) ?? ANSWER_OPTIONS[needle] ?? availableOptions[availableOptions.length - 1];
    }

    if (!chosenOption) {
      chosenOption = { key: "TIDAK", label: "Tidak", score: 0 };
    }

    const fallbackDomain = getDomainById(q.domainId);
    return {
      questionId: String(q.id),
      domainId: Number(q.domainId),
      domainNama: (q.domainNama || fallbackDomain.nama).trim(),
      urutan: Number(q.urutan),
      teksPertanyaan: q.teksPertanyaan,
      jawaban: sanitizeText(chosenOption.label, 80) || "Tidak",
      skor: Math.max(0, Math.min(100, Math.round(Number(chosenOption.score) || 0))),
      rekomendasi: q.rekomendasi
    };
  });

  const skorDomain = {};
  for (const domain of SECURITY_DOMAINS) {
    const items = answers.filter(
      (a) => a.domainId === domain.id || a.domainNama.toLowerCase() === domain.nama.toLowerCase()
    );
    if (items.length > 0) {
      const avg = items.reduce((sum, item) => sum + Number(item.skor), 0) / items.length;
      skorDomain[domain.nama] = roundOneDecimal(avg);
    }
  }

  for (const item of answers) {
    if (!(item.domainNama in skorDomain)) {
      const sameDomain = answers.filter((a) => a.domainNama === item.domainNama);
      const avg = sameDomain.reduce((sum, a) => sum + Number(a.skor), 0) / sameDomain.length;
      skorDomain[item.domainNama] = roundOneDecimal(avg);
    }
  }

  const domainValues = Object.values(skorDomain);
  const skorTotal =
    domainValues.length > 0
      ? roundOneDecimal(domainValues.reduce((sum, val) => sum + val, 0) / domainValues.length)
      : 0;

  const maturity = getMaturityMeta(skorTotal);

  return {
    skorTotal,
    tingkat: maturity.label,
    skorDomain,
    answers
  };
}

/**
 * Mengelompokkan rekomendasi perbaikan per domain untuk jawaban dengan skor di bawah 100.
 */
export function groupRecommendations(assessment) {
  const grouped = new Map();
  const list = [...(assessment?.answers ?? [])]
    .filter((item) => Number(item?.skor ?? 0) < 100)
    .sort((a, b) => Number(a.domainId) - Number(b.domainId) || Number(a.urutan) - Number(b.urutan));

  for (const item of list) {
    const key = item.domainNama || getDomainById(item.domainId).nama;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push(item);
  }
  return grouped;
}

/**
 * Memformat Firestore Timestamp atau Date ke format lokal Indonesia.
 */
export function formatTimestamp(ts) {
  if (!ts) return "Baru saja";
  try {
    const date = typeof ts?.toDate === "function" ? ts.toDate() : new Date(ts);
    if (Number.isNaN(date.getTime())) return "Baru saja";
    return new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(date);
  } catch {
    return "Baru saja";
  }
}

// =========================================================================
// INTEGRITAS KRIPTOGRAFI SHA-256 (VERISAKA-SHA256-V2 + KOMPATIBILITAS V1)
// =========================================================================

/**
 * Header protokol kanonis integritas laporan VERISAKA (identik byte-per-byte dengan Android).
 */
const INTEGRITY_PROTOCOL_HEADER_V1 = "VERISAKA-SHA256-V1";
const INTEGRITY_PROTOCOL_HEADER_V2 = "VERISAKA-SHA256-V2";
const HEX_64_REGEX = /^[a-f0-9]{64}$/;
const SEAL_DELIMITER_REGEX = /[\r\n|;]+/g;

/** Membandingkan dua string berdasarkan urutan code-point biner agar pengurutan identik dengan Kotlin. */
function compareCodePoint(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/** Menormalisasi karakter pemisah (`|`, `;`, baris baru) agar serialisasi V2 identik dengan Kotlin. */
function normalizeSealField(value) {
  return String(value ?? "").trim().replace(SEAL_DELIMITER_REGEX, " ");
}

/** Memformat angka menjadi 1 desimal deterministik (locale US) untuk payload kanonis SHA-256. */
function formatFixedOne(value) {
  const numeric = Number(value) || 0;
  const roundedTenths = Math.round(numeric * 10) / 10;
  return roundedTenths.toFixed(1);
}

/**
 * Memformat 12 karakter pertama digest SHA-256 menjadi kode verifikasi ringkas VSK-XXXX-XXXX-XXXX.
 */
export function formatVerificationCode(hash) {
  const clean = String(hash || "").trim().toUpperCase();
  if (clean.length < 12) return "VSK-UNVERIFIED";
  return `VSK-${clean.slice(0, 4)}-${clean.slice(4, 8)}-${clean.slice(8, 12)}`;
}

/**
 * Menyusun payload kanonis V2 (`VERISAKA-SHA256-V2`) yang mencakup waktu penyegelan,
 * nama domain, teks pertanyaan, jawaban, skor, dan rekomendasi (identik dengan Kotlin).
 */
export function buildCanonicalIntegrityPayloadV2(data) {
  const userId = normalizeSealField(data?.userId);
  const userNama = normalizeSealField(data?.userNama);
  const sealedAtMillis = Math.trunc(Number(data?.sealedAtMillis) || 0);
  const skor = formatFixedOne(data?.skorTotal);
  const tingkat = normalizeSealField(data?.tingkat);

  const domainsPart = Object.entries(data?.skorDomain ?? {})
    .map(([k, v]) => [String(k).trim(), v])
    .sort((a, b) => compareCodePoint(a[0], b[0]))
    .map(([k, v]) => `${normalizeSealField(k)}=${formatFixedOne(v)}`)
    .join(",");

  const answersPart = [...(data?.answers ?? [])]
    .sort((a, b) => {
      const dDiff = (Number(a?.domainId) || 0) - (Number(b?.domainId) || 0);
      if (dDiff !== 0) return dDiff;
      const uDiff = (Number(a?.urutan) || 0) - (Number(b?.urutan) || 0);
      if (uDiff !== 0) return uDiff;
      return compareCodePoint(
        String(a?.questionId ?? "").trim(),
        String(b?.questionId ?? "").trim()
      );
    })
    .map((ans) =>
      [
        normalizeSealField(ans?.questionId),
        String(Number(ans?.domainId) || 0),
        normalizeSealField(ans?.domainNama),
        String(Number(ans?.urutan) || 0),
        normalizeSealField(ans?.teksPertanyaan),
        normalizeSealField(ans?.jawaban),
        String(Math.round(Number(ans?.skor) || 0)),
        normalizeSealField(ans?.rekomendasi)
      ].join("|")
    )
    .join(";");

  return [
    INTEGRITY_PROTOCOL_HEADER_V2,
    `uid=${userId}`,
    `nama=${userNama}`,
    `sealedAt=${sealedAtMillis}`,
    `skor=${skor}`,
    `tingkat=${tingkat}`,
    `domains=${domainsPart}`,
    `answers=${answersPart}`
  ].join("\n");
}

/**
 * Menyusun payload kanonis V1 (`VERISAKA-SHA256-V1`) untuk kompatibilitas mundur dokumen terdahulu.
 */
export function buildCanonicalIntegrityPayloadV1(data) {
  const userId = String(data?.userId ?? "").trim();
  const userNama = String(data?.userNama ?? "").trim();
  const skor = formatFixedOne(data?.skorTotal);
  const tingkat = String(data?.tingkat ?? "").trim();

  const domainsPart = Object.entries(data?.skorDomain ?? {})
    .map(([k, v]) => [String(k).trim(), v])
    .sort((a, b) => compareCodePoint(a[0], b[0]))
    .map(([k, v]) => `${k}=${formatFixedOne(v)}`)
    .join(",");

  const answersPart = [...(data?.answers ?? [])]
    .sort((a, b) => {
      const dDiff = (Number(a?.domainId) || 0) - (Number(b?.domainId) || 0);
      if (dDiff !== 0) return dDiff;
      const uDiff = (Number(a?.urutan) || 0) - (Number(b?.urutan) || 0);
      if (uDiff !== 0) return uDiff;
      return compareCodePoint(
        String(a?.questionId ?? "").trim(),
        String(b?.questionId ?? "").trim()
      );
    })
    .map((ans) => {
      const qId = String(ans?.questionId ?? "").trim();
      const domId = Number(ans?.domainId) || 0;
      const urutan = Number(ans?.urutan) || 0;
      const jawaban = String(ans?.jawaban ?? "").trim();
      const score = Math.round(Number(ans?.skor) || 0);
      return `${qId}|${domId}|${urutan}|${jawaban}|${score}`;
    })
    .join(";");

  return [
    INTEGRITY_PROTOCOL_HEADER_V1,
    `uid=${userId}`,
    `nama=${userNama}`,
    `skor=${skor}`,
    `tingkat=${tingkat}`,
    `domains=${domainsPart}`,
    `answers=${answersPart}`
  ].join("\n");
}

/**
 * Memilih format payload kanonis V2 bila `sealedAtMillis > 0`, atau V1 untuk dokumen lama.
 */
export function buildCanonicalIntegrityPayload(data) {
  const sealedAtMillis = Math.trunc(Number(data?.sealedAtMillis) || 0);
  return sealedAtMillis > 0
    ? buildCanonicalIntegrityPayloadV2(data)
    : buildCanonicalIntegrityPayloadV1(data);
}

/**
 * Menghitung digest SHA-256 (64 karakter hex huruf kecil) menggunakan Web Crypto API.
 */
export async function computeAssessmentIntegrityHash(data) {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error("Web Crypto API tidak tersedia pada konteks peramban ini.");
  }
  const payload = buildCanonicalIntegrityPayload(data);
  const bytes = new TextEncoder().encode(payload);
  const digestBuffer = await subtle.digest("SHA-256", bytes);
  const hashArray = Array.from(new Uint8Array(digestBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Membandingkan dua string heksadesimal dalam waktu konstan (constant-time) untuk mencegah timing attack.
 */
function constantTimeHexEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Memverifikasi keutuhan laporan penilaian dengan menghitung ulang SHA-256 (V2/V1)
 * dan membandingkannya secara constant-time terhadap `integrityHash` yang tersimpan di Firestore.
 */
export async function verifyAssessmentIntegrity(assessment) {
  const computedHash = await computeAssessmentIntegrityHash(assessment);
  const storedHash = String(assessment?.integrityHash ?? "").trim().toLowerCase();

  if (!storedHash) {
    return {
      status: "LEGACY",
      storedHash: "",
      computedHash,
      shortCode: formatVerificationCode(computedHash)
    };
  }

  const isMatch = HEX_64_REGEX.test(storedHash) && constantTimeHexEqual(storedHash, computedHash);
  return {
    status: isMatch ? "VERIFIED" : "TAMPERED",
    storedHash,
    computedHash,
    shortCode: formatVerificationCode(isMatch ? storedHash : computedHash)
  };
}

// =========================================================================
// VALIDASI PENDAFTARAN & PENERJEMAH PESAN ERROR FIREBASE
// =========================================================================

/**
 * Mengevaluasi ketentuan kata sandi pendaftaran VERISAKA:
 * minimal 8 karakter, huruf besar (A–Z), huruf kecil (a–z), dan angka (0–9) tanpa wajib simbol.
 */
export function evaluatePasswordPolicy(password) {
  const value = String(password ?? "");
  const hasMinLength = value.length >= 8;
  const hasUpperCase = /[A-Z]/.test(value);
  const hasLowerCase = /[a-z]/.test(value);
  const hasDigit = /[0-9]/.test(value);
  return {
    hasMinLength,
    hasUpperCase,
    hasLowerCase,
    hasDigit,
    isValid: hasMinLength && hasUpperCase && hasLowerCase && hasDigit
  };
}

/**
 * Memvalidasi nama lengkap pengguna: minimal 2 huruf, mendukung titik/koma gelar akademik,
 * dan menolak angka/simbol acak (identik dengan aturan Android).
 */
export function isValidFullName(rawName) {
  const trimmed = String(rawName ?? "").trim();
  if (trimmed.length < 2 || trimmed.length > 100) return false;
  const letters = trimmed.match(/\p{L}/gu) ?? [];
  if (letters.length < 2) return false;
  return /^[\p{L}\s.,'-]+$/u.test(trimmed);
}

/**
 * Menerjemahkan kode error Firebase Auth, Firestore, dan timeout jaringan ke pesan Bahasa Indonesia
 * yang ramah pengguna tanpa membocorkan informasi akun atau detail teknis internal.
 */
export function translateFirebaseError(err) {
  const code = err?.code || "";
  const msg = String(err?.message || "");
  if (code === "verisaka/timeout") {
    return "Koneksi internet tidak tersedia atau waktu penyimpanan habis. Periksa jaringan Anda lalu coba lagi.";
  }
  if (
    code === "auth/password-does-not-meet-requirements" ||
    msg.includes("PASSWORD_DOES_NOT_MEET_REQUIREMENTS") ||
    msg.includes("Missing password requirements")
  ) {
    const missing = [];
    if (/upper/i.test(msg)) missing.push("huruf besar (A–Z)");
    if (/lower/i.test(msg)) missing.push("huruf kecil (a–z)");
    if (/numeric|digit/i.test(msg)) missing.push("angka (0–9)");
    if (/length|character/i.test(msg)) missing.push("minimal 8 karakter");
    if (missing.length > 0) {
      return `Kata sandi belum memenuhi ketentuan: wajib mengandung ${missing.join(", ")}. Contoh: Verisaka2026.`;
    }
    return "Kata sandi wajib minimal 8 karakter dengan huruf besar, huruf kecil, dan angka (contoh: Verisaka2026).";
  }
  if (code === "auth/invalid-email") {
    return "Format alamat email tidak valid. Contoh yang benar: budi.santoso@gmail.com.";
  }
  if (code === "auth/user-disabled") return "Akun ini telah dinonaktifkan oleh administrator.";
  if (
    code === "auth/user-not-found" ||
    code === "auth/wrong-password" ||
    code === "auth/invalid-credential" ||
    code === "auth/invalid-login-credentials"
  ) {
    return "Email atau kata sandi tidak sesuai. Periksa penulisan, gunakan Lupa Kata Sandi?, atau masuk dengan Google jika akun terdaftar via Google.";
  }
  if (code === "auth/email-already-in-use") {
    return "Email ini sudah terdaftar. Silakan pindah ke tab Masuk atau gunakan fitur Lupa Kata Sandi.";
  }
  if (code === "auth/weak-password") {
    return "Kata sandi terlalu lemah. Gunakan minimal 8 karakter dengan huruf besar, huruf kecil, dan angka (contoh: Verisaka2026).";
  }
  if (code === "auth/too-many-requests") {
    return "Terlalu banyak percobaan. Silakan tunggu beberapa saat sebelum mencoba lagi.";
  }
  if (code === "auth/operation-not-allowed") {
    return "Penyedia login Email/Password belum diaktifkan pada proyek ini.";
  }
  if (code === "auth/unauthorized-domain") {
    return "Domain halaman ini belum didaftarkan di Authorized Domains pada konsol autentikasi.";
  }
  if (code === "auth/popup-closed-by-user") return "Proses login Google dibatalkan.";
  if (code === "auth/network-request-failed" || code === "unavailable" || code === "deadline-exceeded") {
    return "Gagal terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.";
  }
  if (code === "permission-denied" || msg.includes("Missing or insufficient permissions")) {
    return "Akses ditolak oleh aturan keamanan server. Pastikan email Anda terverifikasi dan izin peran sesuai.";
  }
  return "Terjadi kendala saat memproses permintaan. Silakan coba lagi beberapa saat lagi.";
}
