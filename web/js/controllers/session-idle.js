/**
 * ============================================================================
 * VERISAKA — Pengendali Sesi Idle 15 Menit, Logout Aman & Sheet Akun Mobile
 * ============================================================================
 * Peran Modul     : Menjaga keamanan sesi aktif dengan pemantauan idle 15 menit
 *                   (peringatan 60 detik di menit ke-14), penyimpanan timestamp
 *                   aktivitas lintas-refresh (`sessionStorage`), penyelamatan
 *                   draft kuesioner sebelum auto-logout, konfirmasi logout manual,
 *                   dan pengelolaan bottom-sheet akun mobile.
 * Keterkaitan     : Menggunakan `signOut` dari Firebase Auth, utilitas sesi dari
 *                   `draft-router.js`, serta factory callback untuk memutus
 *                   listener Firestore dan menutup modal lintas-controller.
 */
import { signOut } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";

import { auth } from "../../firebase-config.js";
import {
  clearAllSessionActivity,
  clearQuizDraft,
  clearSessionLastActivity,
  evaluatePersistedIdleState,
  saveQuizDraft,
  saveSessionLastActivity
} from "../draft-router.js";
import { closeAccessibleModal, openAccessibleModal } from "../modal-focus.js";
import {
  ACTIVITY_PERSIST_THROTTLE_MS,
  SESSION_IDLE_TIMEOUT_MS,
  SESSION_IDLE_WARNING_MS,
  appState,
  closeConfirmModal,
  dom,
  idleGuard,
  openConfirmModal,
  runtimeState,
  showToast
} from "./app-state.js";
import { setVerifyFeedback, startVerifyResendCooldown } from "./auth-ui.js";

/**
 * Membuat pengendali siklus sesi idle, logout aman, dan sheet akun mobile.
 * Pola factory dipakai agar koordinasi penutupan listener/modal bebas dari impor sirkular.
 */
export function createSessionIdleController({
  stopAllListeners,
  closeQuestionModal,
  closeAdminExportModal
}) {
  /** Membuka bottom-sheet profil dan pengaturan tema pada tampilan mobile. */
  function openMobileAccountSheet() {
    if (!dom.mobileAccountSheet) return;
    dom.btnMobileAccount?.setAttribute("aria-expanded", "true");
    openAccessibleModal(dom.mobileAccountSheet, {
      initialFocusEl: dom.btnCloseMobileSheet,
      onEscape: () => closeMobileAccountSheet()
    });
  }

  /** Menutup bottom-sheet profil mobile dan menyinkronkan atribut `aria-expanded`. */
  function closeMobileAccountSheet(options = {}) {
    if (!dom.mobileAccountSheet) return;
    dom.btnMobileAccount?.setAttribute("aria-expanded", "false");
    closeAccessibleModal(dom.mobileAccountSheet, options);
  }

  /** Menutup seluruh modal dan sheet yang mungkin terbuka saat sesi berakhir atau berubah. */
  function closeAllModals() {
    closeConfirmModal();
    closeQuestionModal();
    closeAdminExportModal();
    closeMobileAccountSheet({ restoreFocus: false });
    closeAccessibleModal(dom.aboutModal, { restoreFocus: false });
    closeAccessibleModal(dom.privacyModal, { restoreFocus: false });
    closeAccessibleModal(dom.resetPasswordModal, { restoreFocus: false });
    closeAccessibleModal(dom.idleWarningModal, { restoreFocus: false });
    idleGuard.warningVisible = false;
  }

  /** Menghentikan timer penjaga idle dan menyembunyikan modal peringatan bila sedang tampil. */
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

  /**
   * Mengeksekusi logout manual secara bersih: menghapus draft kuesioner & timestamp sesi,
   * memutus semua listener Firestore, lalu memanggil `signOut(auth)`.
   */
  async function performManualLogout() {
    runtimeState.isIntentionalLogout = true;
    try {
      if (appState.user?.uid) {
        clearQuizDraft(appState.user.uid);
        clearSessionLastActivity(appState.user.uid);
      }
      clearAllSessionActivity();
      idleGuard.pendingTimeoutNotice = false;
      stopIdleSessionGuard();
      stopAllListeners();
      runtimeState.pendingRegisterName = "";
      await signOut(auth);
      showToast("Anda telah keluar.");
    } finally {
      runtimeState.isIntentionalLogout = false;
    }
  }

  /** Menampilkan modal konfirmasi sebelum logout manual, dengan peringatan jika masih ada draft. */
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

  /**
   * Mereset stempel waktu aktivitas terakhir ketika pengguna berinteraksi.
   * Penulisan ke `sessionStorage` di-throttle (1 detik) agar tidak membebani I/O browser.
   */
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

  /**
   * Memicu logout otomatis saat batas idle 15 menit tercapai (termasuk setelah refresh/berpindah tab).
   * Draft kuesioner tetap diselamatkan ke `sessionStorage` agar tidak hilang ketika pengguna login ulang.
   */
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
    runtimeState.pendingRegisterName = "";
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

  /**
   * Mengevaluasi durasi diam sesi saat ini terhadap batas peringatan (14 menit) dan kedaluwarsa (15 menit).
   * Dipanggil setiap 1 detik dan segera saat tab kembali aktif (`visibilitychange` / `focus`).
   */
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

  /**
   * Mengaktifkan penjaga sesi idle untuk UID aktif.
   * Jika ada timestamp aktivitas tersimpan dari sebelum refresh, durasi idle dilanjutkan secara jujur.
   */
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

  return {
    openMobileAccountSheet,
    closeMobileAccountSheet,
    closeAllModals,
    performManualLogout,
    requestLogoutConfirmation,
    resetIdleActivityTimer,
    triggerIdleLogout,
    evaluateIdleSession,
    startIdleSessionGuard,
    stopIdleSessionGuard
  };
}
