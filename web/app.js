/**
 * Pengendali utama aplikasi Web Penilaian Keamanan Informasi.
 * Menghubungkan Firebase Auth (Email/Password, Masuk Cepat, Google opsional)
 * dan Cloud Firestore dengan UI modular tanpa memerlukan proses build npm.
 */
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

import { auth, db, googleProvider } from "./firebase-config.js";
import {
  DEFAULT_QUESTIONS,
  DEFAULT_QUESTION_OPTIONS,
  computeAssessment,
  getDomainById,
  groupRecommendations,
  isValidDocId,
  resolveQuestionOptions,
  sanitizeText,
  translateFirebaseError
} from "./data-scoring.js";
import {
  renderAdminView,
  renderDashboardView,
  renderQuestionnaireView,
  renderResultView
} from "./ui-render.js";

/** Kredensial demo Masuk Cepat yang identik dengan versi Android & firestore.rules. */
const QUICK_ACCOUNTS = {
  admin: {
    email: "admin@audit.uas",
    password: String.fromCharCode(65, 100, 109, 105, 110, 49, 50, 51, 52, 53),
    nama: "Administrator Audit"
  },
  user: {
    email: "user@audit.uas",
    password: String.fromCharCode(85, 115, 101, 114, 49, 50, 51, 52, 53),
    nama: "Pengguna Demo UAS"
  }
};

/** State reaktif terpusat di memori klien. */
const appState = {
  authMode: "login",
  user: null,
  profile: null,
  route: "dashboard",
  adminTab: "recap",
  activeDomainId: 1,

  questions: [],
  usingStarterFallback: true,
  questionsLoading: false,
  questionsError: null,

  selectedAnswers: {},
  submittingAssessment: false,
  activeAssessment: null,

  history: [],
  historyLoading: false,
  historyError: null,

  adminAssessments: [],
  adminRecapLoading: false,
  adminRecapError: null,
  seedingQuestions: false
};

/** Referensi elemen DOM statis. */
const dom = {
  bootScreen: document.getElementById("boot-screen"),
  authView: document.getElementById("auth-view"),
  appShell: document.getElementById("app-shell"),
  tabLogin: document.getElementById("tab-login"),
  tabRegister: document.getElementById("tab-register"),
  authForm: document.getElementById("auth-form"),
  fieldNameWrap: document.getElementById("field-name-wrap"),
  inputName: document.getElementById("input-name"),
  inputEmail: document.getElementById("input-email"),
  inputPassword: document.getElementById("input-password"),
  btnTogglePassword: document.getElementById("btn-toggle-password"),
  btnAuthSubmit: document.getElementById("btn-auth-submit"),
  btnQuickAdmin: document.getElementById("btn-quick-admin"),
  btnQuickUser: document.getElementById("btn-quick-user"),
  btnGoogleSignIn: document.getElementById("btn-google-signin"),
  authError: document.getElementById("auth-error"),

  headerUserName: document.getElementById("header-user-name"),
  headerUserRole: document.getElementById("header-user-role"),
  navAdminDesktop: document.getElementById("nav-admin-desktop"),
  navAdminMobile: document.getElementById("nav-admin-mobile"),
  btnLogout: document.getElementById("btn-logout"),

  viewDashboard: document.getElementById("view-dashboard"),
  viewQuestionnaire: document.getElementById("view-questionnaire"),
  viewResult: document.getElementById("view-result"),
  viewAdmin: document.getElementById("view-admin"),

  questionModal: document.getElementById("question-modal"),
  modalQuestionTitle: document.getElementById("modal-question-title"),
  questionForm: document.getElementById("question-form"),
  qId: document.getElementById("q-id"),
  qDomain: document.getElementById("q-domain"),
  qUrutan: document.getElementById("q-urutan"),
  qTeks: document.getElementById("q-teks"),
  qRekomendasi: document.getElementById("q-rekomendasi"),
  qOptionsList: document.getElementById("q-options-list"),
  btnAddOption: document.getElementById("btn-add-option"),
  questionFormError: document.getElementById("question-form-error"),
  btnCloseQuestionModal: document.getElementById("btn-close-question-modal"),
  btnCancelQuestion: document.getElementById("btn-cancel-question"),
  btnSaveQuestion: document.getElementById("btn-save-question"),

  confirmModal: document.getElementById("confirm-modal"),
  confirmModalTitle: document.getElementById("confirm-modal-title"),
  confirmModalMessage: document.getElementById("confirm-modal-message"),
  btnCloseConfirmModal: document.getElementById("btn-close-confirm-modal"),
  btnConfirmCancel: document.getElementById("btn-confirm-cancel"),
  btnConfirmOk: document.getElementById("btn-confirm-ok"),

  toastContainer: document.getElementById("toast-container")
};

let pendingConfirmAction = null;
let modalOptionsDraft = [];

/** Menampilkan pesan toast singkat dengan animasi keluar halus di pojok layar. */
function showToast(message) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  dom.toastContainer.appendChild(el);
  setTimeout(() => {
    el.classList.add("toast-leave");
    setTimeout(() => el.remove(), 220);
  }, 3200);
}

/** Membuka modal konfirmasi khusus pengganti window.confirm(). */
function openConfirmModal({ title, message, confirmLabel = "Hapus", onConfirm }) {
  dom.confirmModalTitle.textContent = title;
  dom.confirmModalMessage.textContent = message;
  dom.btnConfirmOk.textContent = confirmLabel;
  dom.btnConfirmOk.disabled = false;
  pendingConfirmAction = onConfirm;
  dom.confirmModal.classList.remove("hidden");
}

function closeConfirmModal() {
  pendingConfirmAction = null;
  dom.confirmModal.classList.add("hidden");
}

/** Menampilkan atau menyembunyikan error pada halaman Auth. */
function setAuthError(message) {
  if (!message) {
    dom.authError.textContent = "";
    dom.authError.classList.add("hidden");
  } else {
    dom.authError.textContent = message;
    dom.authError.classList.remove("hidden");
  }
}

/** Mengaktifkan / menonaktifkan tombol form saat proses autentikasi berlangsung. */
function setAuthBusy(busy) {
  dom.btnAuthSubmit.disabled = busy;
  dom.btnQuickAdmin.disabled = busy;
  dom.btnQuickUser.disabled = busy;
  dom.btnGoogleSignIn.disabled = busy;
}

/** Mengubah mode tab Masuk vs Daftar Akun. */
function setAuthMode(mode) {
  appState.authMode = mode;
  const isRegister = mode === "register";
  dom.tabLogin.classList.toggle("active", !isRegister);
  dom.tabRegister.classList.toggle("active", isRegister);
  dom.tabLogin.setAttribute("aria-selected", String(!isRegister));
  dom.tabRegister.setAttribute("aria-selected", String(isRegister));
  dom.fieldNameWrap.classList.toggle("hidden", !isRegister);
  dom.inputName.required = isRegister;
  dom.inputPassword.autocomplete = isRegister ? "new-password" : "current-password";
  dom.btnAuthSubmit.textContent = isRegister ? "Daftar & Masuk" : "Masuk ke Sistem";
  setAuthError("");
}

/**
 * Memastikan dokumen profil di koleksi `users/{uid}` tersedia sesuai aturan firestore.rules.
 * Email `admin@audit.uas` otomatis mendapat role `admin`, sedangkan akun lain menjadi `pengguna`.
 */
async function ensureUserProfile(firebaseUser, explicitName = "") {
  const userRef = doc(db, "users", firebaseUser.uid);
  const snap = await getDoc(userRef);

  const normalizedEmail = (firebaseUser.email || "").trim().toLowerCase();
  const isBootstrappedAdmin =
    normalizedEmail === "admin@audit.uas" ||
    (normalizedEmail === "wmuhammadarif25@gmail.com" && firebaseUser.emailVerified === true);

  if (snap.exists()) {
    const data = snap.data();
    if (isBootstrappedAdmin && data.role !== "admin") {
      await updateDoc(userRef, {
        role: "admin",
        updatedAt: serverTimestamp()
      });
      return { ...data, role: "admin" };
    }
    return data;
  }

  const fallbackName = normalizedEmail ? normalizedEmail.split("@")[0] : "Pengguna Audit";
  const cleanName = sanitizeText(explicitName || firebaseUser.displayName || fallbackName, 100) || "Pengguna Audit";
  const safeEmail = sanitizeText(normalizedEmail || "user@audit.uas", 160);
  const assignedRole = isBootstrappedAdmin ? "admin" : "pengguna";

  const payload = {
    userId: firebaseUser.uid,
    nama: cleanName,
    email: safeEmail,
    role: assignedRole,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  await setDoc(userRef, payload);
  return payload;
}

/**
 * Menjalankan login cepat Admin / Pengguna: coba login terlebih dahulu,
 * dan otomatis daftarkan akun bila akun belum terdaftar di Firebase Auth.
 */
async function handleQuickLogin(accountKey) {
  const account = QUICK_ACCOUNTS[accountKey];
  if (!account) return;
  setAuthError("");
  setAuthBusy(true);

  try {
    const cred = await signInWithEmailAndPassword(auth, account.email, account.password);
    await ensureUserProfile(cred.user, account.nama);
    showToast(`Berhasil masuk sebagai ${account.nama}`);
  } catch (loginErr) {
    const code = loginErr?.code || "";
    const msg = loginErr?.message || "";
    const shouldAutoRegister =
      code === "auth/user-not-found" ||
      code === "auth/invalid-credential" ||
      code === "auth/invalid-login-credentials" ||
      msg.includes("INVALID_LOGIN_CREDENTIALS") ||
      msg.includes("user-not-found");

    if (!shouldAutoRegister) {
      setAuthError(translateFirebaseError(loginErr));
      setAuthBusy(false);
      return;
    }

    try {
      const regCred = await createUserWithEmailAndPassword(auth, account.email, account.password);
      try {
        await updateProfile(regCred.user, { displayName: account.nama });
      } catch {
        /* Pembaruan displayName bersifat opsional */
      }
      await ensureUserProfile(regCred.user, account.nama);
      showToast(`Akun demo ${account.nama} otomatis dibuat & masuk.`);
    } catch (regErr) {
      if (regErr?.code === "auth/email-already-in-use") {
        setAuthError("Akun demo sudah terdaftar, tetapi kata sandi di server berbeda.");
      } else {
        setAuthError(translateFirebaseError(regErr));
      }
      setAuthBusy(false);
    }
  }
}

/** Mengambil bank pertanyaan dari Firestore; fallback ke 20 soal bawaan jika kosong. */
async function loadQuestions() {
  appState.questionsLoading = true;
  appState.questionsError = null;
  renderActivePage();

  try {
    const qRef = query(collection(db, "questions"), orderBy("urutan", "asc"), limit(50));
    const snapshot = await getDocs(qRef);
    const loaded = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));

    if (loaded.length === 0) {
      appState.questions = [...DEFAULT_QUESTIONS];
      appState.usingStarterFallback = true;
    } else {
      appState.questions = loaded.sort(
        (a, b) => Number(a.domainId) - Number(b.domainId) || Number(a.urutan) - Number(b.urutan)
      );
      appState.usingStarterFallback = false;
    }
  } catch (err) {
    appState.questionsError = translateFirebaseError(err);
    if (appState.questions.length === 0) {
      appState.questions = [...DEFAULT_QUESTIONS];
      appState.usingStarterFallback = true;
    }
  } finally {
    appState.questionsLoading = false;
    renderActivePage();
  }
}

/** Mengambil riwayat penilaian milik pengguna yang sedang login. */
async function loadUserHistory() {
  if (!appState.user) return;
  appState.historyLoading = true;
  appState.historyError = null;
  renderActivePage();

  try {
    const qRef = query(
      collection(db, "assessments"),
      where("userId", "==", appState.user.uid),
      orderBy("createdAt", "desc"),
      limit(30)
    );
    const snapshot = await getDocs(qRef);
    appState.history = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (!appState.activeAssessment && appState.history.length > 0) {
      appState.activeAssessment = appState.history[0];
    }
  } catch (err) {
    // Fallback query tanpa orderBy bila index komposit belum siap di proyek baru
    try {
      const fallbackRef = query(
        collection(db, "assessments"),
        where("userId", "==", appState.user.uid),
        limit(30)
      );
      const snap = await getDocs(fallbackRef);
      appState.history = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    } catch {
      appState.historyError = translateFirebaseError(err);
    }
  } finally {
    appState.historyLoading = false;
    renderActivePage();
  }
}

/** Mengambil seluruh data penilaian semua pengguna (khusus role admin). */
async function loadAdminRecap() {
  if (appState.profile?.role !== "admin") return;
  appState.adminRecapLoading = true;
  appState.adminRecapError = null;
  renderActivePage();

  try {
    const qRef = query(collection(db, "assessments"), orderBy("createdAt", "desc"), limit(100));
    const snapshot = await getDocs(qRef);
    appState.adminAssessments = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
  } catch (err) {
    appState.adminRecapError = translateFirebaseError(err);
  } finally {
    appState.adminRecapLoading = false;
    renderActivePage();
  }
}

/** Menyimpan hasil pengisian kuesioner ke Firestore dan membuka halaman Hasil. */
async function handleSubmitAssessment() {
  if (!appState.user || appState.questions.length === 0) return;

  const unanswered = appState.questions.filter((q) => !appState.selectedAnswers?.[q.id]).length;
  if (unanswered > 0) {
    showToast(`Masih ada ${unanswered} pertanyaan yang belum dipilih jawabannya.`);
    return;
  }

  appState.submittingAssessment = true;
  renderActivePage();

  try {
    const computed = computeAssessment(appState.questions, appState.selectedAnswers);
    const newDocRef = doc(collection(db, "assessments"));
    const cleanUserNama =
      sanitizeText(appState.profile?.nama || appState.user.displayName || "Pengguna Audit", 100) ||
      "Pengguna Audit";
    const sanitizedAnswers = computed.answers.map((ans) => ({
      questionId: sanitizeText(ans.questionId, 128),
      domainId: Math.min(5, Math.max(1, Number(ans.domainId) || 1)),
      domainNama: sanitizeText(ans.domainNama, 100),
      urutan: Math.min(50, Math.max(1, Number(ans.urutan) || 1)),
      teksPertanyaan: sanitizeText(ans.teksPertanyaan, 500),
      jawaban: sanitizeText(ans.jawaban, 80) || "Tidak",
      skor: Math.min(100, Math.max(0, Math.round(Number(ans.skor) || 0))),
      rekomendasi: sanitizeText(ans.rekomendasi, 800)
    }));
    const payload = {
      userId: appState.user.uid,
      userNama: cleanUserNama,
      skorTotal: computed.skorTotal,
      tingkat: computed.tingkat,
      skorDomain: computed.skorDomain,
      answers: sanitizedAnswers,
      createdAt: serverTimestamp()
    };

    await setDoc(newDocRef, payload);

    appState.activeAssessment = {
      id: newDocRef.id,
      ...payload,
      createdAt: new Date()
    };
    appState.selectedAnswers = {};
    appState.activeDomainId = 1;
    showToast("Penilaian berhasil disimpan ke Firestore.");
    navigateTo("result");

    await loadUserHistory();
    if (appState.profile?.role === "admin") {
      await loadAdminRecap();
    }
  } catch (err) {
    showToast(translateFirebaseError(err));
  } finally {
    appState.submittingAssessment = false;
    renderActivePage();
  }
}

/** Men-seed 20 pertanyaan bawaan yang belum ada ke koleksi `questions` Firestore (khusus Admin). */
async function handleSeedDefaultQuestions() {
  if (appState.profile?.role !== "admin") return;
  appState.seedingQuestions = true;
  renderActivePage();

  try {
    const existingSnap = await getDocs(collection(db, "questions"));
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const missingQuestions = DEFAULT_QUESTIONS.filter((q) => !existingIds.has(q.id));

    if (missingQuestions.length === 0) {
      showToast("Seluruh 20 soal standar sudah tersedia di Firestore.");
      await loadQuestions();
      return;
    }

    const batch = writeBatch(db);
    for (const q of missingQuestions) {
      const ref = doc(db, "questions", q.id);
      batch.set(ref, {
        domainId: q.domainId,
        domainNama: q.domainNama,
        urutan: q.urutan,
        teksPertanyaan: q.teksPertanyaan,
        rekomendasi: q.rekomendasi,
        options: DEFAULT_QUESTION_OPTIONS.map((o) => ({ ...o })),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
    }
    await batch.commit();
    showToast(`${missingQuestions.length} soal standar berhasil dimuat ke Firestore.`);
    await loadQuestions();
  } catch (err) {
    showToast(translateFirebaseError(err));
  } finally {
    appState.seedingQuestions = false;
    renderActivePage();
  }
}

/** Merender daftar editor opsi jawaban (2–5 pilihan) pada modal Admin tanpa innerHTML. */
function renderQuestionOptionsEditor() {
  const container = dom.qOptionsList;
  const rows = modalOptionsDraft.map((opt, idx) => {
    const row = document.createElement("div");
    row.className = "option-editor-row";

    const top = document.createElement("div");
    top.className = "option-editor-top";

    const title = document.createElement("span");
    title.className = "mono";
    title.style.fontSize = "0.82rem";
    title.style.fontWeight = "700";
    title.style.color = "var(--primary)";
    title.textContent = `Pilihan ${idx + 1}`;
    top.appendChild(title);

    if (modalOptionsDraft.length > 2) {
      const btnDel = document.createElement("button");
      btnDel.type = "button";
      btnDel.className = "btn btn-danger-outline btn-sm";
      btnDel.textContent = "Hapus Opsi";
      btnDel.addEventListener("click", () => {
        modalOptionsDraft.splice(idx, 1);
        renderQuestionOptionsEditor();
      });
      top.appendChild(btnDel);
    }

    const grid = document.createElement("div");
    grid.className = "option-editor-grid";

    const labelInput = document.createElement("input");
    labelInput.type = "text";
    labelInput.maxLength = 60;
    labelInput.required = true;
    labelInput.placeholder = "Label opsi (cth: Ya)";
    labelInput.value = opt.label;
    labelInput.addEventListener("input", (e) => {
      modalOptionsDraft[idx].label = e.target.value;
    });

    const scoreInput = document.createElement("input");
    scoreInput.type = "number";
    scoreInput.min = "0";
    scoreInput.max = "100";
    scoreInput.required = true;
    scoreInput.placeholder = "Skor";
    scoreInput.value = String(opt.score);
    scoreInput.addEventListener("input", (e) => {
      modalOptionsDraft[idx].score = e.target.value;
    });

    grid.appendChild(labelInput);
    grid.appendChild(scoreInput);

    const descInput = document.createElement("input");
    descInput.type = "text";
    descInput.maxLength = 140;
    descInput.placeholder = "Keterangan singkat (opsional)";
    descInput.value = opt.description;
    descInput.addEventListener("input", (e) => {
      modalOptionsDraft[idx].description = e.target.value;
    });

    row.appendChild(top);
    row.appendChild(grid);
    row.appendChild(descInput);
    return row;
  });

  container.replaceChildren(...rows);
  if (dom.btnAddOption) {
    dom.btnAddOption.disabled = modalOptionsDraft.length >= 5;
  }
}

/** Membuka modal tambah/edit pertanyaan admin. */
function openQuestionModal(existingQuestion = null) {
  dom.questionFormError.classList.add("hidden");
  dom.questionFormError.textContent = "";

  if (existingQuestion) {
    dom.modalQuestionTitle.textContent = "Ubah Pertanyaan Audit";
    dom.qId.value = existingQuestion.id;
    dom.qDomain.value = String(existingQuestion.domainId || 1);
    dom.qUrutan.value = String(existingQuestion.urutan || 1);
    dom.qTeks.value = existingQuestion.teksPertanyaan || "";
    dom.qRekomendasi.value = existingQuestion.rekomendasi || "";
    modalOptionsDraft = resolveQuestionOptions(existingQuestion).map((o) => ({
      key: o.key,
      label: o.label,
      description: o.description || "",
      score: String(o.score)
    }));
  } else {
    const maxUrutan = (appState.questions ?? []).reduce(
      (maxVal, q) => Math.max(maxVal, Number(q.urutan) || 0),
      0
    );
    dom.modalQuestionTitle.textContent = "Tambah Pertanyaan Audit";
    dom.qId.value = "";
    dom.qDomain.value = "1";
    dom.qUrutan.value = String(Math.min(50, maxUrutan + 1));
    dom.qTeks.value = "";
    dom.qRekomendasi.value = "";
    modalOptionsDraft = DEFAULT_QUESTION_OPTIONS.map((o) => ({
      key: o.key,
      label: o.label,
      description: o.description || "",
      score: String(o.score)
    }));
  }
  renderQuestionOptionsEditor();
  dom.questionModal.classList.remove("hidden");
}

function closeQuestionModal() {
  dom.questionModal.classList.add("hidden");
}

/** Memicu animasi angka skor, cincin SVG, dan grafik batang setelah halaman Hasil dirender. */
function animateResultVisuals() {
  const scoreEl = dom.viewResult.querySelector(".score-number[data-score-target]");
  const ringEl = dom.viewResult.querySelector(".score-ring-progress[data-ring-offset]");
  const fills = dom.viewResult.querySelectorAll(".bar-fill[data-target-width]");

  if (scoreEl) {
    const target = Number(scoreEl.dataset.scoreTarget || 0);
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      scoreEl.textContent = target.toLocaleString("id-ID", { maximumFractionDigits: 1 });
    } else {
      const duration = 620;
      const start = performance.now();
      const tick = (now) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = target * eased;
        scoreEl.textContent = current.toLocaleString("id-ID", {
          minimumFractionDigits: progress >= 1 && target % 1 !== 0 ? 1 : 0,
          maximumFractionDigits: 1
        });
        if (progress < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
  }

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      if (ringEl) {
        ringEl.style.strokeDashoffset = ringEl.dataset.ringOffset;
      }
      fills.forEach((fill) => {
        fill.style.transitionDelay = `${fill.dataset.delayMs || 0}ms`;
        fill.style.width = fill.dataset.targetWidth;
      });
    });
  });
}

/** Berpindah antar halaman utama dan memperbarui indikator navigasi. */
function navigateTo(route) {
  if (route === "admin" && appState.profile?.role !== "admin") {
    route = "dashboard";
  }
  appState.route = route;

  document.querySelectorAll("[data-route]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.route === route);
  });

  dom.viewDashboard.classList.toggle("hidden", route !== "dashboard");
  dom.viewQuestionnaire.classList.toggle("hidden", route !== "questionnaire");
  dom.viewResult.classList.toggle("hidden", route !== "result");
  dom.viewAdmin.classList.toggle("hidden", route !== "admin");

  renderActivePage();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/** Merender konten hanya untuk halaman yang sedang aktif menggunakan DOM nodes aman (tanpa innerHTML). */
function renderActivePage(options = {}) {
  if (!appState.user) return;
  if (appState.route === "dashboard") {
    dom.viewDashboard.replaceChildren(renderDashboardView(appState));
  } else if (appState.route === "questionnaire") {
    dom.viewQuestionnaire.replaceChildren(
      renderQuestionnaireView(appState, { animateCards: options.animateCards !== false })
    );
  } else if (appState.route === "result") {
    const grouped = groupRecommendations(appState.activeAssessment);
    dom.viewResult.replaceChildren(renderResultView(appState, grouped));
    animateResultVisuals();
  } else if (appState.route === "admin") {
    dom.viewAdmin.replaceChildren(renderAdminView(appState));
  }
}

/** Memperbarui identitas header dan visibilitas navigasi Admin berdasarkan role. */
function syncHeaderUi() {
  const isAdmin = appState.profile?.role === "admin";
  dom.headerUserName.textContent = appState.profile?.nama || appState.user?.email || "Pengguna";
  dom.headerUserRole.textContent = isAdmin ? "Admin" : "Pengguna";
  dom.headerUserRole.classList.toggle("admin", isAdmin);
  dom.navAdminDesktop.classList.toggle("hidden", !isAdmin);
  dom.navAdminMobile.classList.toggle("hidden", !isAdmin);
}

/** Delegasi event klik untuk elemen dinamis di seluruh halaman aplikasi. */
async function handleAppClick(event) {
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const action = target.dataset.action;

  if (action === "start-assessment") {
    appState.selectedAnswers = {};
    appState.activeDomainId = 1;
    navigateTo("questionnaire");
  } else if (action === "goto-dashboard") {
    navigateTo("dashboard");
  } else if (action === "retry-history") {
    await loadUserHistory();
  } else if (action === "retry-questions") {
    await loadQuestions();
  } else if (action === "retry-admin-recap") {
    await loadAdminRecap();
  } else if (action === "open-assessment") {
    const found = appState.history.find((h) => h.id === target.dataset.id);
    if (found) {
      appState.activeAssessment = found;
      navigateTo("result");
    }
  } else if (action === "open-admin-assessment") {
    const found = appState.adminAssessments.find((h) => h.id === target.dataset.id);
    if (found) {
      appState.activeAssessment = found;
      navigateTo("result");
    }
  } else if (action === "select-domain") {
    appState.activeDomainId = Number(target.dataset.domainId || 1);
    renderActivePage();
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else if (action === "select-answer") {
    const qId = target.dataset.questionId;
    const optionKey = target.dataset.optionKey;
    if (qId && optionKey) {
      const q = appState.questions.find((item) => item.id === qId);
      const chosenOpt = resolveQuestionOptions(q).find((o) => o.key === optionKey);
      if (chosenOpt) {
        appState.selectedAnswers[qId] = {
          key: chosenOpt.key,
          label: chosenOpt.label,
          score: chosenOpt.score
        };
        renderActivePage({ animateCards: false });
      }
    }
  } else if (action === "submit-assessment") {
    await handleSubmitAssessment();
  } else if (action === "print-report") {
    window.print();
  } else if (action === "switch-admin-tab") {
    appState.adminTab = target.dataset.tab || "recap";
    renderActivePage();
  } else if (action === "seed-default-questions") {
    await handleSeedDefaultQuestions();
  } else if (action === "open-add-question") {
    openQuestionModal(null);
  } else if (action === "edit-question") {
    const found = appState.questions.find((q) => q.id === target.dataset.id);
    if (found) openQuestionModal(found);
  } else if (action === "delete-question") {
    const id = target.dataset.id;
    if (!isValidDocId(id)) return;
    openConfirmModal({
      title: "Hapus Pertanyaan Audit?",
      message: "Pertanyaan ini akan dihapus secara permanen dari bank soal Firestore.",
      confirmLabel: "Hapus Soal",
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, "questions", id));
          showToast("Pertanyaan berhasil dihapus.");
          await loadQuestions();
        } catch (err) {
          showToast(translateFirebaseError(err));
        }
      }
    });
  } else if (action === "delete-assessment") {
    const id = target.dataset.id;
    if (!isValidDocId(id)) return;
    openConfirmModal({
      title: "Hapus Catatan Penilaian?",
      message: "Riwayat penilaian ini akan dihapus permanen dan tidak dapat dipulihkan.",
      confirmLabel: "Hapus Riwayat",
      onConfirm: async () => {
        try {
          await deleteDoc(doc(db, "assessments", id));
          if (appState.activeAssessment?.id === id) {
            appState.activeAssessment = null;
          }
          showToast("Riwayat penilaian berhasil dihapus.");
          await Promise.all([loadAdminRecap(), loadUserHistory()]);
        } catch (err) {
          showToast(translateFirebaseError(err));
        }
      }
    });
  }
}

/** Pendaftaran listener UI statis. */
function bindStaticEvents() {
  dom.tabLogin.addEventListener("click", () => setAuthMode("login"));
  dom.tabRegister.addEventListener("click", () => setAuthMode("register"));

  dom.btnTogglePassword.addEventListener("click", () => {
    const isHidden = dom.inputPassword.type === "password";
    dom.inputPassword.type = isHidden ? "text" : "password";
  });

  [dom.inputEmail, dom.inputPassword, dom.inputName].forEach((inputEl) => {
    inputEl?.addEventListener("input", () => setAuthError(""));
  });

  dom.authForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    setAuthError("");
    const email = dom.inputEmail.value.trim();
    const password = dom.inputPassword.value;
    const nama = dom.inputName.value.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setAuthError("Masukkan alamat email yang valid.");
      return;
    }
    if (password.length < 6) {
      setAuthError("Kata sandi minimal 6 karakter.");
      return;
    }
    if (appState.authMode === "register" && nama.length < 2) {
      setAuthError("Nama lengkap minimal 2 karakter.");
      return;
    }

    setAuthBusy(true);
    try {
      if (appState.authMode === "register") {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        try {
          await updateProfile(cred.user, { displayName: nama });
        } catch {
          /* Opsional */
        }
        await ensureUserProfile(cred.user, nama);
        showToast("Pendaftaran berhasil! Selamat datang.");
      } else {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        await ensureUserProfile(cred.user);
        showToast("Berhasil masuk.");
      }
    } catch (err) {
      setAuthError(translateFirebaseError(err));
      setAuthBusy(false);
    }
  });

  dom.btnQuickAdmin.addEventListener("click", () => handleQuickLogin("admin"));
  dom.btnQuickUser.addEventListener("click", () => handleQuickLogin("user"));

  dom.btnGoogleSignIn.addEventListener("click", async () => {
    setAuthError("");
    setAuthBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await ensureUserProfile(cred.user);
      showToast("Berhasil masuk dengan akun Google.");
    } catch (err) {
      setAuthError(translateFirebaseError(err));
      setAuthBusy(false);
    }
  });

  dom.btnLogout.addEventListener("click", async () => {
    await signOut(auth);
    showToast("Anda telah keluar.");
  });

  document.querySelectorAll("[data-route]").forEach((btn) => {
    btn.addEventListener("click", () => navigateTo(btn.dataset.route));
  });

  dom.appShell.addEventListener("click", handleAppClick);

  dom.btnCloseQuestionModal.addEventListener("click", closeQuestionModal);
  dom.btnCancelQuestion.addEventListener("click", closeQuestionModal);
  dom.questionModal.addEventListener("click", (e) => {
    if (e.target === dom.questionModal) closeQuestionModal();
  });

  dom.btnCloseConfirmModal.addEventListener("click", closeConfirmModal);
  dom.btnConfirmCancel.addEventListener("click", closeConfirmModal);
  dom.confirmModal.addEventListener("click", (e) => {
    if (e.target === dom.confirmModal) closeConfirmModal();
  });
  dom.btnConfirmOk.addEventListener("click", async () => {
    const fn = pendingConfirmAction;
    if (!fn) {
      closeConfirmModal();
      return;
    }
    dom.btnConfirmOk.disabled = true;
    try {
      await fn();
    } finally {
      closeConfirmModal();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!dom.confirmModal.classList.contains("hidden")) closeConfirmModal();
      else if (!dom.questionModal.classList.contains("hidden")) closeQuestionModal();
    }
  });

  dom.btnAddOption?.addEventListener("click", () => {
    if (modalOptionsDraft.length >= 5) return;
    const nextIdx = modalOptionsDraft.length + 1;
    modalOptionsDraft.push({
      key: `opt_${Date.now().toString().slice(-6)}_${nextIdx}`,
      label: "",
      description: "",
      score: "50"
    });
    renderQuestionOptionsEditor();
  });

  dom.questionForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    dom.questionFormError.classList.add("hidden");

    const id = sanitizeText(dom.qId.value, 128);
    const domainId = Number(dom.qDomain.value);
    const domainNama = sanitizeText(getDomainById(domainId).nama, 100);
    const urutan = Number(dom.qUrutan.value);
    const teksPertanyaan = sanitizeText(dom.qTeks.value, 500);
    const rekomendasi = sanitizeText(dom.qRekomendasi.value, 800);

    if (!Number.isInteger(domainId) || domainId < 1 || domainId > 5) {
      dom.questionFormError.textContent = "Domain keamanan harus bernilai 1 sampai 5.";
      dom.questionFormError.classList.remove("hidden");
      return;
    }
    if (!Number.isInteger(urutan) || urutan < 1 || urutan > 50) {
      dom.questionFormError.textContent = "Nomor urutan soal harus antara 1 sampai 50.";
      dom.questionFormError.classList.remove("hidden");
      return;
    }
    if (teksPertanyaan.length < 5 || rekomendasi.length < 5) {
      dom.questionFormError.textContent = "Pertanyaan dan rekomendasi minimal 5 karakter.";
      dom.questionFormError.classList.remove("hidden");
      return;
    }
    if (id && !isValidDocId(id)) {
      dom.questionFormError.textContent = "Format ID pertanyaan tidak valid.";
      dom.questionFormError.classList.remove("hidden");
      return;
    }

    if (modalOptionsDraft.length < 2 || modalOptionsDraft.length > 5) {
      dom.questionFormError.textContent = "Pertanyaan harus memiliki 2 sampai 5 opsi jawaban.";
      dom.questionFormError.classList.remove("hidden");
      return;
    }

    const usedKeys = new Set();
    const sanitizedOptions = [];
    for (let idx = 0; idx < modalOptionsDraft.length; idx++) {
      const raw = modalOptionsDraft[idx];
      const cleanLabel = sanitizeText(raw.label, 60);
      const cleanDesc = sanitizeText(raw.description, 140);
      const parsedScore = Number(raw.score);
      if (cleanLabel.length < 1 || cleanLabel.length > 60) {
        dom.questionFormError.textContent = `Label pilihan ${idx + 1} wajib diisi (1–60 karakter).`;
        dom.questionFormError.classList.remove("hidden");
        return;
      }
      if (!Number.isInteger(parsedScore) || parsedScore < 0 || parsedScore > 100) {
        dom.questionFormError.textContent = `Skor pilihan ${idx + 1} harus bilangan bulat antara 0 sampai 100.`;
        dom.questionFormError.classList.remove("hidden");
        return;
      }
      let candidateKey = sanitizeText(raw.key, 24) || `opt_${idx + 1}`;
      let counter = idx + 1;
      while (usedKeys.has(candidateKey)) {
        counter += 1;
        candidateKey = `opt_${counter}`;
      }
      usedKeys.add(candidateKey);
      sanitizedOptions.push({
        key: candidateKey,
        label: cleanLabel,
        description: cleanDesc,
        score: parsedScore
      });
    }

    dom.btnSaveQuestion.disabled = true;
    try {
      const collectionEmptySnap = await getDocs(query(collection(db, "questions"), limit(1)));
      const collectionIsEmpty = collectionEmptySnap.empty;

      const makeStarterPayload = (q) => ({
        domainId: q.domainId,
        domainNama: q.domainNama,
        urutan: q.urutan,
        teksPertanyaan: q.teksPertanyaan,
        rekomendasi: q.rekomendasi,
        options: DEFAULT_QUESTION_OPTIONS.map((o) => ({ ...o })),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });

      if (id) {
        const ref = doc(db, "questions", id);
        const existingSnap = await getDoc(ref);
        if (existingSnap.exists()) {
          await updateDoc(ref, {
            domainId,
            domainNama,
            urutan,
            teksPertanyaan,
            rekomendasi,
            options: sanitizedOptions,
            updatedAt: serverTimestamp()
          });
        } else if (collectionIsEmpty) {
          const batch = writeBatch(db);
          for (const q of DEFAULT_QUESTIONS) {
            if (q.id !== id) {
              batch.set(doc(db, "questions", q.id), makeStarterPayload(q));
            }
          }
          batch.set(ref, {
            domainId,
            domainNama,
            urutan,
            teksPertanyaan,
            rekomendasi,
            options: sanitizedOptions,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
          await batch.commit();
        } else {
          await setDoc(ref, {
            domainId,
            domainNama,
            urutan,
            teksPertanyaan,
            rekomendasi,
            options: sanitizedOptions,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          });
        }
        showToast("Pertanyaan & opsi jawaban berhasil disimpan.");
      } else {
        const ref = doc(collection(db, "questions"));
        const newPayload = {
          domainId,
          domainNama,
          urutan,
          teksPertanyaan,
          rekomendasi,
          options: sanitizedOptions,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        };
        if (collectionIsEmpty) {
          const batch = writeBatch(db);
          for (const q of DEFAULT_QUESTIONS) {
            batch.set(doc(db, "questions", q.id), makeStarterPayload(q));
          }
          batch.set(ref, newPayload);
          await batch.commit();
        } else {
          await setDoc(ref, newPayload);
        }
        showToast("Pertanyaan baru berhasil ditambahkan.");
      }
      closeQuestionModal();
      await loadQuestions();
    } catch (err) {
      dom.questionFormError.textContent = translateFirebaseError(err);
      dom.questionFormError.classList.remove("hidden");
    } finally {
      dom.btnSaveQuestion.disabled = false;
    }
  });
}

/** Pemantau sesi autentikasi Firebase utama. */
function initAuthListener() {
  onAuthStateChanged(auth, async (firebaseUser) => {
    dom.bootScreen.classList.add("hidden");
    setAuthBusy(false);

    if (!firebaseUser) {
      appState.user = null;
      appState.profile = null;
      appState.history = [];
      appState.adminAssessments = [];
      appState.activeAssessment = null;
      appState.selectedAnswers = {};
      dom.appShell.classList.add("hidden");
      dom.authView.classList.remove("hidden");
      return;
    }

    appState.user = firebaseUser;
    try {
      appState.profile = await ensureUserProfile(firebaseUser);
    } catch (err) {
      const normalizedEmail = (firebaseUser.email || "").trim().toLowerCase();
      const isFallbackAdmin =
        normalizedEmail === "admin@audit.uas" ||
        (normalizedEmail === "wmuhammadarif25@gmail.com" && firebaseUser.emailVerified === true);
      appState.profile = {
        userId: firebaseUser.uid,
        nama: firebaseUser.displayName || firebaseUser.email || "Pengguna",
        email: firebaseUser.email || "",
        role: isFallbackAdmin ? "admin" : "pengguna"
      };
      showToast(translateFirebaseError(err));
    }

    syncHeaderUi();
    dom.authView.classList.add("hidden");
    dom.appShell.classList.remove("hidden");
    navigateTo("dashboard");

    // Jalankan pemuatan data per bagian secara paralel & terisolasi
    loadQuestions();
    loadUserHistory();
    if (appState.profile?.role === "admin") {
      loadAdminRecap();
    }
  });
}

bindStaticEvents();
initAuthListener();
