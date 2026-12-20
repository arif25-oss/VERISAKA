/**
 * ============================================================================
 * VERISAKA — State Global, Referensi DOM & Utilitas UI Dasar
 * ============================================================================
 * Peran Modul     : Menyimpan state reaktif terpusat di memori klien, daftar
 *                   konstanta kebijakan sesi & kuota Firestore, peta referensi
 *                   elemen DOM statis, serta utilitas UI lintas-modul (toast,
 *                   modal konfirmasi generik, inisial profil, dan scroll chip).
 * Keterkaitan     : Diimpor oleh `app.js` dan seluruh controller pada
 *                   `web/js/controllers/` tanpa ketergantungan sirkular.
 */
import { closeAccessibleModal, openAccessibleModal } from "../modal-focus.js";

/** Pesan netral anti-enumerasi akun saat pengguna meminta reset kata sandi. */
export const NEUTRAL_PASSWORD_RESET_MESSAGE =
  "Jika alamat email terdaftar, tautan pengaturan ulang kata sandi telah dikirim ke kotak masuk Anda.";

/** Pemberitahuan resmi saat sesi diakhiri otomatis karena idle 15 menit. */
export const SESSION_TIMEOUT_NOTICE =
  "Sesi Anda berakhir otomatis setelah 15 menit tanpa aktivitas demi keamanan akun. Draft kuesioner di tab ini tetap tersimpan saat Anda masuk kembali.";

/** Batas kuota pembacaan per listener Firestore untuk menjaga efisiensi Spark plan. */
export const LIMIT_QUESTIONS = 50;
export const LIMIT_USER_ASSESSMENTS = 50;
export const LIMIT_ADMIN_ASSESSMENTS = 100;
export const LIMIT_ADMIN_USERS = 200;

/** Kebijakan batas idle Web: 15 menit (peringatan 60 detik pada menit ke-14). */
export const SESSION_IDLE_TIMEOUT_MS = 900_000;
export const SESSION_IDLE_WARNING_MS = 840_000;
export const ACTIVITY_THROTTLE_MS = 800;
export const ACTIVITY_PERSIST_THROTTLE_MS = 1000;

/** Jeda minimum antar pengiriman penilaian di sisi klien untuk mencegah submit ganda/spam ringan. */
export const ASSESSMENT_SUBMIT_COOLDOWN_MS = 30_000;

/** Media query pendeteksi viewport mobile (< 1024px) untuk adaptasi tata letak SPA. */
export const mobileMediaQuery =
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(max-width: 1023px)")
    : { matches: false, addEventListener: null, addListener: null };

/** State reaktif terpusat di memori klien untuk seluruh halaman SPA VERISAKA. */
export const appState = {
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
  adminHasMoreRecap: false,
  adminLoadingMoreRecap: false,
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

/** Peta referensi elemen DOM statis yang dirender di `web/index.html`. */
export const dom = {
  skipToContent: document.getElementById("skip-to-content"),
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
  btnDesktopAccount: document.getElementById("btn-desktop-account"),
  desktopAccountPopover: document.getElementById("desktop-account-popover"),
  desktopPopoverName: document.getElementById("desktop-popover-name"),
  desktopPopoverEmail: document.getElementById("desktop-popover-email"),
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
  btnSheetPrivacy: document.getElementById("btn-sheet-privacy"),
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

  privacyModal: document.getElementById("privacy-modal"),
  btnAuthPrivacy: document.getElementById("btn-auth-privacy"),
  btnTopbarPrivacy: document.getElementById("btn-topbar-privacy"),
  btnClosePrivacyModal: document.getElementById("btn-close-privacy-modal"),
  btnPrivacyOk: document.getElementById("btn-privacy-ok"),
  btnExportMyData: document.getElementById("btn-export-my-data"),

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

/** State runtime internal (timer, cooldown, flag sesi, dan aksi modal tertunda). */
export const runtimeState = {
  pendingConfirmAction: null,
  modalOptionsDraft: [],
  pendingRegisterName: "",
  verifyResendCooldown: 0,
  verifyResendTimer: null,
  resetPasswordCooldown: 0,
  resetPasswordTimer: null,
  isSendingReset: false,
  integrityCheckSeq: 0,
  verifiedSessionUid: null,
  pendingDeepLinkAssessmentId: null,
  adminSearchTimer: null,
  copyFeedbackTimer: null,
  isIntentionalLogout: false,
  adminRecapBaseLastDoc: null,
  adminRecapExtraLastDoc: null,
  adminRecapExtraDocs: [],
  lastAssessmentSubmittedAt: 0
};

/** Registry listener real-time Firestore agar selalu bersih saat logout atau perubahan peran. */
export const activeListeners = {
  profile: null,
  questions: null,
  history: null,
  adminRecap: null,
  adminUsers: null
};

/** State penjaga sesi idle 15 menit (peringatan 60 detik di menit ke-14). */
export const idleGuard = {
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

/**
 * Menampilkan notifikasi toast singkat di pojok layar dengan animasi keluar otomatis.
 * Menggunakan `textContent` murni sehingga aman terhadap injeksi HTML.
 */
export function showToast(message) {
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

/**
 * Membuka dialog konfirmasi aksesibel (fokus terkunci + tombol Escape)
 * untuk aksi berisiko tinggi seperti penyegelan laporan, hapus data, atau logout.
 */
export function openConfirmModal({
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
  runtimeState.pendingConfirmAction = onConfirm;
  openAccessibleModal(dom.confirmModal, {
    initialFocusEl: confirmTone === "primary" ? dom.btnConfirmOk : dom.btnConfirmCancel,
    onEscape: closeConfirmModal
  });
}

/** Menutup modal konfirmasi dan membersihkan callback tertunda agar tidak tereksekusi ganda. */
export function closeConfirmModal() {
  runtimeState.pendingConfirmAction = null;
  closeAccessibleModal(dom.confirmModal);
}

/** Menghitung inisial 2 huruf konsisten dari nama lengkap atau email pengguna untuk avatar. */
export function getProfileInitials(nameOrEmail) {
  const clean = String(nameOrEmail || "").trim();
  if (!clean) return "VS";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] || ""}${parts[parts.length - 1][0] || ""}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

/** Mengambil nama panggilan singkat (kata pertama) untuk tombol akun di bilah atas mobile. */
export function getShortFirstName(nameOrEmail) {
  const clean = String(nameOrEmail || "").trim();
  if (!clean) return "Akun";
  const firstToken = clean.split(/\s+/)[0] || clean;
  if (firstToken.includes("@")) {
    return firstToken.split("@")[0] || "Akun";
  }
  return firstToken;
}

/** Menggulir tab/chip pilar mobile yang aktif agar otomatis berada di tengah viewport. */
export function scrollActiveChipIntoView(containerEl) {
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
