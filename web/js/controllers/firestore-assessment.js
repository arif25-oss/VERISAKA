/**
 * ============================================================================
 * VERISAKA — Pengendali Sinkronisasi Firestore & Pengiriman Penilaian Audit
 * ============================================================================
 * Peran Modul     : Mengelola seluruh listener real-time Firestore berbatas kuota
 *                   (profil pengguna, bank soal, riwayat audit pribadi, rekap
 *                   dan daftar akun Admin), hidrasi deep-link `#/hasil/:id`,
 *                   navigasi otomatis ke soal kosong pertama, serta alur
 *                   penyegelan permanen `VERISAKA-SHA256-V2` saat kirim audit.
 * Keterkaitan     : Berkomunikasi langsung dengan `db` (`firebase-config.js`),
 *                   mesin skor & segel (`data-scoring.js`), draft `sessionStorage`
 *                   (`draft-router.js`), dan state global (`app-state.js`).
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  updateDoc,
  where
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

import { db } from "../../firebase-config.js";
import {
  DEFAULT_QUESTIONS,
  computeAssessment,
  computeAssessmentIntegrityHash,
  isValidDocId,
  resolveQuestionOptions,
  sanitizeText,
  translateFirebaseError
} from "../../data-scoring.js";
import {
  clearQuizDraft,
  getRemainingSubmitCooldownMs,
  loadLastSubmitTimestamp,
  mergeUniqueAssessments,
  saveLastSubmitTimestamp,
  saveQuizDraft
} from "../draft-router.js";
import {
  ASSESSMENT_SUBMIT_COOLDOWN_MS,
  LIMIT_ADMIN_ASSESSMENTS,
  LIMIT_ADMIN_USERS,
  LIMIT_QUESTIONS,
  LIMIT_USER_ASSESSMENTS,
  activeListeners,
  appState,
  dom,
  openConfirmModal,
  runtimeState,
  showToast
} from "./app-state.js";

/**
 * Membuat pengendali sinkronisasi data Firestore dan siklus submit penilaian audit.
 * Menerima callback navigasi/render agar tidak bergantung melingkar pada `app.js`.
 */
export function createFirestoreAssessmentController({
  renderActivePage,
  syncHeaderUi,
  navigateTo
}) {
  /** Melepaskan satu listener `onSnapshot` secara aman untuk mencegah kebocoran memori/kuota. */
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

  /** Melepaskan listener khusus Admin dan mengosongkan data rekap saat peran dicabut atau logout. */
  function stopAdminListeners() {
    stopListener("adminRecap");
    stopListener("adminUsers");
    appState.adminAssessments = [];
    appState.adminHasMoreRecap = false;
    appState.adminLoadingMoreRecap = false;
    runtimeState.adminRecapBaseLastDoc = null;
    runtimeState.adminRecapExtraLastDoc = null;
    runtimeState.adminRecapExtraDocs = [];
    appState.adminUsers = [];
    appState.adminRecapLoading = false;
    appState.adminRecapError = null;
    appState.adminUsersLoading = false;
    appState.adminUsersError = null;
  }

  /** Melepaskan seluruh listener aktif (profil, soal, riwayat, dan Admin) sekaligus. */
  function stopAllListeners() {
    stopListener("profile");
    stopListener("questions");
    stopListener("history");
    stopAdminListeners();
  }

  /**
   * Memastikan dokumen profil `users/{uid}` tersedia di Firestore.
   * Akun baru selalu dibuat dengan `role: "pengguna"` (promosi Admin hanya lewat Firebase Console).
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
      const nextEmail =
        normalizedEmail && existingEmail !== normalizedEmail
          ? safeEmail
          : existing.email || safeEmail;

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

  /**
   * Berlangganan perubahan dokumen profil `users/{uid}` secara real-time.
   * Otomatis membuka atau menutup listener Admin bila peran pengguna diubah di server.
   */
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
          } else if (
            !isNowAdmin &&
            (wasAdmin || activeListeners.adminRecap || activeListeners.adminUsers)
          ) {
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

  /**
   * Berlangganan bank soal `questions` (maks. 50 butir) dengan fallback 20 soal standar lokal.
   * Turut memangkas jawaban draft yang soal atau opsinya sudah berubah agar tidak memicu skor cacat.
   */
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

  /** Memperbarui state riwayat audit pribadi serta menyelaraskan dokumen aktif & deep-link tertunda. */
  function applyUserHistorySnapshot(items) {
    appState.history = items;
    appState.historyLoading = false;
    appState.historyError = null;

    if (runtimeState.pendingDeepLinkAssessmentId) {
      const deepMatch = items.find((i) => i.id === runtimeState.pendingDeepLinkAssessmentId);
      if (deepMatch) {
        appState.activeAssessment = deepMatch;
        appState.activeAssessmentIntegrity = null;
        runtimeState.pendingDeepLinkAssessmentId = null;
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

  /**
   * Berlangganan riwayat penilaian milik pengguna yang sedang login (`where userId == uid`).
   * Otomatis mundur ke kueri tanpa `orderBy` jika indeks komposit Firestore belum tersedia.
   */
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
        const list = snapshot.docs
          .filter((d) => !d.metadata?.hasPendingWrites)
          .map((d) => ({ id: d.id, ...d.data() }));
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

  /** Berlangganan seluruh rekap penilaian organisasi (khusus Admin, 100 terbaru real-time + cursor pagination). */
  function subscribeAdminRecap() {
    if (appState.profile?.role !== "admin") return;
    stopListener("adminRecap");
    appState.adminRecapLoading = true;
    appState.adminRecapError = null;
    appState.adminLoadingMoreRecap = false;
    runtimeState.adminRecapBaseLastDoc = null;
    runtimeState.adminRecapExtraLastDoc = null;
    runtimeState.adminRecapExtraDocs = [];
    renderActivePage();

    const qRef = query(
      collection(db, "assessments"),
      orderBy("createdAt", "desc"),
      limit(LIMIT_ADMIN_ASSESSMENTS)
    );
    activeListeners.adminRecap = onSnapshot(
      qRef,
      (snapshot) => {
        const confirmedDocs = snapshot.docs.filter((d) => !d.metadata?.hasPendingWrites);
        const liveDocs = confirmedDocs.map((d) => ({ id: d.id, ...d.data() }));
        runtimeState.adminRecapBaseLastDoc =
          confirmedDocs.length > 0 ? confirmedDocs[confirmedDocs.length - 1] : null;
        appState.adminAssessments = mergeUniqueAssessments(liveDocs, runtimeState.adminRecapExtraDocs);
        if (runtimeState.adminRecapExtraDocs.length === 0) {
          appState.adminHasMoreRecap = confirmedDocs.length >= LIMIT_ADMIN_ASSESSMENTS;
        }
        if (runtimeState.pendingDeepLinkAssessmentId) {
          const deepMatch = appState.adminAssessments.find(
            (i) => i.id === runtimeState.pendingDeepLinkAssessmentId
          );
          if (deepMatch) {
            appState.activeAssessment = deepMatch;
            appState.activeAssessmentIntegrity = null;
            runtimeState.pendingDeepLinkAssessmentId = null;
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

  /** Memuat halaman berikutnya (hingga 100 laporan lebih lama) pada tab Rekap Admin menggunakan kursor `startAfter`. */
  async function loadMoreAdminRecap() {
    if (
      appState.profile?.role !== "admin" ||
      appState.adminLoadingMoreRecap ||
      !appState.adminHasMoreRecap
    ) {
      return;
    }
    const cursorDoc = runtimeState.adminRecapExtraLastDoc || runtimeState.adminRecapBaseLastDoc;
    if (!cursorDoc) {
      appState.adminHasMoreRecap = false;
      renderActivePage();
      return;
    }

    appState.adminLoadingMoreRecap = true;
    renderActivePage();
    try {
      const nextQuery = query(
        collection(db, "assessments"),
        orderBy("createdAt", "desc"),
        startAfter(cursorDoc),
        limit(LIMIT_ADMIN_ASSESSMENTS)
      );
      const snap = await getDocs(nextQuery);
      const olderDocs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (snap.docs.length > 0) {
        runtimeState.adminRecapExtraLastDoc = snap.docs[snap.docs.length - 1];
        runtimeState.adminRecapExtraDocs = mergeUniqueAssessments(
          runtimeState.adminRecapExtraDocs,
          olderDocs
        );
        appState.adminAssessments = mergeUniqueAssessments(
          appState.adminAssessments,
          runtimeState.adminRecapExtraDocs
        );
      }
      appState.adminHasMoreRecap = snap.docs.length >= LIMIT_ADMIN_ASSESSMENTS;
      if (olderDocs.length > 0) {
        showToast(`${olderDocs.length} laporan tambahan berhasil dimuat.`);
      } else {
        showToast("Seluruh laporan penilaian telah ditampilkan.");
      }
    } catch (err) {
      showToast(translateFirebaseError(err));
    } finally {
      appState.adminLoadingMoreRecap = false;
      renderActivePage();
    }
  }

  /** Berlangganan direktori akun pengguna terdaftar (khusus Admin, dibatasi 200 akun). */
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

  /** Memuat dokumen penilaian secara langsung saat pengguna membuka tautan `#/hasil/:id`. */
  async function hydrateAssessmentById(assessmentId) {
    if (!assessmentId || !isValidDocId(assessmentId) || !appState.user) return;
    const localMatch =
      appState.history.find((h) => h.id === assessmentId) ||
      appState.adminAssessments.find((h) => h.id === assessmentId);
    if (localMatch) {
      appState.activeAssessment = localMatch;
      appState.activeAssessmentIntegrity = null;
      appState.resultRecFilter = "all";
      runtimeState.pendingDeepLinkAssessmentId = null;
      renderActivePage();
      return;
    }

    runtimeState.pendingDeepLinkAssessmentId = assessmentId;
    try {
      const snap = await getDoc(doc(db, "assessments", assessmentId));
      if (snap.exists()) {
        appState.activeAssessment = { id: snap.id, ...snap.data() };
        appState.activeAssessmentIntegrity = null;
        appState.resultRecFilter = "all";
        runtimeState.pendingDeepLinkAssessmentId = null;
        if (appState.route === "result") renderActivePage();
      }
    } catch {
      /* Akses ditolak atau offline — biarkan fallback riwayat terbaru */
    }
  }

  /** Mengarahkan viewport dan fokus keyboard secara otomatis ke pertanyaan pertama yang belum dijawab. */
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

  /** Memeriksa apakah pengiriman penilaian sedang berada dalam jendela jeda anti-submit ganda. */
  function getActiveSubmitCooldownSeconds() {
    const uid = appState.user?.uid;
    const now = Date.now();
    const persistedTs = uid ? loadLastSubmitTimestamp(uid, now) : 0;
    const latestTs = Math.max(runtimeState.lastAssessmentSubmittedAt || 0, persistedTs);
    const remainingMs = getRemainingSubmitCooldownMs(latestTs, now, ASSESSMENT_SUBMIT_COOLDOWN_MS);
    return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
  }

  /**
   * Menghitung skor akhir 5 pilar, menyanitasi jawaban, membentuk segel SHA-256 V2,
   * lalu menyimpannya sebagai dokumen immutable di koleksi `assessments` dengan timeout 15 detik.
   */
  async function handleSubmitAssessment() {
    if (!appState.user || appState.questions.length === 0) return;

    const cooldownSecs = getActiveSubmitCooldownSeconds();
    if (cooldownSecs > 0) {
      showToast(`Mohon tunggu ${cooldownSecs} detik sebelum mengirim penilaian berikutnya.`);
      return;
    }

    const unanswered = appState.questions.filter((q) => !appState.selectedAnswers?.[q.id]).length;
    if (unanswered > 0) {
      focusFirstUnansweredQuestion(true);
      return;
    }
    appState.highlightedQuestionId = null;

    appState.submittingAssessment = true;
    renderActivePage();

    let pendingDocId = null;
    try {
      const computed = computeAssessment(appState.questions, appState.selectedAnswers);
      const newDocRef = doc(collection(db, "assessments"));
      pendingDocId = newDocRef.id;
      const cleanUserNama =
        sanitizeText(appState.profile?.nama || appState.user.displayName || "Pengguna Audit", 100) ||
        "Pengguna Audit";
      const sanitizedAnswers = computed.answers.map((ans, idx) => ({
        questionId: sanitizeText(ans.questionId, 128) || `soal_${idx + 1}`,
        domainId: Math.min(5, Math.max(1, Math.round(Number(ans.domainId) || 1))),
        domainNama: sanitizeText(ans.domainNama, 100) || "Kebijakan Keamanan",
        urutan: Math.min(50, Math.max(1, Math.round(Number(ans.urutan) || idx + 1))),
        teksPertanyaan: sanitizeText(ans.teksPertanyaan, 500),
        jawaban: sanitizeText(ans.jawaban, 80) || "Tidak",
        skor: Math.min(100, Math.max(0, Math.round(Number(ans.skor) || 0))),
        rekomendasi: sanitizeText(ans.rekomendasi, 800)
      }));
      const sealedAtMillis = Math.trunc(Date.now());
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

      const submittedAt = Date.now();
      runtimeState.lastAssessmentSubmittedAt = submittedAt;
      saveLastSubmitTimestamp(appState.user.uid, submittedAt);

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
      if (pendingDocId && appState.activeAssessment?.id === pendingDocId) {
        appState.activeAssessment = appState.history.find((h) => h.id !== pendingDocId) || null;
        appState.activeAssessmentIntegrity = null;
      }
      showToast(translateFirebaseError(err));
    } finally {
      appState.submittingAssessment = false;
      renderActivePage();
    }
  }

  /** Memverifikasi kelengkapan 100% jawaban lalu membuka modal konfirmasi sebelum penyegelan permanen. */
  function requestSubmitAssessmentConfirmation() {
    if (!appState.user || appState.questions.length === 0 || appState.submittingAssessment) return;
    const cooldownSecs = getActiveSubmitCooldownSeconds();
    if (cooldownSecs > 0) {
      showToast(`Mohon tunggu ${cooldownSecs} detik sebelum mengirim penilaian berikutnya.`);
      return;
    }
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

  return {
    stopListener,
    stopAdminListeners,
    stopAllListeners,
    ensureUserProfile,
    subscribeUserProfile,
    subscribeQuestions,
    applyUserHistorySnapshot,
    subscribeUserHistory,
    subscribeAdminRecap,
    loadMoreAdminRecap,
    subscribeAdminUsers,
    hydrateAssessmentById,
    focusFirstUnansweredQuestion,
    requestSubmitAssessmentConfirmation,
    handleSubmitAssessment
  };
}
