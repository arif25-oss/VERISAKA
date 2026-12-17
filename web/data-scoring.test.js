/**
 * Pengujian unit otomatis untuk mesin skor, validasi input, kriptografi SHA-256 V2/V1,
 * dan router hash URL Web Murni VERISAKA menggunakan runner bawaan Node.js (`node:test`).
 *
 * Jalankan: node --test web/data-scoring.test.js
 */
import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_QUESTIONS,
  computeAssessment,
  computeAssessmentIntegrityHash,
  evaluatePasswordPolicy,
  formatScore,
  formatVerificationCode,
  getMaturityMeta,
  groupRecommendations,
  isValidDocId,
  isValidFullName,
  resolveQuestionOptions,
  sanitizeText,
  verifyAssessmentIntegrity
} from "./data-scoring.js";
import { buildHashRoute, parseHashRoute } from "./js/draft-router.js";

test("getMaturityMeta mengelompokkan batas skor Rendah, Sedang, dan Tinggi secara presisi", () => {
  assert.equal(getMaturityMeta(0).label, "Rendah");
  assert.equal(getMaturityMeta(39.9).label, "Rendah");
  assert.equal(getMaturityMeta(40).label, "Sedang");
  assert.equal(getMaturityMeta(69.9).label, "Sedang");
  assert.equal(getMaturityMeta(70).label, "Tinggi");
  assert.equal(getMaturityMeta(100).label, "Tinggi");
});

test("computeAssessment menghasilkan skor 100 Tinggi ketika seluruh 20 soal dijawab Ya", () => {
  const allYes = Object.fromEntries(
    DEFAULT_QUESTIONS.map((q) => [q.id, { key: "YA", label: "Ya", score: 100 }])
  );
  const res = computeAssessment(DEFAULT_QUESTIONS, allYes);

  assert.equal(res.skorTotal, 100);
  assert.equal(res.tingkat, "Tinggi");
  assert.equal(res.answers.length, 20);
  assert.equal(Object.keys(res.skorDomain).length, 5);
  for (const score of Object.values(res.skorDomain)) {
    assert.equal(score, 100);
  }
});

test("computeAssessment menghitung rata-rata domain & total akurat dengan opsi kustom", () => {
  const customQuestions = [
    {
      id: "q1",
      domainId: 1,
      domainNama: "Kebijakan Keamanan",
      urutan: 1,
      teksPertanyaan: "Apakah kebijakan tersedia?",
      rekomendasi: "Susun kebijakan.",
      options: [
        { key: "penuh", label: "Penuh", score: 100, description: "" },
        { key: "parsial", label: "Parsial", score: 60, description: "" },
        { key: "nihil", label: "Nihil", score: 0, description: "" }
      ]
    },
    {
      id: "q2",
      domainId: 1,
      domainNama: "Kebijakan Keamanan",
      urutan: 2,
      teksPertanyaan: "Apakah direview rutin?",
      rekomendasi: "Lakukan review tahunan."
    },
    {
      id: "q3",
      domainId: 2,
      domainNama: "Akses dan Password",
      urutan: 3,
      teksPertanyaan: "Apakah MFA aktif?",
      rekomendasi: "Aktifkan MFA."
    }
  ];

  const selected = {
    q1: { key: "parsial", label: "Parsial", score: 60 },
    q2: "YA",
    q3: { key: "TIDAK", label: "Tidak", score: 0 }
  };

  const res = computeAssessment(customQuestions, selected);
  // Domain 1: (60 + 100) / 2 = 80; Domain 2: 0; Total: (80 + 0) / 2 = 40
  assert.equal(res.skorDomain["Kebijakan Keamanan"], 80);
  assert.equal(res.skorDomain["Akses dan Password"], 0);
  assert.equal(res.skorTotal, 40);
  assert.equal(res.tingkat, "Sedang");
  assert.equal(formatScore(res.skorTotal), "40");
});

test("groupRecommendations hanya mengelompokkan butir berskor < 100 secara terurut", () => {
  const mixed = Object.fromEntries(
    DEFAULT_QUESTIONS.map((q, idx) => [
      q.id,
      idx % 5 === 0
        ? { key: "TIDAK", label: "Tidak", score: 0 }
        : { key: "YA", label: "Ya", score: 100 }
    ])
  );
  const assessed = computeAssessment(DEFAULT_QUESTIONS, mixed);
  const grouped = groupRecommendations(assessed);

  const totalFindings = Array.from(grouped.values()).reduce((acc, arr) => acc + arr.length, 0);
  assert.equal(totalFindings, 4);
  for (const items of grouped.values()) {
    for (const item of items) {
      assert.ok(item.skor < 100);
    }
  }

  const allPerfect = computeAssessment(
    DEFAULT_QUESTIONS,
    Object.fromEntries(DEFAULT_QUESTIONS.map((q) => [q.id, { key: "YA", label: "Ya", score: 100 }]))
  );
  assert.equal(groupRecommendations(allPerfect).size, 0);
});

test("evaluatePasswordPolicy memvalidasi 4 aturan sandi tanpa kewajiban simbol", () => {
  assert.equal(evaluatePasswordPolicy("Verisaka2026").isValid, true);
  assert.equal(evaluatePasswordPolicy("verisaka2026").isValid, false);
  assert.equal(evaluatePasswordPolicy("VERISAKA2026").isValid, false);
  assert.equal(evaluatePasswordPolicy("VerisakaOnly").isValid, false);
  assert.equal(evaluatePasswordPolicy("Ab1").isValid, false);
});

test("isValidFullName, isValidDocId, sanitizeText, dan resolveQuestionOptions patuh batas aman", () => {
  assert.equal(isValidFullName("Dr. Budi Santoso, S.Kom."), true);
  assert.equal(isValidFullName("Budi123"), false);
  assert.equal(isValidFullName("A"), false);

  assert.equal(isValidDocId("default_01"), true);
  assert.equal(isValidDocId("abc-123_XYZ"), true);
  assert.equal(isValidDocId("../secret"), false);
  assert.equal(isValidDocId(""), false);

  assert.equal(sanitizeText("  Halo\u0000\nDunia  ", 20), "Halo Dunia");
  assert.equal(resolveQuestionOptions({ options: [{ key: "a", label: "A", score: 10 }] }).length, 3);
  const clamped = resolveQuestionOptions({
    options: [
      { key: "k1", label: "Opsi 1", score: 150 },
      { key: "k2", label: "Opsi 2", score: -20 }
    ]
  });
  assert.equal(clamped[0].score, 100);
  assert.equal(clamped[1].score, 0);
});

test("VERISAKA-SHA256-V2 menyegel laporan, memverifikasi keutuhan, dan mendeteksi tampering", async () => {
  const sampleAnswers = computeAssessment(
    DEFAULT_QUESTIONS.slice(0, 2),
    {
      default_01: { key: "YA", label: "Ya", score: 100 },
      default_02: { key: "SEBAGIAN", label: "Sebagian", score: 50 }
    }
  );

  const baseRecord = {
    userId: "uid_auditor_01",
    userNama: "Budi Santoso",
    sealedAtMillis: 1765929600000,
    skorTotal: sampleAnswers.skorTotal,
    tingkat: sampleAnswers.tingkat,
    skorDomain: sampleAnswers.skorDomain,
    answers: sampleAnswers.answers
  };

  const hashV2 = await computeAssessmentIntegrityHash(baseRecord);
  assert.match(hashV2, /^[a-f0-9]{64}$/);
  assert.match(formatVerificationCode(hashV2), /^VSK-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/);

  const verified = await verifyAssessmentIntegrity({ ...baseRecord, integrityHash: hashV2 });
  assert.equal(verified.status, "VERIFIED");

  // Tampering pada skor total
  const tamperedScore = await verifyAssessmentIntegrity({
    ...baseRecord,
    skorTotal: 99,
    integrityHash: hashV2
  });
  assert.equal(tamperedScore.status, "TAMPERED");

  // Tampering pada teks rekomendasi
  const tamperedRec = await verifyAssessmentIntegrity({
    ...baseRecord,
    answers: baseRecord.answers.map((a, i) =>
      i === 0 ? { ...a, rekomendasi: "Rekomendasi diubah sepihak" } : a
    ),
    integrityHash: hashV2
  });
  assert.equal(tamperedRec.status, "TAMPERED");

  // Tampering pada waktu penyegelan
  const tamperedTime = await verifyAssessmentIntegrity({
    ...baseRecord,
    sealedAtMillis: baseRecord.sealedAtMillis + 1000,
    integrityHash: hashV2
  });
  assert.equal(tamperedTime.status, "TAMPERED");

  // Kompatibilitas mundur V1 (tanpa sealedAtMillis)
  const v1Base = { ...baseRecord };
  delete v1Base.sealedAtMillis;
  const hashV1 = await computeAssessmentIntegrityHash(v1Base);
  const verifiedV1 = await verifyAssessmentIntegrity({ ...v1Base, integrityHash: hashV1 });
  assert.equal(verifiedV1.status, "VERIFIED");

  // Dokumen pra-segel (LEGACY)
  const legacy = await verifyAssessmentIntegrity({ ...v1Base, integrityHash: "" });
  assert.equal(legacy.status, "LEGACY");
});

test("parseHashRoute & buildHashRoute memetakan seluruh rute dan menolak ID tidak valid", () => {
  assert.deepEqual(parseHashRoute(""), { route: "dashboard" });
  assert.deepEqual(parseHashRoute("#/kuesioner"), { route: "questionnaire" });
  assert.deepEqual(parseHashRoute("#/hasil/audit_123"), {
    route: "result",
    assessmentId: "audit_123"
  });
  assert.deepEqual(parseHashRoute("#/hasil/../../evil"), {
    route: "result",
    assessmentId: null
  });
  assert.deepEqual(parseHashRoute("#/admin/soal"), {
    route: "admin",
    adminTab: "questions"
  });

  assert.equal(buildHashRoute({ route: "dashboard" }), "#/beranda");
  assert.equal(buildHashRoute({ route: "result", assessmentId: "audit_123" }), "#/hasil/audit_123");
  assert.equal(buildHashRoute({ route: "admin", adminTab: "recap" }), "#/admin/rekap");
  assert.equal(buildHashRoute({ route: "admin", adminTab: "questions" }), "#/admin/soal");
});
