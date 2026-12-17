/**
 * Pengendali utama aplikasi Web VERISAKA.
 * Menghubungkan Firebase Auth (Email/Password & Google Sign-In)
 * dan Cloud Firestore dengan UI modular tanpa memerlukan proses build npm.
 */
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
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
  onSnapshot,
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
  computeAssessmentIntegrityHash,
  evaluatePasswordPolicy,
  formatVerificationCode,
  getDomainById,
  getMaturityMeta,
  groupRecommendations,
  isValidDocId,
  isValidFullName,
  resolveQuestionOptions,
  sanitizeText,
  translateFirebaseError,
  verifyAssessmentIntegrity
} from "./data-scoring.js";
import {
  renderAdminRecapPrintSheet,
  renderAdminView,
  renderDashboardView,
  renderQuestionnaireView,
  renderResultView
} from "./ui-render.js";

const NEUTRAL_PASSWORD_RESET_MESSAGE =
  "Jika alamat email terdaftar, tautan pengaturan ulang kata sandi telah dikirim ke kotak masuk Anda.";
const SESSION_TIMEOUT_NOTICE =
  "Sesi Anda berakhir otomatis setelah 1 menit tanpa aktivitas demi keamanan akun. Silakan masuk kembali.";

const LIMIT_QUESTIONS = 50;
const LIMIT_USER_ASSESSMENTS = 50;
const LIMIT_ADMIN_ASSESSMENTS = 100;
const LIMIT_ADMIN_USERS = 200;

const SESSION_IDLE_TIMEOUT_MS = 60_000;
const SESSION_IDLE_WARNING_MS = 45_000;
const ACTIVITY_THROTTLE_MS = 800;

const mobileMediaQuery =
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(max-width: 820px)")
    : { matches: false, addEventListener: null, addListener: null };

/** State reaktif terpusat di memori klien. */
const appState = {
  authMode: "login",
  user: null,
  profile: null,
  route: "dashboard",
  adminTab: "recap",
  activeDomainId: 1,
  mobileDomainFilter: 0,
  adminQuestionDomainFilter: 0,
  isMobileViewport: Boolean(mobileMediaQuery.matches),

  questions: [],
  usingStarterFallback: true,
  questionsLoading: false,
  questionsError: null,

  selectedAnswers: {},
  submittingAssessment: false,
  activeAssessment: null,
  activeAssessmentIntegrity: null,

  history: [],
  historyLoading: false,
  historyError: null,

  adminAssessments: [],
  adminRecapLoading: false,
  adminRecapError: null,
  adminUsers: [],
  adminUsersLoading: false,
  adminUsersError: null,
  adminSearchQuery: "",
  adminMaturityFilter: "Semua",
  adminRoleFilter: "Semua",
  adminSelectedUserId: null,
  adminFilterMenuOpen: false,
  adminUsersExpanded: true,
  seedingQuestions: false
};

/** Referensi elemen DOM statis. */
const dom = {
  bootScreen: document.getElementById("boot-screen"),
  authView: document.getElementById("auth-view"),
  verifyEmailView: document.getElementById("verify-email-view"),
  verifyEmailTarget: document.getElementById("verify-email-target"),
  verifyEmailFeedback: document.getElementById("verify-email-feedback"),
  btnVerifyCheck: document.getElementById("btn-verify-check"),
  btnVerifyResend: document.getElementById("btn-verify-resend"),
  btnVerifyLogout: document.getElementById("btn-verify-logout"),
  appShell: document.getElementById("app-shell"),
  tabLogin: document.getElementById("tab-login"),
  tabRegister: document.getElementById("tab-register"),
  authModeHelper: document.getElementById("auth-mode-helper"),
  authForm: document.getElementById("auth-form"),
  fieldNameWrap: document.getElementById("field-name-wrap"),
  fieldEmailWrap: document.getElementById("field-email-wrap"),
  fieldPasswordWrap: document.getElementById("field-password-wrap"),
  fieldConfirmWrap: document.getElementById("field-confirm-wrap"),
  hintName: document.getElementById("hint-name"),
  hintEmail: document.getElementById("hint-email"),
  hintPassword: document.getElementById("hint-password"),
  hintConfirm: document.getElementById("hint-confirm"),
  passwordChecklist: document.getElementById("password-checklist"),
  forgotPasswordWrap: document.getElementById("forgot-password-wrap"),
  btnForgotPassword: document.getElementById("btn-forgot-password"),
  inputName: document.getElementById("input-name"),
  inputEmail: document.getElementById("input-email"),
  inputPassword: document.getElementById("input-password"),
  inputConfirmPassword: document.getElementById("input-confirm-password"),
  btnTogglePassword: document.getElementById("btn-toggle-password"),
  btnAuthSubmit: document.getElementById("btn-auth-submit"),
  btnGoogleSignIn: document.getElementById("btn-google-signin"),
  authSessionNotice: document.getElementById("auth-session-notice"),
  authError: document.getElementById("auth-error"),

  resetPasswordModal: document.getElementById("reset-password-modal"),
  resetPasswordForm: document.getElementById("reset-password-form"),
  inputResetEmail: document.getElementById("input-reset-email"),
  resetPasswordFeedback: document.getElementById("reset-password-feedback"),
  btnCloseResetModal: document.getElementById("btn-close-reset-modal"),
  btnCancelReset: document.getElementById("btn-cancel-reset"),
  btnSendReset: document.getElementById("btn-send-reset"),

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

  aboutModal: document.getElementById("about-modal"),
  btnAuthAbout: document.getElementById("btn-auth-about"),
  btnTopbarAbout: document.getElementById("btn-topbar-about"),
  btnCloseAboutModal: document.getElementById("btn-close-about-modal"),
  btnAboutOk: document.getElementById("btn-about-ok"),

  idleWarningModal: document.getElementById("idle-warning-modal"),
  idleCountdownSec: document.getElementById("idle-countdown-sec"),
  btnIdleStay: document.getElementById("btn-idle-stay"),
  btnIdleLogout: document.getElementById("btn-idle-logout"),

  adminExportModal: document.getElementById("admin-export-modal"),
  adminExportModalMessage: document.getElementById("admin-export-modal-message"),
  btnCloseAdminExportModal: document.getElementById("btn-close-admin-export-modal"),
  btnAdminExportCancel: document.getElementById("btn-admin-export-cancel"),
  btnAdminExportFiltered: document.getElementById("btn-admin-export-filtered"),
  btnAdminExportAll: document.getElementById("btn-admin-export-all"),
  adminPrintSheet: document.getElementById("admin-print-sheet"),

  toastContainer: document.getElementById("toast-container")
};

let pendingConfirmAction = null;
let modalOptionsDraft = [];
let pendingRegisterName = "";
let verifyResendCooldown = 0;
let verifyResendTimer = null;
let resetPasswordCooldown = 0;
let resetPasswordTimer = null;
let isSendingReset = false;
let integrityCheckSeq = 0;
let verifiedSessionUid = null;

/** Registry listener real-time Firestore agar selalu bersih saat logout atau perubahan peran. */
const activeListeners = {
  profile: null,
  questions: null,
  history: null,
  adminRecap: null,
  adminUsers: null
};

/** State penjaga sesi idle 1 menit (60 detik) untuk Pengguna & Admin. */
const idleGuard = {
  active: false,
  warningVisible: false,
  lastActivityAt: Date.now(),
  lastThrottledMoveAt: 0,
  intervalId: null,
  loggingOut: false,
  pendingTimeoutNotice: false
};

// =========================================================================
// VERIFIKASI EMAIL, RESET SANDI & UTILITAS UI FORM AUTENTIKASI
// =========================================================================

/** Menentukan apakah akun Firebase telah terverifikasi emailnya (Google OAuth otomatis terverifikasi). */
function isUserEmailVerified(firebaseUser) {
  if (!firebaseUser) return false;
  const isGoogleProvider = Boolean(
    firebaseUser.providerData?.some((provider) => provider?.providerId === "google.com")
  );
  return firebaseUser.emailVerified === true || isGoogleProvider;
}

/** Mengatur banner feedback pada layar Verifikasi Email Diperlukan. */
function setVerifyFeedback(message, tone = "info") {
  if (!dom.verifyEmailFeedback) return;
  if (!message) {
    dom.verifyEmailFeedback.textContent = "";
    dom.verifyEmailFeedback.className = "alert hidden";
    return;
  }
  const toneClass =
    tone === "error" ? "alert-error" : tone === "success" ? "alert-success" : "alert-info";
  dom.verifyEmailFeedback.textContent = message;
  dom.verifyEmailFeedback.className = `alert ${toneClass}`;
}

/** Memperbarui label & status tombol Kirim Ulang Tautan Verifikasi. */
function updateVerifyResendButton() {
  if (!dom.btnVerifyResend) return;
  if (verifyResendCooldown > 0) {
    dom.btnVerifyResend.disabled = true;
    dom.btnVerifyResend.textContent = `Kirim Ulang Tautan (${verifyResendCooldown}d)`;
  } else {
    dom.btnVerifyResend.disabled = false;
    dom.btnVerifyResend.textContent = "Kirim Ulang Tautan";
  }
}

/** Memulai timer anti-spam 60 detik untuk kirim ulang verifikasi email. */
function startVerifyResendCooldown(seconds = 60) {
  if (verifyResendTimer) {
    clearInterval(verifyResendTimer);
    verifyResendTimer = null;
  }
  verifyResendCooldown = Math.max(0, Math.round(seconds));
  updateVerifyResendButton();
  if (verifyResendCooldown > 0) {
    verifyResendTimer = setInterval(() => {
      verifyResendCooldown = Math.max(0, verifyResendCooldown - 1);
      updateVerifyResendButton();
      if (verifyResendCooldown === 0 && verifyResendTimer) {
        clearInterval(verifyResendTimer);
        verifyResendTimer = null;
      }
    }, 1000);
  }
}

/** Mengatur banner feedback pada modal Lupa Kata Sandi. */
function setResetFeedback(message, tone = "info") {
  if (!dom.resetPasswordFeedback) return;
  if (!message) {
    dom.resetPasswordFeedback.textContent = "";
    dom.resetPasswordFeedback.className = "alert hidden";
    return;
  }
  const toneClass =
    tone === "error" ? "alert-error" : tone === "success" ? "alert-success" : "alert-info";
  dom.resetPasswordFeedback.textContent = message;
  dom.resetPasswordFeedback.className = `alert ${toneClass}`;
}

/** Memperbarui tombol Kirim Tautan pada modal Lupa Kata Sandi. */
function updateResetSubmitButton() {
  if (!dom.btnSendReset) return;
  if (isSendingReset) {
    dom.btnSendReset.disabled = true;
    dom.btnSendReset.textContent = "Mengirim...";
  } else if (resetPasswordCooldown > 0) {
    dom.btnSendReset.disabled = true;
    dom.btnSendReset.textContent = `Kirim Ulang (${resetPasswordCooldown}d)`;
  } else {
    dom.btnSendReset.disabled = false;
    dom.btnSendReset.textContent = "Kirim Tautan";
  }
}

/** Memulai timer anti-spam 60 detik untuk permintaan reset kata sandi. */
function startResetPasswordCooldown(seconds = 60) {
  if (resetPasswordTimer) {
    clearInterval(resetPasswordTimer);
    resetPasswordTimer = null;
  }
  resetPasswordCooldown = Math.max(0, Math.round(seconds));
  updateResetSubmitButton();
  if (resetPasswordCooldown > 0) {
    resetPasswordTimer = setInterval(() => {
      resetPasswordCooldown = Math.max(0, resetPasswordCooldown - 1);
      updateResetSubmitButton();
      if (resetPasswordCooldown === 0 && resetPasswordTimer) {
        clearInterval(resetPasswordTimer);
        resetPasswordTimer = null;
      }
    }, 1000);
  }
}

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

/** Menutup modal konfirmasi dan mengosongkan callback aksi tertunda agar tidak terpanggil ganda. */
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

/** Menampilkan atau menyembunyikan informasi pengakhiran sesi otomatis pada halaman Auth. */
function setAuthSessionNotice(message) {
  if (!dom.authSessionNotice) return;
  if (!message) {
    dom.authSessionNotice.textContent = "";
    dom.authSessionNotice.classList.add("hidden");
  } else {
    dom.authSessionNotice.textContent = message;
    dom.authSessionNotice.classList.remove("hidden");
  }
}

// =========================================================================
// PENJAGA SESI IDLE 1 MENIT (AUTO-LOGOUT OTOMATIS PENGGUNA & ADMIN)
// =========================================================================

/** Menutup semua modal terbuka saat sesi berakhir karena idle atau logout. */
function closeAllModals() {
  closeConfirmModal();
  closeQuestionModal();
  dom.aboutModal?.classList.add("hidden");
  dom.resetPasswordModal?.classList.add("hidden");
  dom.idleWarningModal?.classList.add("hidden");
  idleGuard.warningVisible = false;
}

/** Menutup modal peringatan sesi idle dan mereset timer ke 60 detik penuh. */
function resetIdleActivityTimer(force = false) {
  if (!idleGuard.active) return;
  if (!force && idleGuard.warningVisible) return;
  idleGuard.lastActivityAt = Date.now();
  if (idleGuard.warningVisible) {
    idleGuard.warningVisible = false;
    dom.idleWarningModal?.classList.add("hidden");
  }
}

/** Mengeluarkan akun secara resmi ketika batas idle 1 menit tercapai. */
async function triggerIdleLogout(showTimeoutNotice = true) {
  if (idleGuard.loggingOut) return;
  idleGuard.loggingOut = true;
  idleGuard.pendingTimeoutNotice = Boolean(showTimeoutNotice);
  stopIdleSessionGuard();
  stopAllListeners();
  closeAllModals();
  pendingRegisterName = "";
  startVerifyResendCooldown(0);
  setVerifyFeedback("");
  try {
    await signOut(auth);
  } catch {
    /* Tetap tampilkan layar login bila sesi sudah berakhir di sisi klien */
  } finally {
    idleGuard.loggingOut = false;
  }
}

/** Memeriksa selisih waktu sejak interaksi terakhir dan memicu peringatan atau auto-logout. */
function evaluateIdleSession() {
  if (!idleGuard.active || idleGuard.loggingOut) return;
  const elapsed = Date.now() - idleGuard.lastActivityAt;
  const remainingMs = SESSION_IDLE_TIMEOUT_MS - elapsed;

  if (remainingMs <= 0) {
    triggerIdleLogout(true);
    return;
  }

  if (elapsed >= SESSION_IDLE_WARNING_MS) {
    const secsLeft = Math.max(1, Math.min(15, Math.ceil(remainingMs / 1000)));
    if (dom.idleCountdownSec) {
      dom.idleCountdownSec.textContent = String(secsLeft);
    }
    if (!idleGuard.warningVisible) {
      idleGuard.warningVisible = true;
      dom.idleWarningModal?.classList.remove("hidden");
    }
  } else if (idleGuard.warningVisible) {
    idleGuard.warningVisible = false;
    dom.idleWarningModal?.classList.add("hidden");
  }
}

/** Mengaktifkan pengawas sesi idle 1 menit saat akun terautentikasi aktif. */
function startIdleSessionGuard() {
  idleGuard.active = true;
  idleGuard.warningVisible = false;
  idleGuard.lastActivityAt = Date.now();
  dom.idleWarningModal?.classList.add("hidden");
  if (idleGuard.intervalId) {
    clearInterval(idleGuard.intervalId);
  }
  idleGuard.intervalId = setInterval(evaluateIdleSession, 500);
}

/** Menghentikan pengawas sesi idle saat kembali ke halaman Masuk (Login). */
function stopIdleSessionGuard() {
  idleGuard.active = false;
  idleGuard.warningVisible = false;
  if (idleGuard.intervalId) {
    clearInterval(idleGuard.intervalId);
    idleGuard.intervalId = null;
  }
  dom.idleWarningModal?.classList.add("hidden");
}

/** Mengaktifkan / menonaktifkan tombol form saat proses autentikasi berlangsung. */
function setAuthBusy(busy) {
  dom.btnAuthSubmit.disabled = busy;
  dom.btnGoogleSignIn.disabled = busy;
}

const DEFAULT_FIELD_HINTS = {
  name: "Gunakan nama asli (minimal 2 huruf, tanpa angka/simbol acak).",
  email: "Gunakan email aktif, misalnya budi.santoso@gmail.com.",
  password: "",
  confirm: "Harus sama persis dengan kata sandi di atas."
};

/** Menandai error inline hanya pada kolom yang tidak valid. */
function setFieldError(fieldKey, errorMessage) {
  const map = {
    name: { wrap: dom.fieldNameWrap, hint: dom.hintName },
    email: { wrap: dom.fieldEmailWrap, hint: dom.hintEmail },
    password: { wrap: dom.fieldPasswordWrap, hint: dom.hintPassword },
    confirm: { wrap: dom.fieldConfirmWrap, hint: dom.hintConfirm }
  };
  const entry = map[fieldKey];
  if (!entry) return;
  if (errorMessage) {
    entry.wrap?.classList.add("has-error");
    if (entry.hint) {
      entry.hint.textContent = errorMessage;
      entry.hint.classList.add("error");
      entry.hint.classList.remove("hidden");
    }
  } else {
    entry.wrap?.classList.remove("has-error");
    if (entry.hint) {
      const def = DEFAULT_FIELD_HINTS[fieldKey] || "";
      entry.hint.textContent = def;
      entry.hint.classList.remove("error");
      entry.hint.classList.toggle("hidden", !def);
    }
  }
}

/** Menghapus penanda error pada seluruh kolom form autentikasi (nama, email, sandi, konfirmasi). */
function clearAllFieldErrors() {
  setFieldError("name", "");
  setFieldError("email", "");
  setFieldError("password", "");
  setFieldError("confirm", "");
}

/** Memperbarui checklist ketentuan kata sandi secara real-time pada tab Daftar Akun. */
function updatePasswordChecklistUi() {
  if (!dom.passwordChecklist) return;
  const check = evaluatePasswordPolicy(dom.inputPassword?.value || "");
  const stateMap = {
    minLength: check.hasMinLength,
    upper: check.hasUpperCase,
    lower: check.hasLowerCase,
    digit: check.hasDigit
  };
  dom.passwordChecklist.querySelectorAll("[data-rule]").forEach((node) => {
    const key = node.dataset.rule;
    node.classList.toggle("met", Boolean(stateMap[key]));
  });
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
  dom.fieldConfirmWrap?.classList.toggle("hidden", !isRegister);
  dom.passwordChecklist?.classList.toggle("hidden", !isRegister);
  dom.forgotPasswordWrap?.classList.toggle("hidden", isRegister);
  dom.inputName.required = isRegister;
  if (dom.inputConfirmPassword) {
    dom.inputConfirmPassword.required = isRegister;
    if (!isRegister) dom.inputConfirmPassword.value = "";
  }
  dom.inputPassword.autocomplete = isRegister ? "new-password" : "current-password";
  dom.inputPassword.placeholder = isRegister
    ? "Contoh: Verisaka2026"
    : "Masukkan kata sandi akun Anda";
  if (dom.authModeHelper) {
    dom.authModeHelper.textContent = isRegister
      ? "Isi data diri dengan benar. Tautan verifikasi akan dikirim ke email Anda."
      : "Masuk dengan akun email terverifikasi atau akun Google Anda.";
  }
  dom.btnAuthSubmit.textContent = isRegister ? "Daftar Akun Baru" : "Masuk ke Sistem";
  setAuthError("");
  setAuthSessionNotice("");
  clearAllFieldErrors();
  updatePasswordChecklistUi();
}

// =========================================================================
// SINKRONISASI DATA FIRESTORE (PROFIL, SOAL, RIWAYAT, REKAP & AKUN ADMIN)
// =========================================================================

/** Menghentikan satu listener Firestore tertentu dengan aman. */
function stopListener(key) {
  const unsub = activeListeners[key];
  if (typeof unsub === "function") {
    try {
      unsub();
    } catch {
      /* Abaikan error unsubscribe saat sesi sudah tertutup */
    }
  }
  activeListeners[key] = null;
}

/** Menghentikan seluruh listener khusus Admin (rekap penilaian & daftar akun). */
function stopAdminListeners() {
  stopListener("adminRecap");
  stopListener("adminUsers");
  appState.adminAssessments = [];
  appState.adminUsers = [];
  appState.adminRecapLoading = false;
  appState.adminRecapError = null;
  appState.adminUsersLoading = false;
  appState.adminUsersError = null;
}

/** Menghentikan seluruh listener real-time Firestore ketika pengguna logout atau berganti akun. */
function stopAllListeners() {
  stopListener("profile");
  stopListener("questions");
  stopListener("history");
  stopAdminListeners();
}

/**
 * Memastikan dokumen profil di koleksi `users/{uid}` tersedia dan sinkron dengan akun Firebase Auth aktif.
 * Menyelaraskan perubahan nama/email saat login ulang tanpa pernah menyentuh field `role` (patuh firestore.rules).
 */
async function ensureUserProfile(firebaseUser, explicitName = "") {
  const userRef = doc(db, "users", firebaseUser.uid);
  const snap = await getDoc(userRef);

  const normalizedEmail = (firebaseUser.email || "").trim().toLowerCase();
  const safeEmail = sanitizeText(normalizedEmail || "pengguna@verisaka.app", 160);
  const fallbackName = normalizedEmail ? normalizedEmail.split("@")[0] : "Pengguna VERISAKA";
  const resolvedExplicitName = sanitizeText(explicitName || firebaseUser.displayName || "", 100);
  const cleanFallbackName = sanitizeText(fallbackName, 100) || "Pengguna VERISAKA";

  if (snap.exists()) {
    const existing = snap.data() || {};
    const existingNama = sanitizeText(existing.nama || "", 100);
    const existingEmail = String(existing.email || "").trim().toLowerCase();

    const nextName =
      resolvedExplicitName && existingNama !== resolvedExplicitName
        ? resolvedExplicitName
        : existingNama || cleanFallbackName;
    const nextEmail = normalizedEmail && existingEmail !== normalizedEmail ? safeEmail : existing.email || safeEmail;

    const updates = {};
    if (nextName && nextName !== existing.nama) {
      updates.nama = nextName;
    }
    if (normalizedEmail && nextEmail !== existing.email) {
      updates.email = nextEmail;
    }

    if (Object.keys(updates).length > 0) {
      updates.updatedAt = serverTimestamp();
      try {
        await updateDoc(userRef, updates);
      } catch {
        /* Tetap gunakan data profil yang tersedia bila pembaruan opsional terkendala jaringan */
      }
      return {
        ...existing,
        nama: nextName,
        email: nextEmail
      };
    }

    return existing;
  }

  const cleanName = resolvedExplicitName || cleanFallbackName;
  const payload = {
    userId: firebaseUser.uid,
    nama: cleanName,
    email: safeEmail,
    role: "pengguna",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  };

  await setDoc(userRef, payload);
  return payload;
}

/** Mengamati perubahan profil pengguna secara real-time (termasuk aktivasi/pencabutan peran Admin). */
function subscribeUserProfile(uid) {
  stopListener("profile");
  const userRef = doc(db, "users", uid);
  activeListeners.profile = onSnapshot(
    userRef,
    (snapshot) => {
      if (!appState.user || appState.user.uid !== uid) return;
      if (snapshot.exists()) {
        const nextProfile = snapshot.data();
        const wasAdmin = appState.profile?.role === "admin";
        const isNowAdmin = nextProfile?.role === "admin";
        appState.profile = nextProfile;
        syncHeaderUi();

        if (isNowAdmin && !activeListeners.adminRecap) {
          subscribeAdminRecap();
          subscribeAdminUsers();
        } else if (!isNowAdmin && (wasAdmin || activeListeners.adminRecap || activeListeners.adminUsers)) {
          stopAdminListeners();
          if (appState.route === "admin") {
            navigateTo("dashboard", { force: true });
            return;
          }
        }
        renderActivePage();
      }
    },
    () => {
      /* Pertahankan profil yang sudah tersinkron saat koneksi sementara terputus */
    }
  );
}

/** Mengamati bank pertanyaan secara real-time (batas 50 soal); fallback ke 20 soal bawaan jika kosong. */
function subscribeQuestions() {
  stopListener("questions");
  appState.questionsLoading = true;
  appState.questionsError = null;
  renderActivePage();

  const qRef = query(collection(db, "questions"), orderBy("urutan", "asc"), limit(LIMIT_QUESTIONS));
  activeListeners.questions = onSnapshot(
    qRef,
    (snapshot) => {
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
      appState.questionsLoading = false;
      appState.questionsError = null;
      renderActivePage({ animateCards: false });
    },
    (err) => {
      appState.questionsError = translateFirebaseError(err);
      if (appState.questions.length === 0) {
        appState.questions = [...DEFAULT_QUESTIONS];
        appState.usingStarterFallback = true;
      }
      appState.questionsLoading = false;
      renderActivePage();
    }
  );
}

/** Menyinkronkan daftar riwayat pribadi dari snapshot dan memastikan laporan aktif selalu valid. */
function applyUserHistorySnapshot(items) {
  appState.history = items;
  appState.historyLoading = false;
  appState.historyError = null;

  if (!appState.activeAssessment && items.length > 0) {
    appState.activeAssessment = items[0];
    appState.activeAssessmentIntegrity = null;
  } else if (appState.activeAssessment?.id) {
    const updatedOwn = items.find((item) => item.id === appState.activeAssessment.id);
    if (updatedOwn) {
      appState.activeAssessment = updatedOwn;
    } else if (
      appState.activeAssessment.userId === appState.user?.uid &&
      !appState.adminAssessments.some((a) => a.id === appState.activeAssessment.id)
    ) {
      appState.activeAssessment = items[0] || null;
      appState.activeAssessmentIntegrity = null;
    }
  }
  renderActivePage();
}

/** Mengamati riwayat penilaian pribadi secara real-time (batas 50 dokumen terbaru, identik dengan Android). */
function subscribeUserHistory(uid, useFallbackQuery = false) {
  if (!uid) return;
  stopListener("history");
  appState.historyLoading = true;
  appState.historyError = null;
  renderActivePage();

  const qRef = useFallbackQuery
    ? query(collection(db, "assessments"), where("userId", "==", uid), limit(LIMIT_USER_ASSESSMENTS))
    : query(
        collection(db, "assessments"),
        where("userId", "==", uid),
        orderBy("createdAt", "desc"),
        limit(LIMIT_USER_ASSESSMENTS)
      );

  activeListeners.history = onSnapshot(
    qRef,
    (snapshot) => {
      if (!appState.user || appState.user.uid !== uid) return;
      const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (useFallbackQuery) {
        list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      }
      applyUserHistorySnapshot(list);
    },
    (err) => {
      if (!useFallbackQuery) {
        // Fallback otomatis tanpa orderBy bila index komposit belum tersedia
        subscribeUserHistory(uid, true);
        return;
      }
      appState.historyError = translateFirebaseError(err);
      appState.historyLoading = false;
      renderActivePage();
    }
  );
}

/** Mengamati rekap seluruh penilaian pengguna secara real-time (khusus peran Admin, batas 100 terbaru). */
function subscribeAdminRecap() {
  if (appState.profile?.role !== "admin") return;
  stopListener("adminRecap");
  appState.adminRecapLoading = true;
  appState.adminRecapError = null;
  renderActivePage();

  const qRef = query(
    collection(db, "assessments"),
    orderBy("createdAt", "desc"),
    limit(LIMIT_ADMIN_ASSESSMENTS)
  );
  activeListeners.adminRecap = onSnapshot(
    qRef,
    (snapshot) => {
      appState.adminAssessments = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      appState.adminRecapLoading = false;
      appState.adminRecapError = null;
      renderActivePage();
    },
    (err) => {
      appState.adminRecapError = translateFirebaseError(err);
      appState.adminRecapLoading = false;
      renderActivePage();
    }
  );
}

/** Mengamati daftar akun pengguna & admin secara real-time (khusus peran Admin, batas 200 akun). */
function subscribeAdminUsers() {
  if (appState.profile?.role !== "admin") return;
  stopListener("adminUsers");
  appState.adminUsersLoading = true;
  appState.adminUsersError = null;
  renderActivePage();

  const qRef = query(collection(db, "users"), limit(LIMIT_ADMIN_USERS));
  activeListeners.adminUsers = onSnapshot(
    qRef,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => {
        const aAdmin = String(a.role || "").toLowerCase() === "admin" ? 1 : 0;
        const bAdmin = String(b.role || "").toLowerCase() === "admin" ? 1 : 0;
        if (bAdmin !== aAdmin) return bAdmin - aAdmin;
        return String(a.nama || "").toLowerCase().localeCompare(String(b.nama || "").toLowerCase());
      });
      appState.adminUsers = list;
      appState.adminUsersLoading = false;
      appState.adminUsersError = null;
      renderActivePage();
    },
    (err) => {
      appState.adminUsersError = translateFirebaseError(err);
      appState.adminUsersLoading = false;
      renderActivePage();
    }
  );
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
    const sealedAtMillis = Date.now();
    const baseAssessmentData = {
      userId: appState.user.uid,
      userNama: cleanUserNama,
      skorTotal: computed.skorTotal,
      tingkat: computed.tingkat,
      skorDomain: computed.skorDomain,
      answers: sanitizedAnswers,
      sealedAtMillis
    };
    const integrityHash = await computeAssessmentIntegrityHash(baseAssessmentData);
    const payload = {
      ...baseAssessmentData,
      integrityHash,
      createdAt: serverTimestamp()
    };

    const SUBMIT_TIMEOUT_MS = 15000;
    let timeoutHandle = null;
    try {
      await Promise.race([
        setDoc(newDocRef, payload),
        new Promise((_, reject) => {
          timeoutHandle = setTimeout(() => {
            const timeoutErr = new Error("Waktu penyimpanan penilaian habis.");
            timeoutErr.code = "verisaka/timeout";
            reject(timeoutErr);
          }, SUBMIT_TIMEOUT_MS);
        })
      ]);
    } finally {
      if (timeoutHandle) clearTimeout(timeoutHandle);
    }

    appState.activeAssessment = {
      id: newDocRef.id,
      ...payload,
      createdAt: new Date()
    };
    appState.activeAssessmentIntegrity = null;
    appState.selectedAnswers = {};
    appState.activeDomainId = 1;
    showToast("Penilaian berhasil disimpan dengan segel SHA-256 V2.");
    navigateTo("result", { force: true });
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
  } catch (err) {
    showToast(translateFirebaseError(err));
  } finally {
    appState.seedingQuestions = false;
    renderActivePage();
  }
}

/** Merender daftar editor opsi jawaban (2–5 pilihan) bersih tanpa kartu bersarang. */
function renderQuestionOptionsEditor() {
  const container = dom.qOptionsList;
  const rows = modalOptionsDraft.map((opt, idx) => {
    const row = document.createElement("div");
    row.className = "option-editor-item";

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
    labelInput.placeholder = "Contoh: Ya / Sebagian / Tidak";
    labelInput.value = opt.label;
    labelInput.addEventListener("input", (e) => {
      modalOptionsDraft[idx].label = e.target.value;
    });

    const scoreInput = document.createElement("input");
    scoreInput.type = "number";
    scoreInput.min = "0";
    scoreInput.max = "100";
    scoreInput.required = true;
    scoreInput.placeholder = "Skor (0–100)";
    scoreInput.value = String(opt.score);
    scoreInput.addEventListener("input", (e) => {
      modalOptionsDraft[idx].score = e.target.value;
    });

    grid.appendChild(labelInput);
    grid.appendChild(scoreInput);

    const descInput = document.createElement("input");
    descInput.type = "text";
    descInput.maxLength = 140;
    descInput.placeholder = "Keterangan singkat (opsional), mis. Diterapkan penuh & terdokumentasi";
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

/** Menutup modal editor tambah/ubah pertanyaan audit. */
function closeQuestionModal() {
  dom.questionModal.classList.add("hidden");
}

// =========================================================================
// NAVIGASI HALAMAN, ANIMASI HASIL & VERIFIKASI INTEGRITAS AKTIF
// =========================================================================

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

/** Berpindah antar halaman utama dan menahan perpindahan bila pengguna masih mengisi kuesioner. */
function navigateTo(route, options = {}) {
  if (route === "admin" && appState.profile?.role !== "admin") {
    route = "dashboard";
  }
  const hasUnsavedAnswers =
    appState.route === "questionnaire" &&
    route !== "questionnaire" &&
    !options.force &&
    Object.keys(appState.selectedAnswers || {}).length > 0;

  if (hasUnsavedAnswers) {
    const answeredCount = Object.keys(appState.selectedAnswers).length;
    openConfirmModal({
      title: "Tinggalkan Kuesioner?",
      message: `Anda sudah memilih ${answeredCount} jawaban yang belum disimpan. Yakin ingin keluar dari halaman kuesioner?`,
      confirmLabel: "Ya, Keluar",
      onConfirm: () => {
        appState.selectedAnswers = {};
        appState.activeDomainId = 1;
        appState.mobileDomainFilter = 0;
        navigateTo(route, { force: true });
      }
    });
    return;
  }

  if (route === "result" && !appState.activeAssessment && appState.history.length > 0) {
    appState.activeAssessment = appState.history[0];
    appState.activeAssessmentIntegrity = null;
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

/** Memverifikasi hash SHA-256 laporan yang sedang dibuka secara asinkron. */
async function ensureActiveAssessmentIntegrity() {
  const assessment = appState.activeAssessment;
  if (!assessment) {
    appState.activeAssessmentIntegrity = null;
    return;
  }
  if (appState.activeAssessmentIntegrity?.assessmentRef === assessment) {
    return;
  }
  const seq = ++integrityCheckSeq;
  try {
    const result = await verifyAssessmentIntegrity(assessment);
    if (seq !== integrityCheckSeq || appState.activeAssessment !== assessment) return;
    appState.activeAssessmentIntegrity = {
      assessmentRef: assessment,
      result
    };
    if (appState.route === "result") {
      const grouped = groupRecommendations(appState.activeAssessment);
      dom.viewResult.replaceChildren(renderResultView(appState, grouped, result));
      animateResultVisuals();
    }
  } catch {
    /* Jika Web Crypto tidak tersedia pada konteks HTTP non-localhost */
  }
}

/** Merender konten hanya untuk halaman yang sedang aktif menggunakan DOM nodes aman (tanpa innerHTML). */
function renderActivePage(options = {}) {
  if (!appState.user || !isUserEmailVerified(appState.user)) return;
  if (appState.route === "dashboard") {
    dom.viewDashboard.replaceChildren(renderDashboardView(appState));
  } else if (appState.route === "questionnaire") {
    dom.viewQuestionnaire.replaceChildren(
      renderQuestionnaireView(appState, { animateCards: options.animateCards !== false })
    );
  } else if (appState.route === "result") {
    const grouped = groupRecommendations(appState.activeAssessment);
    const cachedIntegrity =
      appState.activeAssessmentIntegrity?.assessmentRef === appState.activeAssessment
        ? appState.activeAssessmentIntegrity.result
        : null;
    dom.viewResult.replaceChildren(renderResultView(appState, grouped, cachedIntegrity));
    animateResultVisuals();
    if (!cachedIntegrity && appState.activeAssessment) {
      ensureActiveAssessmentIntegrity();
    }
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

// =========================================================================
// DELEGASI EVENT INTERAKSI & PENGIKAT EVENT STATIS
// =========================================================================

/** Menghitung daftar user dan rekap audit terfilter untuk Panel Admin & Ekspor PDF. */
function computeFilteredAdminData() {
  const allUsers = appState.adminUsers ?? [];
  const allAssessments = appState.adminAssessments ?? [];
  const queryText = String(appState.adminSearchQuery || "").trim().toLowerCase();
  const maturityFilter = appState.adminMaturityFilter || "Semua";
  const roleFilter = appState.adminRoleFilter || "Semua";
  const selectedUserId = appState.adminSelectedUserId || null;

  const usersById = new Map();
  for (const u of allUsers) {
    const uid = String(u.userId || u.id || "");
    if (uid) usersById.set(uid, u);
  }

  const filteredUsers = allUsers.filter((u) => {
    const uid = String(u.userId || u.id || "");
    const isAdmin = String(u.role || "").toLowerCase() === "admin";
    const matchesSelected = !selectedUserId || uid === selectedUserId;
    const matchesRole =
      roleFilter === "Semua" ||
      (roleFilter === "Admin" && isAdmin) ||
      (roleFilter === "Pengguna" && !isAdmin);
    const matchesSearch =
      !queryText ||
      String(u.nama || "").toLowerCase().includes(queryText) ||
      String(u.email || "").toLowerCase().includes(queryText) ||
      uid.toLowerCase().includes(queryText);
    return matchesSelected && matchesRole && matchesSearch;
  });

  const filteredAssessments = allAssessments.filter((row) => {
    const uid = String(row.userId || "");
    const profile = usersById.get(uid);
    const isAdmin = String(profile?.role || "").toLowerCase() === "admin";
    const metaLabel = getMaturityMeta(row.skorTotal).label;
    const shortCode = row.integrityHash ? formatVerificationCode(row.integrityHash).toLowerCase() : "";

    const matchesSelected = !selectedUserId || uid === selectedUserId;
    const matchesTier =
      maturityFilter === "Semua" ||
      metaLabel.toLowerCase() === maturityFilter.toLowerCase() ||
      String(row.tingkat || "").toLowerCase() === maturityFilter.toLowerCase();
    const matchesRole =
      roleFilter === "Semua" ||
      (roleFilter === "Admin" && isAdmin) ||
      (roleFilter === "Pengguna" && !isAdmin);
    const matchesSearch =
      !queryText ||
      String(row.userNama || "").toLowerCase().includes(queryText) ||
      uid.toLowerCase().includes(queryText) ||
      String(row.id || "").toLowerCase().includes(queryText) ||
      shortCode.includes(queryText) ||
      String(profile?.email || "").toLowerCase().includes(queryText);
    return matchesSelected && matchesTier && matchesRole && matchesSearch;
  });

  const hasActiveFilter =
    Boolean(queryText) ||
    maturityFilter !== "Semua" ||
    roleFilter !== "Semua" ||
    Boolean(selectedUserId);

  return { allUsers, allAssessments, filteredUsers, filteredAssessments, hasActiveFilter };
}

/** Menutup dialog pilih cakupan ekspor PDF Rekap Admin. */
function closeAdminExportModal() {
  dom.adminExportModal?.classList.add("hidden");
}

/** Merender lembar cetak A4 lengkap khusus Rekap Admin dan memicu dialog cetak/simpan PDF browser. */
function printAdminRecapPdf(useFiltered) {
  if (appState.profile?.role !== "admin" || !dom.adminPrintSheet) return;
  const { allUsers, allAssessments, filteredUsers, filteredAssessments } = computeFilteredAdminData();
  const targetAssessments = useFiltered ? filteredAssessments : allAssessments;
  const targetUsers = useFiltered ? filteredUsers : allUsers;
  const scopeLabel = useFiltered
    ? `Data Terfilter (${targetAssessments.length} dari ${allAssessments.length} laporan)`
    : `Semua User Terdaftar (${targetAssessments.length} laporan)`;

  dom.adminPrintSheet.replaceChildren(
    renderAdminRecapPrintSheet({
      adminName: appState.profile?.nama || appState.user?.email || "Administrator",
      scopeLabel,
      assessments: targetAssessments,
      users: targetUsers
    })
  );
  dom.adminPrintSheet.classList.remove("hidden");
  document.body.classList.add("printing-admin-recap");

  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    document.body.classList.remove("printing-admin-recap");
    dom.adminPrintSheet?.classList.add("hidden");
    dom.adminPrintSheet?.replaceChildren();
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);

  requestAnimationFrame(() => {
    window.print();
    // Cadangan pembersihan bila browser tertentu tidak memicu afterprint
    setTimeout(cleanup, 1200);
  });
}

/** Delegasi event klik untuk elemen dinamis di seluruh halaman aplikasi. */
async function handleAppClick(event) {
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const action = target.dataset.action;

  if (action === "start-assessment") {
    appState.selectedAnswers = {};
    appState.activeDomainId = 1;
    appState.mobileDomainFilter = 0;
    navigateTo("questionnaire");
  } else if (action === "goto-dashboard") {
    navigateTo("dashboard");
  } else if (action === "retry-history") {
    if (appState.user) subscribeUserHistory(appState.user.uid);
  } else if (action === "retry-questions") {
    subscribeQuestions();
  } else if (action === "retry-admin-recap") {
    subscribeAdminRecap();
  } else if (action === "retry-admin-users") {
    subscribeAdminUsers();
  } else if (action === "toggle-admin-filter") {
    appState.adminFilterMenuOpen = !appState.adminFilterMenuOpen;
    renderActivePage();
  } else if (action === "set-admin-maturity") {
    appState.adminMaturityFilter = target.dataset.value || "Semua";
    appState.adminFilterMenuOpen = false;
    renderActivePage();
  } else if (action === "set-admin-role") {
    appState.adminRoleFilter = target.dataset.value || "Semua";
    appState.adminFilterMenuOpen = false;
    renderActivePage();
  } else if (action === "select-admin-user") {
    const uid = target.dataset.uid || null;
    appState.adminSelectedUserId = appState.adminSelectedUserId === uid ? null : uid;
    renderActivePage();
  } else if (action === "clear-admin-selected-user") {
    appState.adminSelectedUserId = null;
    renderActivePage();
  } else if (action === "clear-admin-search") {
    appState.adminSearchQuery = "";
    renderActivePage();
  } else if (action === "reset-admin-filters") {
    appState.adminSearchQuery = "";
    appState.adminMaturityFilter = "Semua";
    appState.adminRoleFilter = "Semua";
    appState.adminSelectedUserId = null;
    appState.adminFilterMenuOpen = false;
    renderActivePage();
  } else if (action === "toggle-admin-users") {
    appState.adminUsersExpanded = !appState.adminUsersExpanded;
    renderActivePage();
  } else if (action === "open-assessment") {
    const found = appState.history.find((h) => h.id === target.dataset.id);
    if (found) {
      appState.activeAssessment = found;
      appState.activeAssessmentIntegrity = null;
      navigateTo("result");
    }
  } else if (action === "open-admin-assessment") {
    const found = appState.adminAssessments.find((h) => h.id === target.dataset.id);
    if (found) {
      appState.activeAssessment = found;
      appState.activeAssessmentIntegrity = null;
      navigateTo("result");
    }
  } else if (action === "copy-sha256") {
    const hash = target.dataset.hash || "";
    if (hash && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(hash);
        showToast("Sidik jari SHA-256 berhasil disalin.");
      } catch {
        showToast("Gagal menyalin ke papan klip.");
      }
    }
  } else if (action === "select-domain") {
    appState.activeDomainId = Number(target.dataset.domainId || 1);
    renderActivePage();
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else if (action === "select-mobile-domain") {
    appState.mobileDomainFilter = Number(target.dataset.domainId || 0);
    renderActivePage({ animateCards: false });
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else if (action === "select-admin-question-domain") {
    appState.adminQuestionDomainFilter = Number(target.dataset.domainId || 0);
    renderActivePage();
  } else if (action === "open-admin-export-pdf") {
    if (appState.profile?.role !== "admin") return;
    const { allAssessments, filteredAssessments, hasActiveFilter } = computeFilteredAdminData();
    if (!hasActiveFilter) {
      printAdminRecapPdf(false);
    } else if (dom.adminExportModal) {
      if (dom.adminExportModalMessage) {
        dom.adminExportModalMessage.textContent = `Filter rekap sedang aktif. Pilih apakah Anda ingin mengekspor hanya hasil terfilter (${filteredAssessments.length} laporan) atau seluruh hasil audit dari semua user terdaftar (${allAssessments.length} laporan).`;
      }
      if (dom.btnAdminExportFiltered) {
        dom.btnAdminExportFiltered.textContent = `Terfilter (${filteredAssessments.length})`;
      }
      if (dom.btnAdminExportAll) {
        dom.btnAdminExportAll.textContent = `Semua (${allAssessments.length})`;
      }
      dom.adminExportModal.classList.remove("hidden");
    } else {
      printAdminRecapPdf(false);
    }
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
    document.body.classList.remove("printing-admin-recap");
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
            appState.activeAssessmentIntegrity = null;
          }
          showToast("Riwayat penilaian berhasil dihapus.");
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

  dom.inputName?.addEventListener("input", () => {
    setAuthError("");
    setFieldError("name", "");
  });
  dom.inputEmail?.addEventListener("input", () => {
    setAuthError("");
    setFieldError("email", "");
  });
  dom.inputPassword?.addEventListener("input", () => {
    setAuthError("");
    setFieldError("password", "");
    updatePasswordChecklistUi();
  });
  dom.inputConfirmPassword?.addEventListener("input", () => {
    setAuthError("");
    setFieldError("confirm", "");
  });

  // Pencarian terpadu Admin dengan mempertahankan fokus & posisi kursor input
  dom.viewAdmin?.addEventListener("input", (e) => {
    const searchEl = e.target.closest("[data-admin-search='true']");
    if (!searchEl) return;
    const caretPos = searchEl.selectionStart ?? searchEl.value.length;
    appState.adminSearchQuery = searchEl.value;
    renderActivePage();
    const restored = document.getElementById("admin-search-input");
    if (restored) {
      restored.focus();
      try {
        restored.setSelectionRange(caretPos, caretPos);
      } catch {
        /* Abaikan pada browser yang menolak selectionRange di type=search */
      }
    }
  });

  document.addEventListener("click", (e) => {
    if (appState.adminFilterMenuOpen && !e.target.closest(".admin-filter-wrap")) {
      appState.adminFilterMenuOpen = false;
      if (appState.route === "admin") renderActivePage();
    }
  });

  dom.authForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    setAuthError("");
    setAuthSessionNotice("");
    clearAllFieldErrors();

    const email = dom.inputEmail.value.trim().toLowerCase();
    const password = dom.inputPassword.value;
    const confirmPassword = dom.inputConfirmPassword?.value || "";
    const nama = dom.inputName.value.trim();
    const isRegister = appState.authMode === "register";

    let hasInvalidField = false;
    if (isRegister && !isValidFullName(nama)) {
      setFieldError("name", "Nama lengkap minimal 2 huruf tanpa angka/simbol acak (contoh: Budi Santoso).");
      hasInvalidField = true;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFieldError("email", "Format email belum benar. Contoh: budi.santoso@gmail.com.");
      hasInvalidField = true;
    }
    if (isRegister) {
      const policy = evaluatePasswordPolicy(password);
      if (!policy.isValid) {
        setFieldError(
          "password",
          "Gunakan minimal 8 karakter dengan huruf besar, huruf kecil, dan angka (contoh: Verisaka2026)."
        );
        hasInvalidField = true;
      }
      if (confirmPassword !== password || !confirmPassword) {
        setFieldError("confirm", "Konfirmasi kata sandi harus sama persis dengan kata sandi di atas.");
        hasInvalidField = true;
      }
    } else if (password.length < 6) {
      setFieldError("password", "Masukkan kata sandi akun Anda (minimal 6 karakter).");
      hasInvalidField = true;
    }

    if (hasInvalidField) return;

    setAuthBusy(true);
    try {
      if (appState.authMode === "register") {
        pendingRegisterName = nama;
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        try {
          await updateProfile(cred.user, { displayName: nama });
        } catch {
          /* Opsional */
        }
        try {
          await sendEmailVerification(cred.user);
          startVerifyResendCooldown(60);
          setVerifyFeedback(
            "Tautan verifikasi telah dikirim ke kotak masuk Anda. Periksa juga folder spam jika belum muncul.",
            "success"
          );
        } catch (verifyErr) {
          setVerifyFeedback(
            `Akun dibuat, namun pengiriman awal tautan terkendala: ${translateFirebaseError(verifyErr)}`,
            "error"
          );
        }
        showToast("Pendaftaran berhasil! Silakan verifikasi email Anda.");
      } else {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        if (isUserEmailVerified(cred.user)) {
          showToast("Berhasil masuk.");
        } else {
          setVerifyFeedback(
            "Email akun Anda belum terverifikasi. Buka tautan verifikasi atau kirim ulang tautan baru.",
            "info"
          );
        }
      }
    } catch (err) {
      pendingRegisterName = "";
      setAuthError(translateFirebaseError(err));
      setAuthBusy(false);
    }
  });

  dom.btnGoogleSignIn.addEventListener("click", async () => {
    setAuthError("");
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast("Berhasil masuk dengan akun Google.");
    } catch (err) {
      setAuthError(translateFirebaseError(err));
      setAuthBusy(false);
    }
  });

  // Tombol Lupa Kata Sandi & Modal Reset Password (cooldown 60 detik + pesan netral anti-enumerasi)
  const openResetModal = () => {
    if (dom.inputResetEmail) {
      dom.inputResetEmail.value = dom.inputEmail.value.trim();
    }
    setResetFeedback("");
    updateResetSubmitButton();
    dom.resetPasswordModal?.classList.remove("hidden");
  };
  const closeResetModal = () => {
    if (isSendingReset) return;
    dom.resetPasswordModal?.classList.add("hidden");
  };
  dom.btnForgotPassword?.addEventListener("click", openResetModal);
  dom.btnCloseResetModal?.addEventListener("click", closeResetModal);
  dom.btnCancelReset?.addEventListener("click", closeResetModal);
  dom.resetPasswordModal?.addEventListener("click", (e) => {
    if (e.target === dom.resetPasswordModal) closeResetModal();
  });
  dom.resetPasswordForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isSendingReset || resetPasswordCooldown > 0) return;
    const targetEmail = (dom.inputResetEmail?.value || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setResetFeedback("Masukkan alamat email yang valid.", "error");
      return;
    }

    isSendingReset = true;
    setResetFeedback("");
    updateResetSubmitButton();
    try {
      await sendPasswordResetEmail(auth, targetEmail);
      setResetFeedback(NEUTRAL_PASSWORD_RESET_MESSAGE, "success");
      startResetPasswordCooldown(60);
    } catch (err) {
      const code = err?.code || "";
      if (
        code === "auth/user-not-found" ||
        code === "auth/invalid-credential" ||
        code === "auth/invalid-login-credentials"
      ) {
        setResetFeedback(NEUTRAL_PASSWORD_RESET_MESSAGE, "success");
        startResetPasswordCooldown(60);
      } else {
        setResetFeedback(translateFirebaseError(err), "error");
      }
    } finally {
      isSendingReset = false;
      updateResetSubmitButton();
    }
  });

  // Tombol pada layar Verifikasi Email Diperlukan
  dom.btnVerifyCheck?.addEventListener("click", async () => {
    const user = auth.currentUser;
    if (!user) {
      setVerifyFeedback("Sesi login tidak ditemukan. Silakan masuk kembali.", "error");
      return;
    }
    dom.btnVerifyCheck.disabled = true;
    dom.btnVerifyCheck.textContent = "Memeriksa status verifikasi...";
    setVerifyFeedback("");
    try {
      await user.reload();
      const refreshed = auth.currentUser;
      if (isUserEmailVerified(refreshed)) {
        await refreshed.getIdToken(true);
        showToast("Email berhasil diverifikasi! Membuka Dashboard...");
        await enterVerifiedApp(refreshed);
      } else {
        setVerifyFeedback(
          "Email Anda belum terverifikasi. Silakan buka tautan di kotak masuk atau folder spam lalu coba lagi.",
          "error"
        );
      }
    } catch (err) {
      setVerifyFeedback(translateFirebaseError(err), "error");
    } finally {
      dom.btnVerifyCheck.disabled = false;
      dom.btnVerifyCheck.textContent = "Saya Sudah Verifikasi";
    }
  });

  dom.btnVerifyResend?.addEventListener("click", async () => {
    const user = auth.currentUser;
    if (!user || verifyResendCooldown > 0) return;
    dom.btnVerifyResend.disabled = true;
    dom.btnVerifyResend.textContent = "Mengirim ulang tautan...";
    setVerifyFeedback("");
    try {
      await sendEmailVerification(user);
      startVerifyResendCooldown(60);
      setVerifyFeedback(
        `Tautan verifikasi baru telah dikirim ke ${user.email || "email Anda"}.`,
        "success"
      );
    } catch (err) {
      setVerifyFeedback(translateFirebaseError(err), "error");
      updateVerifyResendButton();
    }
  });

  dom.btnVerifyLogout?.addEventListener("click", async () => {
    idleGuard.pendingTimeoutNotice = false;
    stopIdleSessionGuard();
    stopAllListeners();
    pendingRegisterName = "";
    startVerifyResendCooldown(0);
    setVerifyFeedback("");
    await signOut(auth);
    showToast("Anda telah keluar.");
  });

  dom.btnLogout.addEventListener("click", async () => {
    idleGuard.pendingTimeoutNotice = false;
    stopIdleSessionGuard();
    stopAllListeners();
    pendingRegisterName = "";
    await signOut(auth);
    showToast("Anda telah keluar.");
  });

  // Tombol modal peringatan sesi idle 1 menit & pelacak interaksi global
  dom.btnIdleStay?.addEventListener("click", () => {
    resetIdleActivityTimer(true);
  });
  dom.btnIdleLogout?.addEventListener("click", () => {
    triggerIdleLogout(false);
  });

  const handleGlobalInteraction = () => {
    resetIdleActivityTimer(false);
  };
  ["pointerdown", "keydown", "click", "touchstart", "scroll"].forEach((evtName) => {
    window.addEventListener(evtName, handleGlobalInteraction, { passive: true });
  });
  window.addEventListener(
    "mousemove",
    () => {
      const now = Date.now();
      if (now - idleGuard.lastThrottledMoveAt >= ACTIVITY_THROTTLE_MS) {
        idleGuard.lastThrottledMoveAt = now;
        resetIdleActivityTimer(false);
      }
    },
    { passive: true }
  );
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) evaluateIdleSession();
  });
  window.addEventListener("focus", () => {
    evaluateIdleSession();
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

  const openAboutModal = () => {
    dom.aboutModal?.classList.remove("hidden");
  };
  const closeAboutModal = () => {
    dom.aboutModal?.classList.add("hidden");
  };
  dom.btnAuthAbout?.addEventListener("click", openAboutModal);
  dom.btnTopbarAbout?.addEventListener("click", openAboutModal);
  dom.btnCloseAboutModal?.addEventListener("click", closeAboutModal);
  dom.btnAboutOk?.addEventListener("click", closeAboutModal);
  dom.aboutModal?.addEventListener("click", (e) => {
    if (e.target === dom.aboutModal) closeAboutModal();
  });

  dom.btnCloseAdminExportModal?.addEventListener("click", closeAdminExportModal);
  dom.btnAdminExportCancel?.addEventListener("click", closeAdminExportModal);
  dom.adminExportModal?.addEventListener("click", (e) => {
    if (e.target === dom.adminExportModal) closeAdminExportModal();
  });
  dom.btnAdminExportFiltered?.addEventListener("click", () => {
    closeAdminExportModal();
    printAdminRecapPdf(true);
  });
  dom.btnAdminExportAll?.addEventListener("click", () => {
    closeAdminExportModal();
    printAdminRecapPdf(false);
  });

  // Sinkronkan mode tampilan Mobile vs Desktop otomatis bila ukuran jendela melewati batas 820px
  const handleViewportModeChange = (evt) => {
    const nextMobile = Boolean(evt.matches);
    if (appState.isMobileViewport !== nextMobile) {
      appState.isMobileViewport = nextMobile;
      if (appState.route === "questionnaire" || appState.route === "admin") {
        renderActivePage({ animateCards: false });
      }
    }
  };
  if (typeof mobileMediaQuery.addEventListener === "function") {
    mobileMediaQuery.addEventListener("change", handleViewportModeChange);
  } else if (typeof mobileMediaQuery.addListener === "function") {
    mobileMediaQuery.addListener(handleViewportModeChange);
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (idleGuard.warningVisible) {
        resetIdleActivityTimer(true);
      } else if (dom.adminExportModal && !dom.adminExportModal.classList.contains("hidden")) {
        closeAdminExportModal();
      } else if (dom.resetPasswordModal && !dom.resetPasswordModal.classList.contains("hidden") && !isSendingReset) {
        dom.resetPasswordModal.classList.add("hidden");
      } else if (dom.aboutModal && !dom.aboutModal.classList.contains("hidden")) {
        closeAboutModal();
      } else if (!dom.confirmModal.classList.contains("hidden")) {
        closeConfirmModal();
      } else if (!dom.questionModal.classList.contains("hidden")) {
        closeQuestionModal();
      }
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
    } catch (err) {
      dom.questionFormError.textContent = translateFirebaseError(err);
      dom.questionFormError.classList.remove("hidden");
    } finally {
      dom.btnSaveQuestion.disabled = false;
    }
  });
}

/** Membuka shell utama aplikasi dan mengaktifkan listener real-time setelah pengguna terverifikasi. */
async function enterVerifiedApp(firebaseUser) {
  if (verifiedSessionUid === firebaseUser.uid && activeListeners.profile) {
    return;
  }
  verifiedSessionUid = firebaseUser.uid;
  appState.user = firebaseUser;
  setAuthSessionNotice("");
  const explicitName = pendingRegisterName;
  pendingRegisterName = "";

  try {
    appState.profile = await ensureUserProfile(firebaseUser, explicitName);
  } catch (err) {
    appState.profile = {
      userId: firebaseUser.uid,
      nama: explicitName || firebaseUser.displayName || firebaseUser.email || "Pengguna",
      email: firebaseUser.email || "",
      role: "pengguna"
    };
    showToast(translateFirebaseError(err));
  }

  syncHeaderUi();
  dom.authView.classList.add("hidden");
  dom.verifyEmailView?.classList.add("hidden");
  dom.appShell.classList.remove("hidden");
  navigateTo("dashboard", { force: true });

  // Aktifkan seluruh listener real-time terisolasi dan penjaga sesi idle 1 menit
  startIdleSessionGuard();
  subscribeUserProfile(firebaseUser.uid);
  subscribeQuestions();
  subscribeUserHistory(firebaseUser.uid);
  if (appState.profile?.role === "admin") {
    subscribeAdminRecap();
    subscribeAdminUsers();
  }
}

/** Pemantau sesi autentikasi Firebase utama dengan penahanan verifikasi email dan auto-logout idle 1 menit. */
function initAuthListener() {
  onAuthStateChanged(auth, async (firebaseUser) => {
    dom.bootScreen.classList.add("hidden");
    setAuthBusy(false);

    if (!firebaseUser) {
      const showTimeoutMsg = idleGuard.pendingTimeoutNotice;
      idleGuard.pendingTimeoutNotice = false;
      verifiedSessionUid = null;
      stopIdleSessionGuard();
      stopAllListeners();
      closeAllModals();

      appState.user = null;
      appState.profile = null;
      appState.history = [];
      appState.adminAssessments = [];
      appState.adminUsers = [];
      appState.adminSearchQuery = "";
      appState.adminMaturityFilter = "Semua";
      appState.adminRoleFilter = "Semua";
      appState.adminSelectedUserId = null;
      appState.adminFilterMenuOpen = false;
      appState.activeAssessment = null;
      appState.activeAssessmentIntegrity = null;
      appState.selectedAnswers = {};
      dom.appShell.classList.add("hidden");
      dom.verifyEmailView?.classList.add("hidden");
      dom.authView.classList.remove("hidden");
      setAuthSessionNotice(showTimeoutMsg ? SESSION_TIMEOUT_NOTICE : "");
      return;
    }

    if (!isUserEmailVerified(firebaseUser)) {
      verifiedSessionUid = null;
      stopAllListeners();
      appState.user = firebaseUser;
      appState.profile = null;
      if (dom.verifyEmailTarget) {
        dom.verifyEmailTarget.textContent = firebaseUser.email || "-";
      }
      updateVerifyResendButton();
      dom.appShell.classList.add("hidden");
      dom.authView.classList.add("hidden");
      dom.verifyEmailView?.classList.remove("hidden");
      startIdleSessionGuard();
      return;
    }

    await enterVerifiedApp(firebaseUser);
  });
}

bindStaticEvents();
initAuthListener();
