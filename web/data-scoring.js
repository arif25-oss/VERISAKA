/**
 * Modul domain keamanan informasi, bank 20 pertanyaan bawaan (ISO/IEC 27001),
 * mesin perhitungan skor, serta penerjemah pesan error Firebase dalam Bahasa Indonesia.
 */

/** Daftar 5 domain penilaian keamanan informasi yang identik dengan aplikasi Android. */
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

/** Bank 20 soal bawaan (4 soal per domain) sebagai cadangan jika koleksi questions masih kosong. */
export const DEFAULT_QUESTIONS = [
  // Domain 1: Kebijakan Keamanan
  {
    id: "default_01",
    domainId: 1,
    domainNama: "Kebijakan Keamanan",
    urutan: 1,
    teksPertanyaan: "Apakah organisasi memiliki dokumen Information Security Policy yang disahkan pimpinan?",
    rekomendasi: "Susun dokumen Information Security Policy formal sesuai ISO/IEC 27001 dan sahkan bersama manajemen puncak."
  },
  {
    id: "default_02",
    domainId: 1,
    domainNama: "Kebijakan Keamanan",
    urutan: 2,
    teksPertanyaan: "Apakah kebijakan keamanan informasi ditinjau dan diperbarui minimal satu kali setiap tahun?",
    rekomendasi: "Tetapkan jadwal review kebijakan tahunan serta catat log perubahan setiap kali ada pembaruan risiko atau regulasi."
  },
  {
    id: "default_03",
    domainId: 1,
    domainNama: "Kebijakan Keamanan",
    urutan: 3,
    teksPertanyaan: "Apakah seluruh karyawan dan pengguna sistem telah mendapatkan Security Awareness Training?",
    rekomendasi: "Adakan program Security Awareness Training berkala mengenai phishing, social engineering, dan kepatuhan kebijakan."
  },
  {
    id: "default_04",
    domainId: 1,
    domainNama: "Kebijakan Keamanan",
    urutan: 4,
    teksPertanyaan: "Apakah terdapat pembagian peran dan tanggung jawab keamanan informasi (Data Owner & Security PIC) yang jelas?",
    rekomendasi: "Tunjuk PIC keamanan informasi dan tetapkan matriks tanggung jawab (RACI) untuk pengelolaan aset dan risiko."
  },
  // Domain 2: Akses dan Password
  {
    id: "default_05",
    domainId: 2,
    domainNama: "Akses dan Password",
    urutan: 5,
    teksPertanyaan: "Apakah setiap pengguna memiliki akun unik dan dilarang berbagi akun (no shared account)?",
    rekomendasi: "Terapkan akun individual untuk setiap pengguna agar seluruh aktivitas dapat diaudit melalui Audit Trail."
  },
  {
    id: "default_06",
    domainId: 2,
    domainNama: "Akses dan Password",
    urutan: 6,
    teksPertanyaan: "Apakah Multi-Factor Authentication (MFA) diwajibkan untuk akses sistem kritikal dan akun Administrator?",
    rekomendasi: "Aktifkan Multi-Factor Authentication (MFA) berbasis aplikasi autentikator atau hardware token pada seluruh akun sensitif."
  },
  {
    id: "default_07",
    domainId: 2,
    domainNama: "Akses dan Password",
    urutan: 7,
    teksPertanyaan: "Apakah hak akses diberikan berdasarkan prinsip Least Privilege dan Role-Based Access Control (RBAC)?",
    rekomendasi: "Lakukan review hak akses triwulanan dan batasi akses pengguna hanya pada data yang diperlukan pekerjaannya."
  },
  {
    id: "default_08",
    domainId: 2,
    domainNama: "Akses dan Password",
    urutan: 8,
    teksPertanyaan: "Apakah akses pengguna yang resign atau berpindah divisi langsung dicabut dalam waktu maksimal 24 jam?",
    rekomendasi: "Integrasikan proses offboarding HR dengan tim IT untuk pencabutan akses otomatis pada hari terakhir kerja."
  },
  // Domain 3: Keamanan Data dan Backup
  {
    id: "default_09",
    domainId: 3,
    domainNama: "Keamanan Data dan Backup",
    urutan: 9,
    teksPertanyaan: "Apakah data sensitif organisasi telah diklasifikasikan (Publik, Internal, Rahasia) dan dilindungi enkripsi?",
    rekomendasi: "Buat pedoman klasifikasi data serta aktifkan enkripsi data-at-rest (AES-256) dan data-in-transit (TLS 1.2/1.3)."
  },
  {
    id: "default_10",
    domainId: 3,
    domainNama: "Keamanan Data dan Backup",
    urutan: 10,
    teksPertanyaan: "Apakah sistem melakukan Backup otomatis secara berkala sesuai prinsip 3-2-1 Backup Strategy?",
    rekomendasi: "Jadwalkan backup otomatis harian dan simpan salinan terpisah secara off-site atau immutable cloud storage."
  },
  {
    id: "default_11",
    domainId: 3,
    domainNama: "Keamanan Data dan Backup",
    urutan: 11,
    teksPertanyaan: "Apakah uji pemulihan data (Restore Test) dari hasil Backup dilakukan dan didokumentasikan secara rutin?",
    rekomendasi: "Laksanakan simulasi Restore Test minimal setiap kuartal untuk memastikan integritas data backup dan target RTO/RPO."
  },
  {
    id: "default_12",
    domainId: 3,
    domainNama: "Keamanan Data dan Backup",
    urutan: 12,
    teksPertanyaan: "Apakah perangkat kerja dan server memiliki proteksi Endpoint Security (Antivirus/EDR) serta Patch Management rutin?",
    rekomendasi: "Pasang solusi Endpoint Detection and Response (EDR) terpusat dan terapkan jadwal patching bulanan untuk OS serta aplikasi."
  },
  // Domain 4: Keamanan Fisik
  {
    id: "default_13",
    domainId: 4,
    domainNama: "Keamanan Fisik",
    urutan: 13,
    teksPertanyaan: "Apakah ruang server dan perangkat jaringan dikunci menggunakan kontrol akses fisik (kartu akses, biometrik, atau kunci terbatas)?",
    rekomendasi: "Batasi akses fisik ruang server hanya untuk personel berwenang menggunakan access door dan pencatatan log masuk."
  },
  {
    id: "default_14",
    domainId: 4,
    domainNama: "Keamanan Fisik",
    urutan: 14,
    teksPertanyaan: "Apakah area kerja penting dan ruang server diawasi oleh CCTV yang aktif merekam serta menyimpan rekaman minimal 30 hari?",
    rekomendasi: "Pasang CCTV pada titik masuk utama serta ruang server dengan retensi rekaman minimal 30–90 hari."
  },
  {
    id: "default_15",
    domainId: 4,
    domainNama: "Keamanan Fisik",
    urutan: 15,
    teksPertanyaan: "Apakah tamu atau vendor eksternal wajib registrasi di Visitor Log dan didampingi saat berada di area sensitif?",
    rekomendasi: "Terapkan prosedur Visitor Management dengan kartu pengenal tamu, buku tamu, dan pendampingan staf internal."
  },
  {
    id: "default_16",
    domainId: 4,
    domainNama: "Keamanan Fisik",
    urutan: 16,
    teksPertanyaan: "Apakah ruang server dilengkapi proteksi lingkungan (UPS, AC redundan, sensor suhu, dan APAR non-air)?",
    rekomendasi: "Lengkapi ruang server dengan UPS teruji, pemantau suhu otomatis, serta alat pemadam api ringan khusus perangkat listrik."
  },
  // Domain 5: Penanganan Insiden
  {
    id: "default_17",
    domainId: 5,
    domainNama: "Penanganan Insiden",
    urutan: 17,
    teksPertanyaan: "Apakah organisasi memiliki prosedur tertulis Incident Response Plan untuk menangani kebocoran data atau serangan siber?",
    rekomendasi: "Susun Incident Response Plan yang mencakup tahapan deteksi, isolasi (containment), pemulihan, dan pelaporan."
  },
  {
    id: "default_18",
    domainId: 5,
    domainNama: "Penanganan Insiden",
    urutan: 18,
    teksPertanyaan: "Apakah tersedia jalur pelaporan insiden keamanan yang cepat dan diketahui oleh seluruh karyawan?",
    rekomendasi: "Sediakan saluran pelaporan khusus (email/tiket/hotline keamanan) dan sosialisasikan SLA respon insiden."
  },
  {
    id: "default_19",
    domainId: 5,
    domainNama: "Penanganan Insiden",
    urutan: 19,
    teksPertanyaan: "Apakah log aktivitas sistem (Audit Trail) dicatat secara terpusat dan dilindungi dari modifikasi tidak sah?",
    rekomendasi: "Kirimkan log autentikasi dan sistem ke server log terpusat (SIEM) dengan retensi minimal 6–12 bulan."
  },
  {
    id: "default_20",
    domainId: 5,
    domainNama: "Penanganan Insiden",
    urutan: 20,
    teksPertanyaan: "Apakah organisasi melakukan evaluasi pasca-insiden (Post-Incident Review) atau simulasi Business Continuity Plan (BCP)?",
    rekomendasi: "Adakan evaluasi pasca-insiden dan latihan tabletop Business Continuity Plan minimal sekali dalam setahun."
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
