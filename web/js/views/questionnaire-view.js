/**
 * ============================================================================
 * VERISAKA — View Kuesioner 5 Pilar (20 Soal Pilihan Ganda A-E)
 * ============================================================================
 * Peran Modul     : Merender kuesioner Desktop 2-kolom & Mobile 1-kolom dengan
 *                   pembaruan DOM terarah (`patchQuestionnaireSelection`), ARIA
 *                   roving tabindex, filter "Belum Dijawab", dan tombol Reset Draft.
 * Kontrol Keamanan: Nol `innerHTML` (anti-XSS) serta menyembunyikan angka skor
 *                   opsi selama pengerjaan agar tidak membocorkan kunci jawaban.
 */
import { SECURITY_DOMAINS, resolveQuestionOptions } from "../../data-scoring.js";
import {
  checkCircleIcon,
  checkIcon,
  el,
  filterIcon,
  renderSectionError,
  renderSkeletonRows,
  trashIcon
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

/** Merender konten hitungan pilar pada sidebar Desktop (disertai ikon centang saat tuntas). */
function buildDomainCountChildren(done, total) {
  const isComplete = total > 0 && done === total;
  return isComplete ? [checkIcon(), `${done}/${total}`] : [`${done}/${total}`];
}

/** Merender isi chip domain Mobile dengan ikon centang SVG saat seluruh butir pilar terisi. */
function buildMobileDomainChipChildren(domain, done, total) {
  const isComplete = total > 0 && done === total;
  const label = `${domain.id}. ${domain.nama} (${done}/${total})`;
  if (!isComplete) return [label];
  return [el("span", { className: "mq-chip-check", "aria-hidden": "true" }, checkIcon()), label];
}

/** Merender satu kartu pertanyaan dengan grup radio ARIA roving tabindex (Desktop & Mobile). */
function buildQuestionCard(q, idx, chosen, isMobile, isHighlightedUnanswered) {
  const qOptions = resolveQuestionOptions(q);
  const optionClass = isMobile ? "mq-option-row" : "answer-option";
  const selectedIndex = qOptions.findIndex((opt) => isOptionChosen(chosen, opt));
  const focusableIndex = selectedIndex >= 0 ? selectedIndex : 0;
  const isAnswered = Boolean(chosen);
  const showUnansweredMark = Boolean(isHighlightedUnanswered && !isAnswered);

  return el(
    "article",
    {
      className: `question-card ${showUnansweredMark ? "is-unanswered-focus" : ""}`.trim(),
      dataset: { questionCard: q.id }
    },
    el(
      "div",
      { className: "question-meta-row" },
      el(
        "div",
        { className: "question-meta-left" },
        el("span", { className: "question-num-tag tabular" }, `No. ${q.urutan || idx + 1}`),
        isMobile ? el("span", { className: "meta-sep", "aria-hidden": "true" }, "·") : null,
        isMobile ? el("span", { className: "question-domain-tag" }, q.domainNama) : null
      ),
      el(
        "span",
        {
          className: `question-answered-tag ${isAnswered ? "" : "hidden"}`.trim(),
          dataset: { answeredTag: q.id }
        },
        checkIcon(),
        el("span", null, "Terjawab")
      ),
      showUnansweredMark
        ? el(
            "span",
            { className: "question-unanswered-note", dataset: { unansweredNote: q.id } },
            "Belum dijawab"
          )
        : null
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
      qOptions.map((opt, optIdx) => {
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
            tabIndex: optIdx === focusableIndex ? 0 : -1,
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
          el("span", { className: "option-check", "aria-hidden": "true" }, checkIcon())
        );
      })
    )
  );
}

/**
 * Merender halaman Kuesioner lengkap:
 * - Desktop (>= 1024px): 2 kolom (alur pertanyaan kiri 1fr + panel progres & pilar kanan 296px,
 *   otomatis tersusun 1 kolom di bawah 1080px).
 * - Mobile / Tablet (<= 1023px): strip progres sticky 1 baris ultra-ringkas, chip domain tanpa fade mask,
 *   reset draft ringkas, serta status sisa butir / tombol simpan 100%.
 */
export function renderQuestionnaireView(state) {
  if (state.questionsLoading) {
    return renderSkeletonRows(4, "Memuat bank pertanyaan audit...");
  }

  const questions = (state.questions ?? []).slice(0, 50);
  const totalCount = questions.length;
  const answeredCount = questions.filter((q) => Boolean(state.selectedAnswers?.[q.id])).length;
  const remainingCount = Math.max(0, totalCount - answeredCount);
  const progressPct = totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;
  const progressScale = totalCount > 0 ? (answeredCount / totalCount).toFixed(4) : "0";
  const isAllAnswered = totalCount > 0 && answeredCount === totalCount;
  const highlightedId = state.highlightedQuestionId || null;

  if (state.isMobileViewport) {
    const selectedFilter = Number(state.mobileDomainFilter ?? 0);
    const visibleQuestions = (
      selectedFilter === -1
        ? questions.filter((q) => !state.selectedAnswers?.[q.id])
        : selectedFilter === 0
          ? questions
          : questions.filter((q) => Number(q.domainId) === selectedFilter)
    )
      .slice()
      .sort((a, b) => Number(a.domainId) - Number(b.domainId) || Number(a.urutan) - Number(b.urutan));

    return el(
      "div",
      { className: "mq-root" },
      el(
        "div",
        { className: "mq-header" },
        el(
          "div",
          { className: "mq-header-top" },
          el("strong", { className: "mq-title" }, "Kuesioner 5 Pilar"),
          el(
            "div",
            { className: "mq-header-actions" },
            el(
              "button",
              {
                type: "button",
                className: `mq-reset-inline ${answeredCount === 0 ? "hidden" : ""}`.trim(),
                dataset: { action: "reset-quiz-draft", quizResetBtn: "mobile" },
                "aria-label": "Reset draft kuesioner"
              },
              "Reset"
            ),
            el(
              "span",
              { className: "mq-counter tabular", dataset: { quizCounter: "mobile" } },
              `${answeredCount} / ${totalCount}`
            )
          )
        ),
        el(
          "div",
          { className: "progress-track", "aria-hidden": "true" },
          el("div", {
            className: "progress-fill",
            dataset: { quizProgressFill: "true" },
            style: { "--progress-scale": progressScale }
          })
        )
      ),
      el(
        "div",
        { className: "mq-chip-scroller" },
        el(
          "div",
          { className: "mq-chip-row", role: "tablist", "aria-label": "Filter Domain Kuesioner" },
          el(
            "button",
            {
              type: "button",
              className: `mq-chip tabular ${selectedFilter === 0 ? "active" : ""}`.trim(),
              dataset: { action: "select-mobile-domain", domainId: 0, domainChip: "0" },
              role: "tab",
              "aria-selected": selectedFilter === 0 ? "true" : "false"
            },
            `Semua (${totalCount})`
          ),
          el(
            "button",
            {
              type: "button",
              className: `mq-chip tabular ${selectedFilter === -1 ? "active" : ""}`.trim(),
              dataset: { action: "select-mobile-domain", domainId: -1, domainChip: "-1" },
              role: "tab",
              "aria-selected": selectedFilter === -1 ? "true" : "false"
            },
            `Belum Dijawab (${remainingCount})`
          ),
          SECURITY_DOMAINS.map((d) => {
            const dQuestions = questions.filter((q) => Number(q.domainId) === d.id);
            if (dQuestions.length === 0) return null;
            const dDone = dQuestions.filter((q) => Boolean(state.selectedAnswers?.[q.id])).length;
            const isComplete = dQuestions.length > 0 && dDone === dQuestions.length;
            const isActive = selectedFilter === d.id;
            return el(
              "button",
              {
                type: "button",
                className: `mq-chip tabular ${isActive ? "active" : ""} ${isComplete ? "complete" : ""}`.trim(),
                dataset: {
                  action: "select-mobile-domain",
                  domainId: d.id,
                  domainChip: String(d.id),
                  domainName: d.nama
                },
                role: "tab",
                "aria-selected": isActive ? "true" : "false"
              },
              ...buildMobileDomainChipChildren(d, dDone, dQuestions.length)
            );
          })
        )
      ),
      state.questionsError ? renderSectionError(state.questionsError, "retry-questions") : null,
      state.usingStarterFallback
        ? el(
            "div",
            { className: "alert alert-info" },
            "Menampilkan 20 pertanyaan standar ISO/IEC 27001."
          )
        : null,
      el(
        "div",
        { className: "stack-sm" },
        visibleQuestions.length === 0
          ? el(
              "div",
              { className: "card card-compact quiz-empty-filter-card" },
              el(
                "span",
                { className: "history-meta" },
                selectedFilter === -1
                  ? "Seluruh butir kuesioner sudah terjawab dan siap disimpan."
                  : "Belum ada pertanyaan pada domain ini."
              ),
              selectedFilter === -1
                ? el(
                    "button",
                    {
                      type: "button",
                      className: "btn btn-outline btn-sm",
                      dataset: { action: "select-mobile-domain", domainId: 0 }
                    },
                    "Tampilkan Semua"
                  )
                : null
            )
          : visibleQuestions.map((q, idx) =>
              buildQuestionCard(
                q,
                idx,
                state.selectedAnswers?.[q.id] ?? null,
                true,
                highlightedId === q.id
              )
            )
      ),
      el(
        "div",
        {
          className: `mq-incomplete-bar ${isAllAnswered || totalCount === 0 ? "hidden" : ""}`.trim(),
          dataset: { quizIncompleteBar: "mobile" }
        },
        el(
          "span",
          { className: "history-meta tabular", dataset: { quizRemaining: "mobile" } },
          `Sisa ${remainingCount} butir belum dijawab`
        ),
        el(
          "button",
          {
            type: "button",
            className: "btn btn-outline btn-sm",
            dataset: { action: "jump-unanswered" }
          },
          "Ke Butir Kosong"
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

  // Mode Desktop (>= 1024px): Alur pertanyaan di kiri (1fr) + panel progres & pilar sticky di kanan (296px)
  const activeDomainId = state.activeDomainId || 1;
  const activeDomain = SECURITY_DOMAINS.find((d) => d.id === activeDomainId) ?? SECURITY_DOMAINS[0];
  const allDomainQuestions = questions
    .filter((q) => Number(q.domainId) === activeDomainId)
    .sort((a, b) => Number(a.urutan) - Number(b.urutan));
  const unansweredOnly = Boolean(state.quizUnansweredOnly);
  const domainQuestions = unansweredOnly
    ? allDomainQuestions.filter((q) => !state.selectedAnswers?.[q.id])
    : allDomainQuestions;

  const domainIdx = SECURITY_DOMAINS.findIndex((d) => d.id === activeDomainId);
  const prevDomain = domainIdx > 0 ? SECURITY_DOMAINS[domainIdx - 1] : null;
  const nextDomain = domainIdx < SECURITY_DOMAINS.length - 1 ? SECURITY_DOMAINS[domainIdx + 1] : null;
  const showToolsStack = answeredCount > 0 || unansweredOnly || (remainingCount > 0 && totalCount > 0);
  const submitIsPrimary = !nextDomain || isAllAnswered;

  return el(
    "div",
    { className: "stack-md" },
    state.questionsError ? renderSectionError(state.questionsError, "retry-questions") : null,
    state.usingStarterFallback
      ? el(
          "div",
          { className: "alert alert-info" },
          "Menampilkan 20 pertanyaan standar ISO/IEC 27001."
        )
      : null,
    el(
      "div",
      { className: "quiz-desktop-layout" },
      el(
        "div",
        { className: "quiz-main-col" },
        el(
          "div",
          { className: "quiz-domain-banner" },
          el(
            "div",
            null,
            el("span", { className: "eyebrow-badge tabular" }, `Pilar ${activeDomain.id} dari 5`),
            el("h3", null, activeDomain.nama),
            el("div", { className: "history-meta" }, activeDomain.subtitle)
          )
        ),
        domainQuestions.length === 0
          ? el(
              "div",
              { className: "card card-compact quiz-empty-filter-card" },
              el(
                "span",
                { className: "history-meta" },
                unansweredOnly && allDomainQuestions.length > 0
                  ? remainingCount > 0
                    ? `Seluruh butir pada Pilar ${activeDomain.nama} sudah terjawab.`
                    : "Seluruh butir kuesioner pada 5 pilar sudah terjawab."
                  : "Belum ada pertanyaan pada domain ini."
              ),
              unansweredOnly && allDomainQuestions.length > 0
                ? el(
                    "div",
                    { className: "actions-row" },
                    remainingCount > 0
                      ? el(
                          "button",
                          {
                            type: "button",
                            className: "btn btn-primary btn-sm",
                            dataset: { action: "jump-unanswered" }
                          },
                          "Ke Butir Kosong Lainnya"
                        )
                      : null,
                    el(
                      "button",
                      {
                        type: "button",
                        className: "btn btn-outline btn-sm",
                        dataset: { action: "toggle-unanswered-only" }
                      },
                      "Tampilkan Semua"
                    )
                  )
                : null
            )
          : domainQuestions.map((q, idx) =>
              buildQuestionCard(
                q,
                idx,
                state.selectedAnswers?.[q.id] ?? null,
                false,
                highlightedId === q.id
              )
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
                    className: `btn ${submitIsPrimary ? "btn-outline" : "btn-primary"}`,
                    dataset: {
                      action: "select-domain",
                      domainId: nextDomain.id,
                      quizNextBtn: "desktop"
                    }
                  },
                  `Berikutnya: ${nextDomain.nama}`
                )
              : null,
            el(
              "button",
              {
                type: "button",
                className: `btn ${submitIsPrimary ? "btn-primary" : "btn-outline"}`,
                dataset: {
                  action: "submit-assessment",
                  quizSubmitBtn: "desktop"
                },
                disabled: state.submittingAssessment || totalCount === 0
              },
              checkCircleIcon(),
              el("span", null, state.submittingAssessment ? "Menyimpan..." : "Simpan & Hitung Skor")
            )
          )
        )
      ),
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
              { className: "tabular quiz-progress-counter", dataset: { quizCounter: "desktop" } },
              `${answeredCount}/${totalCount} (${progressPct}%)`
            )
          ),
          el(
            "div",
            { className: "progress-track", "aria-hidden": "true" },
            el("div", {
              className: "progress-fill",
              dataset: { quizProgressFill: "true" },
              style: { "--progress-scale": progressScale }
            })
          ),
          el(
            "div",
            { className: "history-meta", dataset: { quizDraftNote: "true" } },
            isAllAnswered
              ? "Seluruh butir terjawab dan siap disimpan."
              : answeredCount > 0
                ? "Draft tersimpan otomatis pada tab ini."
                : "Jawab seluruh butir pada 5 pilar untuk menghitung skor."
          ),
          el(
            "div",
            {
              className: `quiz-tools-stack ${showToolsStack ? "" : "hidden"}`.trim(),
              dataset: { quizToolsStack: "desktop" }
            },
            el(
              "button",
              {
                type: "button",
                className: `btn btn-sm quiz-filter-btn ${unansweredOnly ? "active" : ""} ${remainingCount === 0 && !unansweredOnly ? "hidden" : ""}`.trim(),
                dataset: { action: "toggle-unanswered-only", quizFilterBtn: "desktop" },
                "aria-pressed": unansweredOnly ? "true" : "false"
              },
              el(
                "span",
                { className: "option-left" },
                filterIcon(),
                el("span", null, "Belum dijawab")
              ),
              el(
                "span",
                { className: "tabular", dataset: { quizRemaining: "desktop" } },
                String(remainingCount)
              )
            ),
            el(
              "button",
              {
                type: "button",
                className: `btn btn-sm quiz-reset-btn ${answeredCount === 0 ? "hidden" : ""}`.trim(),
                dataset: { action: "reset-quiz-draft", quizResetBtn: "desktop" }
              },
              trashIcon(),
              el("span", null, "Reset Draft")
            )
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
                  className: `domain-pill-count tabular ${isComplete ? "complete" : ""}`.trim(),
                  dataset: { domainPillCount: String(d.id) }
                },
                ...buildDomainCountChildren(dDone, dQuestions.length)
              )
            );
          })
        )
      )
    )
  );
}

/**
 * Melakukan pembaruan DOM terarah (targeted DOM patching) ketika pengguna memilih opsi jawaban
 * kuesioner — mempertahankan fokus keyboard, roving tabindex, dan posisi gulir.
 */
export function patchQuestionnaireSelection(containerEl, state, questionId) {
  if (!containerEl) return false;
  const cardEl = containerEl.querySelector(`[data-question-card="${CSS.escape(String(questionId))}"]`);
  if (!cardEl) return false;

  const questions = (state.questions ?? []).slice(0, 50);
  const totalCount = questions.length;
  const answeredCount = questions.filter((q) => Boolean(state.selectedAnswers?.[q.id])).length;
  const remainingCount = Math.max(0, totalCount - answeredCount);
  const progressPct = totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;
  const progressScale = totalCount > 0 ? (answeredCount / totalCount).toFixed(4) : "0";
  const isAllAnswered = totalCount > 0 && answeredCount === totalCount;
  const chosen = state.selectedAnswers?.[questionId] ?? null;
  const unansweredOnly = Boolean(state.quizUnansweredOnly);

  // 1. Perbarui status opsi radio, roving tabindex & indikator Terjawab pada kartu terkait
  const optionButtons = cardEl.querySelectorAll('[data-action="select-answer"]');
  optionButtons.forEach((btn) => {
    const optKey = btn.dataset.optionKey;
    const isSelected = Boolean(chosen && chosen.key === optKey);
    btn.classList.toggle("selected", isSelected);
    btn.setAttribute("aria-checked", isSelected ? "true" : "false");
    btn.tabIndex = isSelected ? 0 : -1;
    const radioDot = btn.querySelector(".radio-indicator");
    if (radioDot) radioDot.classList.toggle("checked", isSelected);
  });

  if (chosen) {
    cardEl.classList.remove("is-unanswered-focus");
    const unansweredTag = cardEl.querySelector("[data-unanswered-note]");
    if (unansweredTag) unansweredTag.remove();
    const answeredTag = cardEl.querySelector("[data-answered-tag]");
    if (answeredTag) answeredTag.classList.remove("hidden");
  }

  // 2. Perbarui penghitung progres & transform GPU progress bar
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
    progressFill.style.setProperty("--progress-scale", progressScale);
  }
  const draftNote = containerEl.querySelector("[data-quiz-draft-note]");
  if (draftNote) {
    draftNote.textContent = isAllAnswered
      ? "Seluruh butir terjawab dan siap disimpan."
      : answeredCount > 0
        ? "Draft tersimpan otomatis pada tab ini."
        : "Jawab seluruh butir pada 5 pilar untuk menghitung skor.";
  }

  // Perbarui filter "Belum dijawab", tombol Reset Draft & status sisa butir (Desktop & Mobile)
  const desktopFilterBtn = containerEl.querySelector('[data-quiz-filter-btn="desktop"]');
  if (desktopFilterBtn) {
    desktopFilterBtn.classList.toggle("hidden", remainingCount === 0 && !unansweredOnly);
  }
  const desktopRemaining = containerEl.querySelector('[data-quiz-remaining="desktop"]');
  if (desktopRemaining) {
    desktopRemaining.textContent = String(remainingCount);
  }
  const desktopResetBtn = containerEl.querySelector('[data-quiz-reset-btn="desktop"]');
  if (desktopResetBtn) {
    desktopResetBtn.classList.toggle("hidden", answeredCount === 0);
  }
  const desktopToolsStack = containerEl.querySelector('[data-quiz-tools-stack="desktop"]');
  if (desktopToolsStack) {
    const showTools = answeredCount > 0 || unansweredOnly || (remainingCount > 0 && totalCount > 0);
    desktopToolsStack.classList.toggle("hidden", !showTools);
  }

  const mobileResetBtn = containerEl.querySelector('[data-quiz-reset-btn="mobile"]');
  if (mobileResetBtn) {
    mobileResetBtn.classList.toggle("hidden", answeredCount === 0);
  }
  const mobileUnansweredChip = containerEl.querySelector('[data-domain-chip="-1"]');
  if (mobileUnansweredChip) {
    mobileUnansweredChip.textContent = `Belum Dijawab (${remainingCount})`;
  }
  const mobileIncompleteBar = containerEl.querySelector('[data-quiz-incomplete-bar="mobile"]');
  if (mobileIncompleteBar) {
    mobileIncompleteBar.classList.toggle("hidden", isAllAnswered || totalCount === 0);
  }
  const mobileRemaining = containerEl.querySelector('[data-quiz-remaining="mobile"]');
  if (mobileRemaining) {
    mobileRemaining.textContent = `Sisa ${remainingCount} butir belum dijawab`;
  }

  // 3. Perbarui hitungan per domain & centang tuntas di sidebar Desktop atau chip Mobile
  for (const d of SECURITY_DOMAINS) {
    const dQuestions = questions.filter((q) => Number(q.domainId) === d.id);
    const dDone = dQuestions.filter((q) => Boolean(state.selectedAnswers?.[q.id])).length;
    const isComplete = dQuestions.length > 0 && dDone === dQuestions.length;
    const pillCount = containerEl.querySelector(`[data-domain-pill-count="${d.id}"]`);
    if (pillCount) {
      pillCount.replaceChildren(...buildDomainCountChildren(dDone, dQuestions.length));
      pillCount.classList.toggle("complete", isComplete);
    }
    const mobileChip = containerEl.querySelector(`[data-domain-chip="${d.id}"]`);
    if (mobileChip) {
      mobileChip.replaceChildren(...buildMobileDomainChipChildren(d, dDone, dQuestions.length));
      mobileChip.classList.toggle("complete", isComplete);
    }
  }

  // 4. Perbarui hierarki CTA footer Desktop saat progres mencapai 100%
  const desktopNextBtn = containerEl.querySelector('[data-quiz-next-btn="desktop"]');
  const desktopSubmitBtn = containerEl.querySelector('[data-quiz-submit-btn="desktop"]');
  if (desktopSubmitBtn) {
    const submitIsPrimary = !desktopNextBtn || isAllAnswered;
    desktopSubmitBtn.classList.toggle("btn-primary", submitIsPrimary);
    desktopSubmitBtn.classList.toggle("btn-outline", !submitIsPrimary);
    if (desktopNextBtn) {
      desktopNextBtn.classList.toggle("btn-primary", !submitIsPrimary);
      desktopNextBtn.classList.toggle("btn-outline", submitIsPrimary);
    }
  }

  // 5. Tampilkan footer tombol Simpan pada Mobile hanya ketika 100% terjawab
  const mobileFooter = containerEl.querySelector('[data-quiz-submit-footer="mobile"]');
  if (mobileFooter) {
    mobileFooter.classList.toggle("hidden", !isAllAnswered);
  }

  return true;
}
