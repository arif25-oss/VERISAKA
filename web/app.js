/**
 * ============================================================================
 * VERISAKA — Orkestrator Utama SPA Web Murni (Entry Controller)
 * ============================================================================
 * Peran Modul     : Menjadi titik masuk SPA yang merangkai 5 modul pengendali
 *                   khusus (`app-state.js`, `auth-ui.js`, `session-idle.js`,
 *                   `firestore-assessment.js`, `admin-controller.js`) dengan
 *                   navigasi Hash URL, animasi visual hasil, verifikasi segel
 *                   SHA-256 aktif, delegasi event UI, serta listener siklus
 *                   autentikasi Firebase (`onAuthStateChanged`).
 * Keterkaitan     : Dimuat oleh `web/index.html` sebagai `<script type="module">`.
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
import { deleteDoc, doc } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

import { auth, db, googleProvider } from "./firebase-config.js";
import {
  evaluatePasswordPolicy,
  groupRecommendations,
  isValidDocId,
  isValidFullName,
  resolveQuestionOptions,
  translateFirebaseError,
  verifyAssessmentIntegrity
} from "./data-scoring.js";
import {
  patchQuestionnaireSelection,
  renderAdminView,
  renderDashboardView,
  renderQuestionnaireView,
  renderResultView
} from "./ui-render.js";
import {
  buildHashRoute,
  clearAllSessionActivity,
  clearQuizDraft,
  evaluatePersistedIdleState,
  loadQuizDraft,
  loadSessionLastActivity,
  parseHashRoute,
  saveQuizDraft,
  syncBrowserHash
} from "./js/draft-router.js";
import { checkIcon, copyIcon } from "./js/dom-utils.js";
import { closeAccessibleModal, openAccessibleModal } from "./js/modal-focus.js";
import { initNetworkBanner, initThemeManager } from "./js/theme-network.js";
import {
  ACTIVITY_THROTTLE_MS,
  NEUTRAL_PASSWORD_RESET_MESSAGE,
  SESSION_IDLE_TIMEOUT_MS,
  SESSION_IDLE_WARNING_MS,
  SESSION_TIMEOUT_NOTICE,
  activeListeners,
  appState,
  closeConfirmModal,
  dom,
  getProfileInitials,
  getShortFirstName,
  idleGuard,
  mobileMediaQuery,
  openConfirmModal,
  runtimeState,
  scrollActiveChipIntoView,
  showToast
} from "./js/controllers/app-state.js";
import {
  clearAllFieldErrors,
  isUserEmailVerified,
  setAuthBusy,
  setAuthError,
  setAuthMode,
  setAuthSessionNotice,
  setFieldError,
  setPasswordVisibility,
  setResetFeedback,
  setVerifyFeedback,
  startResetPasswordCooldown,
  startVerifyResendCooldown,
  updateConfirmPasswordFeedback,
  updatePasswordChecklistUi,
  updateResetSubmitButton,
  updateVerifyResendButton
} from "./js/controllers/auth-ui.js";
import { createSessionIdleController } from "./js/controllers/session-idle.js";
import { createFirestoreAssessmentController } from "./js/controllers/firestore-assessment.js";
import { createAdminController } from "./js/controllers/admin-controller.js";

// =========================================================================
// INISIALISASI MODUL PENGENDALI (TANPA KETERGANTUNGAN SIRKULAR)
// =========================================================================

const adminCtrl = createAdminController({
  renderActivePage: () => renderActivePage()
});

const firestoreCtrl = createFirestoreAssessmentController({
  renderActivePage: () => renderActivePage(),
  syncHeaderUi: () => syncHeaderUi(),
  navigateTo: (route, options) => navigateTo(route, options)
});

const sessionCtrl = createSessionIdleController({
  stopAllListeners: () => firestoreCtrl.stopAllListeners(),
  closeQuestionModal: () => adminCtrl.closeQuestionModal(),
  closeAdminExportModal: () => adminCtrl.closeAdminExportModal()
});

// =========================================================================
// NAVIGASI HASH URL, ANIMASI HASIL & VERIFIKASI INTEGRITAS AKTIF
// =========================================================================

/**
 * Menjalankan animasi halus angka skor, cincin SVG, dan bilah progres domain
 * pada halaman Hasil Penilaian sambil menghormati preferensi `prefers-reduced-motion`.
 */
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

/**
 * Berpindah halaman SPA (`dashboard`, `questionnaire`, `result`, `admin`),
 * menegakkan guard peran Admin di sisi klien, serta menyinkronkan URL Hash.
 */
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
      firestoreCtrl.hydrateAssessmentById(options.assessmentId);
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

/**
 * Memverifikasi ulang segel SHA-256 pada laporan hasil yang sedang dibuka secara asinkron.
 * Menggunakan penghitung urutan (`integrityCheckSeq`) untuk mencegah race condition antar-laporan.
 */
async function ensureActiveAssessmentIntegrity() {
  const assessment = appState.activeAssessment;
  if (!assessment) {
    appState.activeAssessmentIntegrity = null;
    return;
  }
  if (appState.activeAssessmentIntegrity?.assessmentRef === assessment) {
    return;
  }
  const seq = ++runtimeState.integrityCheckSeq;
  try {
    const result = await verifyAssessmentIntegrity(assessment);
    if (seq !== runtimeState.integrityCheckSeq || appState.activeAssessment !== assessment) return;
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

/** Merender tampilan halaman SPA yang sedang aktif ke kontainer DOM masing-masing. */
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

/** Menyelaraskan avatar, nama pengguna, lencana peran, serta visibilitas menu Admin di header & mobile sheet. */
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
  if (dom.desktopPopoverName) dom.desktopPopoverName.textContent = displayName;
  if (dom.desktopPopoverEmail) {
    dom.desktopPopoverEmail.textContent = email || roleLabel;
  }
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

/**
 * Menerapkan pilihan jawaban kuesioner dari daftar opsi resmi, menyimpannya ke draft
 * `sessionStorage`, dan melakukan targeted DOM patching agar fokus serta posisi scroll terjaga.
 */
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
// DELEGASI EVENT INTERAKSI UTAMA & PENDAFTARAN LISTENER STATIS
// =========================================================================

/**
 * Menangani seluruh interaksi tombol dinamis (`data-action`) di dalam `appShell`
 * menggunakan event delegation tunggal agar DOM dinamis tetap ringan dan aman.
 */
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
    if (appState.user) firestoreCtrl.subscribeUserHistory(appState.user.uid);
  } else if (action === "retry-questions") {
    firestoreCtrl.subscribeQuestions();
  } else if (action === "retry-admin-recap") {
    firestoreCtrl.subscribeAdminRecap();
  } else if (action === "load-more-admin-recap") {
    await firestoreCtrl.loadMoreAdminRecap();
  } else if (action === "retry-admin-users") {
    firestoreCtrl.subscribeAdminUsers();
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
    if (runtimeState.adminSearchTimer) {
      clearTimeout(runtimeState.adminSearchTimer);
      runtimeState.adminSearchTimer = null;
    }
    appState.adminSearchQuery = "";
    renderActivePage();
  } else if (action === "reset-admin-filters") {
    if (runtimeState.adminSearchTimer) {
      clearTimeout(runtimeState.adminSearchTimer);
      runtimeState.adminSearchTimer = null;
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
        if (runtimeState.copyFeedbackTimer) clearTimeout(runtimeState.copyFeedbackTimer);
        runtimeState.copyFeedbackTimer = setTimeout(() => {
          runtimeState.copyFeedbackTimer = null;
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
    adminCtrl.openAdminExportPdf();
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
    firestoreCtrl.focusFirstUnansweredQuestion(false);
  } else if (action === "submit-assessment") {
    firestoreCtrl.requestSubmitAssessmentConfirmation();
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
    await adminCtrl.handleSeedDefaultQuestions();
  } else if (action === "sync-default-questions") {
    adminCtrl.requestSyncDefaultQuestionsConfirmation();
  } else if (action === "open-add-question") {
    if (appState.profile?.role !== "admin") return;
    adminCtrl.openQuestionModal(null);
  } else if (action === "edit-question") {
    if (appState.profile?.role !== "admin") return;
    const found = appState.questions.find((q) => q.id === target.dataset.id);
    if (found) adminCtrl.openQuestionModal(found);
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
          runtimeState.adminRecapExtraDocs = (runtimeState.adminRecapExtraDocs || []).filter(
            (item) => item.id !== id
          );
          appState.adminAssessments = (appState.adminAssessments || []).filter(
            (item) => item.id !== id
          );
          if (appState.activeAssessment?.id === id) {
            appState.activeAssessment = null;
            appState.activeAssessmentIntegrity = null;
          }
          renderActivePage();
          showToast("Riwayat penilaian berhasil dihapus.");
        } catch (err) {
          showToast(translateFirebaseError(err));
        }
      }
    });
  }
}

/**
 * Mendaftarkan seluruh event listener statis satu kali saat aplikasi dimuat:
 * tema, banner jaringan, form autentikasi, reset sandi, gerbang verifikasi,
 * guard `beforeunload`, aktivitas idle global, router hash, dan modal Admin.
 */
function bindStaticEvents() {
  initThemeManager(
    [dom.btnAuthThemeToggle, dom.btnVerifyThemeToggle, dom.btnThemeToggle],
    dom.themeChoiceButtons
  );
  initNetworkBanner(dom.offlineBanner, (online) => {
    showToast(online ? "Koneksi internet tersambung kembali." : "Anda sedang dalam mode offline.");
  });

  // Skip-link keyboard adaptif: selalu fokus ke layar aktif (Masuk, Verifikasi, atau Konten Utama)
  dom.skipToContent?.addEventListener("click", (e) => {
    e.preventDefault();
    let targetEl = document.getElementById("main-content");
    if (dom.authView && !dom.authView.classList.contains("hidden")) {
      targetEl = dom.authView;
    } else if (dom.verifyEmailView && !dom.verifyEmailView.classList.contains("hidden")) {
      targetEl = dom.verifyEmailView;
    }
    if (targetEl && typeof targetEl.focus === "function") {
      targetEl.focus({ preventScroll: false });
    }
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
    if (runtimeState.adminSearchTimer) clearTimeout(runtimeState.adminSearchTimer);
    runtimeState.adminSearchTimer = setTimeout(() => {
      runtimeState.adminSearchTimer = null;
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

  const setDesktopAccountPopover = (open, { restoreFocus = false } = {}) => {
    if (!dom.desktopAccountPopover || !dom.btnDesktopAccount) return;
    const isOpen = Boolean(open);
    dom.desktopAccountPopover.classList.toggle("hidden", !isOpen);
    dom.btnDesktopAccount.setAttribute("aria-expanded", isOpen ? "true" : "false");
    if (!isOpen && restoreFocus) {
      dom.btnDesktopAccount.focus();
    }
  };

  dom.btnDesktopAccount?.addEventListener("click", (e) => {
    e.stopPropagation();
    const currentlyOpen = !dom.desktopAccountPopover?.classList.contains("hidden");
    setDesktopAccountPopover(!currentlyOpen);
  });

  document.addEventListener("click", (e) => {
    if (appState.adminFilterMenuOpen && !e.target.closest(".admin-filter-wrap")) {
      appState.adminFilterMenuOpen = false;
      if (appState.route === "admin") renderActivePage();
    }
    if (
      dom.desktopAccountPopover &&
      !dom.desktopAccountPopover.classList.contains("hidden") &&
      !e.target.closest(".side-account-wrap")
    ) {
      setDesktopAccountPopover(false);
    }
  });

  document.addEventListener("keydown", (e) => {
    if (
      e.key === "Escape" &&
      dom.desktopAccountPopover &&
      !dom.desktopAccountPopover.classList.contains("hidden")
    ) {
      e.preventDefault();
      setDesktopAccountPopover(false, { restoreFocus: true });
    }
  });

  // Hash URL Router (mendukung tombol Back/Forward browser & deep-link)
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
      setFieldError(
        "name",
        "Nama lengkap minimal 2 huruf tanpa angka/simbol acak (contoh: Budi Santoso)."
      );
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
        runtimeState.pendingRegisterName = nama;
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
      runtimeState.pendingRegisterName = "";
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
    if (runtimeState.isSendingReset) return;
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
    if (runtimeState.isSendingReset || runtimeState.resetPasswordCooldown > 0) return;
    const targetEmail = (dom.inputResetEmail?.value || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setResetFeedback("Masukkan alamat email yang valid.", "error");
      return;
    }

    runtimeState.isSendingReset = true;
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
      runtimeState.isSendingReset = false;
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
    if (!user || runtimeState.verifyResendCooldown > 0) return;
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
    runtimeState.isIntentionalLogout = true;
    try {
      idleGuard.pendingTimeoutNotice = false;
      clearAllSessionActivity();
      sessionCtrl.stopIdleSessionGuard();
      firestoreCtrl.stopAllListeners();
      runtimeState.pendingRegisterName = "";
      startVerifyResendCooldown(0);
      setVerifyFeedback("");
      await signOut(auth);
      showToast("Anda telah keluar.");
    } finally {
      runtimeState.isIntentionalLogout = false;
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
      !runtimeState.isIntentionalLogout
    ) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  dom.btnLogout?.addEventListener("click", () => {
    setDesktopAccountPopover(false);
    sessionCtrl.requestLogoutConfirmation();
  });

  dom.btnIdleStay?.addEventListener("click", () => {
    sessionCtrl.resetIdleActivityTimer(true);
  });
  dom.btnIdleLogout?.addEventListener("click", () => {
    sessionCtrl.triggerIdleLogout(false);
  });

  const handleGlobalInteraction = () => {
    sessionCtrl.resetIdleActivityTimer(false);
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
        sessionCtrl.resetIdleActivityTimer(false);
      }
    },
    { passive: true }
  );
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) sessionCtrl.evaluateIdleSession();
  });
  window.addEventListener("focus", () => {
    sessionCtrl.evaluateIdleSession();
  });

  document.querySelectorAll("[data-route]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setDesktopAccountPopover(false);
      navigateTo(btn.dataset.route);
    });
  });

  dom.appShell.addEventListener("click", handleAppClick);

  dom.btnCloseQuestionModal.addEventListener("click", adminCtrl.closeQuestionModal);
  dom.btnCancelQuestion.addEventListener("click", adminCtrl.closeQuestionModal);
  dom.questionModal.addEventListener("click", (e) => {
    if (e.target === dom.questionModal) adminCtrl.closeQuestionModal();
  });

  dom.btnCloseConfirmModal.addEventListener("click", closeConfirmModal);
  dom.btnConfirmCancel.addEventListener("click", closeConfirmModal);
  dom.confirmModal.addEventListener("click", (e) => {
    if (e.target === dom.confirmModal) closeConfirmModal();
  });
  dom.btnConfirmOk.addEventListener("click", async () => {
    const fn = runtimeState.pendingConfirmAction;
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
  dom.btnTopbarAbout?.addEventListener("click", () => {
    setDesktopAccountPopover(false);
    openAboutModal();
  });
  dom.btnCloseAboutModal?.addEventListener("click", closeAboutModal);
  dom.btnAboutOk?.addEventListener("click", closeAboutModal);
  dom.aboutModal?.addEventListener("click", (e) => {
    if (e.target === dom.aboutModal) closeAboutModal();
  });

  const openPrivacyModal = () => {
    const canExport = Boolean(appState.user && isUserEmailVerified(appState.user));
    dom.btnExportMyData?.classList.toggle("hidden", !canExport);
    openAccessibleModal(dom.privacyModal, {
      initialFocusEl: canExport ? dom.btnExportMyData : dom.btnPrivacyOk,
      onEscape: closePrivacyModal
    });
  };
  const closePrivacyModal = () => {
    closeAccessibleModal(dom.privacyModal);
  };
  const exportPersonalDataJson = () => {
    if (!appState.user || !isUserEmailVerified(appState.user)) return;
    const toIsoOrNull = (ts) => {
      if (!ts) return null;
      try {
        const d = typeof ts?.toDate === "function" ? ts.toDate() : new Date(ts);
        return Number.isNaN(d.getTime()) ? null : d.toISOString();
      } catch {
        return null;
      }
    };
    const payload = {
      application: "VERISAKA",
      exportedAt: new Date().toISOString(),
      profile: {
        userId: appState.user.uid,
        nama: appState.profile?.nama || appState.user.displayName || "",
        email: appState.profile?.email || appState.user.email || "",
        role: appState.profile?.role || "pengguna",
        createdAt: toIsoOrNull(appState.profile?.createdAt),
        updatedAt: toIsoOrNull(appState.profile?.updatedAt)
      },
      assessmentsCount: (appState.history || []).length,
      assessments: (appState.history || []).map((item) => ({
        id: item.id,
        skorTotal: item.skorTotal,
        tingkat: item.tingkat,
        skorDomain: item.skorDomain || {},
        integrityHash: item.integrityHash || "",
        sealedAtMillis: item.sealedAtMillis || null,
        createdAt: toIsoOrNull(item.createdAt),
        answers: Array.isArray(item.answers) ? item.answers : []
      }))
    };

    try {
      const jsonBlob = new Blob([JSON.stringify(payload, null, 2)], {
        type: "application/json;charset=utf-8"
      });
      const url = URL.createObjectURL(jsonBlob);
      const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, "");
      const uidShort = String(appState.user.uid || "user").slice(0, 8);
      const link = document.createElement("a");
      link.href = url;
      link.download = `verisaka-data-${uidShort}-${stamp}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("Salinan data pribadi (JSON) berhasil diunduh.");
    } catch {
      showToast("Gagal membuat berkas ekspor JSON pada peramban ini.");
    }
  };
  dom.btnAuthPrivacy?.addEventListener("click", openPrivacyModal);
  dom.btnTopbarPrivacy?.addEventListener("click", () => {
    setDesktopAccountPopover(false);
    openPrivacyModal();
  });
  dom.btnClosePrivacyModal?.addEventListener("click", closePrivacyModal);
  dom.btnPrivacyOk?.addEventListener("click", closePrivacyModal);
  dom.btnExportMyData?.addEventListener("click", exportPersonalDataJson);
  dom.privacyModal?.addEventListener("click", (e) => {
    if (e.target === dom.privacyModal) closePrivacyModal();
  });

  dom.btnMobileAccount?.addEventListener("click", sessionCtrl.openMobileAccountSheet);
  dom.btnCloseMobileSheet?.addEventListener("click", () => sessionCtrl.closeMobileAccountSheet());
  dom.mobileAccountSheet?.addEventListener("click", (e) => {
    if (e.target === dom.mobileAccountSheet) sessionCtrl.closeMobileAccountSheet();
  });
  dom.btnSheetAbout?.addEventListener("click", () => {
    sessionCtrl.closeMobileAccountSheet({ restoreFocus: false });
    openAboutModal();
  });
  dom.btnSheetPrivacy?.addEventListener("click", () => {
    sessionCtrl.closeMobileAccountSheet({ restoreFocus: false });
    openPrivacyModal();
  });
  dom.btnSheetLogout?.addEventListener("click", () => {
    sessionCtrl.closeMobileAccountSheet({ restoreFocus: false });
    sessionCtrl.requestLogoutConfirmation();
  });

  dom.btnCloseAdminExportModal?.addEventListener("click", adminCtrl.closeAdminExportModal);
  dom.btnAdminExportCancel?.addEventListener("click", adminCtrl.closeAdminExportModal);
  dom.adminExportModal?.addEventListener("click", (e) => {
    if (e.target === dom.adminExportModal) adminCtrl.closeAdminExportModal();
  });
  dom.btnAdminExportFiltered?.addEventListener("click", () => {
    adminCtrl.closeAdminExportModal();
    adminCtrl.printAdminRecapPdf(true);
  });
  dom.btnAdminExportAll?.addEventListener("click", () => {
    adminCtrl.closeAdminExportModal();
    adminCtrl.printAdminRecapPdf(false);
  });

  const handleViewportModeChange = (evt) => {
    const nextMobile = Boolean(evt.matches);
    if (!nextMobile) {
      sessionCtrl.closeMobileAccountSheet({ restoreFocus: false });
    } else {
      setDesktopAccountPopover(false);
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

  dom.btnAddOption?.addEventListener("click", adminCtrl.handleAddQuestionOption);
  dom.questionForm.addEventListener("submit", adminCtrl.handleQuestionFormSubmit);
}

// =========================================================================
// SIKLUS AUTENTIKASI & MASUK KE APLIKASI TERVERIFIKASI
// =========================================================================

/**
 * Mengaktifkan ruang kerja utama bagi akun yang sudah terverifikasi emailnya:
 * memulihkan draft tab, memastikan dokumen profil, membuka rute awal dari Hash URL,
 * menjalankan idle guard 15 menit, dan berlangganan listener Firestore sesuai peran.
 */
async function enterVerifiedApp(firebaseUser, persistedLastActivityAt = null) {
  if (runtimeState.verifiedSessionUid === firebaseUser.uid && activeListeners.profile) {
    return;
  }
  runtimeState.verifiedSessionUid = firebaseUser.uid;
  appState.user = firebaseUser;
  setAuthSessionNotice("");
  const explicitName = runtimeState.pendingRegisterName;
  runtimeState.pendingRegisterName = "";

  // Pulihkan draft kuesioner dari sessionStorage untuk akun ini bila ada
  appState.selectedAnswers = loadQuizDraft(firebaseUser.uid);

  try {
    appState.profile = await firestoreCtrl.ensureUserProfile(firebaseUser, explicitName);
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

  sessionCtrl.startIdleSessionGuard(firebaseUser.uid, persistedLastActivityAt);
  firestoreCtrl.subscribeUserProfile(firebaseUser.uid);
  firestoreCtrl.subscribeQuestions();
  firestoreCtrl.subscribeUserHistory(firebaseUser.uid);
  if (appState.profile?.role === "admin") {
    firestoreCtrl.subscribeAdminRecap();
    firestoreCtrl.subscribeAdminUsers();
  }
}

/**
 * Mendaftarkan pendengar tunggal status autentikasi Firebase (`onAuthStateChanged`).
 * Mengevaluasi timestamp idle tersimpan lintas refresh (`F5`) sebelum memulihkan sesi,
 * mengarahkan akun belum terverifikasi ke Gerbang Verifikasi, dan membersihkan state saat keluar.
 */
function initAuthListener() {
  onAuthStateChanged(auth, async (firebaseUser) => {
    dom.bootScreen.classList.add("hidden");
    setAuthBusy(false);

    if (!firebaseUser) {
      const showTimeoutMsg = idleGuard.pendingTimeoutNotice;
      idleGuard.pendingTimeoutNotice = false;
      runtimeState.verifiedSessionUid = null;
      runtimeState.pendingDeepLinkAssessmentId = null;
      clearAllSessionActivity();
      sessionCtrl.stopIdleSessionGuard();
      firestoreCtrl.stopAllListeners();
      sessionCtrl.closeAllModals();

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
        await sessionCtrl.triggerIdleLogout(true, firebaseUser.uid);
        return;
      }
    }

    if (!isUserEmailVerified(firebaseUser)) {
      runtimeState.verifiedSessionUid = null;
      firestoreCtrl.stopAllListeners();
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
      sessionCtrl.startIdleSessionGuard(firebaseUser.uid, persistedLastActivity);
      return;
    }

    await enterVerifiedApp(firebaseUser, persistedLastActivity);
  });
}

bindStaticEvents();
initAuthListener();
