/**
 * Renderer halaman Kuesioner 5 Pilar (Desktop 2-Kolom Terfokus & Mobile 1-Kolom Presisi)
 * dilengkapi pembaruan DOM terarah (targeted DOM patching) agar pilihan jawaban tidak
 * menghancurkan fokus keyboard atau menggeser posisi gulir pengguna.
 */
import { SECURITY_DOMAINS, resolveQuestionOptions } from "../../data-scoring.js";
import {
  checkCircleIcon,
  el,
  renderSectionError,
  renderSkeletonRows
} from "../dom-utils.js";

/** Menentukan apakah opsi jawaban cocok dengan jawaban yang tersimpan di state. */
function isOptionChosen(chosen, opt) {
  if (!chosen) return false;
  if (typeof chosen === "object") {
    return (
      (Boolean(opt.key) && chosen.key === opt.key) ||
      (chosen.label === opt.label && Number(chosen.score) === Number(opt.score))
    );
  }
  return chosen === opt.key || chosen === opt.label;
}

/** Merender satu kartu pertanyaan dengan grup radio ARIA standar (Desktop & Mobile). */
function buildQuestionCard(q, idx, chosen, isMobile) {
  const qOptions = resolveQuestionOptions(q);
  const optionClass = isMobile ? "mq-option-row" : "answer-option";

  return el(
    "article",
    {
      className: "question-card",
      dataset: { questionCard: q.id }
    },
    el(
      "div",
      { className: "question-meta-row" },
      el("span", { className: "question-domain-tag" }, `${q.domainId}. ${q.domainNama}`),
      el("span", { className: "question-num-tag" }, `No. ${q.urutan || idx + 1}`)
    ),
    el("h4", { className: "question-text" }, q.teksPertanyaan),
    el(
      "div",
      {
        className: "answer-options-list",
        role: "radiogroup",
        "aria-label": `Pilihan jawaban butir ${q.urutan || idx + 1}`,
        dataset: { radiogroupFor: q.id }
      },
      qOptions.map((opt) => {
        const isSelected = isOptionChosen(chosen, opt);
        return el(
          "button",
          {
            type: "button",
            className: `${optionClass} ${isSelected ? "selected" : ""}`.trim(),
            dataset: {
              action: "select-answer",
              questionId: q.id,
              optionKey: opt.key
            },
            role: "radio",
            "aria-checked": isSelected ? "true" : "false"
          },
          el(
            "span",
            { className: "option-left" },
            el("span", {
              className: `radio-indicator ${isSelected ? "checked" : ""}`.trim(),
              "aria-hidden": "true"
            }),
            el(
              "span",
              { className: "option-copy" },
              el("strong", { className: "option-label" }, opt.label),
              opt.description ? el("span", { className: "option-desc" }, opt.description) : null
            )
          ),
          el("span", { className: "option-score" }, String(opt.score))
        );
      })
    )
  );
}

/**
 * Merender halaman Kuesioner lengkap (Desktop 2-kolom dengan rel domain kiri;
 * Mobile <= 820px dengan header sticky, chip filter domain 1 baris, dan footer submit muncul saat 100%).
 */
export function renderQuestionnaireView(state) {
  if (state.questionsLoading) {
    return renderSkeletonRows(4, "Memuat bank pertanyaan audit...");
  }

  const questions = (state.questions ?? []).slice(0, 50);
  const totalCount = questions.length;
  const answeredCount = questions.filter((q) => Boolean(state.selectedAnswers?.[q.id])).length;
  const progressPct = totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;
  const isAllAnswered = totalCount > 0 && answeredCount === totalCount;

  if (state.isMobileViewport) {
    const selectedFilter = Number(state.mobileDomainFilter ?? 0);
    const visibleQuestions = (
      selectedFilter === 0
        ? questions
        : questions.filter((q) => Number(q.domainId) === selectedFilter)
    )
      .slice()
      .sort((a, b) => Number(a.urutan) - Number(b.urutan));

    return el(
      "div",
      { className: "mq-root" },
      el(
        "div",
        { className: "mq-header" },
        el(
          "div",
          { className: "mq-header-top" },
          el("strong", { className: "mq-title" }, "Kuesioner Keamanan Informasi"),
          el(
            "span",
            { className: "mq-counter mono", dataset: { quizCounter: "mobile" } },
            `${answeredCount} / ${totalCount}`
          )
        ),
        el(
          "div",
          { className: "progress-track", "aria-hidden": "true" },
          el("div", {
            className: "progress-fill",
            dataset: { quizProgressFill: "true" },
            style: { width: `${progressPct}%` }
          })
        ),
        el(
          "div",
          { className: "mq-chip-row", role: "tablist", "aria-label": "Filter Domain Kuesioner" },
          el(
            "button",
            {
              type: "button",
              className: `mq-chip ${selectedFilter === 0 ? "active" : ""}`.trim(),
              dataset: { action: "select-mobile-domain", domainId: 0, domainChip: "0" },
              role: "tab",
              "aria-selected": selectedFilter === 0 ? "true" : "false"
            },
            `Semua (${totalCount})`
          ),
          SECURITY_DOMAINS.map((d) => {
            const dQuestions = questions.filter((q) => Number(q.domainId) === d.id);
            if (dQuestions.length === 0) return null;
            const dDone = dQuestions.filter((q) => Boolean(state.selectedAnswers?.[q.id])).length;
            const isActive = selectedFilter === d.id;
            return el(
              "button",
              {
                type: "button",
                className: `mq-chip ${isActive ? "active" : ""}`.trim(),
                dataset: {
                  action: "select-mobile-domain",
                  domainId: d.id,
                  domainChip: String(d.id),
                  domainName: d.nama
                },
                role: "tab",
                "aria-selected": isActive ? "true" : "false"
              },
              `${d.id}. ${d.nama} (${dDone}/${dQuestions.length})`
            );
          })
        )
      ),
      state.questionsError ? renderSectionError(state.questionsError, "retry-questions") : null,
      state.usingStarterFallback
        ? el(
            "div",
            { className: "alert alert-info" },
            "Menampilkan 20 pertanyaan bawaan ISO/IEC 27001 karena bank soal tersimpan masih kosong."
          )
        : null,
      el(
        "div",
        { className: "stack-sm" },
        visibleQuestions.length === 0
          ? el(
              "div",
              { className: "card card-compact" },
              el("span", { className: "history-meta" }, "Belum ada pertanyaan pada domain ini.")
            )
          : visibleQuestions.map((q, idx) =>
              buildQuestionCard(q, idx, state.selectedAnswers?.[q.id] ?? null, true)
            )
      ),
      el(
        "div",
        {
          className: `mq-submit-footer ${isAllAnswered ? "" : "hidden"}`.trim(),
          dataset: { quizSubmitFooter: "mobile" }
        },
        el(
          "button",
          {
            type: "button",
            className: "btn btn-primary btn-block mq-submit-btn",
            dataset: { action: "submit-assessment" },
            disabled: state.submittingAssessment
          },
          checkCircleIcon(),
          el(
            "span",
            null,
            state.submittingAssessment ? "Menyimpan Hasil Penilaian..." : "Simpan & Hitung Skor"
          )
        )
      )
    );
  }

  // Mode Desktop / Tablet (>= 821px): Tata letak 2 kolom terfokus (sidebar progres + domain di kiri)
  const activeDomainId = state.activeDomainId || 1;
  const activeDomain = SECURITY_DOMAINS.find((d) => d.id === activeDomainId) ?? SECURITY_DOMAINS[0];
  const domainQuestions = questions
    .filter((q) => Number(q.domainId) === activeDomainId)
    .sort((a, b) => Number(a.urutan) - Number(b.urutan));

  const domainIdx = SECURITY_DOMAINS.findIndex((d) => d.id === activeDomainId);
  const prevDomain = domainIdx > 0 ? SECURITY_DOMAINS[domainIdx - 1] : null;
  const nextDomain = domainIdx < SECURITY_DOMAINS.length - 1 ? SECURITY_DOMAINS[domainIdx + 1] : null;

  return el(
    "div",
    { className: "stack-md" },
    state.questionsError ? renderSectionError(state.questionsError, "retry-questions") : null,
    state.usingStarterFallback
      ? el(
          "div",
          { className: "alert alert-info" },
          "Menampilkan 20 pertanyaan bawaan standar ISO/IEC 27001 karena bank soal tersimpan masih kosong."
        )
      : null,
    el(
      "div",
      { className: "quiz-desktop-layout" },
      el(
        "aside",
        { className: "quiz-sidebar", "aria-label": "Progres dan Navigasi Domain" },
        el(
          "div",
          { className: "quiz-progress-box" },
          el(
            "div",
            { className: "quiz-progress-head" },
            el("span", { className: "stat-label" }, "Progres Audit"),
            el(
              "span",
              { className: "mono", style: { fontSize: "0.84rem", fontWeight: "700" }, dataset: { quizCounter: "desktop" } },
              `${answeredCount}/${totalCount} (${progressPct}%)`
            )
          ),
          el(
            "div",
            { className: "progress-track", "aria-hidden": "true" },
            el("div", {
              className: "progress-fill",
              dataset: { quizProgressFill: "true" },
              style: { width: `${progressPct}%` }
            })
          ),
          el(
            "div",
            { className: "history-meta", style: { fontSize: "0.74rem" }, dataset: { quizDraftNote: "true" } },
            answeredCount > 0
              ? "Draft jawaban tersimpan otomatis di sesi ini."
              : "Jawab seluruh butir pada 5 pilar untuk menghitung skor."
          )
        ),
        el(
          "div",
          { className: "domain-rail", role: "tablist", "aria-label": "Pilih Pilar Keamanan" },
          SECURITY_DOMAINS.map((d) => {
            const dQuestions = questions.filter((q) => Number(q.domainId) === d.id);
            const dDone = dQuestions.filter((q) => Boolean(state.selectedAnswers?.[q.id])).length;
            const isComplete = dQuestions.length > 0 && dDone === dQuestions.length;
            return el(
              "button",
              {
                type: "button",
                className: `domain-pill ${d.id === activeDomainId ? "active" : ""}`.trim(),
                dataset: { action: "select-domain", domainId: d.id, domainPill: String(d.id) },
                role: "tab",
                "aria-selected": d.id === activeDomainId ? "true" : "false"
              },
              el("span", null, `${d.id}. ${d.nama}`),
              el(
                "span",
                {
                  className: `domain-pill-count ${isComplete ? "complete" : ""}`.trim(),
                  dataset: { domainPillCount: String(d.id) }
                },
                `${dDone}/${dQuestions.length}`
              )
            );
          })
        )
      ),
      el(
        "div",
        { className: "quiz-main-col" },
        el(
          "div",
          { className: "quiz-domain-banner" },
          el(
            "div",
            null,
            el("span", { className: "eyebrow-badge" }, `PILAR 0${activeDomain.id} DARI 05`),
            el("h3", null, activeDomain.nama),
            el("div", { className: "history-meta" }, activeDomain.subtitle)
          )
        ),
        domainQuestions.length === 0
          ? el(
              "div",
              { className: "card card-compact" },
              el("span", { className: "history-meta" }, "Belum ada pertanyaan pada domain ini.")
            )
          : domainQuestions.map((q, idx) =>
              buildQuestionCard(q, idx, state.selectedAnswers?.[q.id] ?? null, false)
            ),
        el(
          "div",
          { className: "quiz-footer-bar" },
          el(
            "div",
            { className: "actions-row" },
            prevDomain
              ? el(
                  "button",
                  {
                    type: "button",
                    className: "btn btn-outline",
                    dataset: { action: "select-domain", domainId: prevDomain.id }
                  },
                  `Sebelumnya: ${prevDomain.nama}`
                )
              : el("span")
          ),
          el(
            "div",
            { className: "actions-row" },
            nextDomain
              ? el(
                  "button",
                  {
                    type: "button",
                    className: "btn btn-outline-primary",
                    dataset: { action: "select-domain", domainId: nextDomain.id }
                  },
                  `Berikutnya: ${nextDomain.nama}`
                )
              : null,
            el(
              "button",
              {
                type: "button",
                className: "btn btn-primary",
                dataset: { action: "submit-assessment" },
                disabled: state.submittingAssessment || totalCount === 0
              },
              checkCircleIcon(),
              el("span", null, state.submittingAssessment ? "Menyimpan..." : "Simpan & Hitung Skor")
            )
          )
        )
      )
    )
  );
}

/**
 * Melakukan pembaruan DOM terarah (targeted DOM patching) ketika pengguna memilih opsi jawaban
 * kuesioner — tanpa merender ulang seluruh halaman sehingga fokus keyboard dan scroll tetap utuh.
 */
export function patchQuestionnaireSelection(containerEl, state, questionId) {
  if (!containerEl) return false;
  const cardEl = containerEl.querySelector(`[data-question-card="${CSS.escape(String(questionId))}"]`);
  if (!cardEl) return false;

  const questions = (state.questions ?? []).slice(0, 50);
  const totalCount = questions.length;
  const answeredCount = questions.filter((q) => Boolean(state.selectedAnswers?.[q.id])).length;
  const progressPct = totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;
  const isAllAnswered = totalCount > 0 && answeredCount === totalCount;
  const chosen = state.selectedAnswers?.[questionId] ?? null;

  // 1. Perbarui status opsi radio hanya pada pertanyaan terkait
  const optionButtons = cardEl.querySelectorAll('[data-action="select-answer"]');
  optionButtons.forEach((btn) => {
    const optKey = btn.dataset.optionKey;
    const isSelected = Boolean(chosen && chosen.key === optKey);
    btn.classList.toggle("selected", isSelected);
    btn.setAttribute("aria-checked", isSelected ? "true" : "false");
    const radioDot = btn.querySelector(".radio-indicator");
    if (radioDot) radioDot.classList.toggle("checked", isSelected);
  });

  // 2. Perbarui penghitung progres & lebar progress bar
  const desktopCounter = containerEl.querySelector('[data-quiz-counter="desktop"]');
  if (desktopCounter) {
    desktopCounter.textContent = `${answeredCount}/${totalCount} (${progressPct}%)`;
  }
  const mobileCounter = containerEl.querySelector('[data-quiz-counter="mobile"]');
  if (mobileCounter) {
    mobileCounter.textContent = `${answeredCount} / ${totalCount}`;
  }
  const progressFill = containerEl.querySelector("[data-quiz-progress-fill]");
  if (progressFill) {
    progressFill.style.width = `${progressPct}%`;
  }
  const draftNote = containerEl.querySelector("[data-quiz-draft-note]");
  if (draftNote && answeredCount > 0) {
    draftNote.textContent = "Draft jawaban tersimpan otomatis di sesi ini.";
  }

  // 3. Perbarui hitungan per domain di sidebar Desktop atau chip Mobile
  for (const d of SECURITY_DOMAINS) {
    const dQuestions = questions.filter((q) => Number(q.domainId) === d.id);
    const dDone = dQuestions.filter((q) => Boolean(state.selectedAnswers?.[q.id])).length;
    const pillCount = containerEl.querySelector(`[data-domain-pill-count="${d.id}"]`);
    if (pillCount) {
      pillCount.textContent = `${dDone}/${dQuestions.length}`;
      pillCount.classList.toggle("complete", dQuestions.length > 0 && dDone === dQuestions.length);
    }
    const mobileChip = containerEl.querySelector(`[data-domain-chip="${d.id}"]`);
    if (mobileChip) {
      mobileChip.textContent = `${d.id}. ${d.nama} (${dDone}/${dQuestions.length})`;
    }
  }

  // 4. Tampilkan footer tombol Simpan pada Mobile hanya ketika 100% terjawab
  const mobileFooter = containerEl.querySelector('[data-quiz-submit-footer="mobile"]');
  if (mobileFooter) {
    mobileFooter.classList.toggle("hidden", !isAllAnswered);
  }

  return true;
}
