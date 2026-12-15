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

function sampleQuestionPayload(now = new Date(Date.now() - 2000)) {
  return {
    domainId: 1,
    domainNama: "Kebijakan Keamanan",
    urutan: 1,
    teksPertanyaan: "Apakah organisasi memiliki dokumen kebijakan keamanan informasi formal?",
    rekomendasi: "Susun dan sahkan dokumen kebijakan keamanan informasi sesuai ISO/IEC 27001.",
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
        jawaban: "YA",
        skor: 100,
        rekomendasi: "Susun dan sahkan dokumen kebijakan keamanan informasi.",
      },
    ],
    createdAt: now,
  };
}

test("Unauthenticated user: denied across users, questions, and assessments", async () => {
  const unauthDb = testEnv.unauthenticatedContext().firestore();
  await assertFails(unauthDb.collection("users").doc(ALICE_UID).get());
  await assertFails(unauthDb.collection("questions").get());
  await assertFails(unauthDb.collection("assessments").get());
  await assertFails(
    unauthDb.collection("assessments").doc("a_1").set(sampleAssessmentPayload(ALICE_UID))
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

  // Valid self-create as 'pengguna'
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

  // Reject self-assigning 'admin' role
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

  // Reject spoofed admin email without email_verified == true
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

  // Bootstrapped admin with verified email succeeds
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

  // Akun demo UAS admin@audit.uas otomatis diizinkan membuat profil dengan role 'admin'
  const demoAdminDb = testEnv
    .authenticatedContext("demo_admin_uid", { email: "admin@audit.uas", email_verified: false })
    .firestore();
  await assertSucceeds(
    demoAdminDb.collection("users").doc("demo_admin_uid").set({
      userId: "demo_admin_uid",
      nama: "Admin Audit",
      email: "admin@audit.uas",
      role: "admin",
      createdAt: now,
      updatedAt: now,
    })
  );

  // Akun demo user@audit.uas ditolak jika mencoba role 'admin', tetapi sukses dengan 'pengguna'
  const demoUserDb = testEnv
    .authenticatedContext("demo_user_uid", { email: "user@audit.uas", email_verified: false })
    .firestore();
  await assertFails(
    demoUserDb.collection("users").doc("demo_user_uid").set({
      userId: "demo_user_uid",
      nama: "Pengguna Audit",
      email: "user@audit.uas",
      role: "admin",
      createdAt: now,
      updatedAt: now,
    })
  );
  await assertSucceeds(
    demoUserDb.collection("users").doc("demo_user_uid").set({
      userId: "demo_user_uid",
      nama: "Pengguna Audit",
      email: "user@audit.uas",
      role: "pengguna",
      createdAt: now,
      updatedAt: now,
    })
  );

  // Owner can update nama without modifying role/createdAt
  await assertSucceeds(
    aliceDb.collection("users").doc(ALICE_UID).update({
      nama: "Alice Updated",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Owner cannot escalate role on update
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      role: "admin",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Owner cannot inject ghost field
  await assertFails(
    aliceDb.collection("users").doc(ALICE_UID).update({
      isVerified: true,
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // PII isolation: Bob cannot read Alice's profile or list users; Admin can
  await assertFails(bobDb.collection("users").doc(ALICE_UID).get());
  await assertFails(bobDb.collection("users").get());
  await assertSucceeds(adminDb.collection("users").doc(ALICE_UID).get());
  await assertSucceeds(adminDb.collection("users").get());
});

test("Questions collection: signed-in users can read; only admin can create/update/delete", async () => {
  const now = new Date(Date.now() - 5000);
  const aliceDb = testEnv
    .authenticatedContext(ALICE_UID, { email: "alice@example.com", email_verified: true })
    .firestore();
  const adminDb = testEnv
    .authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL, email_verified: true })
    .firestore();

  // Regular user cannot create question
  await assertFails(aliceDb.collection("questions").doc("q_01").set(sampleQuestionPayload(now)));

  // Admin can create question
  await assertSucceeds(adminDb.collection("questions").doc("q_01").set(sampleQuestionPayload(now)));

  // Reject extra @DocumentId 'id' field
  await assertFails(
    adminDb.collection("questions").doc("q_02").set({
      id: "q_02",
      ...sampleQuestionPayload(now),
    })
  );

  // Regular user can list and get questions
  await assertSucceeds(aliceDb.collection("questions").get());
  await assertSucceeds(aliceDb.collection("questions").doc("q_01").get());

  // Admin can partial-update question preserving createdAt
  await assertSucceeds(
    adminDb.collection("questions").doc("q_01").update({
      teksPertanyaan: "Apakah organisasi memiliki kebijakan keamanan informasi yang ditinjau berkala?",
      updatedAt: new Date(Date.now() - 1000),
    })
  );

  // Regular user cannot update or delete
  await assertFails(
    aliceDb.collection("questions").doc("q_01").update({
      urutan: 2,
      updatedAt: new Date(Date.now() - 1000),
    })
  );
  await assertFails(aliceDb.collection("questions").doc("q_01").delete());

  // Admin can delete
  await assertSucceeds(adminDb.collection("questions").doc("q_01").delete());
});

test("Assessments collection: owner-scoped create & query alignment, cross-user denial, admin overview", async () => {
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

  // Alice creates her own assessment
  await assertSucceeds(
    aliceDb.collection("assessments").doc("ass_1").set(sampleAssessmentPayload(ALICE_UID, now))
  );

  // Reject creating assessment for another user
  await assertFails(
    aliceDb.collection("assessments").doc("ass_2").set(sampleAssessmentPayload(BOB_UID, now))
  );

  // Reject invalid score (>100), tampered answer score (not in 0/50/100), mismatched maturity, or future timestamp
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
          skor: 80,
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

  // Filtered query by owner succeeds; unfiltered query by regular user fails
  await assertSucceeds(
    aliceDb.collection("assessments").where("userId", "==", ALICE_UID).get()
  );
  await assertFails(aliceDb.collection("assessments").get());

  // Bob cannot read or delete Alice's assessment
  await assertFails(bobDb.collection("assessments").doc("ass_1").get());
  await assertFails(bobDb.collection("assessments").doc("ass_1").delete());

  // Admin can list all assessments and delete
  await assertSucceeds(adminDb.collection("assessments").get());
  await assertSucceeds(adminDb.collection("assessments").doc("ass_1").delete());
});
