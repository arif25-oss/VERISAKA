/**
 * ============================================================================
 * VERISAKA — Pengendali Panel Admin (CRUD Bank Soal, Batch Sync & PDF Rekap)
 * ============================================================================
 * Peran Modul     : Menangani seluruh operasi khusus peran Administrator:
 *                   muat & sinkronisasi batch 20 soal standar ISO/IEC 27001,
 *                   modal tambah/ubah soal dengan editor opsi dinamis 2–5 pilihan,
 *                   penyaringan rekap organisasi, serta pencetakan lembar PDF A4
 *                   rekapitulasi organisasi.
 * Keterkaitan     : Menggunakan `db` (`firebase-config.js`), utilitas skor/soal
 *                   (`data-scoring.js`), template cetak (`ui-render.js`), dan
 *                   state terpusat (`app-state.js`).
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";

import { db } from "../../firebase-config.js";
import {
  DEFAULT_QUESTIONS,
  DEFAULT_QUESTION_OPTIONS,
  formatVerificationCode,
  getDomainById,
  getMaturityMeta,
  isValidDocId,
  resolveQuestionOptions,
  sanitizeText,
  translateFirebaseError
} from "../../data-scoring.js";
import { renderAdminRecapPrintSheet } from "../../ui-render.js";
import { closeAccessibleModal, openAccessibleModal } from "../modal-focus.js";
import {
  LIMIT_QUESTIONS,
  appState,
  dom,
  openConfirmModal,
  runtimeState,
  showToast
} from "./app-state.js";

/**
 * Membuat pengendali operasi khusus Administrator (CRUD soal, sinkronisasi batch, dan ekspor PDF).
 */
export function createAdminController({ renderActivePage }) {
  /** Memuat butir soal standar (`default_01`..`default_20`) yang belum ada di koleksi `questions`. */
  async function handleSeedDefaultQuestions() {
    if (appState.profile?.role !== "admin") return;
    appState.seedingQuestions = true;
    renderActivePage();

    try {
      const existingSnap = await getDocs(
        query(collection(db, "questions"), limit(LIMIT_QUESTIONS))
      );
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

  /**
   * Menyinkronkan 20 soal standar pilihan ganda A–E ke Firestore dalam satu `writeBatch`:
   * dokumen default yang sudah ada diperbarui via `update` (mempertahankan `createdAt` sesuai `firestore.rules`),
   * sedangkan dokumen yang belum ada dibuat via `set`.
   */
  async function handleSyncDefaultQuestions() {
    if (appState.profile?.role !== "admin") return;
    appState.seedingQuestions = true;
    renderActivePage();

    try {
      const existingSnap = await getDocs(
        query(collection(db, "questions"), limit(LIMIT_QUESTIONS))
      );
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

  /** Menampilkan konfirmasi eksplisit sebelum Admin memperbarui 20 soal standar di Firestore. */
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

  /** Merender daftar editor opsi jawaban dinamis (2–5 opsi) di dalam modal Bank Soal. */
  function renderQuestionOptionsEditor() {
    const container = dom.qOptionsList;
    const rows = runtimeState.modalOptionsDraft.map((opt, idx) => {
      const row = document.createElement("div");
      row.className = "option-editor-item";

      const top = document.createElement("div");
      top.className = "option-editor-top";

      const title = document.createElement("span");
      title.className = "mono option-editor-label";
      title.textContent = `Pilihan ${idx + 1}`;
      top.appendChild(title);

      if (runtimeState.modalOptionsDraft.length > 2) {
        const btnDel = document.createElement("button");
        btnDel.type = "button";
        btnDel.className = "btn btn-danger-outline btn-sm";
        btnDel.textContent = "Hapus Opsi";
        btnDel.setAttribute("aria-label", `Hapus pilihan ${idx + 1}`);
        btnDel.addEventListener("click", () => {
          runtimeState.modalOptionsDraft.splice(idx, 1);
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
      labelInput.setAttribute("aria-label", `Label pilihan ${idx + 1}`);
      labelInput.value = opt.label;
      labelInput.addEventListener("input", (e) => {
        runtimeState.modalOptionsDraft[idx].label = e.target.value;
      });

      const scoreInput = document.createElement("input");
      scoreInput.type = "number";
      scoreInput.min = "0";
      scoreInput.max = "100";
      scoreInput.required = true;
      scoreInput.placeholder = "Skor (0–100)";
      scoreInput.setAttribute("aria-label", `Skor pilihan ${idx + 1} (0 sampai 100)`);
      scoreInput.value = String(opt.score);
      scoreInput.addEventListener("input", (e) => {
        runtimeState.modalOptionsDraft[idx].score = e.target.value;
      });

      grid.appendChild(labelInput);
      grid.appendChild(scoreInput);

      const descInput = document.createElement("input");
      descInput.type = "text";
      descInput.maxLength = 140;
      descInput.placeholder =
        "Keterangan singkat (opsional), mis. Diterapkan penuh & terdokumentasi";
      descInput.setAttribute("aria-label", `Keterangan singkat pilihan ${idx + 1} (opsional)`);
      descInput.value = opt.description;
      descInput.addEventListener("input", (e) => {
        runtimeState.modalOptionsDraft[idx].description = e.target.value;
      });

      row.appendChild(top);
      row.appendChild(grid);
      row.appendChild(descInput);
      return row;
    });

    container.replaceChildren(...rows);
    if (dom.btnAddOption) {
      dom.btnAddOption.disabled = runtimeState.modalOptionsDraft.length >= 5;
    }
  }

  /** Membuka modal tambah atau ubah soal audit dan mengisi nilai awalnya ke formulir. */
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
      runtimeState.modalOptionsDraft = resolveQuestionOptions(existingQuestion).map((o) => ({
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
      runtimeState.modalOptionsDraft = DEFAULT_QUESTION_OPTIONS.map((o) => ({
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

  /** Menutup modal tambah/ubah pertanyaan audit. */
  function closeQuestionModal() {
    closeAccessibleModal(dom.questionModal);
  }

  /** Menambahkan satu opsi jawaban baru ke draf editor soal (batas maksimal 5 opsi). */
  function handleAddQuestionOption() {
    if (runtimeState.modalOptionsDraft.length >= 5) return;
    const nextIdx = runtimeState.modalOptionsDraft.length + 1;
    runtimeState.modalOptionsDraft.push({
      key: `opt_${Date.now().toString().slice(-6)}_${nextIdx}`,
      label: "",
      description: "",
      score: "50"
    });
    renderQuestionOptionsEditor();
  }

  /**
   * Memvalidasi dan menyimpan formulir tambah/ubah soal audit ke Firestore.
   * Jika koleksi `questions` masih kosong saat pertama kali diedit, 20 soal standar ikut dimaterialisasi.
   */
  async function handleQuestionFormSubmit(e) {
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

    if (runtimeState.modalOptionsDraft.length < 2 || runtimeState.modalOptionsDraft.length > 5) {
      dom.questionFormError.textContent = "Pertanyaan harus memiliki 2 sampai 5 opsi jawaban.";
      dom.questionFormError.classList.remove("hidden");
      return;
    }

    const usedKeys = new Set();
    const sanitizedOptions = [];
    for (let idx = 0; idx < runtimeState.modalOptionsDraft.length; idx++) {
      const raw = runtimeState.modalOptionsDraft[idx];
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
  }

  /**
   * Menyaring daftar akun dan riwayat penilaian Admin berdasarkan kata kunci pencarian,
   * tingkat kematangan, peran akun, dan pengguna terpilih.
   */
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
      const shortCode = row.integrityHash
        ? formatVerificationCode(row.integrityHash).toLowerCase()
        : "";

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

  /** Menutup modal pilihan cakupan ekspor PDF Admin. */
  function closeAdminExportModal() {
    closeAccessibleModal(dom.adminExportModal);
  }

  /** Merender lembar cetak A4 rekap organisasi lalu memanggil dialog cetak browser (`window.print`). */
  function printAdminRecapPdf(useFiltered) {
    if (appState.profile?.role !== "admin" || !dom.adminPrintSheet) return;
    const { allUsers, allAssessments, filteredUsers, filteredAssessments } =
      computeFilteredAdminData();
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

  /** Membuka dialog pilihan ekspor PDF (data terfilter vs seluruh user) atau langsung mencetak. */
  function openAdminExportPdf() {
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
  }

  return {
    handleSeedDefaultQuestions,
    requestSyncDefaultQuestionsConfirmation,
    handleSyncDefaultQuestions,
    renderQuestionOptionsEditor,
    openQuestionModal,
    closeQuestionModal,
    handleAddQuestionOption,
    handleQuestionFormSubmit,
    computeFilteredAdminData,
    openAdminExportPdf,
    closeAdminExportModal,
    printAdminRecapPdf
  };
}
