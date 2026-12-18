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
 * Memverifikasi keutuhan laporan penilaian dengan menghitung ulang SHA-256 (V2/V1)
 * dan membandingkannya secara constant-time terhadap `integrityHash` yang tersimpan.
 * Mengembalikan status `VERIFIED`, `TAMPERED`, atau `LEGACY` (pra-segel).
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
