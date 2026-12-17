/**
 * ============================================================================
 * VERISAKA — View Beranda (Dashboard)
 * ============================================================================
 * Peran Modul     : Merender ringkasan skor terakhir, pilar terkuat/terlemah,
 *                   peta 5 pilar kontrol SAKA, tombol lanjutkan draft kuesioner,
 *                   serta daftar riwayat audit.
 * Kontrol Keamanan: Seluruh elemen dibangun via `el()` / `textContent` (nol `innerHTML`).
 */
import {
  SECURITY_DOMAINS,
  formatScore,
  formatTimestamp,
  getMaturityMeta
} from "../../data-scoring.js";
import {
  analyzePillars,
  arrowRightIcon,
  checklistIcon,
  el,
  historyIcon,
  renderSectionError,
  renderSkeletonRows
} from "../dom-utils.js";

/** Merender halaman Beranda Penilaian VERISAKA. */
export function renderDashboardView(state) {
  const latest = state.history?.[0] ?? null;
  const previous = state.history?.[1] ?? null;
  const latestMaturity = latest ? getMaturityMeta(latest.skorTotal) : null;
  const latestPillars = latest ? analyzePillars(latest.skorDomain) : null;
  const activeQuestionCount = Math.min(state.questions?.length ?? 20, 50);
  const draftAnsweredCount = Object.keys(state.selectedAnswers || {}).length;
  const hasDraft = draftAnsweredCount > 0;

  let trendText = null;
  let trendTone = "";
  if (latest && previous) {
    const diff = Number(latest.skorTotal || 0) - Number(previous.skorTotal || 0);
    const rounded = Math.round(diff * 10) / 10;
    if (rounded > 0) {
      trendText = `+${formatScore(rounded)} poin dari audit sebelumnya`;
      trendTone = "tone-emerald";
    } else if (rounded < 0) {
      trendText = `-${formatScore(Math.abs(rounded))} poin dari audit sebelumnya`;
      trendTone = "tone-rose";
    } else {
      trendText = "Stabil dibanding audit sebelumnya";
    }
  }

  let historyNode;
  if (state.historyLoading) {
    historyNode = renderSkeletonRows(3, "Memuat riwayat penilaian...");
  } else if (state.historyError) {
    historyNode = renderSectionError(state.historyError, "retry-history");
  } else if (!state.history || state.history.length === 0) {
    historyNode = el(
      "div",
      { className: "card empty-state-centered" },
      el("div", { className: "empty-icon-wrap", "aria-hidden": "true" }, historyIcon()),
      el("strong", { className: "meta-block-title" }, "Belum Ada Riwayat Penilaian"),
      el(
        "p",
        { className: "history-meta meta-zero" },
        "Mulai penilaian pertama Anda untuk memetakan skor kematangan 5 pilar dan rekomendasi perbaikan."
      )
    );
  } else {
    historyNode = el(
      "div",
      { className: "history-ledger" },
      state.history.map((item) => {
        const meta = getMaturityMeta(item.skorTotal);
        return el(
          "button",
          {
            type: "button",
            className: "history-item",
            dataset: { action: "open-assessment", id: item.id }
          },
          el(
            "div",
            { className: "history-item-copy" },
            el("div", { className: "bar-domain-name tabular" }, `Penilaian ${formatTimestamp(item.createdAt)}`),
            el(
              "div",
              { className: "history-meta tabular" },
              `${item.userNama || "Pengguna"} · ${item.answers?.length ?? 0} butir kontrol`
            )
          ),
          el(
            "div",
            { className: "history-score" },
            el("span", { className: "tabular integrity-short-code" }, formatScore(item.skorTotal)),
            el("span", { className: `badge badge-${meta.tone}` }, meta.label),
            el("span", { className: "history-chevron", "aria-hidden": "true" }, arrowRightIcon())
          )
        );
      })
    );
  }

  const metricStrip = el(
    "section",
    { className: "metric-strip", "aria-label": "Ringkasan Kematangan" },
    el(
      "div",
      { className: "metric-cell" },
      el("span", { className: "stat-label" }, "Skor Audit Terakhir"),
      el(
        "div",
        { className: "summary-score-line" },
        el(
          "span",
          {
            className: `stat-value tabular ${latestMaturity ? `tone-${latestMaturity.tone}` : ""}`.trim()
          },
          latest ? `${formatScore(latest.skorTotal)}%` : "—"
        ),
        latestMaturity
          ? el("span", { className: `badge badge-${latestMaturity.tone}` }, latestMaturity.label)
          : el("span", { className: "history-meta" }, "Belum ada data")
      ),
      trendText
        ? el("span", { className: `trend-note tabular ${trendTone}`.trim() }, trendText)
        : el("span", { className: "metric-subnote" }, "Skala kematangan ISO/IEC 27001 (0–100)"),
      latest
        ? el(
            "button",
            {
              type: "button",
              className: "metric-quick-link",
              dataset: { action: "open-assessment", id: latest.id }
            },
            el("span", null, "Lihat Laporan Terakhir"),
            arrowRightIcon()
          )
        : null
    ),
    el(
      "div",
      { className: "metric-cell" },
      el("span", { className: "stat-label" }, "Total Riwayat Audit"),
      el("span", { className: "stat-value tabular" }, String(state.history?.length ?? 0)),
      el("span", { className: "metric-subnote tabular" }, `${activeQuestionCount} butir soal aktif · 5 pilar SAKA`)
    ),
    el(
      "div",
      { className: "metric-cell metric-cell-wide-mobile" },
      el("span", { className: "stat-label" }, "Pilar Prioritas (Saka Terlemah)"),
      latestPillars
        ? el("div", { className: "pillar-focus-name" }, latestPillars.weakest.name)
        : el("div", { className: "pillar-focus-name" }, "Belum Terpetakan"),
      latestPillars
        ? el(
            "span",
            { className: `trend-note tabular tone-${getMaturityMeta(latestPillars.weakest.score).tone}` },
            `Skor ${formatScore(latestPillars.weakest.score)}% · fokus pembenahan utama`
          )
        : el("span", { className: "metric-subnote" }, "Lakukan penilaian untuk mendeteksi celah pilar")
    )
  );

  const fivePillarsOverview = el(
    "section",
    { className: "stack-sm", "aria-label": "5 Pilar Kontrol VERISAKA" },
    el(
      "div",
      { className: "section-header" },
      el("h3", { className: "section-title" }, "5 Pilar Kontrol SAKA"),
      el("span", { className: "history-meta" }, latest ? "Skor audit terakhir per pilar" : "Kerangka ISO/IEC 27001")
    ),
    el(
      "div",
      { className: "pillars-grid" },
      SECURITY_DOMAINS.map((d) => {
        const rawScore = latest?.skorDomain?.[d.nama];
        const hasScore = rawScore !== undefined && rawScore !== null;
        const scoreVal = hasScore ? Math.max(0, Math.min(100, Number(rawScore))) : null;
        const scoreMeta = hasScore ? getMaturityMeta(scoreVal) : null;

        return el(
          "div",
          { className: `pillar-tile pillar-tile-${d.id}` },
          el(
            "div",
            { className: "pillar-tile-top" },
            el("span", { className: "pillar-num tabular" }, `Pilar 0${d.id}`),
            hasScore
              ? el("span", { className: `pillar-tile-score tabular tone-${scoreMeta.tone}` }, `${formatScore(scoreVal)}%`)
              : null
          ),
          el("strong", { className: "pillar-title" }, d.nama),
          el("span", { className: "pillar-desc" }, d.subtitle),
          hasScore
            ? el(
                "div",
                { className: "pillar-mini-track", "aria-hidden": "true" },
                el("div", {
                  className: `pillar-mini-fill bar-${scoreMeta.tone}`,
                  style: { width: `${scoreVal}%` }
                })
              )
            : null
        );
      })
    )
  );

  const historySection = el(
    "section",
    { className: "stack-sm", "aria-label": "Riwayat Penilaian" },
    el(
      "div",
      { className: "section-header" },
      el("h3", { className: "section-title" }, "Riwayat Penilaian Anda"),
      state.history?.length > 0
        ? el("span", { className: "history-meta tabular mobile-only-count" }, `${state.history.length} laporan`)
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
  );

  return el(
    "div",
    { className: "stack-lg" },
    el(
      "header",
      { className: "editorial-header" },
      el(
        "div",
        { className: "editorial-header-copy" },
        el("span", { className: "eyebrow-badge" }, "Ringkasan Kematangan · ISO/IEC 27001"),
        el("h2", null, `Halo, ${state.profile?.nama || "Pengguna Audit"}`),
        el(
          "p",
          null,
          `Evaluasi ${activeQuestionCount} butir kontrol lintas 5 pilar keamanan informasi dan terbitkan laporan PDF A4 bersegel SHA-256.`
        )
      ),
      el(
        "div",
        { className: "editorial-header-actions" },
        hasDraft
          ? el(
              "button",
              {
                type: "button",
                className: "btn btn-primary",
                dataset: { action: "resume-assessment" }
              },
              checklistIcon(),
              el("span", { className: "tabular" }, `Lanjutkan Draft (${draftAnsweredCount}/${activeQuestionCount})`)
            )
          : null,
        el(
          "button",
          {
            type: "button",
            className: hasDraft ? "btn btn-outline" : "btn btn-primary",
            dataset: { action: "start-assessment" }
          },
          hasDraft ? null : checklistIcon(),
          el("span", null, hasDraft ? "Mulai Baru" : "Mulai Penilaian Baru")
        )
      )
    ),
    metricStrip,
    el(
      "div",
      { className: "dashboard-workspace" },
      el("div", { className: "dashboard-main-col" }, fivePillarsOverview),
      el("div", { className: "dashboard-side-col" }, historySection)
    )
  );
}
