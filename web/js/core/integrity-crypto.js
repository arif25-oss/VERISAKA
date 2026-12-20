/**
 * ============================================================================
 * VERISAKA — Modul Kriptografi Segel Integritas SHA-256 (V2 + Kompatibilitas V1)
 * ============================================================================
 * Peran Modul     : Menyusun payload kanonis deterministik (`VERISAKA-SHA256-V2`
 *                   dan `V1`), menghitung digest SHA-256 64-hex via Web Crypto API,
 *                   serta memverifikasi keutuhan laporan secara constant-time untuk
 *                   mendeteksi perubahan (tampering) pasca-penyegelan.
 * Keterkaitan     : Diekspor ulang oleh `web/data-scoring.js` dan dipanggil saat
 *                   penyimpanan hasil penilaian serta saat membuka halaman Hasil.
 */

import { SECURITY_DOMAINS } from "../data/default-questions.js";

const INTEGRITY_PROTOCOL_HEADER_V1 = "VERISAKA-SHA256-V1";
const INTEGRITY_PROTOCOL_HEADER_V2 = "VERISAKA-SHA256-V2";
const HEX_64_REGEX = /^[a-f0-9]{64}$/;
const SEAL_DELIMITER_REGEX = /[\r\n|;]+/g;

/**
 * Membandingkan dua string berdasarkan urutan code-point biner (bukan locale)
 * agar pengurutan kunci domain dan ID soal 100% deterministik lintas perangkat/platform.
 */
function compareCodePoint(a, b) {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Menormalisasi karakter pemisah (`|`, `;`, baris baru) dalam teks laporan
 * sehingga tidak bisa memicu tabrakan batas field pada serialisasi kanonis V2.
 */
function normalizeSealField(value) {
  return String(value ?? "").trim().replace(SEAL_DELIMITER_REGEX, " ");
}

/**
 * Memformat angka skor menjadi 1 digit desimal deterministik (titik desimal)
 * agar hasil hash tidak berubah akibat perbedaan lokal angka di browser pengguna.
 */
function formatFixedOne(value) {
  const numeric = Number(value) || 0;
  const roundedTenths = Math.round(numeric * 10) / 10;
  return roundedTenths.toFixed(1);
}

/**
 * Memformat 12 karakter pertama digest SHA-256 menjadi kode verifikasi ringkas
 * berbentuk `VSK-XXXX-XXXX-XXXX` untuk ditampilkan pada kartu segel dan PDF A4.
 */
export function formatVerificationCode(hash) {
  const clean = String(hash || "").trim().toUpperCase();
  if (clean.length < 12) return "VSK-UNVERIFIED";
  return `VSK-${clean.slice(0, 4)}-${clean.slice(4, 8)}-${clean.slice(8, 12)}`;
}

/**
 * Menyusun payload kanonis V2 (`VERISAKA-SHA256-V2`) yang mengikat identitas pengguna,
 * waktu penyegelan (`sealedAtMillis`), skor total, tingkat, seluruh skor domain, dan
 * snapshot lengkap setiap butir jawaban (termasuk teks pertanyaan & rekomendasi).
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
 * Menyusun payload kanonis V1 (`VERISAKA-SHA256-V1`) khusus untuk memverifikasi
 * dokumen penilaian lama yang disegel sebelum penambahan field `sealedAtMillis`.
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
 * Memilih serialisasi payload V2 bila dokumen memiliki `sealedAtMillis > 0`,
 * atau otomatis mundur ke V1 agar riwayat audit terdahulu tetap dapat diverifikasi.
 */
export function buildCanonicalIntegrityPayload(data) {
  const sealedAtMillis = Math.trunc(Number(data?.sealedAtMillis) || 0);
  return sealedAtMillis > 0
    ? buildCanonicalIntegrityPayloadV2(data)
    : buildCanonicalIntegrityPayloadV1(data);
}

/**
 * Menghitung digest SHA-256 (64 karakter heksadesimal huruf kecil) dari payload
 * kanonis penilaian menggunakan Web Crypto API (`crypto.subtle.digest`).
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
 * Membandingkan dua string heksadesimal dalam waktu konstan (XOR seluruh indeks)
 * untuk mencegah kebocoran informasi melalui perbedaan waktu eksekusi (timing side-channel).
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
 * Mengaudit konsistensi matematis laporan secara independen: memverifikasi bahwa
 * rata-rata skor butir jawaban cocok dengan `skorDomain`, rata-rata pilar cocok
 * dengan `skorTotal`, dan kategori `tingkat` sesuai ambang (<40, 40–69.9, >=70).
 * Menangkap manipulasi skor bahkan apabila penyerang menghitung ulang hash SHA-256 palsu.
 */
export function verifyAssessmentMathConsistency(assessment) {
  const answers = assessment?.answers;
  if (!Array.isArray(answers) || answers.length === 0) {
    return {
      consistent: false,
      reason: "Rincian jawaban audit kosong atau tidak valid."
    };
  }

  const storedDomains = assessment?.skorDomain;
  if (!storedDomains || typeof storedDomains !== "object" || Array.isArray(storedDomains)) {
    return {
      consistent: false,
      reason: "Data skor per pilar tidak ditemukan atau tidak valid."
    };
  }

  for (const item of answers) {
    const score = Number(item?.skor);
    if (!Number.isFinite(score) || score < 0 || score > 100) {
      return {
        consistent: false,
        reason: "Terdapat nilai skor butir jawaban di luar rentang sah (0–100)."
      };
    }
  }

  const expectedDomains = {};
  for (const domain of SECURITY_DOMAINS) {
    const items = answers.filter(
      (a) =>
        Number(a?.domainId) === domain.id ||
        String(a?.domainNama || "").trim().toLowerCase() === domain.nama.toLowerCase()
    );
    if (items.length > 0) {
      const avg = items.reduce((sum, item) => sum + Number(item.skor), 0) / items.length;
      expectedDomains[domain.nama] = Math.round(avg * 10) / 10;
    }
  }

  for (const item of answers) {
    const domName = String(item?.domainNama || "").trim();
    if (domName && !(domName in expectedDomains)) {
      const sameDomain = answers.filter((a) => String(a?.domainNama || "").trim() === domName);
      const avg = sameDomain.reduce((sum, a) => sum + Number(a.skor), 0) / sameDomain.length;
      expectedDomains[domName] = Math.round(avg * 10) / 10;
    }
  }

  const storedEntries = Object.entries(storedDomains);
  const expectedKeys = Object.keys(expectedDomains);
  if (storedEntries.length !== expectedKeys.length) {
    return {
      consistent: false,
      reason: "Jumlah pilar pada ringkasan skor tidak cocok dengan pilar rincian jawaban."
    };
  }

  for (const [key, rawVal] of storedEntries) {
    const cleanKey = String(key).trim();
    const numericVal = Number(rawVal);
    if (
      !(cleanKey in expectedDomains) ||
      !Number.isFinite(numericVal) ||
      formatFixedOne(numericVal) !== formatFixedOne(expectedDomains[cleanKey])
    ) {
      return {
        consistent: false,
        reason: `Skor pilar "${cleanKey}" tidak cocok dengan rata-rata jawaban butir soalnya.`
      };
    }
  }

  const domainVals = Object.values(expectedDomains);
  const expectedTotal =
    domainVals.length > 0
      ? Math.round((domainVals.reduce((sum, v) => sum + v, 0) / domainVals.length) * 10) / 10
      : 0;
  const actualTotal = Number(assessment?.skorTotal);
  if (!Number.isFinite(actualTotal) || formatFixedOne(actualTotal) !== formatFixedOne(expectedTotal)) {
    return {
      consistent: false,
      reason: `Skor total (${formatFixedOne(actualTotal)}) tidak sesuai rata-rata 5 pilar (${formatFixedOne(expectedTotal)}).`
    };
  }

  const expectedTingkat =
    expectedTotal >= 70 ? "Tinggi" : expectedTotal >= 40 ? "Sedang" : "Rendah";
  const actualTingkat = String(assessment?.tingkat || "").trim();
  if (actualTingkat !== expectedTingkat) {
    return {
      consistent: false,
      reason: `Kategori tingkat "${actualTingkat || "-"}" tidak sesuai dengan skor total ${formatFixedOne(expectedTotal)}.`
    };
  }

  return { consistent: true, reason: "" };
}

/**
 * Memverifikasi keutuhan laporan penilaian secara berlapis:
 * 1. Menghitung ulang digest SHA-256 (V2/V1) & membandingkannya secara constant-time.
 * 2. Mengaudit konsistensi matematis (jawaban ↔ 5 pilar ↔ skor total ↔ kategori tingkat).
 * Mengembalikan status `VERIFIED`, `TAMPERED`, atau `LEGACY` (pra-segel).
 */
export async function verifyAssessmentIntegrity(assessment) {
  const computedHash = await computeAssessmentIntegrityHash(assessment);
  const storedHash = String(assessment?.integrityHash ?? "").trim().toLowerCase();
  const mathAudit = verifyAssessmentMathConsistency(assessment);

  if (!storedHash) {
    return {
      status: "LEGACY",
      hashMatch: false,
      mathConsistent: mathAudit.consistent,
      mathReason: mathAudit.reason,
      storedHash: "",
      computedHash,
      shortCode: formatVerificationCode(computedHash)
    };
  }

  const hashMatch = HEX_64_REGEX.test(storedHash) && constantTimeHexEqual(storedHash, computedHash);
  const isVerified = hashMatch && mathAudit.consistent;
  return {
    status: isVerified ? "VERIFIED" : "TAMPERED",
    hashMatch,
    mathConsistent: mathAudit.consistent,
    mathReason: mathAudit.reason,
    storedHash,
    computedHash,
    shortCode: formatVerificationCode(hashMatch ? storedHash : computedHash)
  };
}
