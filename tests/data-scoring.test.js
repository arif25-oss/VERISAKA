/**
 * Pengujian unit otomatis untuk mesin skor, validasi input, ketahanan router hash URL,
 * dan kriptografi SHA-256 V2/V1 Web Murni VERISAKA menggunakan runner bawaan Node.js (`node:test`).
 *
 * Berkas ini sengaja ditempatkan di folder `tests/` (di luar `web/`) agar tidak ikut
 * dipublikasikan ke situs produksi namun tetap terdokumentasi rapi di repositori publik.
 *
 * Jalankan: npm test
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
  verifyAssessmentIntegrity,
  verifyAssessmentMathConsistency
} from "../web/data-scoring.js";
import {
  buildHashRoute,
  clearAllSessionActivity,
  clearSessionLastActivity,
  evaluatePersistedIdleState,
  getRemainingSubmitCooldownMs,
  loadLastSubmitTimestamp,
  loadSessionLastActivity,
  mergeUniqueAssessments,
  parseHashRoute,
  saveLastSubmitTimestamp,
  saveSessionLastActivity
} from "../web/js/draft-router.js";

test("getMaturityMeta mengelompokkan batas skor Rendah, Sedang, dan Tinggi secara presisi", () => {
  assert.equal(getMaturityMeta(0).label, "Rendah");
  assert.equal(getMaturityMeta(39.9).label, "Rendah");
  assert.equal(getMaturityMeta(40).label, "Sedang");
  assert.equal(getMaturityMeta(69.9).label, "Sedang");
  assert.equal(getMaturityMeta(70).label, "Tinggi");
  assert.equal(getMaturityMeta(100).label, "Tinggi");
});

const EXPECTED_VALID_KEYS = [
  "A", "C", "B", "A", // Pilar 1: Kebijakan Keamanan (1-4)
  "B", "B", "A", "A", // Pilar 2: Akses dan Password (5-8)
  "A", "A", "A", "A", // Pilar 3: Keamanan Data dan Backup (9-12)
  "A", "A", "A", "A", // Pilar 4: Keamanan Fisik (13-16)
  "A", "A", "A", "A"  // Pilar 5: Penanganan Insiden (17-20)
];

test("DEFAULT_QUESTIONS berisi 20 soal A-E pada 5 pilar yang patuh batas validasi firestore.rules", () => {
  assert.equal(DEFAULT_QUESTIONS.length, 20);
  const perDomainCount = new Map();

  DEFAULT_QUESTIONS.forEach((q, idx) => {
    assert.equal(isValidDocId(q.id), true);
    assert.equal(q.urutan, idx + 1);
    assert.ok(q.teksPertanyaan.length >= 5 && q.teksPertanyaan.length <= 500);
    assert.ok(q.rekomendasi.length >= 5 && q.rekomendasi.length <= 800);
    perDomainCount.set(q.domainId, (perDomainCount.get(q.domainId) || 0) + 1);

    const opts = resolveQuestionOptions(q);
    assert.equal(opts.length, 5, `Soal ${q.id} harus memiliki 5 opsi A-E`);
    assert.deepEqual(
      opts.map((o) => o.key),
      ["A", "B", "C", "D", "E"]
    );
    for (const opt of opts) {
      assert.ok(opt.label.length >= 1 && opt.label.length <= 60, `Label ${q.id}.${opt.key} melebihi 60 char`);
      assert.ok(
        opt.description.length >= 1 && opt.description.length <= 140,
        `Deskripsi ${q.id}.${opt.key} (${opt.description.length} char) melebihi batas 140 char`
      );
      assert.ok(Number.isInteger(opt.score) && opt.score >= 20 && opt.score <= 100);
    }

    const perfectOpts = opts.filter((o) => o.score === 100);
    assert.equal(perfectOpts.length, 1, `Soal ${q.id} harus memiliki tepat 1 kunci berskor 100`);
    assert.equal(perfectOpts[0].key, EXPECTED_VALID_KEYS[idx], `Kunci soal ${q.id} harus sesuai spesifikasi`);
  });

  for (let d = 1; d <= 5; d += 1) {
    assert.equal(perDomainCount.get(d), 4, `Pilar ${d} harus berisi tepat 4 soal`);
  }

  // Verifikasi khusus soal nomor 8 (Opsi A = 100, opsi lain 20..60)
  const q8Opts = resolveQuestionOptions(DEFAULT_QUESTIONS[7]);
  assert.equal(q8Opts.find((o) => o.key === "A")?.score, 100);
  for (const distractor of q8Opts.filter((o) => o.key !== "A")) {
    assert.ok(distractor.score >= 20 && distractor.score <= 60);
  }
});

test("computeAssessment menghasilkan skor 100 Tinggi ketika seluruh 20 soal dijawab dengan kunci valid", () => {
  const allValid = Object.fromEntries(
    DEFAULT_QUESTIONS.map((q, idx) => {
      const validKey = EXPECTED_VALID_KEYS[idx];
      const opt = resolveQuestionOptions(q).find((o) => o.key === validKey);
      return [q.id, { key: opt.key, label: opt.label, score: opt.score }];
    })
  );
  const res = computeAssessment(DEFAULT_QUESTIONS, allValid);

  assert.equal(res.skorTotal, 100);
  assert.equal(res.tingkat, "Tinggi");
  assert.equal(res.answers.length, 20);
  assert.equal(Object.keys(res.skorDomain).length, 5);
  for (const score of Object.values(res.skorDomain)) {
    assert.equal(score, 100);
  }
  assert.equal(groupRecommendations(res).size, 0);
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
    DEFAULT_QUESTIONS.map((q, idx) => {
      const opts = resolveQuestionOptions(q);
      const validKey = EXPECTED_VALID_KEYS[idx];
      const chosen =
        idx % 5 === 0
          ? opts.find((o) => o.score === 20)
          : opts.find((o) => o.key === validKey);
      return [q.id, { key: chosen.key, label: chosen.label, score: chosen.score }];
    })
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
      default_01: { key: "A", label: "Opsi A", score: 100 },
      default_02: { key: "B", label: "Opsi B", score: 60 }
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

test("parseHashRoute menangani percent-encoding rusak tanpa melempar URIError", () => {
  assert.doesNotThrow(() => parseHashRoute("#/hasil/%E0%A4%A"));
  assert.deepEqual(parseHashRoute("#/hasil/%E0%A4%A"), {
    route: "result",
    assessmentId: null
  });
  assert.deepEqual(parseHashRoute("#/hasil/%ZZ"), {
    route: "result",
    assessmentId: null
  });
  assert.deepEqual(parseHashRoute("#/hasil/%2"), {
    route: "result",
    assessmentId: null
  });
});

test("resolveQuestionOptions dan computeAssessment menolak nilai skor NaN/Infinity secara aman", () => {
  const malformedQuestion = {
    id: "q_nan",
    domainId: 1,
    domainNama: "Kebijakan Keamanan",
    urutan: 1,
    teksPertanyaan: "Apakah pengujian ketahanan nilai skor berjalan?",
    rekomendasi: "Pastikan skor selalu berupa angka finit 0-100.",
    options: [
      { key: "opt_nan", label: "Skor NaN", score: "bukan-angka", description: "" },
      { key: "opt_inf", label: "Skor Inf", score: Number.POSITIVE_INFINITY, description: "" },
      { key: "opt_ok", label: "Valid", score: 80, description: "" }
    ]
  };

  const resolved = resolveQuestionOptions(malformedQuestion);
  assert.equal(resolved[0].score, 0);
  assert.equal(resolved[1].score, 0);
  assert.equal(resolved[2].score, 80);

  const assessed = computeAssessment([malformedQuestion], {
    q_nan: { key: "opt_nan", label: "Skor NaN", score: Number.NaN }
  });
  assert.equal(Number.isFinite(assessed.skorTotal), true);
  assert.equal(assessed.skorTotal, 0);
  assert.equal(assessed.skorDomain["Kebijakan Keamanan"], 0);
  assert.equal(assessed.answers[0].skor, 0);
});

test("computeAssessment mengabaikan opsi atau skor palsu dari draft yang tidak ada di bank soal", () => {
  const q1 = DEFAULT_QUESTIONS[0];
  const forgedSelection = {
    [q1.id]: { key: "FORGED_KEY", label: "Jawaban Rekayasa", score: 100 }
  };

  const assessed = computeAssessment([q1], forgedSelection);
  assert.equal(assessed.answers[0].skor, 0);
  assert.equal(assessed.answers[0].jawaban, "Tidak");
  assert.equal(assessed.skorTotal, 0);

  // String tidak dikenal juga harus jatuh ke skor 0 (bukan opsi lain secara acak)
  const unknownStringAssessed = computeAssessment([q1], {
    [q1.id]: "PILIHAN_TIDAK_RESMI"
  });
  assert.equal(unknownStringAssessed.answers[0].skor, 0);
  assert.equal(unknownStringAssessed.answers[0].jawaban, "Tidak");
});

/** Membuat tiruan `sessionStorage` berbasis Map di memori untuk pengujian unit Node.js. */
function createMemoryStorage() {
  const store = new Map();
  return {
    get length() {
      return store.size;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(k) {
      return store.has(k) ? store.get(k) : null;
    },
    setItem(k, v) {
      store.set(String(k), String(v));
    },
    removeItem(k) {
      store.delete(k);
    }
  };
}

test("evaluatePersistedIdleState melanjutkan sisa waktu lintas refresh dan menandai kedaluwarsa >= 15 menit", () => {
  const base = 1_765_929_600_000;
  const timeoutMs = 900_000; // 15 menit
  const warningMs = 840_000; // 14 menit

  // Diam 12 menit lalu refresh (F5): belum kedaluwarsa, sisa tepat 3 menit (tidak reset ke 15 menit)
  const after12Min = evaluatePersistedIdleState(base, base + 720_000, timeoutMs, warningMs);
  assert.equal(after12Min.expired, false);
  assert.equal(after12Min.warning, false);
  assert.equal(after12Min.remainingMs, 180_000);

  // Diam 14 menit 20 detik lalu refresh: masuk fase peringatan 40 detik tersisa
  const after14Min20 = evaluatePersistedIdleState(base, base + 860_000, timeoutMs, warningMs);
  assert.equal(after14Min20.expired, false);
  assert.equal(after14Min20.warning, true);
  assert.equal(after14Min20.remainingMs, 40_000);

  // Diam 15 menit penuh atau lebih lalu refresh: wajib kedaluwarsa (paksa logout)
  const after15Min = evaluatePersistedIdleState(base, base + 900_000, timeoutMs, warningMs);
  assert.equal(after15Min.expired, true);
  assert.equal(after15Min.warning, false);
  assert.equal(after15Min.remainingMs, 0);
});

test("loadSessionLastActivity menolak timestamp rusak dan menjepit timestamp masa depan palsu", () => {
  const storage = createMemoryStorage();
  const now = 1_765_929_600_000;

  saveSessionLastActivity("uid_user_01", now - 300_000, storage);
  assert.equal(loadSessionLastActivity("uid_user_01", now, storage), now - 300_000);

  // Manipulasi timestamp ke masa depan (tahun 2099) tidak boleh memperpanjang timer idle
  storage.setItem("verisaka_activity_uid_user_01", String(now + 86_400_000));
  assert.equal(loadSessionLastActivity("uid_user_01", now, storage), now);

  // Nilai rusak/NaN atau UID tidak valid mengembalikan null
  storage.setItem("verisaka_activity_uid_user_01", "bukan-angka");
  assert.equal(loadSessionLastActivity("uid_user_01", now, storage), null);
  assert.equal(loadSessionLastActivity("../evil", now, storage), null);
});

test("clearSessionLastActivity & clearAllSessionActivity membersihkan kunci aktivitas tanpa menghapus draft", () => {
  const storage = createMemoryStorage();
  const now = 1_765_929_600_000;

  storage.setItem("verisaka_draft_uid_a", "{\"default_01\":{\"key\":\"A\",\"label\":\"A\",\"score\":100}}");
  saveSessionLastActivity("uid_a", now, storage);
  saveSessionLastActivity("uid_b", now, storage);

  clearSessionLastActivity("uid_a", storage);
  assert.equal(loadSessionLastActivity("uid_a", now, storage), null);
  assert.equal(loadSessionLastActivity("uid_b", now, storage), now);

  clearAllSessionActivity(storage);
  assert.equal(loadSessionLastActivity("uid_b", now, storage), null);
  assert.ok(storage.getItem("verisaka_draft_uid_a"), "Draft kuesioner harus tetap terjaga");
});

test("verifyAssessmentMathConsistency & verifyAssessmentIntegrity menangkap manipulasi skor meski hash SHA-256 dipalsukan", async () => {
  const realComputed = computeAssessment(
    DEFAULT_QUESTIONS.slice(0, 4),
    {
      default_01: { key: "A", label: "Opsi A", score: 100 },
      default_02: { key: "A", label: "Opsi A", score: 20 },
      default_03: { key: "A", label: "Opsi A", score: 20 },
      default_04: { key: "E", label: "Opsi E", score: 20 }
    }
  );
  // Rata-rata asli = (100+20+20+20)/4 = 40 (Sedang)
  const forgedRecord = {
    userId: "uid_forger",
    userNama: "Penguji Manipulasi",
    sealedAtMillis: 1765929600000,
    skorTotal: 95,
    tingkat: "Tinggi",
    skorDomain: { "Kebijakan Keamanan": 95 },
    answers: realComputed.answers
  };
  const forgedMatchingHash = await computeAssessmentIntegrityHash(forgedRecord);
  const mathCheck = verifyAssessmentMathConsistency(forgedRecord);
  assert.equal(mathCheck.consistent, false);

  const verdict = await verifyAssessmentIntegrity({
    ...forgedRecord,
    integrityHash: forgedMatchingHash
  });
  assert.equal(verdict.hashMatch, true);
  assert.equal(verdict.mathConsistent, false);
  assert.equal(verdict.status, "TAMPERED");
});

test("Penilaian lengkap 20 soal 5 pilar lulus verifikasi ganda SHA-256 V2 dan audit matematis", async () => {
  const allSelections = Object.fromEntries(
    DEFAULT_QUESTIONS.map((q, idx) => {
      const opts = resolveQuestionOptions(q);
      const chosen = idx % 2 === 0 ? opts[0] : opts[2];
      return [q.id, { key: chosen.key, label: chosen.label, score: chosen.score }];
    })
  );
  const computed = computeAssessment(DEFAULT_QUESTIONS, allSelections);
  const record = {
    userId: "uid_auditor_20",
    userNama: "Siti Rahmawati",
    sealedAtMillis: 1765929600000,
    ...computed
  };
  const hash = await computeAssessmentIntegrityHash(record);
  const verdict = await verifyAssessmentIntegrity({ ...record, integrityHash: hash });
  assert.equal(verdict.status, "VERIFIED");
  assert.equal(verdict.hashMatch, true);
  assert.equal(verdict.mathConsistent, true);
});

test("getRemainingSubmitCooldownMs & persistensi timestamp menegakkan jeda anti-submit ganda 30 detik", () => {
  const storage = createMemoryStorage();
  const base = 1_765_929_600_000;

  saveLastSubmitTimestamp("uid_user_01", base, storage);
  assert.equal(loadLastSubmitTimestamp("uid_user_01", base + 10_000, storage), base);
  assert.equal(getRemainingSubmitCooldownMs(base, base + 10_000, 30_000), 20_000);
  assert.equal(getRemainingSubmitCooldownMs(base, base + 30_000, 30_000), 0);

  // Timestamp masa depan palsu dijepit ke nowMs agar tidak merusak cooldown
  storage.setItem("verisaka_submit_uid_user_01", String(base + 999_999));
  assert.equal(loadLastSubmitTimestamp("uid_user_01", base + 5_000, storage), base + 5_000);
  assert.equal(loadLastSubmitTimestamp("../evil", base, storage), 0);
});

test("mergeUniqueAssessments menggabungkan snapshot live dan halaman pagination Admin tanpa duplikasi", () => {
  const live = [
    { id: "a_3", skorTotal: 80 },
    { id: "a_2", skorTotal: 70 }
  ];
  const older = [
    { id: "a_2", skorTotal: 70 },
    { id: "a_1", skorTotal: 60 },
    { id: "", skorTotal: 0 }
  ];
  const merged = mergeUniqueAssessments(live, older);
  assert.deepEqual(
    merged.map((x) => x.id),
    ["a_3", "a_2", "a_1"]
  );
});

