/**
 * ============================================================================
 * VERISAKA — Pengujian Otomatis Firestore Security Rules (Emulator Suite)
 * ============================================================================
 * Peran Modul : Memverifikasi kebijakan default-deny, gerbang verifikasi email,
 *               isolasi PII & anti-eskalasi peran, CRUD bank soal 2–5 opsi,
 *               segel wajib SHA-256 V2, imutabilitas audit, serta validasi penuh
 *               skorDomain dan seluruh 20 butir jawaban pada `firestore.rules`.
 */
let rulesTesting;
try {
  rulesTesting = require("@firebase/rules-unit-testing");
} catch {
  console.error(
    "[VERISAKA] Paket '@firebase/rules-unit-testing' belum terpasang di lingkungan lokal.\n" +
      "Jalankan terlebih dahulu: npm install --no-save @firebase/rules-unit-testing\n" +
      "Lalu jalankan ulang dengan Firestore Emulator aktif: FIRESTORE_EMULATOR_HOST=127.0.0.1:8085 npm run test:rules"
  );
  process.exit(1);
}
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = rulesTesting;
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_123";
const BOB_UID = "bob_456";
const ADMIN_UID = "admin_789";
const ADMIN_EMAIL = "admin@example.com";

const [emulatorHost, emulatorPortStr] = (
  process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085"
).split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

before(async () => {
  const rulesPath = path.resolve(__dirname, "..", "firestore.rules");
  const rules = fs.readFileSync(rulesPath, "utf8");
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules,
      host: emulatorHost,
      port: emulatorPort,
    },
  });
});

after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

beforeEach(async () => {
  if (testEnv) {
    await testEnv.clearFirestore();
  }
});

/** Menyediakan dokumen profil admin di Firestore melalui mode bypass aturan (setara konsol Firebase). */
async function seedAdminProfile(now = new Date(Date.now() - 5000)) {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await ctx.firestore().collection("users").doc(ADMIN_UID).set({
      userId: ADMIN_UID,
      nama: "Admin Utama",
      email: ADMIN_EMAIL,
      role: "admin",
      createdAt: now,
      updatedAt: now,
    });
  });
}

/** Membuat contoh 3 opsi jawaban standar untuk pengujian skema `questions`. */
function sampleOptions() {
  return [
    { key: "YA", label: "Ya", description: "Diterapkan penuh & terdokumentasi", score: 100 },
    { key: "SEBAGIAN", label: "Sebagian", description: "Diterapkan sebagian / belum konsisten", score: 50 },
    { key: "TIDAK", label: "Tidak", description: "Belum diterapkan sama sekali", score: 0 },
  ];
}

/** Membuat payload dokumen pertanyaan valid untuk pengujian CRUD koleksi `questions`. */
function sampleQuestionPayload(now = new Date(Date.now() - 2000)) {
  return {
    domainId: 1,
    domainNama: "Kebijakan Keamanan",
    urutan: 1,
    teksPertanyaan: "Apakah organisasi memiliki dokumen kebijakan keamanan informasi formal?",
    rekomendasi: "Susun dan sahkan dokumen kebijakan keamanan informasi sesuai ISO/IEC 27001.",
    options: sampleOptions(),
    createdAt: now,
    updatedAt: now,
  };
}

/** Membuat 20 butir jawaban lengkap lintas 5 pilar untuk menguji validasi `isValidAnswersList`. */
function sampleFull20Answers() {
  const domainNames = [
    "Kebijakan Keamanan",
    "Akses dan Password",
    "Keamanan Data dan Backup",
    "Keamanan Fisik",
    "Penanganan Insiden",
  ];
  return Array.from({ length: 20 }, (_, idx) => {
    const domainIdx = Math.floor(idx / 4);
    return {
      questionId: `default_${String(idx + 1).padStart(2, "0")}`,
      domainId: domainIdx + 1,
      domainNama: domainNames[domainIdx],
      urutan: idx + 1,
      teksPertanyaan: `Pertanyaan standar keamanan informasi nomor ${idx + 1}?`,
      jawaban: "Diterapkan Penuh",
      skor: 100,
      rekomendasi: `Rekomendasi perbaikan untuk butir evaluasi nomor ${idx + 1}.`,
    };
  });
}

/** Membuat payload dokumen penilaian valid lengkap dengan segel SHA-256 V2 dan `sealedAtMillis`. */
function sampleAssessmentPayload(userId, now = new Date(Date.now() - 2000)) {
  return {
    userId,
    userNama: "Alice Auditor",
    skorTotal: 75.0,
    tingkat: "Tinggi",
    skorDomain: {
      "Kebijakan Keamanan": 100.0,
      "Akses dan Password": 50.0,
      "Keamanan Data dan Backup": 100.0,
      "Keamanan Fisik": 75.0,
      "Penanganan Insiden": 50.0,
    },
    answers: [
      {
        questionId: "q_01",
        domainId: 1,
        domainNama: "Kebijakan Keamanan",
        urutan: 1,
        teksPertanyaan: "Apakah organisasi memiliki dokumen kebijakan keamanan informasi formal?",
        jawaban: "Diterapkan Penuh",
        skor: 100,
        rekomendasi: "Susun dan sahkan dokumen kebijakan keamanan informasi.",
      },
    ],
    integrityHash: "a".repeat(64),
    sealedAtMillis: now.getTime(),
    createdAt: now,
  };
}

test("Unauthenticated and unverified users: denied across users, questions, and assessments", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).get());
  await assertFails(unauthDb.collection("questions").get());
  await assertFails(unauthDb.collection("assessments").get());
  await assertFails(
    unauthDb.collection("assessments").doc("a_1").set(sampleAssessmentPayload(ALICE_UID))
  );

  const unverifiedDb = testEnv
    .authenticatedContext("unverified_user", { email: "belum@example.com", email_verified: false })
    .firestore();
  await assertFails(
    unverifiedDb.collection("users").doc("unverified_user").set({
      userId: "unverified_user",
      nama: "Belum Verifikasi",
      email: "belum@example.com",
      role: "pengguna",
      createdAt: new Date(Date.now() - 2000),
      updatedAt: new Date(Date.now() - 2000),
    })
  );
  await assertFails(unverifiedDb.collection("questions").get());
  await assertFails(unverifiedDb.collection("assessments").where("userId", "==", "unverified_user").get());
  await assertFails(
    unverifiedDb.collection("assessments").doc("a_unverified").set(sampleAssessmentPayload("unverified_user"))
  );
});

test("Users collection: self-registration, email token binding, no self-admin bootstrap, and PII isolation", async () => {
  const now = new Date(Date.now() - 5000);
  await seedAdminProfile(now);

  const aliceDb = testEnv
    .authenticatedContext(ALICE_UID, { email: "alice@example.com", email_verified: true })
    .firestore();
  const bobDb = testEnv
    .authenticatedContext(BOB_UID, { email: "bob@example.com", email_verified: true })
    .firestore();
  const adminDb = testEnv
    .authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL, email_verified: true })
    .firestore();

  // Pendaftaran pengguna standar dengan email sesuai token berhasil
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).set({
      userId: ALICE_UID,
      nama: "Alice Auditor",
      email: "alice@example.com",
      role: "pengguna",
      createdAt: now,
      updatedAt: now,
    })
  );

  // Pemalsuan email saat create ditolak
  await assertFails(
    bobDb.collection("users").doc(BOB_UID).set({
      userId: BOB_UID,
      nama: "Bob",
      email: "palsu@example.com",
      role: "pengguna",
      createdAt: now,
      updatedAt: now,
    })
  );

  // Eskalasi peran saat create selalu ditolak (tanpa pengecualian email hardcoded)
  await assertFails(
    bobDb.collection("users").doc(BOB_UID).set({
      userId: BOB_UID,
      nama: "Bob",
      email: "bob@example.com",
      role: "admin",
      createdAt: now,
      updatedAt: now,
    })
  );

  // Pengguna hanya bisa memperbarui nama dengan email tetap atau cocok token
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).update({
      nama: "Alice Updated",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Pengguna tidak dapat memalsukan email profil ke email orang lain
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      email: "admin@example.com",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Eskalasi peran saat update ditolak
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      role: "admin",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Isolasi PII: Bob tidak dapat membaca profil Alice atau daftar users
  await assertFails(bobDb.collection("users").doc(ALICE_UID).get());
  await assertFails(bobDb.collection("users").get());
  await assertSucceeds(adminDb.collection("users").doc(ALICE_UID).get());
  await assertSucceeds(adminDb.collection("users").get());
});

test("Questions collection: signed-in read, admin CRUD with dynamic options (2-5 items) & bounds", async () => {
  const now = new Date(Date.now() - 5000);
  await seedAdminProfile(now);

  const aliceDb = testEnv
    .authenticatedContext(ALICE_UID, { email: "alice@example.com", email_verified: true })
    .firestore();
  const adminDb = testEnv
    .authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL, email_verified: true })
    .firestore();

  await assertFails(aliceDb.collection("questions").doc("q_01").set(sampleQuestionPayload(now)));
  await assertSucceeds(adminDb.collection("questions").doc("q_01").set(sampleQuestionPayload(now)));

  const legacyPayload = { ...sampleQuestionPayload(now) };
  delete legacyPayload.options;
  await assertSucceeds(adminDb.collection("questions").doc("q_legacy").set(legacyPayload));

  await assertSucceeds(
    adminDb.collection("questions").doc("q_01").update({
      teksPertanyaan: "Apakah organisasi memiliki kebijakan keamanan informasi yang ditinjau berkala?",
      options: [
        { key: "opt_1", label: "Sangat Baik", description: "Audit tahunan aktif", score: 100 },
        { key: "opt_2", label: "Cukup", description: "Berjalan sebagian", score: 75 },
        { key: "opt_3", label: "Kurang", description: "Belum terstruktur", score: 25 },
        { key: "opt_4", label: "Tidak Ada", description: "Belum diterapkan", score: 0 },
      ],
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  await assertFails(
    adminDb.collection("questions").doc("q_bad_1").set({
      ...sampleQuestionPayload(now),
      options: [{ key: "opt_1", label: "Satu saja", description: "", score: 100 }],
    })
  );
  await assertFails(
    adminDb.collection("questions").doc("q_bad_score").set({
      ...sampleQuestionPayload(now),
      options: [
        { key: "o_1", label: "Over", description: "", score: 150 },
        { key: "o_2", label: "Zero", description: "", score: 0 },
      ],
    })
  );

  await assertSucceeds(aliceDb.collection("questions").get());
  await assertFails(aliceDb.collection("questions").doc("q_01").delete());
  await assertSucceeds(adminDb.collection("questions").doc("q_01").delete());
});

test("Assessments collection: mandatory V2 SHA-256 seal + sealedAtMillis, immutable updates, owner-scoped read", async () => {
  const now = new Date(Date.now() - 5000);
  await seedAdminProfile(now);

  const aliceDb = testEnv
    .authenticatedContext(ALICE_UID, { email: "alice@example.com", email_verified: true })
    .firestore();
  const bobDb = testEnv
    .authenticatedContext(BOB_UID, { email: "bob@example.com", email_verified: true })
    .firestore();
  const adminDb = testEnv
    .authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL, email_verified: true })
    .firestore();

  // Dokumen valid lengkap dengan integrityHash & sealedAtMillis diterima
  await assertSucceeds(
    aliceDb.collection("assessments").doc("ass_1").set(sampleAssessmentPayload(ALICE_UID, now))
  );

  // Tanpa integrityHash ditolak
  const noHash = { ...sampleAssessmentPayload(ALICE_UID, now) };
  delete noHash.integrityHash;
  await assertFails(aliceDb.collection("assessments").doc("ass_no_hash").set(noHash));

  // Tanpa sealedAtMillis ditolak
  const noSealedAt = { ...sampleAssessmentPayload(ALICE_UID, now) };
  delete noSealedAt.sealedAtMillis;
  await assertFails(aliceDb.collection("assessments").doc("ass_no_time").set(noSealedAt));

  // sealedAtMillis jauh di masa depan (> 10 menit) ditolak
  await assertFails(
    aliceDb.collection("assessments").doc("ass_future_seal").set({
      ...sampleAssessmentPayload(ALICE_UID, now),
      sealedAtMillis: Date.now() + 900_000,
    })
  );

  // sealedAtMillis mundur terlalu jauh (> 24 jam / anti-backdate) ditolak
  await assertFails(
    aliceDb.collection("assessments").doc("ass_backdated_seal").set({
      ...sampleAssessmentPayload(ALICE_UID, now),
      sealedAtMillis: Date.now() - 90_000_000,
    })
  );

  // Format hash tidak valid ditolak
  await assertFails(
    aliceDb.collection("assessments").doc("ass_bad_hash").set({
      ...sampleAssessmentPayload(ALICE_UID, now),
      integrityHash: "not-a-valid-sha256",
    })
  );

  // Update penilaian selalu ditolak (immutable audit trail, termasuk oleh admin)
  await assertFails(
    adminDb.collection("assessments").doc("ass_1").update({
      skorTotal: 50,
      tingkat: "Sedang",
    })
  );
  await assertFails(
    aliceDb.collection("assessments").doc("ass_1").update({
      userNama: "Diubah",
    })
  );

  // Isolasi kepemilikan & hapus oleh Admin
  await assertSucceeds(
    aliceDb.collection("assessments").where("userId", "==", ALICE_UID).get()
  );
  await assertFails(aliceDb.collection("assessments").get());
  await assertFails(bobDb.collection("assessments").doc("ass_1").get());
  await assertFails(bobDb.collection("assessments").doc("ass_1").delete());
  await assertSucceeds(adminDb.collection("assessments").get());
  await assertSucceeds(adminDb.collection("assessments").doc("ass_1").delete());
});

test("Assessments collection: strict validation on every domain score and all 20 standard answer items", async () => {
  const now = new Date(Date.now() - 5000);
  const aliceDb = testEnv
    .authenticatedContext(ALICE_UID, { email: "alice@example.com", email_verified: true })
    .firestore();

  // Penilaian 20 soal standar penuh dengan seluruh 5 pilar valid harus diterima
  const valid20 = {
    ...sampleAssessmentPayload(ALICE_UID, now),
    skorTotal: 100.0,
    answers: sampleFull20Answers(),
  };
  await assertSucceeds(aliceDb.collection("assessments").doc("ass_full_20").set(valid20));

  // Pilar ke-5 (non-indeks-0) melebihi batas 100 harus ditolak
  await assertFails(
    aliceDb.collection("assessments").doc("ass_bad_pillar_range").set({
      ...valid20,
      skorDomain: {
        ...valid20.skorDomain,
        "Penanganan Insiden": 150,
      },
    })
  );

  // Pilar ke-4 bertipe string (bukan angka) harus ditolak
  await assertFails(
    aliceDb.collection("assessments").doc("ass_bad_pillar_type").set({
      ...valid20,
      skorDomain: {
        ...valid20.skorDomain,
        "Keamanan Fisik": "seratus",
      },
    })
  );

  // Butir jawaban tengah (indeks 7 / soal ke-8) berskor di luar rentang 0..100 harus ditolak
  const badMiddleScoreAnswers = sampleFull20Answers();
  badMiddleScoreAnswers[7] = { ...badMiddleScoreAnswers[7], skor: 150 };
  await assertFails(
    aliceDb.collection("assessments").doc("ass_bad_mid_score").set({
      ...valid20,
      answers: badMiddleScoreAnswers,
    })
  );

  // Butir jawaban tengah (indeks 12 / soal ke-13) memiliki field tambahan tak resmi harus ditolak
  const badMiddleKeyAnswers = sampleFull20Answers();
  badMiddleKeyAnswers[12] = { ...badMiddleKeyAnswers[12], forged: true };
  await assertFails(
    aliceDb.collection("assessments").doc("ass_bad_mid_key").set({
      ...valid20,
      answers: badMiddleKeyAnswers,
    })
  );

  // Penilaian 25 soal kustom (indeks 20..24) yang sah harus diterima penuh
  const valid25Answers = [
    ...sampleFull20Answers(),
    ...Array.from({ length: 5 }, (_, extraIdx) => ({
      questionId: `custom_${21 + extraIdx}`,
      domainId: (extraIdx % 5) + 1,
      domainNama: "Kebijakan Keamanan",
      urutan: 21 + extraIdx,
      teksPertanyaan: `Pertanyaan tambahan kustom nomor ${21 + extraIdx}?`,
      jawaban: "Diterapkan Penuh",
      skor: 100,
      rekomendasi: `Rekomendasi kustom untuk butir ${21 + extraIdx}.`,
    })),
  ];
  await assertSucceeds(
    aliceDb.collection("assessments").doc("ass_full_25").set({
      ...valid20,
      answers: valid25Answers,
    })
  );

  // Butir jawaban tambahan di indeks 22 (> 20) dengan skor palsu 150 harus ditolak (tutup lubang indeks 20..49)
  const badIndex22Answers = valid25Answers.map((item, idx) =>
    idx === 22 ? { ...item, skor: 150 } : item
  );
  await assertFails(
    aliceDb.collection("assessments").doc("ass_bad_idx22_score").set({
      ...valid20,
      answers: badIndex22Answers,
    })
  );
});
