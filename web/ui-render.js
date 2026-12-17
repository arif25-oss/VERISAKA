/**
 * Modul perender tampilan DOM aman untuk Dashboard, Kuesioner 5 Domain,
 * Hasil Penilaian + Grafik Batang + Rekomendasi, dan Panel Admin.
 * Seluruh node dibuat dengan document.createElement dan textContent (tanpa innerHTML)
 * untuk mencegah celah Cross-Site Scripting (XSS).
 */
import {
  DEFAULT_QUESTIONS,
  SECURITY_DOMAINS,
  displayAnswerLabel,
  formatScore,
  formatTimestamp,
  formatVerificationCode,
  getMaturityMeta,
  groupRecommendations,
  resolveQuestionOptions
} from "./data-scoring.js";

// =========================================================================
// UTILITAS PEMBUAT DOM AMAN (TANPA innerHTML) & IKON SVG
// =========================================================================

const SVG_NS = "http://www.w3.org/2000/svg";

/**
 * Membuat elemen DOM secara deklaratif dan aman.
 * Semua teks dimasukkan melalui textContent agar tidak pernah dievaluasi sebagai HTML.
 */
function el(tag, attrs = null, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [key, val] of Object.entries(attrs)) {
      if (val === undefined || val === null || val === false) continue;
      if (key === "className") {
        node.className = val;
      } else if (key === "dataset") {
        for (const [dKey, dVal] of Object.entries(val)) {
          node.dataset[dKey] = String(dVal);
        }
      } else if (key === "style" && typeof val === "object") {
        Object.assign(node.style, val);
      } else if (key === "disabled") {
        node.disabled = Boolean(val);
      } else {
        node.setAttribute(key, val === true ? "" : String(val));
      }
    }
  }
  for (const child of children.flat()) {
    if (child === undefined || child === null || child === false) continue;
    node.appendChild(
      child instanceof Node ? child : document.createTextNode(String(child))
    );
  }
  return node;
}

/**
 * Membuat ikon vektor SVG aman menggunakan createElementNS.
 */
function svgIcon(shapes) {
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "2");
  svg.setAttribute("aria-hidden", "true");
  for (const item of shapes) {
    const shape = document.createElementNS(SVG_NS, item.tag);
    for (const [k, v] of Object.entries(item.attrs)) {
      shape.setAttribute(k, String(v));
    }
    svg.appendChild(shape);
  }
  return svg;
}

/** Membuat ikon centang kotak untuk tombol mulai penilaian atau aksi audit. */
function checklistIcon() {
  return svgIcon([
    { tag: "path", attrs: { d: "M9 11l3 3L22 4" } },
    { tag: "path", attrs: { d: "M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" } }
  ]);
}

/** Membuat ikon printer untuk tombol Cetak / Simpan PDF pada halaman hasil penilaian. */
function printerIcon() {
  return svgIcon([
    { tag: "polyline", attrs: { points: "6 9 6 2 18 2 18 9" } },
    { tag: "path", attrs: { d: "M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" } },
    { tag: "rect", attrs: { x: "6", y: "14", width: "12", height: "8" } }
  ]);
}

/** Membuat ikon jam riwayat untuk keadaan kosong dan penanda histori penilaian. */
function historyIcon() {
  return svgIcon([
    { tag: "circle", attrs: { cx: "12", cy: "12", r: "9" } },
    { tag: "polyline", attrs: { points: "12 7 12 12 15.5 14" } }
  ]);
}

/** Membuat ikon panah kanan sebagai penanda aksi buka detail laporan. */
function arrowRightIcon() {
  return svgIcon([
    { tag: "line", attrs: { x1: "5", y1: "12", x2: "19", y2: "12" } },
    { tag: "polyline", attrs: { points: "12 5 19 12 12 19" } }
  ]);
}

/** Membuat ikon pensil edit untuk tombol manajemen soal mobile. */
function editIcon() {
  return svgIcon([
    { tag: "path", attrs: { d: "M12 20h9" } },
    { tag: "path", attrs: { d: "M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" } }
  ]);
}

/** Membuat ikon tempat sampah untuk tombol hapus soal mobile. */
function trashIcon() {
  return svgIcon([
    { tag: "polyline", attrs: { points: "3 6 5 6 21 6" } },
    { tag: "path", attrs: { d: "M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" } },
    { tag: "path", attrs: { d: "M10 11v6" } },
    { tag: "path", attrs: { d: "M14 11v6" } },
    { tag: "path", attrs: { d: "M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" } }
  ]);
}

/** Membuat ikon centang lingkaran untuk tombol simpan skor kuesioner mobile. */
function checkCircleIcon() {
  return svgIcon([
    { tag: "path", attrs: { d: "M22 11.08V12a10 10 0 1 1-5.93-9.14" } },
    { tag: "polyline", attrs: { points: "22 4 12 14.01 9 11.01" } }
  ]);
}

/**
 * Membuat cincin skor SVG animasi untuk kartu ringkasan hasil.
 */
function buildScoreRingSvg(scoreVal, tone) {
  const clamped = Math.max(0, Math.min(100, Number(scoreVal || 0)));
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference - (clamped / 100) * circumference;

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 88 88");
  svg.setAttribute("class", "score-ring-svg");
  svg.setAttribute("aria-hidden", "true");

  const track = document.createElementNS(SVG_NS, "circle");
  track.setAttribute("cx", "44");
  track.setAttribute("cy", "44");
  track.setAttribute("r", String(radius));
  track.setAttribute("class", "score-ring-track");

  const progress = document.createElementNS(SVG_NS, "circle");
  progress.setAttribute("cx", "44");
  progress.setAttribute("cy", "44");
  progress.setAttribute("r", String(radius));
  progress.setAttribute("class", `score-ring-progress score-ring-${tone}`);
  progress.style.strokeDasharray = `${circumference.toFixed(2)}`;
  progress.style.strokeDashoffset = `${circumference.toFixed(2)}`;
  progress.dataset.ringOffset = targetOffset.toFixed(2);
  progress.style.setProperty("--ring-offset", targetOffset.toFixed(2));

  svg.appendChild(track);
  svg.appendChild(progress);

  return el(
    "div",
    { className: "score-ring-wrap" },
    svg,
    el("span", { className: `score-ring-pct mono tone-${tone}` }, `${Math.round(clamped)}%`)
  );
}

/**
 * Merender blok error terisolasi dengan tombol "Muat Ulang Bagian Ini".
 */
function renderSectionError(message, retryAction) {
  return el(
    "div",
    { className: "alert alert-error stack-sm", role: "alert" },
    el("div", null, el("strong", null, "Gagal memuat bagian ini: "), String(message || "")),
    el(
      "div",
      null,
      el(
        "button",
        {
          type: "button",
          className: "btn btn-outline btn-sm",
          dataset: { action: retryAction }
        },
        "Muat Ulang Bagian Ini"
      )
    )
  );
}

/**
 * Mengidentifikasi pilar terlemah (Saka Terlemah) dan pilar terkuat dari peta skor domain.
 */
function analyzePillars(skorDomain) {
  if (!skorDomain || typeof skorDomain !== "object") return null;
  const ordered = SECURITY_DOMAINS.map((d) => [d.nama, skorDomain[d.nama]]).filter(
    ([, v]) => v !== undefined && v !== null
  );
  for (const [k, v] of Object.entries(skorDomain)) {
    if (!ordered.some(([name]) => name.toLowerCase() === k.toLowerCase())) {
      ordered.push([k, v]);
    }
  }
  if (ordered.length === 0) return null;
  let weakest = { name: ordered[0][0], score: Number(ordered[0][1] || 0) };
  let strongest = { name: ordered[0][0], score: Number(ordered[0][1] || 0) };
  for (const [name, raw] of ordered) {
    const score = Number(raw || 0);
    if (score < weakest.score) weakest = { name, score };
    if (score > strongest.score) strongest = { name, score };
  }
  return { weakest, strongest };
}

/**
 * Menghitung distribusi kepatuhan butir jawaban (Terpenuhi >= 70, Sebagian 40..69, Belum < 40).
 */
function summarizeCompliance(assessment) {
  let fulfilled = 0;
  let partial = 0;
  let unfulfilled = 0;
  for (const ans of assessment?.answers ?? []) {
    const score = Number(ans.skor ?? 0);
    if (score >= 70) fulfilled++;
    else if (score >= 40) partial++;
    else unfulfilled++;
  }
  return { fulfilled, partial, unfulfilled };
}

// =========================================================================
// RENDER HALAMAN BERANDA (DASHBOARD)
// =========================================================================

/**
 * Merender halaman Beranda (Ringkasan Kematangan + Tren + 5 Pilar SAKA + Riwayat).
 */
export function renderDashboardView(state) {
  const latest = state.history?.[0] ?? null;
  const previous = state.history?.[1] ?? null;
  const latestMaturity = latest ? getMaturityMeta(latest.skorTotal) : null;
  const latestPillars = latest ? analyzePillars(latest.skorDomain) : null;
  const activeQuestionCount = Math.min(state.questions?.length ?? 20, 50);

  let trendText = null;
  let trendTone = "";
  if (latest && previous) {
    const diff = Number(latest.skorTotal || 0) - Number(previous.skorTotal || 0);
    const rounded = Math.round(diff * 10) / 10;
    if (rounded > 0) {
      trendText = `+${formatScore(rounded)} poin dibanding audit sebelumnya`;
      trendTone = "tone-emerald";
    } else if (rounded < 0) {
      trendText = `-${formatScore(Math.abs(rounded))} poin dibanding audit sebelumnya`;
      trendTone = "tone-rose";
    } else {
      trendText = "Stabil dibanding audit sebelumnya";
      trendTone = "";
    }
  }

  let historyNode;
  if (state.historyLoading) {
    historyNode = el(
      "div",
      { className: "card card-compact" },
      el("span", { className: "history-meta" }, "Memuat riwayat penilaian...")
    );
  } else if (state.historyError) {
    historyNode = renderSectionError(state.historyError, "retry-history");
  } else if (!state.history || state.history.length === 0) {
    historyNode = el(
      "div",
      { className: "card card-compact empty-state" },
      el("div", { className: "empty-icon-wrap", "aria-hidden": "true" }, historyIcon()),
      el(
        "div",
        null,
        el("strong", { style: { display: "block", marginBottom: "2px" } }, "Belum Ada Riwayat Penilaian"),
        el(
          "p",
          { className: "history-meta", style: { margin: "0" } },
          "Mulai penilaian pertama Anda untuk melihat skor kematangan dan rekomendasi perbaikan."
        )
      )
    );
  } else {
    historyNode = el(
      "div",
      { className: "history-list" },
      state.history.map((item, idx) => {
        const meta = getMaturityMeta(item.skorTotal);
        return el(
          "button",
          {
            type: "button",
            className: "history-item anim-stagger",
            style: { "--stagger": String(Math.min(idx, 10)) },
            dataset: { action: "open-assessment", id: item.id }
          },
          el(
            "div",
            null,
            el("div", { style: { fontWeight: "700" } }, `Penilaian ${formatTimestamp(item.createdAt)}`),
            el(
              "div",
              { className: "history-meta" },
              `${item.userNama || "Pengguna"} · ${item.answers?.length ?? 0} butir kontrol`
            )
          ),
          el(
            "div",
            { className: "history-score" },
            el(
              "span",
              { className: "mono", style: { fontSize: "1.15rem", fontWeight: "700" } },
              formatScore(item.skorTotal)
            ),
            el("span", { className: `badge badge-${meta.tone}` }, meta.label),
            el("span", { className: "history-chevron", "aria-hidden": "true" }, arrowRightIcon())
          )
        );
      })
    );
  }

  const summaryCard = el(
    "div",
    { className: "card maturity-summary-card stack-md" },
    el(
      "div",
      { className: "summary-metrics-row" },
      el(
        "div",
        { className: "summary-metric" },
        el("div", { className: "stat-label" }, "Skor Audit Terakhir"),
        el(
          "div",
          { className: "summary-score-line" },
          el(
            "span",
            {
              className: `stat-value ${latestMaturity ? `tone-${latestMaturity.tone}` : ""}`.trim()
            },
            latest ? `${formatScore(latest.skorTotal)}%` : "—"
          ),
          latestMaturity
            ? el("span", { className: `badge badge-${latestMaturity.tone}` }, latestMaturity.label)
            : el("span", { className: "badge badge-neutral" }, "Belum Ada Data")
        ),
        trendText
          ? el("div", { className: `trend-note ${trendTone}`.trim() }, trendText)
          : null
      ),
      el(
        "div",
        { className: "summary-metric" },
        el("div", { className: "stat-label" }, "Total Riwayat Audit"),
        el("div", { className: "stat-value" }, String(state.history?.length ?? 0)),
        el("div", { className: "history-meta" }, `${activeQuestionCount} pertanyaan aktif`)
      )
    ),
    latestPillars
      ? el(
          "div",
          { className: "summary-footer-row" },
          el("span", { className: "history-meta" }, "Pilar Prioritas (Saka Terlemah): "),
          el(
            "strong",
            { className: `tone-${getMaturityMeta(latestPillars.weakest.score).tone}` },
            `${latestPillars.weakest.name} (${formatScore(latestPillars.weakest.score)}%)`
          )
        )
      : null
  );

  const fivePillarsCard =
    !state.historyLoading && !state.historyError && (!state.history || state.history.length === 0)
      ? el(
          "div",
          { className: "card stack-md" },
          el(
            "div",
            null,
            el("span", { className: "eyebrow-badge" }, "5 PILAR KONTROL VERISAKA"),
            el("h3", { style: { margin: "4px 0 4px" } }, "Cakupan Audit Keamanan Informasi"),
            el(
              "p",
              { className: "history-meta", style: { margin: "0" } },
              "Seperti tiang utama Saka Guru, kelima pilar berikut dinilai secara objektif untuk memastikan tata kelola keamanan organisasi tetap seimbang."
            )
          ),
          el(
            "div",
            { className: "five-pillars-list" },
            SECURITY_DOMAINS.map((d) =>
              el(
                "div",
                { className: "five-pillar-item" },
                el("span", { className: "pillar-num mono" }, String(d.id)),
                el(
                  "div",
                  null,
                  el("strong", null, d.nama),
                  el("div", { className: "history-meta" }, d.subtitle)
                )
              )
            )
          )
        )
      : null;

  return el(
    "div",
    { className: "stack-md" },
    el(
      "div",
      { className: "dashboard-top-grid" },
      el(
        "div",
        { className: "hero-banner hero-banner-compact" },
        el(
          "div",
          { className: "hero-copy" },
          el("span", { className: "eyebrow-badge" }, "VERISAKA · 5 PILAR SAKA"),
          el("h2", null, `Halo, ${state.profile?.nama || "Pengguna Audit"}`),
          el(
            "p",
            null,
            `Verifikasi ${activeQuestionCount} butir kontrol lintas 5 domain keamanan informasi dan terbitkan laporan PDF A4 bersegel SHA-256.`
          )
        ),
        el(
          "button",
          {
            type: "button",
            className: "btn btn-primary hero-cta-btn",
            dataset: { action: "start-assessment" }
          },
          checklistIcon(),
          el("span", null, "Mulai Penilaian Baru")
        )
      ),
      summaryCard
    ),
    fivePillarsCard,
    el(
      "div",
      { className: "stack-sm" },
      el(
        "div",
        { className: "section-header" },
        el("h3", null, "Riwayat Penilaian Anda"),
        state.history?.length > 0
          ? el("span", { className: "history-meta mobile-only-count" }, `${state.history.length} laporan`)
          : null,
        el(
          "button",
          {
            type: "button",
            className: "btn btn-outline btn-sm desktop-only-btn",
            dataset: { action: "retry-history" }
          },
          "Segarkan"
        )
      ),
      historyNode
    )
  );
}

// =========================================================================
// RENDER HALAMAN KUESIONER 5 PILAR
// =========================================================================

/**
 * Merender halaman Kuesioner 5 Domain dengan stepper domain, progres, dan tombol Simpan.
 */
export function renderQuestionnaireView(state, { animateCards = true } = {}) {
  if (state.questionsLoading) {
    return el(
      "div",
      { className: "card" },
      el("span", { className: "history-meta" }, "Memuat bank pertanyaan audit...")
    );
  }

  const questions = (state.questions ?? []).slice(0, 50);
  const totalCount = questions.length;
  const answeredCount = questions.filter((q) => Boolean(state.selectedAnswers?.[q.id])).length;
  const progressPct = totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;

  // Mode Mobile Web (<= 820px): Selaras penuh dengan tampilan Aplikasi Android Mobile
  if (state.isMobileViewport) {
    const selectedFilter = Number(state.mobileDomainFilter ?? 0); // 0 = Semua domain
    const visibleQuestions = (
      selectedFilter === 0
        ? questions
        : questions.filter((q) => Number(q.domainId) === selectedFilter)
    )
      .slice()
      .sort((a, b) => Number(a.urutan) - Number(b.urutan));
    const isAllAnswered = totalCount > 0 && answeredCount === totalCount;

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
          el("span", { className: "mq-counter mono" }, `${answeredCount} / ${totalCount}`)
        ),
        el(
          "div",
          { className: "progress-track mq-progress-track", "aria-hidden": "true" },
          el("div", { className: "progress-fill", style: { width: `${progressPct}%` } })
        ),
        el(
          "div",
          { className: "mq-chip-row", role: "tablist", "aria-label": "Filter Domain Kuesioner" },
          el(
            "button",
            {
              type: "button",
              className: `mq-chip ${selectedFilter === 0 ? "active" : ""}`.trim(),
              dataset: { action: "select-mobile-domain", domainId: 0 },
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
                dataset: { action: "select-mobile-domain", domainId: d.id },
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
            "Menampilkan 20 pertanyaan bawaan standar ISO/IEC 27001 karena bank soal tersimpan masih kosong."
          )
        : null,
      el(
        "div",
        { className: "stack-md" },
        visibleQuestions.length === 0
          ? el(
              "div",
              { className: "card card-compact" },
              el("span", { className: "history-meta" }, "Belum ada pertanyaan pada domain ini.")
            )
          : visibleQuestions.map((q, idx) => {
              const chosen = state.selectedAnswers?.[q.id] ?? null;
              const qOptions = resolveQuestionOptions(q);
              const cardClasses = animateCards ? "mq-question-card anim-stagger" : "mq-question-card";
              return el(
                "article",
                {
                  className: cardClasses,
                  style: animateCards ? { "--stagger": String(Math.min(idx, 8)) } : null
                },
                el(
                  "div",
                  { className: "mq-card-meta" },
                  el("span", { className: "mq-domain-badge" }, `${q.domainId}. ${q.domainNama}`),
                  el("span", { className: "mq-question-num mono" }, `No. ${q.urutan || idx + 1}`)
                ),
                el("h4", { className: "mq-question-title" }, q.teksPertanyaan),
                el(
                  "div",
                  { className: "mq-options-list", role: "radiogroup", "aria-label": "Pilih jawaban kontrol" },
                  qOptions.map((opt) => {
                    const isSelected =
                      chosen !== null &&
                      (typeof chosen === "object"
                        ? (opt.key && chosen.key === opt.key) ||
                          (chosen.label === opt.label && Number(chosen.score) === Number(opt.score))
                        : chosen === opt.key || chosen === opt.label);
                    return el(
                      "button",
                      {
                        type: "button",
                        className: `mq-option-row ${isSelected ? "selected" : ""}`.trim(),
                        dataset: { action: "select-answer", questionId: q.id, optionKey: opt.key },
                        role: "radio",
                        "aria-checked": isSelected ? "true" : "false"
                      },
                      el(
                        "span",
                        { className: "mq-option-left" },
                        el("span", { className: `mq-radio-dot ${isSelected ? "checked" : ""}`.trim(), "aria-hidden": "true" }),
                        el(
                          "span",
                          { className: "mq-option-copy" },
                          el("strong", { className: "mq-option-label" }, opt.label),
                          opt.description ? el("span", { className: "mq-option-desc" }, opt.description) : null
                        )
                      ),
                      el("span", { className: "mq-option-score mono" }, String(opt.score))
                    );
                  })
                )
              );
            })
      ),
      isAllAnswered
        ? el(
            "div",
            { className: "mq-submit-footer" },
            el(
              "button",
              {
                type: "button",
                className: "btn btn-primary btn-block mq-submit-btn",
                dataset: { action: "submit-assessment" },
                disabled: state.submittingAssessment
              },
              checkCircleIcon(),
              el("span", null, state.submittingAssessment ? "Menyimpan Hasil Penilaian..." : "Simpan & Hitung Skor")
            )
          )
        : null
    );
  }

  // Mode Desktop / Tablet (>= 821px): Tata letak wizard Desktop tetap utuh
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
    { className: "stack-lg" },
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
      { className: "progress-box" },
      el(
        "div",
        { className: "section-header" },
        el(
          "div",
          null,
          el("strong", null, "Progres Pengisian Kuesioner"),
          el("div", { className: "history-meta" }, "Pilih opsi yang paling sesuai dengan implementasi kontrol saat ini")
        ),
        el(
          "span",
          { className: "mono", style: { fontWeight: "700" } },
          `${answeredCount} / ${totalCount} terjawab (${progressPct}%)`
        )
      ),
      el(
        "div",
        { className: "progress-track", "aria-hidden": "true" },
        el("div", { className: "progress-fill", style: { width: `${progressPct}%` } })
      )
    ),
    el(
      "div",
      { className: "domain-pills", role: "tablist", "aria-label": "Pilih Domain Penilaian" },
      SECURITY_DOMAINS.map((d) => {
        const dQuestions = questions.filter((q) => Number(q.domainId) === d.id);
        const dDone = dQuestions.filter((q) => Boolean(state.selectedAnswers?.[q.id])).length;
        return el(
          "button",
          {
            type: "button",
            className: `domain-pill ${d.id === activeDomainId ? "active" : ""}`,
            dataset: { action: "select-domain", domainId: d.id }
          },
          el("span", null, `${d.id}. ${d.nama}`),
          el(
            "span",
            { className: "mono", style: { fontSize: "0.78rem", opacity: "0.85" } },
            `${dDone}/${dQuestions.length}`
          )
        );
      })
    ),
    el(
      "div",
      { className: "section-header" },
      el(
        "div",
        null,
        el("h3", null, `Domain ${activeDomain.id}: ${activeDomain.nama}`),
        el("div", { className: "history-meta" }, activeDomain.subtitle)
      )
    ),
    el(
      "div",
      { className: "stack-md" },
      domainQuestions.length === 0
        ? el(
            "div",
            { className: "card card-compact" },
            el("span", { className: "history-meta" }, "Belum ada pertanyaan pada domain ini.")
          )
        : domainQuestions.map((q, idx) => {
            const chosen = state.selectedAnswers?.[q.id] ?? null;
            const qOptions = resolveQuestionOptions(q);
            const cardClasses = animateCards ? "question-card anim-stagger" : "question-card";
            return el(
              "article",
              {
                className: cardClasses,
                style: animateCards ? { "--stagger": String(Math.min(idx, 8)) } : null
              },
              el(
                "div",
                { className: "history-meta mono" },
                `Butir #${q.urutan || idx + 1} · ${q.domainNama}`
              ),
              el("h4", { className: "question-title" }, q.teksPertanyaan),
              el(
                "div",
                { className: "answer-group", role: "radiogroup", "aria-label": "Pilih jawaban kontrol" },
                qOptions.map((opt) => {
                  const isSelected =
                    chosen !== null &&
                    (typeof chosen === "object"
                      ? (opt.key && chosen.key === opt.key) || chosen.label === opt.label
                      : chosen === opt.key || chosen === opt.label);
                  const tierClass =
                    opt.score >= 70
                      ? "selected-ya"
                      : opt.score >= 40
                        ? "selected-sebagian"
                        : "selected-tidak";
                  const selectedClass = isSelected ? tierClass : "";
                  return el(
                    "button",
                    {
                      type: "button",
                      className: `answer-option ${selectedClass}`.trim(),
                      dataset: { action: "select-answer", questionId: q.id, optionKey: opt.key },
                      "aria-pressed": isSelected ? "true" : "false"
                    },
                    el("strong", null, `${opt.label} (${opt.score})`),
                    opt.description ? el("span", null, opt.description) : null
                  );
                })
              )
            );
          })
    ),
    el(
      "div",
      { className: "wizard-footer" },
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
          state.submittingAssessment ? "Menyimpan..." : "Simpan & Hitung Hasil"
        )
      )
    )
  );
}

// =========================================================================
// RENDER HALAMAN HASIL PENILAIAN, SEGEL SHA-256 & REKOMENDASI
// =========================================================================

/**
 * Merender halaman Hasil Penilaian: Skor Total, Status Kematangan, Grafik Batang,
 * Rekomendasi Terkelompok, dan tombol Cetak / Simpan PDF.
 */
export function renderResultView(state, groupedRecommendations, integrityResult = null) {
  const assessment = state.activeAssessment;
  if (!assessment) {
    return el(
      "div",
      { className: "card stack-md" },
      el("h3", null, "Belum Ada Hasil Penilaian Dipilih"),
      el(
        "p",
        { className: "history-meta", style: { margin: "0" } },
        "Selesaikan pengisian kuesioner atau pilih salah satu riwayat penilaian dari Beranda."
      ),
      el(
        "div",
        null,
        el(
          "button",
          {
            type: "button",
            className: "btn btn-primary",
            dataset: { action: "start-assessment" }
          },
          "Mulai Penilaian"
        )
      )
    );
  }

  const maturity = getMaturityMeta(assessment.skorTotal);
  const pillarInsights = analyzePillars(assessment.skorDomain);
  const compliance = summarizeCompliance(assessment);
  const totalAnswers = assessment.answers?.length ?? 0;
  const orderedDomainEntries = SECURITY_DOMAINS.map((d) => [
    d.nama,
    assessment.skorDomain?.[d.nama]
  ]).filter(([, val]) => val !== undefined && val !== null);

  for (const [k, v] of Object.entries(assessment.skorDomain ?? {})) {
    if (!orderedDomainEntries.some(([name]) => name === k)) {
      orderedDomainEntries.push([k, v]);
    }
  }

  let recsNode;
  if (groupedRecommendations.size === 0) {
    recsNode = el(
      "div",
      { className: "alert alert-info" },
      "Seluruh butir kontrol mencapai ",
      el("strong", null, "skor maksimal (100)"),
      ". Tidak ada rekomendasi perbaikan yang tertunda — pertahankan kepatuhan melalui audit berkala."
    );
  } else {
    recsNode = el(
      "div",
      { className: "stack-md" },
      Array.from(groupedRecommendations.entries()).map(([domainName, items]) =>
        el(
          "div",
          { className: "rec-domain-card" },
          el("div", { className: "rec-domain-header" }, `${domainName} (${items.length} temuan)`),
          items.map((item) => {
            const scoreVal = Number(item.skor ?? 0);
            const badgeClass =
              scoreVal >= 70 ? "badge-emerald" : scoreVal >= 40 ? "badge-amber" : "badge-rose";
            return el(
              "div",
              { className: "rec-item" },
              el(
                "div",
                { className: "section-header" },
                el("span", { className: "mono history-meta" }, `Butir #${item.urutan}`),
                el(
                  "span",
                  { className: `badge ${badgeClass}` },
                  `Jawaban: ${displayAnswerLabel(item)} (${scoreVal})`
                )
              ),
              el("div", { style: { fontWeight: "600" } }, item.teksPertanyaan),
              el(
                "div",
                { className: "history-meta" },
                el("strong", null, "Rekomendasi: "),
                item.rekomendasi
              )
            );
          })
        )
      )
    );
  }

  return el(
    "div",
    { className: "stack-lg" },
    el(
      "div",
      { className: "print-only-header" },
      el(
        "div",
        { className: "print-brand-head" },
        el("img", {
          src: "./verisaka-logo.png",
          alt: "Logo VERISAKA",
          className: "print-logo"
        }),
        el(
          "div",
          null,
          el("h1", null, "VERISAKA — Laporan Audit Keamanan Informasi"),
          el("p", null, "Verifikasi Objektif 5 Pilar Kontrol Keamanan Informasi (ISO/IEC 27001)")
        )
      ),
      el(
        "div",
        { style: { textAlign: "right" } },
        el("p", null, el("strong", null, "Penilai: "), assessment.userNama || "Pengguna"),
        el("p", null, el("strong", null, "Tanggal: "), formatTimestamp(assessment.createdAt))
      )
    ),
    el(
      "div",
      { className: "section-header no-print" },
      el(
        "div",
        null,
        el("h3", null, "Hasil Penilaian Keamanan Informasi"),
        el(
          "div",
          { className: "history-meta" },
          `Penilai: ${assessment.userNama || "Pengguna"} · ${formatTimestamp(assessment.createdAt)}`
        )
      ),
      el(
        "div",
        { className: "actions-row result-header-actions" },
        el(
          "button",
          {
            type: "button",
            className: "btn btn-primary result-print-btn",
            dataset: { action: "print-report" }
          },
          printerIcon(),
          el("span", null, "Cetak / Simpan PDF")
        )
      )
    ),
    el(
      "div",
      { className: "card result-summary" },
      el(
        "div",
        null,
        el("span", { className: "eyebrow-badge" }, "SKOR KEMATANGAN KESELURUHAN"),
        el(
          "div",
          { className: "score-dial", style: { marginTop: "8px" } },
          el(
            "span",
            {
              className: `score-number tone-${maturity.tone}`,
              dataset: { scoreTarget: String(Number(assessment.skorTotal || 0)) }
            },
            formatScore(assessment.skorTotal)
          ),
          el("span", { className: "score-max" }, "/ 100")
        ),
        el(
          "div",
          { className: "mt-sm" },
          el(
            "span",
            { className: `badge badge-${maturity.tone}` },
            assessment.tingkat || maturity.label
          )
        ),
        el(
          "p",
          { className: "history-meta", style: { margin: "10px 0 0", maxWidth: "520px" } },
          maturity.description
        )
      ),
      buildScoreRingSvg(assessment.skorTotal, maturity.tone)
    ),
    pillarInsights || totalAnswers > 0
      ? el(
          "div",
          { className: "card stack-md" },
          el(
            "div",
            { className: "section-header" },
            el("h3", null, "Analisis Pilar SAKA"),
            el("span", { className: "history-meta" }, "Evaluasi keseimbangan pilar penyangga kontrol")
          ),
          pillarInsights
            ? el(
                "div",
                { className: "pillar-insights-list" },
                el(
                  "div",
                  { className: "pillar-insight-row" },
                  el(
                    "div",
                    null,
                    el("div", { className: "stat-label" }, "PILAR PRIORITAS (SAKA TERLEMAH)"),
                    el("strong", null, pillarInsights.weakest.name),
                    el(
                      "div",
                      { className: "history-meta" },
                      pillarInsights.weakest.score < 100
                        ? "Prioritaskan pembenahan kontrol pada pilar ini agar struktur tata kelola tetap seimbang."
                        : "Seluruh pilar kontrol telah mencapai kepatuhan penuh."
                    )
                  ),
                  el(
                    "span",
                    {
                      className: `mono tone-${getMaturityMeta(pillarInsights.weakest.score).tone}`,
                      style: { fontSize: "1.15rem", fontWeight: "700" }
                    },
                    `${formatScore(pillarInsights.weakest.score)}%`
                  )
                ),
                pillarInsights.strongest.name !== pillarInsights.weakest.name
                  ? el(
                      "div",
                      { className: "pillar-insight-row" },
                      el(
                        "div",
                        null,
                        el("div", { className: "stat-label" }, "PILAR TERKUAT"),
                        el("strong", null, pillarInsights.strongest.name)
                      ),
                      el(
                        "span",
                        {
                          className: `mono tone-${getMaturityMeta(pillarInsights.strongest.score).tone}`,
                          style: { fontSize: "1.15rem", fontWeight: "700" }
                        },
                        `${formatScore(pillarInsights.strongest.score)}%`
                      )
                    )
                  : null
              )
            : null,
          totalAnswers > 0
            ? el(
                "div",
                { className: "summary-footer-row compliance-footer" },
                el("div", { className: "stat-label" }, `Distribusi Kepatuhan (${totalAnswers} kontrol)`),
                el(
                  "div",
                  { className: "compliance-pills" },
                  el("span", { className: "badge badge-emerald" }, `${compliance.fulfilled} Terpenuhi`),
                  el("span", { className: "badge badge-amber" }, `${compliance.partial} Sebagian`),
                  el("span", { className: "badge badge-rose" }, `${compliance.unfulfilled} Belum`)
                )
              )
            : null
        )
      : null,
    el(
      "div",
      { className: "card stack-md" },
      el(
        "div",
        { className: "section-header" },
        el("h3", null, "Grafik Skor per Domain Keamanan"),
        el("span", { className: "history-meta" }, "Garis putus-putus menandai ambang 40% dan 70%")
      ),
      el(
        "div",
        { className: "bar-chart" },
        orderedDomainEntries.map(([domainName, rawVal], idx) => {
          const val = Math.max(0, Math.min(100, Number(rawVal || 0)));
          const meta = getMaturityMeta(val);
          return el(
            "div",
            { className: "bar-row anim-stagger", style: { "--stagger": String(idx) } },
            el(
              "div",
              { className: "bar-meta" },
              el("span", null, domainName),
              el("span", { className: `mono tone-${meta.tone}` }, `${formatScore(val)}% (${meta.label})`)
            ),
            el(
              "div",
              {
                className: "bar-track",
                role: "progressbar",
                "aria-valuenow": val,
                "aria-valuemin": "0",
                "aria-valuemax": "100"
              },
              el("div", {
                className: `bar-fill bar-${meta.tone}`,
                dataset: { targetWidth: `${val}%`, delayMs: String(idx * 65) },
                style: { width: "0%", "--target-width": `${val}%` }
              }),
              el("div", { className: "bar-guide bar-guide-40", "aria-hidden": "true" }),
              el("div", { className: "bar-guide bar-guide-70", "aria-hidden": "true" })
            )
          );
        })
      ),
      el(
        "div",
        { className: "legend-row" },
        el("span", { className: "legend-item" }, el("span", { className: "legend-dot dot-rose" }), "0–39 Rendah"),
        el("span", { className: "legend-item" }, el("span", { className: "legend-dot dot-amber" }), "40–69 Sedang"),
        el("span", { className: "legend-item" }, el("span", { className: "legend-dot dot-emerald" }), "70–100 Tinggi")
      )
    ),
    el("div", { className: "stack-md" }, el("h3", null, "Rekomendasi Perbaikan Terkelompok"), recsNode),
    renderIntegritySealCard(integrityResult)
  );
}

/**
 * Merender kartu Verifikasi Integritas Kriptografi SHA-256 pada layar hasil dan cetakan PDF.
 */
function renderIntegritySealCard(integrityResult) {
  if (!integrityResult) {
    return el(
      "div",
      { className: "card integrity-card stack-sm" },
      el("span", { className: "eyebrow-badge" }, "VERIFIKASI INTEGRITAS KRIPTOGRAFI"),
      el("div", { className: "history-meta" }, "Menghitung dan memverifikasi digest SHA-256 laporan...")
    );
  }

  let badgeClass = "badge-neutral";
  let badgeLabel = "Dokumen Pra-Segel";
  let description =
    "Laporan ini diterbitkan sebelum fitur segel integritas SHA-256 diaktifkan. Digest referensi dihitung ulang secara lokal dari isi laporan saat ini.";

  if (integrityResult.status === "VERIFIED") {
    badgeClass = "badge-emerald";
    badgeLabel = "Terverifikasi Utuh (SHA-256)";
    description =
      "Seluruh skor, domain, dan rincian jawaban cocok dengan sidik jari kriptografi SHA-256 saat laporan diterbitkan.";
  } else if (integrityResult.status === "TAMPERED") {
    badgeClass = "badge-rose";
    badgeLabel = "Terdeteksi Perubahan Data";
    description =
      "Peringatan: digest SHA-256 hasil hitung ulang tidak cocok dengan segel tersimpan. Isi laporan kemungkinan telah diubah setelah penerbitan.";
  }

  const displayHash = integrityResult.storedHash || integrityResult.computedHash || "";

  return el(
    "div",
    { className: "card integrity-card stack-md" },
    el(
      "div",
      { className: "section-header" },
      el(
        "div",
        null,
        el("span", { className: "eyebrow-badge" }, "SEGEL INTEGRITAS VERISAKA-SHA256-V1"),
        el("h3", { style: { marginTop: "4px" } }, "Integritas Dokumen Audit")
      ),
      el("span", { className: `badge ${badgeClass}` }, badgeLabel)
    ),
    el("p", { className: "history-meta", style: { margin: "0" } }, description),
    el(
      "div",
      { className: "integrity-code-row" },
      el(
        "div",
        null,
        el("div", { className: "stat-label" }, "Kode Verifikasi Ringkas"),
        el("div", { className: "mono integrity-short-code" }, integrityResult.shortCode || "VSK-UNVERIFIED")
      ),
      displayHash
        ? el(
            "button",
            {
              type: "button",
              className: "btn btn-outline btn-sm no-print",
              dataset: { action: "copy-sha256", hash: displayHash }
            },
            "Salin SHA-256"
          )
        : null
    ),
    el(
      "div",
      { className: "integrity-hash-box" },
      el("div", { className: "stat-label" }, "SHA-256 Digest (64-hex)"),
      el("code", { className: "mono integrity-hash-value" }, displayHash || "-"),
      integrityResult.status === "TAMPERED" && integrityResult.computedHash
        ? el(
            "div",
            { className: "mt-sm" },
            el("div", { className: "stat-label" }, "SHA-256 Hasil Hitung Ulang"),
            el("code", { className: "mono integrity-hash-value tone-rose" }, integrityResult.computedHash)
          )
        : null
    )
  );
}

// =========================================================================
// RENDER PANEL ADMIN (REKAP TERPADU, DAFTAR AKUN & MANAJEMEN SOAL)
// =========================================================================

/**
 * Merender Panel Admin khusus role 'admin':
 * Rekap Penilaian terpadu (pencarian + filter 1 aksi & daftar akun terdaftar/aktif) + Manajemen CRUD Soal.
 */
export function renderAdminView(state) {
  const activeTab = state.adminTab || "recap";
  const recapRows = state.adminAssessments ?? [];
  const allUsers = state.adminUsers ?? [];
  const questions = state.questions ?? [];

  let tabBody;
  if (activeTab === "recap") {
    const queryText = String(state.adminSearchQuery || "").trim().toLowerCase();
    const maturityFilter = state.adminMaturityFilter || "Semua";
    const roleFilter = state.adminRoleFilter || "Semua";
    const selectedUserId = state.adminSelectedUserId || null;
    const filterMenuOpen = Boolean(state.adminFilterMenuOpen);
    const usersExpanded = state.adminUsersExpanded !== false;

    const usersById = new Map();
    for (const u of allUsers) {
      const uid = String(u.userId || u.id || "");
      if (uid) usersById.set(uid, u);
    }

    const assessmentCountByUserId = new Map();
    for (const row of recapRows) {
      const uid = String(row.userId || "");
      assessmentCountByUserId.set(uid, (assessmentCountByUserId.get(uid) || 0) + 1);
    }

    const filteredUsers = allUsers.filter((u) => {
      const uid = String(u.userId || u.id || "");
      const isAdmin = String(u.role || "").toLowerCase() === "admin";
      const matchesRole =
        roleFilter === "Semua" ||
        (roleFilter === "Admin" && isAdmin) ||
        (roleFilter === "Pengguna" && !isAdmin);
      const matchesSearch =
        !queryText ||
        String(u.nama || "").toLowerCase().includes(queryText) ||
        String(u.email || "").toLowerCase().includes(queryText) ||
        uid.toLowerCase().includes(queryText);
      return matchesRole && matchesSearch;
    });

    const filteredRecap = recapRows.filter((row) => {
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

    const avgAll =
      recapRows.length > 0
        ? recapRows.reduce((s, r) => s + Number(r.skorTotal || 0), 0) / recapRows.length
        : 0;
    const avgMeta = getMaturityMeta(avgAll);
    let tinggiCount = 0;
    let sedangCount = 0;
    let rendahCount = 0;
    for (const row of recapRows) {
      const label = getMaturityMeta(row.skorTotal).label;
      if (label === "Tinggi") tinggiCount++;
      else if (label === "Sedang") sedangCount++;
      else rendahCount++;
    }

    const adminUsersCount = allUsers.filter((u) => String(u.role || "").toLowerCase() === "admin").length;
    const memberUsersCount = Math.max(0, allUsers.length - adminUsersCount);
    const activeFilterCount =
      (maturityFilter !== "Semua" ? 1 : 0) + (roleFilter !== "Semua" ? 1 : 0);
    const hasAnyActiveFilter = activeFilterCount > 0 || Boolean(selectedUserId);
    const selectedUserObj = selectedUserId ? usersById.get(selectedUserId) : null;

    const statsCard = el(
      "div",
      { className: "card card-compact maturity-summary-card stack-sm" },
      el("span", { className: "eyebrow-badge" }, "RINGKASAN ORGANISASI"),
      el(
        "div",
        { className: "admin-kpi-row" },
        el(
          "div",
          { className: "admin-kpi-item" },
          el("span", { className: "stat-label" }, "Penilaian"),
          el("strong", { className: "admin-kpi-value mono" }, String(recapRows.length))
        ),
        el(
          "div",
          { className: "admin-kpi-item" },
          el("span", { className: "stat-label" }, "Rata-rata"),
          el(
            "strong",
            {
              className: `admin-kpi-value mono ${recapRows.length > 0 ? `tone-${avgMeta.tone}` : ""}`.trim()
            },
            recapRows.length > 0 ? `${formatScore(avgAll)}%` : "–"
          )
        ),
        el(
          "div",
          { className: "admin-kpi-item" },
          el("span", { className: "stat-label" }, "Akun Aktif"),
          el("strong", { className: "admin-kpi-value mono", style: { color: "var(--primary)" } }, String(allUsers.length))
        )
      ),
      el(
        "div",
        { className: "summary-footer-row compliance-footer" },
        el(
          "div",
          { className: "compliance-pills" },
          el("span", { className: "badge badge-emerald" }, `${tinggiCount} Tinggi`),
          el("span", { className: "badge badge-amber" }, `${sedangCount} Sedang`),
          el("span", { className: "badge badge-rose" }, `${rendahCount} Rendah`)
        )
      )
    );

    // Kartu Daftar Akun Pengguna & Admin Terdaftar/Aktif
    let usersListContent;
    if (state.adminUsersLoading) {
      usersListContent = el("p", { className: "history-meta", style: { margin: "0" } }, "Memuat daftar akun terdaftar...");
    } else if (state.adminUsersError) {
      usersListContent = renderSectionError(state.adminUsersError, "retry-admin-users");
    } else if (filteredUsers.length === 0) {
      usersListContent = el(
        "p",
        { className: "history-meta", style: { margin: "0" } },
        "Tidak ada akun yang cocok dengan filter atau pencarian saat ini."
      );
    } else {
      usersListContent = el(
        "div",
        { className: "admin-users-list" },
        filteredUsers.map((u) => {
          const uid = String(u.userId || u.id || "");
          const isAdmin = String(u.role || "").toLowerCase() === "admin";
          const isSelected = selectedUserId === uid;
          const count = assessmentCountByUserId.get(uid) || 0;
          const shortUid = `#${uid.slice(0, 6).toUpperCase()}`;
          const initials =
            String(u.nama || "U")
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((part) => part[0]?.toUpperCase() || "")
              .join("") || "U";

          return el(
            "button",
            {
              type: "button",
              className: `admin-user-row ${isSelected ? "selected" : ""}`.trim(),
              dataset: { action: "select-admin-user", uid },
              "aria-pressed": isSelected ? "true" : "false"
            },
            el(
              "span",
              { className: `admin-user-avatar ${isAdmin ? "is-admin" : ""}`.trim(), "aria-hidden": "true" },
              initials
            ),
            el(
              "span",
              { className: "admin-user-info" },
              el(
                "span",
                { className: "admin-user-name-line" },
                el("strong", { className: "admin-user-name" }, u.nama || "Pengguna"),
                el("span", { className: `role-badge ${isAdmin ? "admin" : ""}`.trim() }, isAdmin ? "Admin" : "Pengguna")
              ),
              el("span", { className: "admin-user-meta" }, `${u.email || "-"} · ${shortUid}`)
            ),
            el("span", { className: "admin-user-count mono" }, `${count} audit`)
          );
        })
      );
    }

    const usersCard = el(
      "div",
      { className: "card card-compact stack-sm" },
      el(
        "div",
        { className: "section-header" },
        el(
          "div",
          null,
          el("strong", { style: { display: "block", fontSize: "0.95rem" } }, "Akun Terdaftar & Aktif"),
          el(
            "div",
            { className: "history-meta" },
            `${allUsers.length} akun · ${adminUsersCount} Admin · ${memberUsersCount} Pengguna`
          )
        ),
        el(
          "button",
          {
            type: "button",
            className: "btn btn-ghost btn-sm",
            dataset: { action: "toggle-admin-users" }
          },
          usersExpanded ? "Tutup" : "Lihat"
        )
      ),
      usersExpanded
        ? el(
            "div",
            { className: "stack-sm" },
            el(
              "div",
              { className: "history-meta", style: { fontSize: "0.78rem" } },
              "Klik salah satu akun untuk menyaring rekap penilaiannya secara langsung."
            ),
            usersListContent
          )
        : null
    );

    // Bar Pencarian & Filter Kategori Terpadu (Satu Aksi)
    const searchIcon = svgIcon([
      { tag: "circle", attrs: { cx: "11", cy: "11", r: "8" } },
      { tag: "line", attrs: { x1: "21", y1: "21", x2: "16.65", y2: "16.65" } }
    ]);
    const filterIcon = svgIcon([
      { tag: "line", attrs: { x1: "4", y1: "6", x2: "20", y2: "6" } },
      { tag: "line", attrs: { x1: "7", y1: "12", x2: "17", y2: "12" } },
      { tag: "line", attrs: { x1: "10", y1: "18", x2: "14", y2: "18" } }
    ]);

    const searchFilterBar = el(
      "div",
      { className: "stack-sm" },
      el(
        "div",
        { className: "admin-search-row" },
        el(
          "div",
          { className: "admin-search-input-wrap" },
          el("span", { className: "admin-search-icon", "aria-hidden": "true" }, searchIcon),
          el("input", {
            id: "admin-search-input",
            type: "search",
            className: "admin-search-input",
            value: state.adminSearchQuery || "",
            placeholder: "Cari nama, email, atau ID...",
            "aria-label": "Cari nama, email, atau ID pengguna",
            dataset: { adminSearch: "true" }
          }),
          state.adminSearchQuery
            ? el(
                "button",
                {
                  type: "button",
                  className: "admin-search-clear",
                  "aria-label": "Bersihkan pencarian",
                  dataset: { action: "clear-admin-search" }
                },
                "×"
              )
            : null
        ),
        el(
          "div",
          { className: "admin-filter-wrap" },
          el(
            "button",
            {
              type: "button",
              className: `btn ${activeFilterCount > 0 ? "btn-outline-primary" : "btn-outline"} admin-filter-btn`,
              dataset: { action: "toggle-admin-filter" },
              "aria-expanded": filterMenuOpen ? "true" : "false"
            },
            filterIcon,
            el("span", null, "Filter"),
            activeFilterCount > 0
              ? el("span", { className: "admin-filter-badge mono" }, String(activeFilterCount))
              : null
          ),
          filterMenuOpen
            ? el(
                "div",
                { className: "admin-filter-menu", role: "menu" },
                el("div", { className: "admin-filter-heading" }, "Tingkat Kematangan"),
                ["Semua", "Tinggi", "Sedang", "Rendah"].map((tier) =>
                  el(
                    "button",
                    {
                      type: "button",
                      className: `admin-filter-option ${maturityFilter === tier ? "active" : ""}`.trim(),
                      dataset: { action: "set-admin-maturity", value: tier }
                    },
                    el("span", null, tier),
                    maturityFilter === tier ? el("span", { className: "mono" }, "✓") : null
                  )
                ),
                el("div", { className: "admin-filter-divider" }),
                el("div", { className: "admin-filter-heading" }, "Peran Akun"),
                ["Semua", "Admin", "Pengguna"].map((roleOpt) =>
                  el(
                    "button",
                    {
                      type: "button",
                      className: `admin-filter-option ${roleFilter === roleOpt ? "active" : ""}`.trim(),
                      dataset: { action: "set-admin-role", value: roleOpt }
                    },
                    el("span", null, roleOpt),
                    roleFilter === roleOpt ? el("span", { className: "mono" }, "✓") : null
                  )
                ),
                hasAnyActiveFilter
                  ? el("div", { className: "admin-filter-divider" })
                  : null,
                hasAnyActiveFilter
                  ? el(
                      "button",
                      {
                        type: "button",
                        className: "admin-filter-option danger",
                        dataset: { action: "reset-admin-filters" }
                      },
                      "Reset Semua Filter"
                    )
                  : null
              )
            : null
        )
      ),
      hasAnyActiveFilter
        ? el(
            "div",
            { className: "admin-active-pills" },
            maturityFilter !== "Semua"
              ? el(
                  "button",
                  {
                    type: "button",
                    className: "admin-active-pill",
                    dataset: { action: "set-admin-maturity", value: "Semua" }
                  },
                  `Tingkat: ${maturityFilter} ×`
                )
              : null,
            roleFilter !== "Semua"
              ? el(
                  "button",
                  {
                    type: "button",
                    className: "admin-active-pill",
                    dataset: { action: "set-admin-role", value: "Semua" }
                  },
                  `Peran: ${roleFilter} ×`
                )
              : null,
            selectedUserObj
              ? el(
                  "button",
                  {
                    type: "button",
                    className: "admin-active-pill",
                    dataset: { action: "clear-admin-selected-user" }
                  },
                  `Akun: ${selectedUserObj.nama} ×`
                )
              : null,
            el(
              "button",
              {
                type: "button",
                className: "btn-link",
                style: { minHeight: "30px", fontSize: "0.8rem" },
                dataset: { action: "reset-admin-filters" }
              },
              "Reset"
            )
          )
        : null
    );

    // Daftar Hasil Penilaian Ringkas namun Detail
    let recapListNode;
    if (state.adminRecapLoading) {
      recapListNode = el(
        "div",
        { className: "card card-compact" },
        el("span", { className: "history-meta" }, "Memuat rekap seluruh penilaian pengguna...")
      );
    } else if (state.adminRecapError) {
      recapListNode = renderSectionError(state.adminRecapError, "retry-admin-recap");
    } else if (filteredRecap.length === 0) {
      recapListNode = el(
        "div",
        { className: "card card-compact" },
        el(
          "strong",
          { style: { display: "block", marginBottom: "2px" } },
          recapRows.length === 0 ? "Belum Ada Data Penilaian" : "Tidak Ada Hasil Cocok"
        ),
        el(
          "span",
          { className: "history-meta" },
          recapRows.length === 0
            ? "Belum ada hasil penilaian yang masuk dari pengguna mana pun."
            : "Coba ubah kata kunci pencarian atau reset filter kategori."
        )
      );
    } else {
      recapListNode = el(
        "div",
        { className: "admin-recap-list" },
        filteredRecap.map((row) => {
          const meta = getMaturityMeta(row.skorTotal);
          const profile = usersById.get(String(row.userId || ""));
          const isAdmin = String(profile?.role || "").toLowerCase() === "admin";
          const shortUid = `#${String(row.userId || "").slice(0, 6).toUpperCase()}`;
          const metaParts = [formatTimestamp(row.createdAt), shortUid];
          if (profile?.email) metaParts.push(profile.email);

          return el(
            "article",
            { className: "admin-recap-card" },
            el(
              "div",
              { className: "admin-recap-top" },
              el(
                "div",
                { className: "admin-recap-identity" },
                el("strong", { className: "admin-recap-name" }, row.userNama || "Pengguna"),
                profile
                  ? el("span", { className: `role-badge ${isAdmin ? "admin" : ""}`.trim() }, isAdmin ? "Admin" : "Pengguna")
                  : null
              ),
              row.integrityHash
                ? el("span", { className: "admin-sha-pill mono" }, "SHA-256")
                : null
            ),
            el("div", { className: "admin-recap-meta" }, metaParts.join(" · ")),
            el(
              "div",
              { className: "admin-recap-bottom" },
              el(
                "div",
                { className: "admin-recap-score" },
                el("strong", { className: "mono" }, `Skor ${formatScore(row.skorTotal)}`),
                el("span", { className: `badge badge-${meta.tone}` }, meta.label)
              ),
              el(
                "div",
                { className: "actions-row" },
                el(
                  "button",
                  {
                    type: "button",
                    className: "btn btn-outline btn-sm",
                    dataset: { action: "open-admin-assessment", id: row.id }
                  },
                  "Detail"
                ),
                el(
                  "button",
                  {
                    type: "button",
                    className: "btn btn-danger-outline btn-sm",
                    dataset: { action: "delete-assessment", id: row.id }
                  },
                  "Hapus"
                )
              )
            )
          );
        })
      );
    }

    const hasAnyFilterForExport = hasAnyActiveFilter || Boolean(queryText);
    const exportBtnLabel = hasAnyFilterForExport
      ? `Ekspor PDF Rekap (${filteredRecap.length} Terfilter / Semua)`
      : `Ekspor PDF Semua Hasil Audit (${recapRows.length})`;

    const exportPdfButton = el(
      "button",
      {
        type: "button",
        className: "btn btn-primary btn-block admin-export-pdf-btn",
        dataset: { action: "open-admin-export-pdf" },
        disabled: recapRows.length === 0 && allUsers.length === 0
      },
      printerIcon(),
      el("span", null, exportBtnLabel)
    );

    const recapListWrap = el(
      "div",
      { className: "stack-sm admin-recap-results-slot" },
      el(
        "div",
        { className: "section-header" },
        el("strong", { style: { fontSize: "0.96rem" } }, "Hasil Penilaian"),
        el(
          "span",
          { className: "history-meta" },
          filteredRecap.length === recapRows.length
            ? `${recapRows.length} laporan`
            : `${filteredRecap.length} dari ${recapRows.length} laporan`
        )
      ),
      exportPdfButton,
      recapListNode
    );

    statsCard.classList.add("admin-recap-stats-slot");
    usersCard.classList.add("admin-recap-users-slot");
    searchFilterBar.classList.add("admin-recap-search-slot");

    tabBody = el(
      "div",
      { className: "admin-recap-grid" },
      el("div", { className: "stack-md admin-recap-side" }, statsCard, usersCard),
      el("div", { className: "stack-md admin-recap-main" }, searchFilterBar, recapListWrap)
    );
  } else {
    const existingIds = new Set(questions.map((q) => q.id));
    const missingDefaultCount = state.usingStarterFallback
      ? DEFAULT_QUESTIONS.length
      : DEFAULT_QUESTIONS.filter((d) => !existingIds.has(d.id)).length;

    // Mode Mobile Web (<= 820px): Selaras dengan kartu vertikal & chip filter domain Aplikasi Android Mobile
    if (state.isMobileViewport) {
      const domainFilter = Number(state.adminQuestionDomainFilter ?? 0);
      const filteredQuestions = questions.filter(
        (q) => domainFilter === 0 || Number(q.domainId) === domainFilter
      );

      tabBody = el(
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
          missingDefaultCount > 0
            ? el(
                "button",
                {
                  type: "button",
                  className: "btn btn-outline-primary mq-admin-q-btn",
                  dataset: { action: "seed-default-questions" },
                  disabled: state.seedingQuestions
                },
                state.seedingQuestions ? "Memuat..." : `Muat ${missingDefaultCount} Soal`
              )
            : null
        ),
        state.usingStarterFallback
          ? el(
              "div",
              { className: "card card-compact stack-sm" },
              el("strong", { style: { color: "var(--primary)", fontSize: "0.9rem" } }, "Mode Starter Bank Aktif"),
              el(
                "span",
                { className: "history-meta" },
                `Bank soal tersimpan masih kosong. Anda dapat langsung menekan ikon Edit pada soal di bawah, atau tekan 'Muat ${missingDefaultCount} Soal' untuk memuat seluruh soal standar.`
              )
            )
          : null,
        el(
          "div",
          { className: "mq-chip-row", role: "tablist", "aria-label": "Filter Domain Bank Soal" },
          el(
            "button",
            {
              type: "button",
              className: `mq-chip ${domainFilter === 0 ? "active" : ""}`.trim(),
              dataset: { action: "select-admin-question-domain", domainId: 0 }
            },
            "Semua Domain"
          ),
          SECURITY_DOMAINS.map((dom) =>
            el(
              "button",
              {
                type: "button",
                className: `mq-chip ${domainFilter === dom.id ? "active" : ""}`.trim(),
                dataset: { action: "select-admin-question-domain", domainId: dom.id }
              },
              `${dom.id}. ${dom.nama}`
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
                    el(
                      "span",
                      { className: "mq-admin-q-meta mono" },
                      `No. ${q.urutan} • ${q.domainNama}`
                    ),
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
                  el(
                    "div",
                    { className: "mq-admin-q-options" },
                    `Opsi (${qOptions.length}): ${qOptions.map((o) => `${o.label} [${o.score}]`).join(" · ")}`
                  ),
                  el("div", { className: "history-meta" }, `Rekomendasi: ${q.rekomendasi}`)
                );
              })
            )
      );
    } else {
      // Mode Desktop / Tablet (>= 821px): Tabel manajemen soal Desktop tetap utuh
      tabBody = el(
        "div",
        { className: "stack-md" },
        el(
          "div",
          { className: "section-header" },
          el(
            "div",
            null,
            el("strong", null, `Manajemen Bank Pertanyaan (${questions.length} butir)`),
            el(
              "div",
              { className: "history-meta" },
              "Tambah, ubah soal serta opsi jawaban dinamis, hapus soal, atau muat soal standar ISO/IEC 27001."
            )
          ),
          el(
            "div",
            { className: "actions-row" },
            missingDefaultCount > 0
              ? el(
                  "button",
                  {
                    type: "button",
                    className: "btn btn-outline-primary btn-sm",
                    dataset: { action: "seed-default-questions" },
                    disabled: state.seedingQuestions
                  },
                  state.seedingQuestions ? "Memuat..." : `Muat ${missingDefaultCount} Soal Bawaan`
                )
              : null,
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
        state.questionsError ? renderSectionError(state.questionsError, "retry-questions") : null,
        el(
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
                el("th", null, "Urutan"),
                el("th", null, "Domain"),
                el("th", null, "Pertanyaan, Opsi & Rekomendasi"),
                el("th", null, "Aksi")
              )
            ),
            el(
              "tbody",
              null,
              questions.map((q) => {
                const qOptions = resolveQuestionOptions(q);
                const isStarterOnly = state.usingStarterFallback && String(q.id).startsWith("default_");
                return el(
                  "tr",
                  null,
                  el("td", { className: "mono" }, `#${q.urutan}`),
                  el("td", null, el("strong", null, q.domainNama)),
                  el(
                    "td",
                    null,
                    el("div", { style: { fontWeight: "600" } }, q.teksPertanyaan),
                    el(
                      "div",
                      { className: "history-meta", style: { marginTop: "4px", color: "var(--primary)" } },
                      `Opsi (${qOptions.length}): ${qOptions.map((o) => `${o.label} [${o.score}]`).join(" · ")}`
                    ),
                    el(
                      "div",
                      { className: "history-meta", style: { marginTop: "4px" } },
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
  }

  return el(
    "div",
    { className: "stack-lg" },
    el(
      "div",
      { className: "section-header admin-top-header" },
      el(
        "div",
        { className: "admin-top-heading" },
        el("span", { className: "eyebrow-badge" }, "PANEL ADMINISTRATOR"),
        el("h3", { style: { marginTop: "4px" } }, "Rekap Audit & Manajemen Bank Soal")
      ),
      el(
        "div",
        {
          className: "segmented-tabs admin-top-tabs",
          style: { margin: "0" },
          role: "tablist"
        },
        el(
          "button",
          {
            type: "button",
            className: `seg-tab ${activeTab === "recap" ? "active" : ""}`,
            dataset: { action: "switch-admin-tab", tab: "recap" }
          },
          "Rekap Penilaian"
        ),
        el(
          "button",
          {
            type: "button",
            className: `seg-tab ${activeTab === "questions" ? "active" : ""}`,
            dataset: { action: "switch-admin-tab", tab: "questions" }
          },
          "Manajemen Soal"
        )
      )
    ),
    tabBody
  );
}

// =========================================================================
// RENDER LEMBAR CETAK PDF A4 REKAPITULASI SEMUA USER (KHUSUS ADMIN)
// =========================================================================

/**
 * Merender dokumen cetak A4 lengkap khusus Admin berisi:
 * 1) Kop Resmi VERISAKA & Ringkasan Eksekutif Organisasi
 * 2) Tabel Ringkasan Seluruh User Terdaftar & Skor 5 Pilar
 * 3) Rincian Hasil & Daftar Temuan Rekomendasi Lengkap Per Audit User
 */
export function renderAdminRecapPrintSheet({ adminName, scopeLabel, assessments = [], users = [] }) {
  const usersById = new Map();
  for (const u of users) {
    const uid = String(u.userId || u.id || "");
    if (uid) usersById.set(uid, u);
  }
  const auditsByUser = new Map();
  for (const a of assessments) {
    const uid = String(a.userId || "");
    if (!auditsByUser.has(uid)) auditsByUser.set(uid, []);
    auditsByUser.get(uid).push(a);
  }

  const adminCount = users.filter((u) => String(u.role || "").toLowerCase() === "admin").length;
  const memberCount = Math.max(0, users.length - adminCount);
  const auditedUsersCount = users.filter((u) => (auditsByUser.get(String(u.userId || u.id || ""))?.length || 0) > 0).length;
  const unauditedUsersCount = Math.max(0, users.length - auditedUsersCount);

  const avgScore =
    assessments.length > 0
      ? assessments.reduce((sum, item) => sum + Number(item.skorTotal || 0), 0) / assessments.length
      : 0;
  const avgMeta = getMaturityMeta(avgScore);
  let tinggiCount = 0;
  let sedangCount = 0;
  let rendahCount = 0;
  for (const item of assessments) {
    const lbl = getMaturityMeta(item.skorTotal).label;
    if (lbl === "Tinggi") tinggiCount++;
    else if (lbl === "Sedang") sedangCount++;
    else rendahCount++;
  }

  const pillarAveragesText = SECURITY_DOMAINS.map((dom) => {
    const vals = assessments
      .map((a) => a.skorDomain?.[dom.nama])
      .filter((v) => v !== undefined && v !== null)
      .map((v) => Number(v));
    const avgDom = vals.length > 0 ? vals.reduce((s, n) => s + n, 0) / vals.length : null;
    return `P${dom.id} ${avgDom !== null ? `${formatScore(avgDom)}%` : "—"}`;
  }).join(" · ");

  return el(
    "div",
    { className: "admin-print-doc" },
    el(
      "div",
      { className: "admin-print-header" },
      el(
        "div",
        { className: "print-brand-head" },
        el("img", { src: "./verisaka-logo.png", alt: "Logo VERISAKA", className: "print-logo" }),
        el(
          "div",
          null,
          el("h1", null, "VERISAKA — Laporan Rekapitulasi Audit Organisasi"),
          el("p", null, "Rekap Lengkap Seluruh Hasil Audit & Rekomendasi Perbaikan (ISO/IEC 27001 · 5 Pilar SAKA)")
        )
      ),
      el(
        "div",
        { className: "admin-print-meta-right" },
        el("p", null, el("strong", null, "Dicetak oleh: "), adminName || "Administrator"),
        el("p", null, el("strong", null, "Tanggal: "), formatTimestamp(Date.now())),
        el("p", null, el("strong", null, "Cakupan: "), scopeLabel || "Semua User Terdaftar")
      )
    ),
    el(
      "section",
      { className: "admin-print-section" },
      el("h2", { className: "admin-print-h2" }, "1. Ringkasan Eksekutif Organisasi"),
      el(
        "div",
        { className: "admin-print-kpi-grid" },
        el(
          "div",
          { className: "admin-print-kpi-box" },
          el("div", { className: "stat-label" }, "Total Akun Terdaftar"),
          el("strong", { className: "mono" }, String(users.length)),
          el("div", { className: "history-meta" }, `${adminCount} Admin · ${memberCount} Pengguna`)
        ),
        el(
          "div",
          { className: "admin-print-kpi-box" },
          el("div", { className: "stat-label" }, "Partisipasi Audit"),
          el("strong", { className: "mono" }, `${auditedUsersCount} / ${users.length}`),
          el("div", { className: "history-meta" }, `${unauditedUsersCount} akun belum audit`)
        ),
        el(
          "div",
          { className: "admin-print-kpi-box" },
          el("div", { className: "stat-label" }, "Total Laporan & Rata-rata"),
          el(
            "strong",
            { className: "mono" },
            assessments.length > 0 ? `${assessments.length} (${formatScore(avgScore)}%)` : "0 (—)"
          ),
          el(
            "div",
            { className: "history-meta" },
            assessments.length > 0 ? `Tingkat Rata-rata: ${avgMeta.label}` : "Belum ada laporan"
          )
        ),
        el(
          "div",
          { className: "admin-print-kpi-box" },
          el("div", { className: "stat-label" }, "Distribusi Kematangan"),
          el("strong", { className: "mono" }, `${tinggiCount}T · ${sedangCount}S · ${rendahCount}R`),
          el("div", { className: "history-meta" }, "Tinggi · Sedang · Rendah")
        )
      ),
      el("div", { className: "admin-print-pillars-summary mono" }, `Rata-rata 5 Pilar SAKA: ${pillarAveragesText}`)
    ),
    el(
      "section",
      { className: "admin-print-section" },
      el("h2", { className: "admin-print-h2" }, "2. Ringkasan Pengguna Terdaftar & Skor 5 Pilar"),
      users.length === 0
        ? el("p", { className: "history-meta" }, "Belum ada akun pengguna terdaftar.")
        : el(
            "table",
            { className: "admin-print-table" },
            el(
              "thead",
              null,
              el(
                "tr",
                null,
                el("th", null, "No"),
                el("th", null, "Nama & Email"),
                el("th", null, "Peran"),
                el("th", null, "Audit"),
                el("th", null, "Skor Terakhir"),
                el("th", null, "5 Pilar (P1..P5)")
              )
            ),
            el(
              "tbody",
              null,
              users.map((u, idx) => {
                const uid = String(u.userId || u.id || "");
                const list = auditsByUser.get(uid) || [];
                const latest = list[0] || null;
                const latestMeta = latest ? getMaturityMeta(latest.skorTotal) : null;
                const isAdmin = String(u.role || "").toLowerCase() === "admin";
                const pillarsCompact = latest
                  ? SECURITY_DOMAINS.map((d) => {
                      const val = latest.skorDomain?.[d.nama];
                      return val !== undefined && val !== null ? String(Math.round(Number(val))) : "-";
                    }).join(" ")
                  : "—";
                return el(
                  "tr",
                  null,
                  el("td", { className: "mono" }, String(idx + 1)),
                  el(
                    "td",
                    null,
                    el("strong", null, u.nama || "Pengguna"),
                    el("div", { className: "history-meta" }, u.email || "-")
                  ),
                  el("td", null, isAdmin ? "Admin" : "Pengguna"),
                  el("td", { className: "mono" }, `${list.length}x`),
                  el(
                    "td",
                    { className: "mono" },
                    latest ? `${formatScore(latest.skorTotal)}% (${latestMeta.label})` : "Belum Audit"
                  ),
                  el("td", { className: "mono" }, pillarsCompact)
                );
              })
            )
          )
    ),
    el(
      "section",
      { className: "admin-print-section" },
      el("h2", { className: "admin-print-h2" }, "3. Rincian Hasil & Daftar Temuan Rekomendasi Per Audit Pengguna"),
      assessments.length === 0
        ? el("p", { className: "history-meta" }, "Belum ada hasil audit yang masuk pada cakupan ini.")
        : el(
            "div",
            { className: "admin-print-audits" },
            assessments.map((ass, idx) => {
              const profile = usersById.get(String(ass.userId || ""));
              const meta = getMaturityMeta(ass.skorTotal);
              const grouped = groupRecommendations(ass);
              const totalFindings = Array.from(grouped.values()).reduce((s, arr) => s + arr.length, 0);
              const domainScoresLine = SECURITY_DOMAINS.map((d) => {
                const v = ass.skorDomain?.[d.nama];
                return v !== undefined && v !== null ? `${d.nama} ${formatScore(v)}%` : null;
              })
                .filter(Boolean)
                .join(" · ");
              const shortCode = ass.integrityHash ? formatVerificationCode(ass.integrityHash) : "PRA-SEGEL";

              return el(
                "article",
                { className: "admin-print-audit-block" },
                el(
                  "div",
                  { className: "admin-print-audit-head" },
                  el(
                    "div",
                    null,
                    el(
                      "strong",
                      null,
                      `Audit #${idx + 1} — ${ass.userNama || "Pengguna"}${profile?.email ? ` (${profile.email})` : ""}`
                    ),
                    el(
                      "div",
                      { className: "history-meta" },
                      `Tanggal: ${formatTimestamp(ass.createdAt)} · Kode Verifikasi: ${shortCode}`
                    )
                  ),
                  el(
                    "div",
                    { className: "admin-print-audit-score" },
                    el("strong", { className: "mono" }, `${formatScore(ass.skorTotal)} / 100`),
                    el("span", { className: `badge badge-${meta.tone}` }, ass.tingkat || meta.label)
                  )
                ),
                domainScoresLine
                  ? el("div", { className: "admin-print-domain-line mono" }, domainScoresLine)
                  : null,
                totalFindings === 0
                  ? el(
                      "p",
                      { className: "admin-print-clean-note" },
                      "✓ Seluruh kontrol keamanan mencapai skor maksimal (100). Tidak ada temuan rekomendasi tertunda."
                    )
                  : el(
                      "div",
                      { className: "admin-print-findings" },
                      el("div", { className: "admin-print-findings-title" }, `Temuan & Rekomendasi Perbaikan (${totalFindings} butir):`),
                      Array.from(grouped.entries()).map(([domName, items]) =>
                        el(
                          "div",
                          { className: "admin-print-domain-findings" },
                          el("div", { className: "admin-print-domain-name" }, `${domName} (${items.length} temuan)`),
                          items.map((item) =>
                            el(
                              "div",
                              { className: "admin-print-finding-item" },
                              el(
                                "div",
                                null,
                                el("strong", { className: "mono" }, `[Butir #${item.urutan} · ${displayAnswerLabel(item)} (${item.skor})] `),
                                item.teksPertanyaan
                              ),
                              el(
                                "div",
                                { className: "history-meta" },
                                el("strong", null, "Rekomendasi: "),
                                item.rekomendasi
                              )
                            )
                          )
                        )
                      )
                    )
              );
            })
          )
    )
  );
}
