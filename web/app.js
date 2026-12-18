/**
 * ============================================================================
 * VERISAKA — Pengendali Utama SPA Web Murni (Controller & State Orchestrator)
 * ============================================================================
 * Peran Modul     : Mengoordinasikan siklus autentikasi (Email+Sandi & Google,
 *                   gerbang verifikasi email, reset sandi anti-enumerasi, dan
 *                   idle guard 15 menit), listener real-time Firestore berbatas
 *                   kuota, Hash URL Router, auto-save draft + guard beforeunload,
 *                   modal konfirmasi final sebelum penyegelan SHA-256 V2, serta
 *                   sinkronisasi batch 20 soal baru untuk Admin.
 * Keterkaitan     : Menghubungkan `firebase-config.js`, `data-scoring.js`,
 *                   `ui-render.js`, dan seluruh utilitas pada `web/js/`.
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
  patchQuestionnaireSelection,
  renderAdminRecapPrintSheet,
  renderAdminView,
  renderDashboardView,
  renderQuestionnaireView,
  renderResultView
} from "./ui-render.js";
import {
  buildHashRoute,
  clearAllSessionActivity,
  clearQuizDraft,
  clearSessionLastActivity,
  evaluatePersistedIdleState,
  loadQuizDraft,
  loadSessionLastActivity,
  parseHashRoute,
  saveQuizDraft,
  saveSessionLastActivity,
  syncBrowserHash
} from "./js/draft-router.js";
import { checkIcon, copyIcon, eyeIcon, eyeOffIcon } from "./js/dom-utils.js";
import { closeAccessibleModal, openAccessibleModal } from "./js/modal-focus.js";
import { initNetworkBanner, initThemeManager } from "./js/theme-network.js";

const NEUTRAL_PASSWORD_RESET_MESSAGE =
  "Jika alamat email terdaftar, tautan pengaturan ulang kata sandi telah dikirim ke kotak masuk Anda.";
const SESSION_TIMEOUT_NOTICE =
  "Sesi Anda berakhir otomatis setelah 15 menit tanpa aktivitas demi keamanan akun. Draft kuesioner di tab ini tetap tersimpan saat Anda masuk kembali.";

const LIMIT_QUESTIONS = 50;
const LIMIT_USER_ASSESSMENTS = 50;
const LIMIT_ADMIN_ASSESSMENTS = 100;
const LIMIT_ADMIN_USERS = 200;

/** Kebijakan batas idle Web: 15 menit (peringatan 60 detik pada menit ke-14). */
const SESSION_IDLE_TIMEOUT_MS = 900_000;
const SESSION_IDLE_WARNING_MS = 840_000;
const ACTIVITY_THROTTLE_MS = 800;
const ACTIVITY_PERSIST_THROTTLE_MS = 1000;

const mobileMediaQuery =
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(max-width: 1023px)")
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
  quizUnansweredOnly: false,
  adminQuestionDomainFilter: 0,
  isMobileViewport: Boolean(mobileMediaQuery.matches),

  questions: [],
  usingStarterFallback: true,
  questionsLoading: false,
  questionsError: null,

  selectedAnswers: {},
  highlightedQuestionId: null,
  submittingAssessment: false,
  activeAssessment: null,
  activeAssessmentIntegrity: null,
  resultRecFilter: "all",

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
  offlineBanner: document.getElementById("offline-banner"),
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

  btnAuthThemeToggle: document.getElementById("btn-auth-theme-toggle"),
  btnVerifyThemeToggle: document.getElementById("btn-verify-theme-toggle"),
  btnThemeToggle: document.getElementById("btn-theme-toggle"),

  resetPasswordModal: document.getElementById("reset-password-modal"),
  resetPasswordForm: document.getElementById("reset-password-form"),
  inputResetEmail: document.getElementById("input-reset-email"),
  resetPasswordFeedback: document.getElementById("reset-password-feedback"),
  btnCloseResetModal: document.getElementById("btn-close-reset-modal"),
  btnCancelReset: document.getElementById("btn-cancel-reset"),
  btnSendReset: document.getElementById("btn-send-reset"),

  topbarBreadcrumbPage: document.getElementById("topbar-breadcrumb-page"),
  headerUserAvatar: document.getElementById("header-user-avatar"),
  headerUserName: document.getElementById("header-user-name"),
  headerUserRole: document.getElementById("header-user-role"),
  navAdminDesktop: document.getElementById("nav-admin-desktop"),
  navAdminMobile: document.getElementById("nav-admin-mobile"),
  btnLogout: document.getElementById("btn-logout"),

  btnMobileAccount: document.getElementById("btn-mobile-account"),
  mobileAccountInitials: document.getElementById("mobile-account-initials"),
  mobileAccountShort: document.getElementById("mobile-account-short"),
  mobileAccountSheet: document.getElementById("mobile-account-sheet"),
  sheetAvatarInitials: document.getElementById("sheet-avatar-initials"),
  sheetProfileName: document.getElementById("sheet-profile-name"),
  sheetProfileSub: document.getElementById("sheet-profile-sub"),
  btnCloseMobileSheet: document.getElementById("btn-close-mobile-sheet"),
  btnSheetAbout: document.getElementById("btn-sheet-about"),
  btnSheetLogout: document.getElementById("btn-sheet-logout"),
  themeChoiceButtons: Array.from(document.querySelectorAll("[data-theme-choice]")),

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
let pendingDeepLinkAssessmentId = null;
let adminSearchTimer = null;
let copyFeedbackTimer = null;
let isIntentionalLogout = false;

/** Registry listener real-time Firestore agar selalu bersih saat logout atau perubahan peran. */
const activeListeners = {
  profile: null,
  questions: null,
  history: null,
  adminRecap: null,
  adminUsers: null
};

/** State penjaga sesi idle 15 menit (peringatan 60 detik di menit ke-14). */
const idleGuard = {
  active: false,
  uid: null,
  warningVisible: false,
  lastActivityAt: Date.now(),
  lastPersistedAt: 0,
  lastThrottledMoveAt: 0,
  intervalId: null,
  loggingOut: false,
  pendingTimeoutNotice: false
};

// =========================================================================
// VERIFIKASI EMAIL, RESET SANDI & UTILITAS UI FORM AUTENTIKASI
// =========================================================================

function isUserEmailVerified(firebaseUser) {
  return Boolean(firebaseUser && firebaseUser.emailVerified === true);
}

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

function showToast(message) {
  if (!dom.toastContainer) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  dom.toastContainer.appendChild(el);
  setTimeout(() => {
    el.classList.add("toast-leave");
    setTimeout(() => el.remove(), 220);
  }, 3200);
}

function openConfirmModal({
  title,
  message,
  confirmLabel = "Hapus",
  confirmTone = "danger",
  onConfirm
}) {
  dom.confirmModalTitle.textContent = title;
  dom.confirmModalMessage.textContent = message;
  dom.btnConfirmOk.textContent = confirmLabel;
  dom.btnConfirmOk.classList.toggle("btn-primary", confirmTone === "primary");
  dom.btnConfirmOk.classList.toggle("btn-danger", confirmTone !== "primary");
  dom.btnConfirmOk.disabled = false;
  pendingConfirmAction = onConfirm;
  openAccessibleModal(dom.confirmModal, {
    initialFocusEl: confirmTone === "primary" ? dom.btnConfirmOk : dom.btnConfirmCancel,
    onEscape: closeConfirmModal
  });
}

function closeConfirmModal() {
  pendingConfirmAction = null;
  closeAccessibleModal(dom.confirmModal);
}

function setAuthError(message) {
  if (!message) {
    dom.authError.textContent = "";
    dom.authError.classList.add("hidden");
  } else {
    dom.authError.textContent = message;
    dom.authError.classList.remove("hidden");
  }
}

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
// PENJAGA SESI IDLE 15 MENIT (AUTO-LOGOUT + AUTO-SAVE DRAFT)
// =========================================================================

/** Menghitung inisial 2 huruf konsisten dari nama lengkap atau email pengguna. */
function getProfileInitials(nameOrEmail) {
  const clean = String(nameOrEmail || "").trim();
  if (!clean) return "VS";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

/** Mengambil nama panggilan singkat (kata pertama) untuk tombol akun mobile. */
function getShortFirstName(nameOrEmail) {
  const clean = String(nameOrEmail || "").trim();
  if (!clean) return "Akun";
  const firstToken = clean.split(/\s+/)[0] || clean;
  if (firstToken.includes("@")) {
    return firstToken.split("@")[0] || "Akun";
  }
  return firstToken;
}

/** Menggulir tab/chip pilar mobile yang aktif agar otomatis berada di tengah viewport. */
function scrollActiveChipIntoView(containerEl) {
  if (!containerEl) return;
  requestAnimationFrame(() => {
    const activeChip = containerEl.querySelector(".mq-chip-row .mq-chip.active");
    if (!activeChip || typeof activeChip.scrollIntoView !== "function") return;
    const prefersReduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    activeChip.scrollIntoView({
      inline: "center",
      block: "nearest",
      behavior: prefersReduced ? "auto" : "smooth"
    });
  });
}

function openMobileAccountSheet() {
  if (!dom.mobileAccountSheet) return;
  dom.btnMobileAccount?.setAttribute("aria-expanded", "true");
  openAccessibleModal(dom.mobileAccountSheet, {
    initialFocusEl: dom.btnCloseMobileSheet,
    onEscape: () => closeMobileAccountSheet()
  });
}

function closeMobileAccountSheet(options = {}) {
  if (!dom.mobileAccountSheet) return;
  dom.btnMobileAccount?.setAttribute("aria-expanded", "false");
  closeAccessibleModal(dom.mobileAccountSheet, options);
}

async function performManualLogout() {
  isIntentionalLogout = true;
  try {
    if (appState.user?.uid) {
      clearQuizDraft(appState.user.uid);
      clearSessionLastActivity(appState.user.uid);
    }
    clearAllSessionActivity();
    idleGuard.pendingTimeoutNotice = false;
    stopIdleSessionGuard();
    stopAllListeners();
    pendingRegisterName = "";
    await signOut(auth);
    showToast("Anda telah keluar.");
  } finally {
    isIntentionalLogout = false;
  }
}

function requestLogoutConfirmation() {
  const draftCount = Object.keys(appState.selectedAnswers || {}).length;
  const message =
    draftCount > 0
      ? `Anda memiliki ${draftCount} jawaban draft yang belum dikirim. Keluar sekarang akan mengakhiri sesi dan menghapus draft tersebut.`
      : "Anda akan keluar dari sesi VERISAKA pada perangkat ini dan perlu masuk kembali untuk mengakses data audit.";
  openConfirmModal({
    title: "Keluar dari Akun?",
    message,
    confirmLabel: "Keluar",
    onConfirm: performManualLogout
  });
}

function closeAllModals() {
  closeConfirmModal();
  closeQuestionModal();
  closeAdminExportModal();
  closeMobileAccountSheet({ restoreFocus: false });
  closeAccessibleModal(dom.aboutModal, { restoreFocus: false });
  closeAccessibleModal(dom.resetPasswordModal, { restoreFocus: false });
  closeAccessibleModal(dom.idleWarningModal, { restoreFocus: false });
  idleGuard.warningVisible = false;
}

function resetIdleActivityTimer(force = false) {
  if (!idleGuard.active) return;
  if (!force && idleGuard.warningVisible) return;
  const now = Date.now();
  idleGuard.lastActivityAt = now;
  const activeUid = idleGuard.uid || appState.user?.uid;
  if (activeUid && (force || now - idleGuard.lastPersistedAt >= ACTIVITY_PERSIST_THROTTLE_MS)) {
    saveSessionLastActivity(activeUid, now);
    idleGuard.lastPersistedAt = now;
  }
  if (idleGuard.warningVisible) {
    idleGuard.warningVisible = false;
    closeAccessibleModal(dom.idleWarningModal);
  }
}

async function triggerIdleLogout(showTimeoutNotice = true, uidOverride = null) {
  if (idleGuard.loggingOut) return;
  idleGuard.loggingOut = true;
  idleGuard.pendingTimeoutNotice = Boolean(showTimeoutNotice);
  const targetUid = uidOverride || idleGuard.uid || appState.user?.uid || null;
  // Pastikan draft terakhir tersimpan ke sessionStorage sebelum keluar karena idle
  if (targetUid && Object.keys(appState.selectedAnswers || {}).length > 0) {
    saveQuizDraft(targetUid, appState.selectedAnswers);
  }
  if (targetUid) {
    clearSessionLastActivity(targetUid);
  }
  clearAllSessionActivity();
  stopIdleSessionGuard();
  stopAllListeners();
  closeAllModals();
  pendingRegisterName = "";
  startVerifyResendCooldown(0);
  setVerifyFeedback("");
  try {
    await signOut(auth);
  } catch {
    /* Tetap kembali ke layar masuk bila token sudah berakhir di klien */
  } finally {
    idleGuard.loggingOut = false;
  }
}

function evaluateIdleSession() {
  if (!idleGuard.active || idleGuard.loggingOut) return;
  const status = evaluatePersistedIdleState(
    idleGuard.lastActivityAt,
    Date.now(),
    SESSION_IDLE_TIMEOUT_MS,
    SESSION_IDLE_WARNING_MS
  );

  if (status.expired) {
    triggerIdleLogout(true);
    return;
  }

  if (status.warning) {
    const secsLeft = Math.max(1, Math.min(60, Math.ceil(status.remainingMs / 1000)));
    if (dom.idleCountdownSec) {
      dom.idleCountdownSec.textContent = String(secsLeft);
    }
    if (!idleGuard.warningVisible) {
      idleGuard.warningVisible = true;
      openAccessibleModal(dom.idleWarningModal, {
        initialFocusEl: dom.btnIdleStay,
        onEscape: () => resetIdleActivityTimer(true)
      });
    }
  } else if (idleGuard.warningVisible) {
    idleGuard.warningVisible = false;
    closeAccessibleModal(dom.idleWarningModal);
  }
}

function startIdleSessionGuard(uid = null, persistedLastActivityAt = null) {
  const now = Date.now();
  const activeUid = uid || appState.user?.uid || null;
  idleGuard.active = true;
  idleGuard.uid = activeUid;
  idleGuard.warningVisible = false;
  if (Number.isFinite(persistedLastActivityAt) && persistedLastActivityAt > 0) {
    idleGuard.lastActivityAt = Math.min(Math.floor(persistedLastActivityAt), now);
    idleGuard.lastPersistedAt = idleGuard.lastActivityAt;
  } else {
    idleGuard.lastActivityAt = now;
    idleGuard.lastPersistedAt = now;
    if (activeUid) {
      saveSessionLastActivity(activeUid, now);
    }
  }
  closeAccessibleModal(dom.idleWarningModal, { restoreFocus: false });
  if (idleGuard.intervalId) {
    clearInterval(idleGuard.intervalId);
  }
  idleGuard.intervalId = setInterval(evaluateIdleSession, 1000);
  evaluateIdleSession();
}

function stopIdleSessionGuard() {
  idleGuard.active = false;
  idleGuard.uid = null;
  idleGuard.warningVisible = false;
  idleGuard.lastPersistedAt = 0;
  if (idleGuard.intervalId) {
    clearInterval(idleGuard.intervalId);
    idleGuard.intervalId = null;
  }
  closeAccessibleModal(dom.idleWarningModal, { restoreFocus: false });
}

function setAuthBusy(busy) {
  dom.btnAuthSubmit.disabled = busy;
  dom.btnGoogleSignIn.disabled = busy;
}

const DEFAULT_FIELD_HINTS = {
  name: "Gunakan nama asli (minimal 2 huruf, tanpa angka/simbol acak).",
  email: "",
  password: "",
  confirm: "Harus sama persis dengan kata sandi di atas."
};

function setFieldError(fieldKey, errorMessage) {
  const map = {
    name: { wrap: dom.fieldNameWrap, hint: dom.hintName },
    email: { wrap: dom.fieldEmailWrap, hint: dom.hintEmail },
    password: { wrap: dom.fieldPasswordWrap, hint: dom.hintPassword },
    confirm: { wrap: dom.fieldConfirmWrap, hint: dom.hintConfirm }
  };
  const entry = map[fieldKey];
  if (!entry) return;
  entry.wrap?.classList.remove("has-valid");
  entry.hint?.classList.remove("valid");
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

function clearAllFieldErrors() {
  setFieldError("name", "");
  setFieldError("email", "");
  setFieldError("password", "");
  setFieldError("confirm", "");
}

/** Mengatur visibilitas kata sandi secara aman beserta ikon mata/mata-coret dan aria-pressed. */
function setPasswordVisibility(visible) {
  if (!dom.inputPassword || !dom.btnTogglePassword) return;
  const show = Boolean(visible);
  dom.inputPassword.type = show ? "text" : "password";
  dom.btnTogglePassword.setAttribute("aria-pressed", show ? "true" : "false");
  dom.btnTogglePassword.setAttribute(
    "aria-label",
    show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
  );
  dom.btnTogglePassword.replaceChildren(show ? eyeOffIcon() : eyeIcon());
}

/** Memberikan umpan balik kecocokan konfirmasi kata sandi secara langsung pada mode Daftar. */
function updateConfirmPasswordFeedback() {
  if (appState.authMode !== "register" || !dom.inputConfirmPassword || !dom.hintConfirm) return;
  const pw = dom.inputPassword?.value || "";
  const confirm = dom.inputConfirmPassword.value || "";
  if (!confirm) {
    setFieldError("confirm", "");
    return;
  }
  if (confirm === pw) {
    dom.fieldConfirmWrap?.classList.remove("has-error");
    dom.fieldConfirmWrap?.classList.add("has-valid");
    dom.hintConfirm.textContent = "Kata sandi cocok.";
    dom.hintConfirm.classList.remove("error", "hidden");
    dom.hintConfirm.classList.add("valid");
  } else {
    dom.fieldConfirmWrap?.classList.remove("has-valid");
    dom.fieldConfirmWrap?.classList.add("has-error");
    dom.hintConfirm.textContent = "Belum sama dengan kata sandi di atas.";
    dom.hintConfirm.classList.remove("valid", "hidden");
    dom.hintConfirm.classList.add("error");
  }
}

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

function setAuthMode(mode) {
  appState.authMode = mode;
  const isRegister = mode === "register";
  setPasswordVisibility(false);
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
    ? "Minimal 8 karakter kombinasi"
    : "Masukkan kata sandi akun Anda";
  if (dom.authModeHelper) {
    dom.authModeHelper.textContent = isRegister
      ? "Isi data diri dengan benar. Tautan verifikasi akan dikirim ke email Anda."
      : "Masuk dengan akun email terverifikasi atau akun Google Anda.";
  }
  dom.btnAuthSubmit.textContent = isRegister ? "Daftar Akun" : "Masuk";
  setAuthError("");
  setAuthSessionNotice("");
  clearAllFieldErrors();
  updatePasswordChecklistUi();
}

// =========================================================================
// SINKRONISASI DATA FIRESTORE (PROFIL, SOAL, RIWAYAT, REKAP & AKUN ADMIN)
// =========================================================================

function stopListener(key) {
  const unsub = activeListeners[key];
  if (typeof unsub === "function") {
    try {
      unsub();
    } catch {
      /* Abaikan */
    }
  }
  activeListeners[key] = null;
}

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

function stopAllListeners() {
  stopListener("profile");
  stopListener("questions");
  stopListener("history");
  stopAdminListeners();
}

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
    const nextEmail =
      normalizedEmail && existingEmail !== normalizedEmail ? safeEmail : existing.email || safeEmail;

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
        /* Tetap pakai profil lokal jika update opsional terkendala jaringan */
      }
      return { ...existing, nama: nextName, email: nextEmail };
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
            navigateTo("dashboard", { force: true, replaceHash: true });
            return;
          }
        }
        renderActivePage();
      }
    },
    () => {
      /* Pertahankan profil lokal saat koneksi terputus sementara */
    }
  );
}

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
      // Bersihkan draft untuk soal yang sudah dihapus atau opsi jawabannya sudah berubah
      const questionMap = new Map(appState.questions.map((q) => [q.id, q]));
      let draftTrimmed = false;
      for (const [qId, savedChoice] of Object.entries(appState.selectedAnswers || {})) {
        const activeQuestion = questionMap.get(qId);
        if (!activeQuestion) {
          delete appState.selectedAnswers[qId];
          draftTrimmed = true;
          continue;
        }
        const activeOpts = resolveQuestionOptions(activeQuestion);
        const choiceKey = typeof savedChoice === "object" ? savedChoice?.key : savedChoice;
        const choiceLabel = typeof savedChoice === "object" ? savedChoice?.label : savedChoice;
        const stillValid = activeOpts.some(
          (opt) => (choiceKey && opt.key === choiceKey) || (choiceLabel && opt.label === choiceLabel)
        );
        if (!stillValid) {
          delete appState.selectedAnswers[qId];
          draftTrimmed = true;
        }
      }
      if (draftTrimmed && appState.user?.uid) {
        saveQuizDraft(appState.user.uid, appState.selectedAnswers);
      }

      appState.questionsLoading = false;
      appState.questionsError = null;
      renderActivePage();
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

function applyUserHistorySnapshot(items) {
  appState.history = items;
  appState.historyLoading = false;
  appState.historyError = null;

  if (pendingDeepLinkAssessmentId) {
    const deepMatch = items.find((i) => i.id === pendingDeepLinkAssessmentId);
    if (deepMatch) {
      appState.activeAssessment = deepMatch;
      appState.activeAssessmentIntegrity = null;
      pendingDeepLinkAssessmentId = null;
    }
  }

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
        subscribeUserHistory(uid, true);
        return;
      }
      appState.historyError = translateFirebaseError(err);
      appState.historyLoading = false;
      renderActivePage();
    }
  );
}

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
      if (pendingDeepLinkAssessmentId) {
        const deepMatch = appState.adminAssessments.find((i) => i.id === pendingDeepLinkAssessmentId);
        if (deepMatch) {
          appState.activeAssessment = deepMatch;
          appState.activeAssessmentIntegrity = null;
          pendingDeepLinkAssessmentId = null;
        }
      }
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

/** Memuat dokumen penilaian secara langsung saat pengguna membuka tautan #/hasil/:id. */
async function hydrateAssessmentById(assessmentId) {
  if (!assessmentId || !isValidDocId(assessmentId) || !appState.user) return;
  const localMatch =
    appState.history.find((h) => h.id === assessmentId) ||
    appState.adminAssessments.find((h) => h.id === assessmentId);
  if (localMatch) {
    appState.activeAssessment = localMatch;
    appState.activeAssessmentIntegrity = null;
    appState.resultRecFilter = "all";
    pendingDeepLinkAssessmentId = null;
    renderActivePage();
    return;
  }

  pendingDeepLinkAssessmentId = assessmentId;
  try {
    const snap = await getDoc(doc(db, "assessments", assessmentId));
    if (snap.exists()) {
      appState.activeAssessment = { id: snap.id, ...snap.data() };
      appState.activeAssessmentIntegrity = null;
      appState.resultRecFilter = "all";
      pendingDeepLinkAssessmentId = null;
      if (appState.route === "result") renderActivePage();
    }
  } catch {
    /* Akses ditolak atau offline — biarkan fallback riwayat terbaru */
  }
}

/** Mengarahkan pengguna secara otomatis ke pertanyaan pertama yang belum dijawab. */
function focusFirstUnansweredQuestion(announce = true) {
  const orderedQuestions = (appState.questions ?? [])
    .slice(0, 50)
    .sort((a, b) => Number(a.domainId) - Number(b.domainId) || Number(a.urutan) - Number(b.urutan));
  const missing = orderedQuestions.filter((q) => !appState.selectedAnswers?.[q.id]);
  if (missing.length === 0) return false;

  const firstMissing = missing[0];
  appState.highlightedQuestionId = firstMissing.id;
  if (appState.isMobileViewport) {
    const currentFilter = Number(appState.mobileDomainFilter ?? 0);
    if (
      currentFilter !== 0 &&
      currentFilter !== -1 &&
      currentFilter !== Number(firstMissing.domainId)
    ) {
      appState.mobileDomainFilter = Number(firstMissing.domainId) || 0;
    }
  } else {
    appState.activeDomainId = Number(firstMissing.domainId) || 1;
  }

  renderActivePage();

  requestAnimationFrame(() => {
    const cardEl = dom.viewQuestionnaire?.querySelector(
      `[data-question-card="${CSS.escape(String(firstMissing.id))}"]`
    );
    if (cardEl) {
      const prefersReduced =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      cardEl.scrollIntoView({
        behavior: prefersReduced ? "auto" : "smooth",
        block: "center"
      });
      const firstRadio = cardEl.querySelector('[role="radio"][data-action="select-answer"]');
      if (firstRadio && typeof firstRadio.focus === "function") {
        firstRadio.focus({ preventScroll: true });
      }
    }
  });

  if (announce) {
    showToast(
      `Masih ada ${missing.length} pertanyaan belum dijawab — diarahkan ke butir No. ${firstMissing.urutan}.`
    );
  }
  return true;
}

/** Memverifikasi kelengkapan lalu menampilkan konfirmasi final sebelum penyegelan permanen. */
function requestSubmitAssessmentConfirmation() {
  if (!appState.user || appState.questions.length === 0 || appState.submittingAssessment) return;
  const questions = (appState.questions ?? []).slice(0, 50);
  const unanswered = questions.filter((q) => !appState.selectedAnswers?.[q.id]).length;
  if (unanswered > 0) {
    focusFirstUnansweredQuestion(true);
    return;
  }
  openConfirmModal({
    title: "Segel & Simpan Laporan Audit?",
    message: `Seluruh ${questions.length} butir pada 5 pilar telah terisi. Setelah disimpan, laporan disegel SHA-256 secara permanen dan tidak dapat diubah lagi.`,
    confirmLabel: "Segel & Simpan",
    confirmTone: "primary",
    onConfirm: handleSubmitAssessment
  });
}

async function handleSubmitAssessment() {
  if (!appState.user || appState.questions.length === 0) return;

  const unanswered = appState.questions.filter((q) => !appState.selectedAnswers?.[q.id]).length;
  if (unanswered > 0) {
    focusFirstUnansweredQuestion(true);
    return;
  }
  appState.highlightedQuestionId = null;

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
    appState.resultRecFilter = "all";
    appState.selectedAnswers = {};
    appState.highlightedQuestionId = null;
    appState.quizUnansweredOnly = false;
    appState.activeDomainId = 1;
    appState.mobileDomainFilter = 0;
    clearQuizDraft(appState.user.uid);
    showToast("Penilaian berhasil disimpan dengan segel SHA-256 V2.");
    navigateTo("result", { force: true, assessmentId: newDocRef.id });
  } catch (err) {
    showToast(translateFirebaseError(err));
  } finally {
    appState.submittingAssessment = false;
    renderActivePage();
  }
}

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
        options: resolveQuestionOptions(q),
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

/** Menampilkan konfirmasi eksplisit sebelum Admin menimpa 20 soal standar (default_01..20) di Firestore. */
function requestSyncDefaultQuestionsConfirmation() {
  if (appState.profile?.role !== "admin" || appState.seedingQuestions) return;
  openConfirmModal({
    title: "Sinkronkan 20 Soal Standar Baru?",
    message:
      "20 butir soal standar (default_01 sampai default_20) pada 5 pilar di Firestore akan diperbarui dengan paket pilihan ganda A–E terbaru beserta bobot skornya. Soal kustom tambahan di luar daftar standar tidak akan dihapus.",
    confirmLabel: "Sinkronkan 20 Soal",
    confirmTone: "primary",
    onConfirm: handleSyncDefaultQuestions
  });
}

/**
 * Menyinkronkan 20 soal standar pilihan ganda A–E ke Firestore dalam satu batch:
 * dokumen default yang sudah ada diperbarui via update (mempertahankan createdAt sesuai firestore.rules),
 * sedangkan dokumen yang belum ada dibuat via set.
 */
async function handleSyncDefaultQuestions() {
  if (appState.profile?.role !== "admin") return;
  appState.seedingQuestions = true;
  renderActivePage();

  try {
    const existingSnap = await getDocs(collection(db, "questions"));
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const batch = writeBatch(db);

    for (const q of DEFAULT_QUESTIONS) {
      const ref = doc(db, "questions", q.id);
      const commonFields = {
        domainId: q.domainId,
        domainNama: q.domainNama,
        urutan: q.urutan,
        teksPertanyaan: q.teksPertanyaan,
        rekomendasi: q.rekomendasi,
        options: resolveQuestionOptions(q),
        updatedAt: serverTimestamp()
      };
      if (existingIds.has(q.id)) {
        batch.update(ref, commonFields);
      } else {
        batch.set(ref, {
          ...commonFields,
          createdAt: serverTimestamp()
        });
      }
    }

    await batch.commit();
    showToast("20 soal standar pilihan ganda A–E berhasil disinkronkan ke Firestore.");
  } catch (err) {
    showToast(translateFirebaseError(err));
  } finally {
    appState.seedingQuestions = false;
    renderActivePage();
  }
}

function renderQuestionOptionsEditor() {
  const container = dom.qOptionsList;
  const rows = modalOptionsDraft.map((opt, idx) => {
    const row = document.createElement("div");
    row.className = "option-editor-item";

    const top = document.createElement("div");
    top.className = "option-editor-top";

    const title = document.createElement("span");
    title.className = "mono option-editor-label";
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
    labelInput.placeholder = "Contoh: Opsi A / Ya";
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
  openAccessibleModal(dom.questionModal, {
    initialFocusEl: dom.qTeks,
    onEscape: closeQuestionModal
  });
}

function closeQuestionModal() {
  closeAccessibleModal(dom.questionModal);
}

// =========================================================================
// NAVIGASI HASH URL, ANIMASI HASIL & VERIFIKASI INTEGRITAS AKTIF
// =========================================================================

function animateResultVisuals() {
  const scoreEl = dom.viewResult.querySelector("[data-score-target]");
  const ringEl = dom.viewResult.querySelector(".score-ring-progress[data-ring-offset]");
  const fills = dom.viewResult.querySelectorAll(".bar-fill[data-target-scale]");

  if (scoreEl) {
    const target = Number(scoreEl.dataset.scoreTarget || 0);
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      scoreEl.textContent = target.toLocaleString("id-ID", { maximumFractionDigits: 1 });
    } else {
      const duration = 500;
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
        fill.style.setProperty("--bar-scale", fill.dataset.targetScale || "0");
      });
    });
  });
}

function navigateTo(route, options = {}) {
  let resolvedRoute = route;
  if (resolvedRoute === "admin" && appState.profile?.role !== "admin") {
    resolvedRoute = "dashboard";
  }

  if (resolvedRoute === "admin" && (options.adminTab === "recap" || options.adminTab === "questions")) {
    appState.adminTab = options.adminTab;
  }

  if (resolvedRoute === "result") {
    if (options.assessmentId) {
      hydrateAssessmentById(options.assessmentId);
    } else if (!appState.activeAssessment && appState.history.length > 0) {
      appState.activeAssessment = appState.history[0];
      appState.activeAssessmentIntegrity = null;
    }
  }

  appState.route = resolvedRoute;

  document.querySelectorAll("[data-route]").forEach((btn) => {
    const isActive = btn.dataset.route === resolvedRoute;
    btn.classList.toggle("active", isActive);
    if (isActive) {
      btn.setAttribute("aria-current", "page");
    } else {
      btn.removeAttribute("aria-current");
    }
  });

  dom.viewDashboard.classList.toggle("hidden", resolvedRoute !== "dashboard");
  dom.viewQuestionnaire.classList.toggle("hidden", resolvedRoute !== "questionnaire");
  dom.viewResult.classList.toggle("hidden", resolvedRoute !== "result");
  dom.viewAdmin.classList.toggle("hidden", resolvedRoute !== "admin");

  if (!options.skipHashSync) {
    const nextHash = buildHashRoute({
      route: resolvedRoute,
      adminTab: appState.adminTab,
      assessmentId:
        resolvedRoute === "result"
          ? options.assessmentId || appState.activeAssessment?.id || null
          : null
    });
    syncBrowserHash(nextHash, { replace: Boolean(options.replaceHash) });
  }

  renderActivePage();
  if (!options.preserveScroll) {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
}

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
    /* Jika Web Crypto tidak tersedia pada konteks non-HTTPS */
  }
}

function renderActivePage() {
  if (!appState.user || !isUserEmailVerified(appState.user)) return;
  if (dom.topbarBreadcrumbPage) {
    const breadcrumbMap = {
      dashboard: "Beranda",
      questionnaire: "Kuesioner 5 Pilar",
      result: "Hasil Penilaian",
      admin: appState.adminTab === "questions" ? "Admin · Bank Soal" : "Admin · Rekap Penilaian"
    };
    dom.topbarBreadcrumbPage.textContent = breadcrumbMap[appState.route] || "Beranda";
  }
  if (appState.route === "dashboard") {
    dom.viewDashboard.replaceChildren(renderDashboardView(appState));
  } else if (appState.route === "questionnaire") {
    dom.viewQuestionnaire.replaceChildren(renderQuestionnaireView(appState));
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

function syncHeaderUi() {
  const isAdmin = appState.profile?.role === "admin";
  const displayName = appState.profile?.nama || appState.user?.email || "Pengguna";
  const email = appState.profile?.email || appState.user?.email || "";
  const roleLabel = isAdmin ? "Admin" : "Pengguna";
  const initials = getProfileInitials(displayName);
  const shortName = getShortFirstName(displayName);

  if (dom.headerUserAvatar) dom.headerUserAvatar.textContent = initials;
  dom.headerUserName.textContent = displayName;
  dom.headerUserRole.textContent = roleLabel;
  dom.headerUserRole.classList.toggle("admin", isAdmin);
  dom.navAdminDesktop.classList.toggle("hidden", !isAdmin);
  dom.navAdminMobile.classList.toggle("hidden", !isAdmin);

  if (dom.mobileAccountInitials) dom.mobileAccountInitials.textContent = initials;
  if (dom.mobileAccountShort) dom.mobileAccountShort.textContent = shortName;
  if (dom.sheetAvatarInitials) dom.sheetAvatarInitials.textContent = initials;
  if (dom.sheetProfileName) dom.sheetProfileName.textContent = displayName;
  if (dom.sheetProfileSub) {
    dom.sheetProfileSub.textContent = email ? `${roleLabel} · ${email}` : roleLabel;
  }
}

/** Memilih jawaban kuesioner, menyimpan draft otomatis, dan menerapkan targeted DOM patching. */
function applyQuestionnaireChoice(qId, optionKey) {
  if (!qId || !optionKey) return;
  const q = appState.questions.find((item) => item.id === qId);
  if (!q) return;
  const chosenOpt = resolveQuestionOptions(q).find((o) => o.key === optionKey);
  if (!chosenOpt) return;

  appState.selectedAnswers[qId] = {
    key: chosenOpt.key,
    label: chosenOpt.label,
    score: chosenOpt.score
  };
  if (appState.highlightedQuestionId === qId) {
    appState.highlightedQuestionId = null;
  }
  if (appState.user?.uid) {
    saveQuizDraft(appState.user.uid, appState.selectedAnswers);
  }

  const patched = patchQuestionnaireSelection(dom.viewQuestionnaire, appState, qId);
  if (!patched) {
    renderActivePage();
  }
}

// =========================================================================
// EKSPOR PDF REKAP ADMIN & DELEGASI EVENT INTERAKSI
// =========================================================================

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

function closeAdminExportModal() {
  closeAccessibleModal(dom.adminExportModal);
}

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
    setTimeout(cleanup, 1200);
  });
}

async function handleAppClick(event) {
  const target = event.target.closest("[data-action]");
  if (!target) return;
  const action = target.dataset.action;

  if (action === "resume-assessment") {
    navigateTo("questionnaire");
  } else if (action === "start-assessment") {
    const existingCount = Object.keys(appState.selectedAnswers || {}).length;
    if (existingCount > 0) {
      openConfirmModal({
        title: "Mulai Penilaian Baru?",
        message: `Anda memiliki draft ${existingCount} jawaban tersimpan. Memulai penilaian baru akan mengosongkan draft tersebut.`,
        confirmLabel: "Ya, Mulai Baru",
        onConfirm: () => {
          appState.selectedAnswers = {};
          appState.highlightedQuestionId = null;
          appState.quizUnansweredOnly = false;
          appState.activeDomainId = 1;
          appState.mobileDomainFilter = 0;
          if (appState.user?.uid) clearQuizDraft(appState.user.uid);
          navigateTo("questionnaire");
        }
      });
    } else {
      appState.selectedAnswers = {};
      appState.highlightedQuestionId = null;
      appState.quizUnansweredOnly = false;
      appState.activeDomainId = 1;
      appState.mobileDomainFilter = 0;
      navigateTo("questionnaire");
    }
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
    if (adminSearchTimer) {
      clearTimeout(adminSearchTimer);
      adminSearchTimer = null;
    }
    appState.adminSearchQuery = "";
    renderActivePage();
  } else if (action === "reset-admin-filters") {
    if (adminSearchTimer) {
      clearTimeout(adminSearchTimer);
      adminSearchTimer = null;
    }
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
      appState.resultRecFilter = "all";
      navigateTo("result", { assessmentId: found.id });
    }
  } else if (action === "open-admin-assessment") {
    const found = appState.adminAssessments.find((h) => h.id === target.dataset.id);
    if (found) {
      appState.activeAssessment = found;
      appState.activeAssessmentIntegrity = null;
      appState.resultRecFilter = "all";
      navigateTo("result", { assessmentId: found.id });
    }
  } else if (action === "set-result-rec-filter") {
    const nextFilter = target.dataset.filter;
    appState.resultRecFilter =
      nextFilter === "critical" || nextFilter === "partial" ? nextFilter : "all";
    renderActivePage();
  } else if (action === "jump-integrity-seal") {
    const sealEl = document.getElementById("result-integrity-card");
    if (sealEl) {
      const prefersReduced =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      sealEl.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth", block: "start" });
    }
  } else if (action === "copy-sha256") {
    const hash = target.dataset.hash || "";
    if (hash && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(hash);
        const copiedLabel = document.createElement("span");
        copiedLabel.textContent = "Tersalin";
        target.classList.add("btn-copied");
        target.replaceChildren(checkIcon(), copiedLabel);
        if (copyFeedbackTimer) clearTimeout(copyFeedbackTimer);
        copyFeedbackTimer = setTimeout(() => {
          copyFeedbackTimer = null;
          if (!document.contains(target)) return;
          const defaultLabel = document.createElement("span");
          defaultLabel.textContent = "Salin SHA-256";
          target.classList.remove("btn-copied");
          target.replaceChildren(copyIcon(), defaultLabel);
        }, 2000);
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
    renderActivePage();
    scrollActiveChipIntoView(dom.viewQuestionnaire);
    window.scrollTo({ top: 0, behavior: "smooth" });
  } else if (action === "select-admin-question-domain") {
    appState.adminQuestionDomainFilter = Number(target.dataset.domainId || 0);
    renderActivePage();
    scrollActiveChipIntoView(dom.viewAdmin);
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
      openAccessibleModal(dom.adminExportModal, {
        initialFocusEl: dom.btnAdminExportAll,
        onEscape: closeAdminExportModal
      });
    } else {
      printAdminRecapPdf(false);
    }
  } else if (action === "select-answer") {
    applyQuestionnaireChoice(target.dataset.questionId, target.dataset.optionKey);
  } else if (action === "toggle-unanswered-only") {
    appState.quizUnansweredOnly = !appState.quizUnansweredOnly;
    renderActivePage();
  } else if (action === "reset-quiz-draft") {
    const answeredCount = Object.keys(appState.selectedAnswers || {}).length;
    if (answeredCount === 0) return;
    openConfirmModal({
      title: "Reset Draft Kuesioner?",
      message: `Seluruh ${answeredCount} jawaban yang belum disimpan akan dihapus dan kuesioner dimulai dari awal.`,
      confirmLabel: "Reset Draft",
      onConfirm: () => {
        appState.selectedAnswers = {};
        appState.highlightedQuestionId = null;
        appState.quizUnansweredOnly = false;
        appState.activeDomainId = 1;
        appState.mobileDomainFilter = 0;
        if (appState.user?.uid) clearQuizDraft(appState.user.uid);
        showToast("Draft kuesioner telah direset.");
        renderActivePage();
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  } else if (action === "jump-unanswered") {
    focusFirstUnansweredQuestion(false);
  } else if (action === "submit-assessment") {
    requestSubmitAssessmentConfirmation();
  } else if (action === "print-report") {
    document.body.classList.remove("printing-admin-recap");
    window.print();
  } else if (action === "switch-admin-tab") {
    if (appState.profile?.role !== "admin") return;
    const nextTab = target.dataset.tab === "questions" ? "questions" : "recap";
    appState.adminTab = nextTab;
    syncBrowserHash(buildHashRoute({ route: "admin", adminTab: nextTab }));
    renderActivePage();
  } else if (action === "seed-default-questions") {
    await handleSeedDefaultQuestions();
  } else if (action === "sync-default-questions") {
    requestSyncDefaultQuestionsConfirmation();
  } else if (action === "open-add-question") {
    if (appState.profile?.role !== "admin") return;
    openQuestionModal(null);
  } else if (action === "edit-question") {
    if (appState.profile?.role !== "admin") return;
    const found = appState.questions.find((q) => q.id === target.dataset.id);
    if (found) openQuestionModal(found);
  } else if (action === "delete-question") {
    if (appState.profile?.role !== "admin") return;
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
    if (appState.profile?.role !== "admin") return;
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

/** Pendaftaran listener UI statis, pengalih tema, jaringan offline, keyboard radio, dan hash router. */
function bindStaticEvents() {
  initThemeManager(
    [dom.btnAuthThemeToggle, dom.btnVerifyThemeToggle, dom.btnThemeToggle],
    dom.themeChoiceButtons
  );
  initNetworkBanner(dom.offlineBanner, (online) => {
    showToast(online ? "Koneksi internet tersambung kembali." : "Anda sedang dalam mode offline.");
  });

  dom.tabLogin.addEventListener("click", () => setAuthMode("login"));
  dom.tabRegister.addEventListener("click", () => setAuthMode("register"));

  dom.btnTogglePassword.addEventListener("click", () => {
    setPasswordVisibility(dom.inputPassword.type === "password");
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
    updateConfirmPasswordFeedback();
  });
  dom.inputConfirmPassword?.addEventListener("input", () => {
    setAuthError("");
    updateConfirmPasswordFeedback();
  });

  // Navigasi tombol panah aksesibel pada radiogroup kuesioner (ARIA standard)
  dom.viewQuestionnaire?.addEventListener("keydown", (e) => {
    if (!["ArrowDown", "ArrowRight", "ArrowUp", "ArrowLeft"].includes(e.key)) return;
    const radioBtn = e.target.closest('[role="radio"][data-action="select-answer"]');
    if (!radioBtn) return;
    const group = radioBtn.closest('[role="radiogroup"]');
    if (!group) return;
    const radios = Array.from(group.querySelectorAll('[role="radio"][data-action="select-answer"]'));
    const idx = radios.indexOf(radioBtn);
    if (idx === -1 || radios.length === 0) return;

    e.preventDefault();
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
    const nextBtn = radios[(idx + step + radios.length) % radios.length];
    if (nextBtn) {
      applyQuestionnaireChoice(nextBtn.dataset.questionId, nextBtn.dataset.optionKey);
      nextBtn.focus();
    }
  });

  // Pencarian terpadu Admin dengan debounce 160ms agar halus dan mempertahankan posisi kursor
  dom.viewAdmin?.addEventListener("input", (e) => {
    const searchEl = e.target.closest("[data-admin-search='true']");
    if (!searchEl) return;
    const nextQuery = searchEl.value;
    const caretPos = searchEl.selectionStart ?? nextQuery.length;
    appState.adminSearchQuery = nextQuery;
    if (adminSearchTimer) clearTimeout(adminSearchTimer);
    adminSearchTimer = setTimeout(() => {
      adminSearchTimer = null;
      if (appState.route !== "admin") return;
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
    }, 160);
  });

  document.addEventListener("click", (e) => {
    if (appState.adminFilterMenuOpen && !e.target.closest(".admin-filter-wrap")) {
      appState.adminFilterMenuOpen = false;
      if (appState.route === "admin") renderActivePage();
    }
  });

  // Hash URL Router (mendukung Back/Forward browser & deep-link)
  window.addEventListener("hashchange", () => {
    if (!appState.user || !isUserEmailVerified(appState.user)) return;
    const parsed = parseHashRoute(window.location.hash);
    if (parsed.route === "auth" || parsed.route === "verify") {
      navigateTo("dashboard", { replaceHash: true });
      return;
    }
    navigateTo(parsed.route, {
      adminTab: parsed.adminTab,
      assessmentId: parsed.assessmentId,
      skipHashSync: true
    });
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
      setFieldError("email", "Format email belum benar. Contoh: nama@organisasi.com.");
      hasInvalidField = true;
    }
    if (isRegister) {
      const policy = evaluatePasswordPolicy(password);
      if (!policy.isValid) {
        setFieldError(
          "password",
          "Gunakan minimal 8 karakter dengan huruf besar, huruf kecil, dan angka."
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

    setPasswordVisibility(false);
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

  const openResetModal = () => {
    if (dom.inputResetEmail) {
      dom.inputResetEmail.value = dom.inputEmail.value.trim();
    }
    setResetFeedback("");
    updateResetSubmitButton();
    openAccessibleModal(dom.resetPasswordModal, {
      initialFocusEl: dom.inputResetEmail,
      onEscape: closeResetModal
    });
  };
  const closeResetModal = () => {
    if (isSendingReset) return;
    closeAccessibleModal(dom.resetPasswordModal);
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
        showToast("Email berhasil diverifikasi! Membuka Beranda...");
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
    if (dom.btnVerifyLogout.disabled) return;
    dom.btnVerifyLogout.disabled = true;
    dom.btnVerifyLogout.textContent = "Keluar...";
    isIntentionalLogout = true;
    try {
      idleGuard.pendingTimeoutNotice = false;
      clearAllSessionActivity();
      stopIdleSessionGuard();
      stopAllListeners();
      pendingRegisterName = "";
      startVerifyResendCooldown(0);
      setVerifyFeedback("");
      await signOut(auth);
      showToast("Anda telah keluar.");
    } finally {
      isIntentionalLogout = false;
      dom.btnVerifyLogout.disabled = false;
      dom.btnVerifyLogout.textContent = "Keluar / Ganti Akun";
    }
  });

  // Peringatan aman saat mencoba menutup/me-refresh tab ketika draft kuesioner belum dikirim
  window.addEventListener("beforeunload", (event) => {
    const hasDraft = Object.keys(appState.selectedAnswers || {}).length > 0;
    if (
      appState.user &&
      isUserEmailVerified(appState.user) &&
      hasDraft &&
      !appState.submittingAssessment &&
      !idleGuard.loggingOut &&
      !isIntentionalLogout
    ) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  dom.btnLogout?.addEventListener("click", requestLogoutConfirmation);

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
    openAccessibleModal(dom.aboutModal, {
      initialFocusEl: dom.btnAboutOk,
      onEscape: closeAboutModal
    });
  };
  const closeAboutModal = () => {
    closeAccessibleModal(dom.aboutModal);
  };
  dom.btnAuthAbout?.addEventListener("click", openAboutModal);
  dom.btnTopbarAbout?.addEventListener("click", openAboutModal);
  dom.btnCloseAboutModal?.addEventListener("click", closeAboutModal);
  dom.btnAboutOk?.addEventListener("click", closeAboutModal);
  dom.aboutModal?.addEventListener("click", (e) => {
    if (e.target === dom.aboutModal) closeAboutModal();
  });

  dom.btnMobileAccount?.addEventListener("click", openMobileAccountSheet);
  dom.btnCloseMobileSheet?.addEventListener("click", () => closeMobileAccountSheet());
  dom.mobileAccountSheet?.addEventListener("click", (e) => {
    if (e.target === dom.mobileAccountSheet) closeMobileAccountSheet();
  });
  dom.btnSheetAbout?.addEventListener("click", () => {
    closeMobileAccountSheet({ restoreFocus: false });
    openAboutModal();
  });
  dom.btnSheetLogout?.addEventListener("click", () => {
    closeMobileAccountSheet({ restoreFocus: false });
    requestLogoutConfirmation();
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

  const handleViewportModeChange = (evt) => {
    const nextMobile = Boolean(evt.matches);
    if (!nextMobile) {
      closeMobileAccountSheet({ restoreFocus: false });
    }
    if (appState.isMobileViewport !== nextMobile) {
      appState.isMobileViewport = nextMobile;
      if (appState.route === "questionnaire" || appState.route === "admin") {
        renderActivePage();
      }
    }
  };
  if (typeof mobileMediaQuery.addEventListener === "function") {
    mobileMediaQuery.addEventListener("change", handleViewportModeChange);
  } else if (typeof mobileMediaQuery.addListener === "function") {
    mobileMediaQuery.addListener(handleViewportModeChange);
  }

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
    if (appState.profile?.role !== "admin") return;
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
        options: resolveQuestionOptions(q),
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

async function enterVerifiedApp(firebaseUser, persistedLastActivityAt = null) {
  if (verifiedSessionUid === firebaseUser.uid && activeListeners.profile) {
    return;
  }
  verifiedSessionUid = firebaseUser.uid;
  appState.user = firebaseUser;
  setAuthSessionNotice("");
  const explicitName = pendingRegisterName;
  pendingRegisterName = "";

  // Pulihkan draft kuesioner dari sessionStorage untuk akun ini bila ada
  appState.selectedAnswers = loadQuizDraft(firebaseUser.uid);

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

  // Hormati hash URL saat reload halaman (mis. #/kuesioner, #/hasil/:id, #/admin/soal)
  const initialHash = parseHashRoute(window.location.hash);
  const initialRoute =
    initialHash.route === "auth" || initialHash.route === "verify" ? "dashboard" : initialHash.route;
  navigateTo(initialRoute, {
    force: true,
    adminTab: initialHash.adminTab,
    assessmentId: initialHash.assessmentId,
    replaceHash: true
  });

  startIdleSessionGuard(firebaseUser.uid, persistedLastActivityAt);
  subscribeUserProfile(firebaseUser.uid);
  subscribeQuestions();
  subscribeUserHistory(firebaseUser.uid);
  if (appState.profile?.role === "admin") {
    subscribeAdminRecap();
    subscribeAdminUsers();
  }
}

function initAuthListener() {
  onAuthStateChanged(auth, async (firebaseUser) => {
    dom.bootScreen.classList.add("hidden");
    setAuthBusy(false);

    if (!firebaseUser) {
      const showTimeoutMsg = idleGuard.pendingTimeoutNotice;
      idleGuard.pendingTimeoutNotice = false;
      verifiedSessionUid = null;
      pendingDeepLinkAssessmentId = null;
      clearAllSessionActivity();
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
      appState.resultRecFilter = "all";
      appState.selectedAnswers = {};
      appState.highlightedQuestionId = null;
      appState.quizUnansweredOnly = false;
      setPasswordVisibility(false);
      dom.appShell.classList.add("hidden");
      dom.verifyEmailView?.classList.add("hidden");
      dom.authView.classList.remove("hidden");
      syncBrowserHash("#/masuk", { replace: true });
      setAuthSessionNotice(showTimeoutMsg ? SESSION_TIMEOUT_NOTICE : "");
      return;
    }

    // Evaluasi timestamp aktivitas tersimpan lintas refresh (F5) sebelum memulihkan sesi
    const now = Date.now();
    const persistedLastActivity = loadSessionLastActivity(firebaseUser.uid, now);
    if (persistedLastActivity !== null) {
      const persistedIdleState = evaluatePersistedIdleState(
        persistedLastActivity,
        now,
        SESSION_IDLE_TIMEOUT_MS,
        SESSION_IDLE_WARNING_MS
      );
      if (persistedIdleState.expired) {
        await triggerIdleLogout(true, firebaseUser.uid);
        return;
      }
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
      syncBrowserHash("#/verifikasi", { replace: true });
      startIdleSessionGuard(firebaseUser.uid, persistedLastActivity);
      return;
    }

    await enterVerifiedApp(firebaseUser, persistedLastActivity);
  });
}

bindStaticEvents();
initAuthListener();
