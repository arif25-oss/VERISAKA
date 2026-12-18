/**
 * ============================================================================
 * VERISAKA — Data Statis 5 Pilar ISO/IEC 27001 & Bank 20 Soal Bawaan (A–E)
 * ============================================================================
 * Peran Modul     : Menyediakan definisi 5 pilar keamanan informasi (Saka Guru),
 *                   opsi bawaan kompatibilitas mundur (Ya/Sebagian/Tidak), serta
 *                   20 soal standar pilihan ganda A–E (4 soal per pilar, skor
 *                   linier kelipatan 20: 20..100) yang patuh batas `firestore.rules`.
 * Keterkaitan     : Diekspor ulang oleh `web/data-scoring.js` agar seluruh view,
 *                   controller, dan pengujian unit (`tests/data-scoring.test.js`)
 *                   memiliki satu sumber kebenaran data soal.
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

/** Opsi jawaban standar ISO/IEC 27001 sebagai bawaan untuk pertanyaan lama maupun baru. */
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

/** Salinan array opsi bawaan untuk formulir editor bank soal Admin dan fallback soal lama. */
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
