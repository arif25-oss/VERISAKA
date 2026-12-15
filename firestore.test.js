const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const { test, before, after, beforeEach } = require("node:test");
const fs = require("node:fs");

let testEnv;
const PROJECT_ID = process.env.GCP_PROJECT || "demo-no-project";
const ALICE_UID = "alice_123";
const BOB_UID = "bob_456";
const ADMIN_UID = "admin_789";
const ADMIN_EMAIL = "wmuhammadarif25@gmail.com";

const [emulatorHost, emulatorPortStr] = (
  process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8085"
).split(":");
const emulatorPort = parseInt(emulatorPortStr, 10);

before(async () => {
  const rules = fs.readFileSync("./firestore.rules", "utf8");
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

function sampleOptions() {
  return [
    { key: "YA", label: "Ya", description: "Diterapkan penuh & terdokumentasi", score: 100 },
    { key: "SEBAGIAN", label: "Sebagian", description: "Diterapkan sebagian / belum konsisten", score: 50 },
    { key: "TIDAK", label: "Tidak", description: "Belum diterapkan sama sekali", score: 0 },
  ];
}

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

test("Users collection: self-registration, privilege escalation guard, and PII isolation", async () => {
  const now = new Date(Date.now() - 5000);
  const aliceDb = testEnv
    .authenticatedContext(ALICE_UID, { email: "alice@example.com", email_verified: true })
    .firestore();
  const bobDb = testEnv
    .authenticatedContext(BOB_UID, { email: "bob@example.com", email_verified: true })
    .firestore();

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

  const spoofDb = testEnv
    .authenticatedContext("spoof_1", { email: ADMIN_EMAIL, email_verified: false })
    .firestore();
  await assertFails(
    spoofDb.collection("users").doc("spoof_1").set({
      userId: "spoof_1",
      nama: "Spoof",
      email: ADMIN_EMAIL,
      role: "admin",
      createdAt: now,
      updatedAt: now,
    })
  );

  const adminDb = testEnv
    .authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL, email_verified: true })
    .firestore();
  await assertSucceeds(
    adminDb.collection("users").doc(ADMIN_UID).set({
      userId: ADMIN_UID,
      nama: "Admin Utama",
      email: ADMIN_EMAIL,
      role: "admin",
      createdAt: now,
      updatedAt: now,
    })
  );

  const unverifiedAdminAttemptDb = testEnv
    .authenticatedContext("unverified_admin_uid", { email: "wmuhammadarif25@gmail.com", email_verified: false })
    .firestore();
  await assertFails(
    unverifiedAdminAttemptDb.collection("users").doc("unverified_admin_uid").set({
      userId: "unverified_admin_uid",
      nama: "Unverified Admin",
      email: "wmuhammadarif25@gmail.com",
      role: "admin",
      createdAt: now,
      updatedAt: now,
    })
  );

  const regularUserDb = testEnv
    .authenticatedContext("regular_user_uid", { email: "pengguna@example.com", email_verified: true })
    .firestore();
  await assertFails(
    regularUserDb.collection("users").doc("regular_user_uid").set({
      userId: "regular_user_uid",
      nama: "Pengguna Audit",
      email: "pengguna@example.com",
      role: "admin",
      createdAt: now,
      updatedAt: now,
    })
  );
  await assertSucceeds(
    regularUserDb.collection("users").doc("regular_user_uid").set({
      userId: "regular_user_uid",
      nama: "Pengguna Audit",
      email: "pengguna@example.com",
      role: "pengguna",
      createdAt: now,
      updatedAt: now,
    })
  );

  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).update({
      nama: "Alice Updated",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      role: "admin",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      isVerified: true,
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  await assertFails(bobDb.collection("users").doc(ALICE_UID).get());
  await assertFails(bobDb.collection("users").get());
  await assertSucceeds(adminDb.collection("users").doc(ALICE_UID).get());
  await assertSucceeds(adminDb.collection("users").get());
});

test("Questions collection: signed-in read, admin CRUD with dynamic options (2-5 items) & bounds", async () => {
  const now = new Date(Date.now() - 5000);
  const aliceDb = testEnv
    .authenticatedContext(ALICE_UID, { email: "alice@example.com", email_verified: true })
    .firestore();
  const adminDb = testEnv
    .authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL, email_verified: true })
    .firestore();

  await assertFails(aliceDb.collection("questions").doc("q_01").set(sampleQuestionPayload(now)));
  await assertSucceeds(adminDb.collection("questions").doc("q_01").set(sampleQuestionPayload(now)));

  // Legacy question without options field remains valid
  const legacyPayload = { ...sampleQuestionPayload(now) };
  delete legacyPayload.options;
  await assertSucceeds(adminDb.collection("questions").doc("q_legacy").set(legacyPayload));

  // Admin can update question with 4 custom options (add/edit options)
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

  // Reject options with < 2 items, > 5 items, or invalid score > 100
  await assertFails(
    adminDb.collection("questions").doc("q_bad_1").set({
      ...sampleQuestionPayload(now),
      options: [{ key: "opt_1", label: "Satu saja", description: "", score: 100 }],
    })
  );
  await assertFails(
    adminDb.collection("questions").doc("q_bad_6").set({
      ...sampleQuestionPayload(now),
      options: Array.from({ length: 6 }, (_, i) => ({
        key: `o_${i}`,
        label: `Opsi ${i}`,
        description: "",
        score: 50,
      })),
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

  await assertFails(
    adminDb.collection("questions").doc("q_02").set({
      id: "q_02",
      ...sampleQuestionPayload(now),
    })
  );

  await assertSucceeds(aliceDb.collection("questions").get());
  await assertSucceeds(aliceDb.collection("questions").doc("q_01").get());

  await assertFails(
    aliceDb.collection("questions").doc("q_01").update({
      urutan: 2,
      updatedAt: new Date(Date.now() - 1000),
    })
  );
  await assertFails(aliceDb.collection("questions").doc("q_01").delete());
  await assertSucceeds(adminDb.collection("questions").doc("q_01").delete());
});

test("Assessments collection: owner-scoped create with custom scores (0-100), cross-user denial", async () => {
  const now = new Date(Date.now() - 5000);
  const aliceDb = testEnv
    .authenticatedContext(ALICE_UID, { email: "alice@example.com", email_verified: true })
    .firestore();
  const bobDb = testEnv
    .authenticatedContext(BOB_UID, { email: "bob@example.com", email_verified: true })
    .firestore();
  const adminDb = testEnv
    .authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL, email_verified: true })
    .firestore();

  // Valid custom option answer with score 75
  await assertSucceeds(
    aliceDb.collection("assessments").doc("ass_1").set({
      ...sampleAssessmentPayload(ALICE_UID, now),
      answers: [
        {
          ...sampleAssessmentPayload(ALICE_UID, now).answers[0],
          jawaban: "Cukup Terkendali",
          skor: 75,
        },
      ],
    })
  );

  const full20Answers = Array.from({ length: 20 }, (_, i) => ({
    ...sampleAssessmentPayload(ALICE_UID, now).answers[0],
    questionId: `default_${String(i + 1).padStart(2, "0")}`,
    domainId: Math.floor(i / 4) + 1,
    urutan: i + 1,
  }));
  await assertSucceeds(
    aliceDb.collection("assessments").doc("ass_20").set({
      ...sampleAssessmentPayload(ALICE_UID, now),
      skorTotal: 100,
      answers: full20Answers,
    })
  );

  await assertFails(
    aliceDb.collection("assessments").doc("ass_2").set(sampleAssessmentPayload(BOB_UID, now))
  );

  await assertFails(
    aliceDb.collection("assessments").doc("ass_bad").set({
      ...sampleAssessmentPayload(ALICE_UID, now),
      skorTotal: 150,
    })
  );
  await assertFails(
    aliceDb.collection("assessments").doc("ass_tampered_answer").set({
      ...sampleAssessmentPayload(ALICE_UID, now),
      answers: [
        {
          ...sampleAssessmentPayload(ALICE_UID, now).answers[0],
          skor: 120,
        },
      ],
    })
  );
  await assertFails(
    aliceDb.collection("assessments").doc("ass_empty_label").set({
      ...sampleAssessmentPayload(ALICE_UID, now),
      answers: [
        {
          ...sampleAssessmentPayload(ALICE_UID, now).answers[0],
          jawaban: "",
        },
      ],
    })
  );
  await assertFails(
    aliceDb.collection("assessments").doc("ass_mismatched_level").set({
      ...sampleAssessmentPayload(ALICE_UID, now),
      skorTotal: 25.0,
      tingkat: "Tinggi",
    })
  );
  await assertFails(
    aliceDb.collection("assessments").doc("ass_future").set(
      sampleAssessmentPayload(ALICE_UID, new Date(Date.now() + 60000))
    )
  );

  const validSha256 = "a".repeat(64);
  await assertSucceeds(
    aliceDb.collection("assessments").doc("ass_sealed").set({
      ...sampleAssessmentPayload(ALICE_UID, now),
      integrityHash: validSha256,
    })
  );
  await assertFails(
    aliceDb.collection("assessments").doc("ass_bad_hash").set({
      ...sampleAssessmentPayload(ALICE_UID, now),
      integrityHash: "not-a-valid-sha256",
    })
  );
  await assertFails(
    adminDb.collection("assessments").doc("ass_sealed").update({
      integrityHash: "b".repeat(64),
    })
  );

  await assertSucceeds(
    aliceDb.collection("assessments").where("userId", "==", ALICE_UID).get()
  );
  await assertFails(aliceDb.collection("assessments").get());
  await assertFails(bobDb.collection("assessments").doc("ass_1").get());
  await assertFails(bobDb.collection("assessments").doc("ass_1").delete());
  await assertSucceeds(adminDb.collection("assessments").get());
  await assertSucceeds(adminDb.collection("assessments").doc("ass_1").delete());
});
