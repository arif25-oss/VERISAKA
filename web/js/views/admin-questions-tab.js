/**
 * ============================================================================
 * VERISAKA — Sub-View Panel Admin: Tab Manajemen Bank Soal (Desktop & Mobile)
 * ============================================================================
 * Peran Modul     : Merender daftar pertanyaan bank soal, chip filter 5 pilar,
 *                   ringkasan bobot opsi dinamis (2–5 pilihan), tombol tambah/
 *                   edit/hapus soal, serta tombol muat/sinkronisasi 20 soal A–E.
 * Kontrol Keamanan: 100% konstruksi DOM aman via `el()` (nol `innerHTML`).
 * Keterkaitan     : Dipanggil oleh `web/js/views/admin-view.js` ketika tab
 *                   aktif adalah `"questions"`.
 */
import {
  DEFAULT_QUESTIONS,
  SECURITY_DOMAINS,
  resolveQuestionOptions
} from "../../data-scoring.js";
import {
  editIcon,
  el,
  renderSectionError,
  trashIcon
} from "../dom-utils.js";

/**
 * Merender ringkasan bobot opsi jawaban (kunci & skor) sebagai baris metadata
 * datar bertabular dengan pemisah titik tengah agar cepat dipindai tanpa kotak berulang.
 */
function buildQuestionOptionChips(qOptions) {
  const children = [];
  qOptions.forEach((o, idx) => {
    if (idx > 0) {
      children.push(el("span", { className: "meta-sep", "aria-hidden": "true" }, "·"));
    }
    const shortKey = String(o.key || o.label || "").trim().slice(0, 14);
    children.push(
      el(
        "span",
        { className: "q-opt-chip tabular", title: `${o.label} (Skor ${o.score})` },
        el("span", { className: "q-opt-chip-key" }, `${shortKey}:`),
        el("span", { className: "q-opt-chip-score" }, String(o.score))
      )
    );
  });
  return el(
    "div",
    { className: "q-options-chips", "aria-label": `Daftar ${qOptions.length} opsi jawaban` },
    ...children
  );
}

/**
 * Merender isi Tab Manajemen Bank Soal secara adaptif (kartu ringkas untuk
 * Mobile/Tablet <= 1023px dan tabel berbingkai flat untuk Desktop >= 1024px).
 */
export function renderAdminQuestionsTab(state) {
  const questions = state.questions ?? [];
  const existingIds = new Set(questions.map((q) => q.id));
  const missingDefaultCount = state.usingStarterFallback
    ? DEFAULT_QUESTIONS.length
    : DEFAULT_QUESTIONS.filter((d) => !existingIds.has(d.id)).length;
  const domainFilter = Number(state.adminQuestionDomainFilter ?? 0);

  if (state.isMobileViewport) {
    const filteredQuestions = questions.filter(
      (q) => domainFilter === 0 || Number(q.domainId) === domainFilter
    );

    return el(
      "div",
      { className: "stack-sm" },
      el(
        "div",
        { className: "mq-admin-q-actions" },
        el(
          "button",
          {
            type: "button",
            className: "btn btn-primary mq-admin-q-btn",
            dataset: { action: "open-add-question" }
          },
          "+ Tambah Soal"
        ),
        state.usingStarterFallback
          ? el(
              "button",
              {
                type: "button",
                className: "btn btn-ghost admin-sync-quiet-btn mq-admin-q-btn",
                dataset: { action: "seed-default-questions" },
                disabled: state.seedingQuestions
              },
              state.seedingQuestions ? "Memuat..." : `Muat ${missingDefaultCount} Soal`
            )
          : el(
              "button",
              {
                type: "button",
                className: "btn btn-ghost admin-sync-quiet-btn mq-admin-q-btn",
                dataset: { action: "sync-default-questions" },
                disabled: state.seedingQuestions
              },
              state.seedingQuestions ? "Menyinkronkan..." : "Sinkronkan 20 Soal Baru"
            )
      ),
      state.usingStarterFallback
        ? el(
            "div",
            { className: "alert alert-info" },
            `Menampilkan 20 pertanyaan standar ISO/IEC 27001. Anda dapat langsung mengedit soal di bawah atau tekan 'Muat ${missingDefaultCount} Soal' untuk menyimpannya ke bank soal aktif.`
          )
        : null,
      el(
        "div",
        { className: "mq-chip-scroller" },
        el(
          "div",
          { className: "mq-chip-row", role: "tablist", "aria-label": "Filter Domain Bank Soal" },
          el(
            "button",
            {
              type: "button",
              className: `mq-chip ${domainFilter === 0 ? "active" : ""}`.trim(),
              dataset: { action: "select-admin-question-domain", domainId: 0 },
              role: "tab",
              "aria-selected": domainFilter === 0 ? "true" : "false"
            },
            "Semua Domain"
          ),
          SECURITY_DOMAINS.map((dom) =>
            el(
              "button",
              {
                type: "button",
                className: `mq-chip ${domainFilter === dom.id ? "active" : ""}`.trim(),
                dataset: { action: "select-admin-question-domain", domainId: dom.id },
                role: "tab",
                "aria-selected": domainFilter === dom.id ? "true" : "false"
              },
              `${dom.id}. ${dom.nama}`
            )
          )
        )
      ),
      state.questionsError ? renderSectionError(state.questionsError, "retry-questions") : null,
      filteredQuestions.length === 0
        ? el(
            "div",
            { className: "card card-compact" },
            el("span", { className: "history-meta" }, "Belum ada soal pada domain ini.")
          )
        : el(
            "div",
            { className: "stack-sm" },
            filteredQuestions.map((q) => {
              const qOptions = resolveQuestionOptions(q);
              const isStarterOnly = state.usingStarterFallback && String(q.id).startsWith("default_");
              return el(
                "article",
                { className: "card card-compact mq-admin-q-card" },
                el(
                  "div",
                  { className: "mq-admin-q-head" },
                  el("span", { className: "mq-admin-q-meta tabular" }, `No. ${q.urutan} · ${q.domainNama}`),
                  el(
                    "div",
                    { className: "mq-admin-q-icons" },
                    el(
                      "button",
                      {
                        type: "button",
                        className: "mq-admin-icon-btn",
                        dataset: { action: "edit-question", id: q.id },
                        "aria-label": `Edit pertanyaan nomor ${q.urutan}`
                      },
                      editIcon()
                    ),
                    !isStarterOnly
                      ? el(
                          "button",
                          {
                            type: "button",
                            className: "mq-admin-icon-btn danger",
                            dataset: { action: "delete-question", id: q.id },
                            "aria-label": `Hapus pertanyaan nomor ${q.urutan}`
                          },
                          trashIcon()
                        )
                      : null
                  )
                ),
                el("div", { className: "mq-admin-q-text" }, q.teksPertanyaan),
                buildQuestionOptionChips(qOptions),
                el("div", { className: "history-meta" }, `Rekomendasi: ${q.rekomendasi}`)
              );
            })
          )
    );
  }

  const filteredDesktopQuestions = questions.filter(
    (q) => domainFilter === 0 || Number(q.domainId) === domainFilter
  );

  return el(
    "div",
    { className: "stack-md" },
    el(
      "div",
      { className: "section-header" },
      el(
        "div",
        null,
        el(
          "strong",
          { className: "tabular" },
          domainFilter === 0
            ? `Manajemen Bank Pertanyaan (${questions.length} butir)`
            : `Manajemen Bank Pertanyaan (${filteredDesktopQuestions.length} dari ${questions.length} butir)`
        ),
        el(
          "div",
          { className: "history-meta" },
          "Tambah, ubah soal serta opsi jawaban dinamis, hapus soal, atau muat 20 soal standar ISO/IEC 27001."
        )
      ),
      el(
        "div",
        { className: "actions-row" },
        state.usingStarterFallback
          ? el(
              "button",
              {
                type: "button",
                className: "btn btn-ghost btn-sm admin-sync-quiet-btn",
                dataset: { action: "seed-default-questions" },
                disabled: state.seedingQuestions
              },
              state.seedingQuestions ? "Memuat..." : `Muat ${missingDefaultCount} Soal Bawaan`
            )
          : el(
              "button",
              {
                type: "button",
                className: "btn btn-ghost btn-sm admin-sync-quiet-btn",
                dataset: { action: "sync-default-questions" },
                disabled: state.seedingQuestions
              },
              state.seedingQuestions ? "Menyinkronkan..." : "Sinkronkan 20 Soal Baru"
            ),
        el(
          "button",
          {
            type: "button",
            className: "btn btn-primary btn-sm",
            dataset: { action: "open-add-question" }
          },
          "+ Tambah Soal"
        )
      )
    ),
    state.usingStarterFallback
      ? el(
          "div",
          { className: "alert alert-info" },
          `Menampilkan 20 pertanyaan standar ISO/IEC 27001. Anda dapat langsung mengedit soal atau tekan 'Muat ${missingDefaultCount} Soal Bawaan' untuk menyimpannya ke bank soal aktif.`
        )
      : null,
    el(
      "div",
      { className: "admin-desktop-filter-row", role: "tablist", "aria-label": "Filter Domain Bank Soal" },
      el(
        "button",
        {
          type: "button",
          className: `mq-chip tabular ${domainFilter === 0 ? "active" : ""}`.trim(),
          dataset: { action: "select-admin-question-domain", domainId: 0 },
          role: "tab",
          "aria-selected": domainFilter === 0 ? "true" : "false"
        },
        `Semua Domain (${questions.length})`
      ),
      SECURITY_DOMAINS.map((dom) => {
        const count = questions.filter((q) => Number(q.domainId) === dom.id).length;
        return el(
          "button",
          {
            type: "button",
            className: `mq-chip tabular ${domainFilter === dom.id ? "active" : ""}`.trim(),
            dataset: { action: "select-admin-question-domain", domainId: dom.id },
            role: "tab",
            "aria-selected": domainFilter === dom.id ? "true" : "false"
          },
          `${dom.id}. ${dom.nama} (${count})`
        );
      })
    ),
    state.questionsError ? renderSectionError(state.questionsError, "retry-questions") : null,
    filteredDesktopQuestions.length === 0
      ? el(
          "div",
          { className: "card card-compact" },
          el("span", { className: "history-meta" }, "Belum ada soal pada domain ini.")
        )
      : el(
          "div",
          { className: "table-wrap" },
          el(
            "table",
            { className: "data-table" },
            el(
              "thead",
              null,
              el(
                "tr",
                null,
                el("th", null, "No."),
                el("th", null, "Domain"),
                el("th", null, "Pertanyaan, Opsi & Rekomendasi"),
                el("th", null, "Aksi")
              )
            ),
            el(
              "tbody",
              null,
              filteredDesktopQuestions.map((q) => {
                const qOptions = resolveQuestionOptions(q);
                const isStarterOnly = state.usingStarterFallback && String(q.id).startsWith("default_");
                return el(
                  "tr",
                  null,
                  el("td", { className: "tabular" }, `#${q.urutan}`),
                  el("td", null, el("strong", null, q.domainNama)),
                  el(
                    "td",
                    null,
                    el("div", { className: "table-q-title" }, q.teksPertanyaan),
                    buildQuestionOptionChips(qOptions),
                    el(
                      "div",
                      { className: "history-meta table-q-rec" },
                      `Rekomendasi: ${q.rekomendasi}`
                    )
                  ),
                  el(
                    "td",
                    null,
                    el(
                      "div",
                      { className: "actions-row" },
                      el(
                        "button",
                        {
                          type: "button",
                          className: "btn btn-outline btn-sm",
                          dataset: { action: "edit-question", id: q.id }
                        },
                        "Edit"
                      ),
                      !isStarterOnly
                        ? el(
                            "button",
                            {
                              type: "button",
                              className: "btn btn-danger-outline btn-sm",
                              dataset: { action: "delete-question", id: q.id }
                            },
                            "Hapus"
                          )
                        : null
                    )
                  )
                );
              })
            )
          )
        )
  );
}
