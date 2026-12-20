/**
 * ============================================================================
 * VERISAKA — Facade Inti Data, Mesin Hitung Skor, Validasi & Penerjemah Error
 * ============================================================================
 * Peran Modul     : Menjadi pintu ekspor utama (facade) untuk bank 20 soal A–E
 *                   (`js/data/default-questions.js`), kriptografi segel SHA-256
 *                   (`js/core/integrity-crypto.js`), mesin perhitungan skor
 *                   kematangan 5 pilar, sanitasi/validasi input, kebijakan sandi,
 *                   serta penerjemah error Firebase ramah pengguna.
 * Keterkaitan     : Diimpor oleh `web/app.js`, seluruh controller & view di
 *                   `web/js/`, serta diuji langsung oleh `tests/data-scoring.test.js`.
 */
import {
  ANSWER_OPTIONS,
  DEFAULT_QUESTIONS,
  DEFAULT_QUESTION_OPTIONS,
  SECURITY_DOMAINS
} from "./js/data/default-questions.js";

export {
  ANSWER_OPTIONS,
  DEFAULT_QUESTIONS,
  DEFAULT_QUESTION_OPTIONS,
  SECURITY_DOMAINS
};

export {
  buildCanonicalIntegrityPayload,
  buildCanonicalIntegrityPayloadV1,
  buildCanonicalIntegrityPayloadV2,
  computeAssessmentIntegrityHash,
  formatVerificationCode,
  verifyAssessmentIntegrity,
  verifyAssessmentMathConsistency
} from "./js/core/integrity-crypto.js";

/**
 * Membersihkan karakter kontrol tersembunyi (ASCII 0x00–0x1F, 0x7F), merapikan
 * spasi berlebih, dan memotong teks ke batas aman sebelum disimpan ke Firestore.
 */
export function sanitizeText(value, maxLength = 500) {
  return String(value ?? "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/**
 * Memvalidasi format ID dokumen Firestore (`^[a-zA-Z0-9_-]{1,128}$`) untuk
 * mencegah karakter ilegal atau path traversal pada rute URL dan referensi koleksi.
 */
export function isValidDocId(id) {
  return typeof id === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
}

/**
 * Mengambil metadata pilar keamanan berdasarkan `domainId` (1..5), dengan
 * fallback aman ke pilar pertama apabila ID tidak dikenali.
 */
export function getDomainById(domainId) {
  return SECURITY_DOMAINS.find((d) => d.id === Number(domainId)) ?? SECURITY_DOMAINS[0];
}

/**
 * Membulatkan angka skor hingga tepat 1 digit desimal agar konsisten di seluruh
 * perhitungan pilar, skor total, dan validasi `firestore.rules`.
 */
export function roundOneDecimal(value) {
  return Math.round(Number(value) * 10) / 10;
}

/**
 * Memformat skor numerik untuk tampilan antarmuka (tanpa `.0` jika bilangan bulat).
 */
export function formatScore(score) {
  const rounded = roundOneDecimal(score || 0);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/**
 * Memetakan skor total (0–100) ke kategori kematangan keamanan informasi:
 * `< 40` Rendah (rose), `40–69.9` Sedang (amber), dan `>= 70` Tinggi (emerald).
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
 * Menormalisasi nilai skor menjadi bilangan bulat finit aman `0..100` agar
 * input `NaN`, `Infinity`, atau angka di luar rentang tidak merusak perhitungan.
 */
function clampFiniteScore(rawValue) {
  const numeric = Number(rawValue);
  if (!Number.isFinite(numeric)) return 0;
  return Math.max(0, Math.min(100, Math.round(numeric)));
}

/**
 * Mengembalikan 2–5 opsi jawaban tervalidasi untuk suatu pertanyaan; bila soal
 * belum memiliki opsi kustom, otomatis memakai 3 opsi bawaan (Ya/Sebagian/Tidak).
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
      score: clampFiniteScore(item?.score)
    }));
  return normalized.length >= 2 ? normalized : DEFAULT_QUESTION_OPTIONS.map((o) => ({ ...o }));
}

/**
 * Mengembalikan label jawaban yang rapi untuk riwayat lama (`YA`/`SEBAGIAN`/`TIDAK`)
 * maupun jawaban pilihan ganda A–E / opsi kustom terbaru.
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
 * Menghitung skor per pilar, skor total, kategori kematangan, dan snapshot jawaban.
 * Demi keamanan, hanya opsi resmi dari bank soal yang diterima—pilihan palsu atau
 * rekayasa dari `sessionStorage` otomatis jatuh aman ke skor 0 ("Tidak").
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
        ) ?? null;
    } else if (typeof rawChoice === "string" && rawChoice.trim()) {
      const needle = rawChoice.trim();
      chosenOption =
        availableOptions.find(
          (o) => o.key === needle || o.label.toLowerCase() === needle.toLowerCase()
        ) ?? ANSWER_OPTIONS[needle] ?? null;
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
      skor: clampFiniteScore(chosenOption.score),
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
 * Mengelompokkan seluruh butir jawaban berskor di bawah 100 per nama pilar
 * secara terurut agar menjadi daftar rekomendasi perbaikan pada hasil & PDF A4.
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
 * Memformat objek Firestore Timestamp atau Date menjadi tanggal/jam lokal Indonesia.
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
// VALIDASI PENDAFTARAN & PENERJEMAH PESAN ERROR FIREBASE
// =========================================================================

/**
 * Mengevaluasi 4 aturan kekuatan kata sandi pendaftaran VERISAKA:
 * minimal 8 karakter, huruf besar (A–Z), huruf kecil (a–z), dan angka (0–9).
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
 * Memvalidasi nama lengkap pengguna: 2–100 karakter, minimal 2 huruf Unicode,
 * mendukung gelar akademik (titik/koma/apostrof), dan menolak angka/simbol acak.
 */
export function isValidFullName(rawName) {
  const trimmed = String(rawName ?? "").trim();
  if (trimmed.length < 2 || trimmed.length > 100) return false;
  const letters = trimmed.match(/\p{L}/gu) ?? [];
  if (letters.length < 2) return false;
  return /^[\p{L}\s.,'-]+$/u.test(trimmed);
}

/**
 * Menerjemahkan kode error Firebase Auth, Firestore, dan timeout jaringan ke pesan
 * Bahasa Indonesia yang ramah pengguna tanpa membocorkan detail teknis atau status akun.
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
