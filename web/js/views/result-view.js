/**
 * ============================================================================
 * VERISAKA — View Hasil Penilaian, Grafik 5 Pilar & Segel Integritas SHA-256 V2
 * ============================================================================
 * Peran Modul     : Merender cincin skor SVG, grafik batang 5 domain (ambang 40%
 *                   & 70%), analisis pilar terkuat/terlemah, rekomendasi skor < 100,
 *                   status verifikasi segel SHA-256 V2, dan pemicu cetak PDF A4.
 * Kontrol Keamanan: Nol `innerHTML` (anti-XSS); menampilkan hasil verifikasi
 *                   integritas constant-time dari `verifyAssessmentIntegrity()`.
 */
import {
  SECURITY_DOMAINS,
  displayAnswerLabel,
  formatScore,
  formatTimestamp,
  getMaturityMeta
} from "../../data-scoring.js";
import {
  SVG_NS,
  analyzePillars,
  copyIcon,
  el,
  printerIcon,
  shieldCheckIcon,
  summarizeCompliance
} from "../dom-utils.js";

/** Membuat cincin skor SVG presisi dengan animasi stroke-dashoffset. */
function buildScoreRingSvg(scoreVal, tone) {
  const clamped = Math.max(0, Math.min(100, Number(scoreVal || 0)));
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference - (clamped / 100) * circumference;

  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("viewBox", "0 0 140 140");
  svg.setAttribute("class", "score-ring-svg");
  svg.setAttribute("aria-hidden", "true");

  const track = document.createElementNS(SVG_NS, "circle");
  track.setAttribute("cx", "70");
  track.setAttribute("cy", "70");
  track.setAttribute("r", String(radius));
  track.setAttribute("class", "score-ring-track");

  const progress = document.createElementNS(SVG_NS, "circle");
  progress.setAttribute("cx", "70");
  progress.setAttribute("cy", "70");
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
    el(
      "div",
      { className: "score-ring-center" },
      el(
        "span",
        {
          className: `score-ring-value tabular tone-${tone}`,
          dataset: { scoreTarget: String(Number(scoreVal || 0)) }
        },
        formatScore(scoreVal)
      ),
      el("span", { className: "score-ring-unit tabular" }, "/ 100")
    )
  );
}

/** Merender blok Verifikasi Integritas Kriptografi SHA-256 (V2 / V1) berbingkai flat. */
function renderIntegritySealCard(assessment, integrityResult) {
  const protocolLabel =
    Number(assessment?.sealedAtMillis) > 0
      ? "Segel Integritas SHA-256 (V2)"
      : "Segel Integritas SHA-256 (V1)";

  if (!integrityResult) {
    return el(
      "section",
      { id: "result-integrity-card", className: "card stack-sm", "aria-label": "Verifikasi Integritas Dokumen" },
      el("span", { className: "eyebrow-badge" }, protocolLabel),
      el("div", { className: "history-meta" }, "Memverifikasi keutuhan sidik jari dokumen secara lokal...")
    );
  }

  let badgeClass = "badge-neutral";
  let badgeLabel = "Dokumen Pra-Segel";
  let description =
    "Laporan ini diterbitkan sebelum segel integritas SHA-256 aktif. Sidik jari referensi dihitung ulang secara lokal dari isi laporan saat ini.";

  if (integrityResult.status === "VERIFIED") {
    badgeClass = "badge-emerald";
    badgeLabel = "Terverifikasi Utuh";
    description =
      "Seluruh skor, 5 domain, dan rincian jawaban cocok dengan sidik jari SHA-256 serta lulus audit konsistensi matematis.";
  } else if (integrityResult.status === "TAMPERED") {
    badgeClass = "badge-rose";
    if (integrityResult.hashMatch && integrityResult.mathConsistent === false) {
      badgeLabel = "Inkonsistensi Matematis";
      description = `Peringatan: ${integrityResult.mathReason || "Skor total atau skor pilar tidak sesuai dengan rincian jawaban."} Laporan ini tidak dapat dipercaya meski sidik jari cocok.`;
    } else {
      badgeLabel = "Terdeteksi Perubahan Data";
      description =
        "Peringatan: sidik jari SHA-256 hasil hitung ulang tidak cocok dengan segel tersimpan. Isi laporan kemungkinan telah berubah.";
    }
  }

  const displayHash = integrityResult.storedHash || integrityResult.computedHash || "";

  return el(
    "section",
    { id: "result-integrity-card", className: "card stack-md", "aria-label": "Verifikasi Integritas Dokumen" },
    el(
      "div",
      { className: "section-header" },
      el(
        "div",
        null,
        el("span", { className: "eyebrow-badge" }, protocolLabel),
        el("h3", { className: "section-title meta-sub-tight" }, "Integritas Dokumen Audit")
      ),
      el("span", { className: `badge ${badgeClass}` }, badgeLabel)
    ),
    el("p", { className: "history-meta meta-zero" }, description),
    el(
      "div",
      { className: "section-header" },
      el(
        "div",
        null,
        el("div", { className: "stat-label" }, "Kode Verifikasi Ringkas"),
        el("strong", { className: "mono integrity-short-code" }, integrityResult.shortCode || "Belum Disegel")
      ),
      displayHash
        ? el(
            "button",
            {
              type: "button",
              className: "btn btn-outline btn-sm no-print",
              dataset: { action: "copy-sha256", hash: displayHash }
            },
            copyIcon(),
            el("span", null, "Salin SHA-256")
          )
        : null
    ),
    el(
      "div",
      { className: "integrity-hash-box" },
      el("div", { className: "stat-label" }, "Sidik Jari Digital (SHA-256)"),
      el("code", { className: "mono integrity-digest" }, displayHash || "-"),
      integrityResult.status === "TAMPERED" && !integrityResult.hashMatch && integrityResult.computedHash
        ? el(
            "div",
            { className: "mt-sm" },
            el("div", { className: "stat-label" }, "Sidik Jari Hasil Hitung Ulang"),
            el("code", { className: "mono integrity-digest tone-rose" }, integrityResult.computedHash)
          )
        : null
    )
  );
}

/** Merender halaman Hasil Penilaian & Laporan Audit PDF A4. */
export function renderResultView(state, groupedRecommendations, integrityResult = null) {
  const assessment = state.activeAssessment;
  if (!assessment) {
    return el(
      "div",
      { className: "card empty-state-centered result-empty-card" },
      el("div", { className: "empty-icon-wrap", "aria-hidden": "true" }, shieldCheckIcon()),
      el("h3", { className: "section-title" }, "Belum Ada Hasil Penilaian Dipilih"),
      el(
        "p",
        { className: "history-meta meta-zero result-empty-copy" },
        "Selesaikan pengisian kuesioner 5 pilar atau pilih salah satu riwayat penilaian dari Beranda untuk melihat laporan audit lengkap."
      ),
      el(
        "div",
        { className: "mt-sm" },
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

  const recFilter = state.resultRecFilter || "all";
  let totalFindings = 0;
  let criticalCount = 0;
  let partialCount = 0;
  for (const items of groupedRecommendations.values()) {
    for (const item of items) {
      totalFindings++;
      const s = Number(item.skor ?? 0);
      if (s < 40) criticalCount++;
      else if (s < 70) partialCount++;
    }
  }

  const matchesRecFilter = (scoreVal) => {
    if (recFilter === "critical") return scoreVal < 40;
    if (recFilter === "partial") return scoreVal >= 40 && scoreVal < 70;
    return true;
  };

  let visibleFindingsCount = 0;
  let recsFilterBar = null;
  let recsNode;
  if (groupedRecommendations.size === 0) {
    recsNode = el(
      "div",
      { className: "alert alert-success" },
      "Seluruh butir kontrol mencapai ",
      el("strong", null, "skor maksimal (100)"),
      ". Tidak ada rekomendasi perbaikan yang tertunda — pertahankan kepatuhan melalui audit berkala."
    );
  } else {
    const showFilterTabs = criticalCount > 0 || partialCount > 0;
    if (showFilterTabs) {
      recsFilterBar = el(
        "div",
        {
          className: "result-rec-filter-row no-print",
          role: "tablist",
          "aria-label": "Filter Prioritas Rekomendasi"
        },
        el(
          "button",
          {
            type: "button",
            className: `mq-chip tabular ${recFilter === "all" ? "active" : ""}`.trim(),
            dataset: { action: "set-result-rec-filter", filter: "all" },
            role: "tab",
            "aria-selected": recFilter === "all" ? "true" : "false"
          },
          `Semua (${totalFindings})`
        ),
        criticalCount > 0
          ? el(
              "button",
              {
                type: "button",
                className: `mq-chip tabular ${recFilter === "critical" ? "active" : ""}`.trim(),
                dataset: { action: "set-result-rec-filter", filter: "critical" },
                role: "tab",
                "aria-selected": recFilter === "critical" ? "true" : "false"
              },
              `Prioritas Kritis (${criticalCount})`
            )
          : null,
        partialCount > 0
          ? el(
              "button",
              {
                type: "button",
                className: `mq-chip tabular ${recFilter === "partial" ? "active" : ""}`.trim(),
                dataset: { action: "set-result-rec-filter", filter: "partial" },
                role: "tab",
                "aria-selected": recFilter === "partial" ? "true" : "false"
              },
              `Sebagian (${partialCount})`
            )
          : null
      );
    }

    const domainCards = Array.from(groupedRecommendations.entries()).map(([domainName, items]) => {
      const matchedItemsCount = items.filter((item) => matchesRecFilter(Number(item.skor ?? 0))).length;
      visibleFindingsCount += matchedItemsCount;
      const isDomainHidden = recFilter !== "all" && matchedItemsCount === 0;

      return el(
        "div",
        { className: `rec-domain-card ${isDomainHidden ? "rec-domain-filtered-hidden" : ""}`.trim() },
        el(
          "div",
          { className: "rec-domain-header" },
          el("span", null, domainName),
          el(
            "span",
            { className: "tabular history-meta" },
            recFilter === "all" ? `${items.length} temuan` : `${matchedItemsCount} dari ${items.length} temuan`
          )
        ),
        items.map((item) => {
          const scoreVal = Number(item.skor ?? 0);
          const scoreTone = scoreVal >= 70 ? "emerald" : scoreVal >= 40 ? "amber" : "rose";
          const isHidden = !matchesRecFilter(scoreVal);
          return el(
            "div",
            { className: `rec-item ${isHidden ? "rec-filtered-hidden" : ""}`.trim() },
            el(
              "div",
              { className: "section-header" },
              el("span", { className: "tabular history-meta" }, `Butir #${item.urutan}`),
              el(
                "span",
                { className: `tabular history-meta tone-${scoreTone}` },
                `${displayAnswerLabel(item)} (${scoreVal})`
              )
            ),
            el("div", { className: "bar-domain-name" }, item.teksPertanyaan),
            el(
              "div",
              { className: "history-meta" },
              el("strong", null, "Rekomendasi: "),
              item.rekomendasi
            )
          );
        })
      );
    });

    recsNode = el(
      "div",
      { className: "stack-md" },
      visibleFindingsCount === 0 && recFilter !== "all"
        ? el(
            "div",
            { className: "card card-compact quiz-empty-filter-card no-print" },
            el("span", { className: "history-meta" }, "Tidak ada temuan pada kategori prioritas ini."),
            el(
              "button",
              {
                type: "button",
                className: "btn btn-outline btn-sm",
                dataset: { action: "set-result-rec-filter", filter: "all" }
              },
              "Tampilkan Semua"
            )
          )
        : null,
      ...domainCards
    );
  }

  let sealJumpLabel = "Lihat Segel SHA-256";
  if (integrityResult?.status === "VERIFIED") {
    sealJumpLabel = `Segel SHA-256 Utuh · ${integrityResult.shortCode || "Terverifikasi"}`;
  } else if (integrityResult?.status === "TAMPERED") {
    sealJumpLabel = "Peringatan: Perubahan Data Terdeteksi";
  }

  const overviewCard = el(
    "section",
    { className: "card result-overview-card", "aria-label": "Ringkasan Skor Kematangan dan Pilar" },
    el(
      "div",
      { className: "result-score-hero" },
      buildScoreRingSvg(assessment.skorTotal, maturity.tone),
      el(
        "div",
        { className: "stack-sm" },
        el("span", { className: "eyebrow-badge" }, "Skor Kematangan Keseluruhan"),
        el(
          "div",
          { className: "meta-inline-row" },
          el(
            "span",
            { className: `badge badge-${maturity.tone}` },
            `Tingkat ${assessment.tingkat || maturity.label}`
          ),
          totalAnswers > 0 ? el("span", { className: "meta-sep", "aria-hidden": "true" }, "·") : null,
          totalAnswers > 0
            ? el("span", { className: "history-meta tabular" }, `${totalAnswers} butir kontrol`)
            : null
        ),
        el("p", { className: "history-meta result-desc" }, maturity.description),
        totalAnswers > 0
          ? el(
              "div",
              { className: "compliance-summary tabular" },
              el("span", { className: "tone-emerald" }, `${compliance.fulfilled} Terpenuhi`),
              el("span", { className: "meta-sep", "aria-hidden": "true" }, "·"),
              el("span", { className: "tone-amber" }, `${compliance.partial} Sebagian`),
              el("span", { className: "meta-sep", "aria-hidden": "true" }, "·"),
              el("span", { className: "tone-rose" }, `${compliance.unfulfilled} Belum`)
            )
          : null,
        el(
          "button",
          {
            type: "button",
            className: "result-seal-inline no-print",
            dataset: { action: "jump-integrity-seal" }
          },
          shieldCheckIcon(),
          el("span", null, sealJumpLabel)
        )
      )
    ),
    pillarInsights
      ? el(
          "div",
          { className: "pillar-insights-grid" },
          el(
            "div",
            { className: "pillar-insight-box" },
            el("span", { className: "stat-label" }, "Pilar Prioritas (Saka Terlemah)"),
            el(
              "div",
              { className: "section-header" },
              el("strong", null, pillarInsights.weakest.name),
              el(
                "span",
                { className: `tabular bar-score-label tone-${getMaturityMeta(pillarInsights.weakest.score).tone}` },
                `${formatScore(pillarInsights.weakest.score)}%`
              )
            ),
            el(
              "span",
              { className: "history-meta" },
              pillarInsights.weakest.score < 100
                ? "Prioritaskan perbaikan kontrol pada pilar ini agar tata kelola tetap seimbang."
                : "Seluruh pilar kontrol telah mencapai kepatuhan penuh."
            )
          ),
          el(
            "div",
            { className: "pillar-insight-box" },
            el("span", { className: "stat-label" }, "Pilar Terkuat"),
            el(
              "div",
              { className: "section-header" },
              el("strong", null, pillarInsights.strongest.name),
              el(
                "span",
                { className: `tabular bar-score-label tone-${getMaturityMeta(pillarInsights.strongest.score).tone}` },
                `${formatScore(pillarInsights.strongest.score)}%`
              )
            ),
            el(
              "span",
              { className: "history-meta" },
              "Pertahankan dokumentasi dan evaluasi berkala untuk menjaga standar kontrol."
            )
          )
        )
      : null
  );

  const domainBarsCard = el(
    "section",
    { className: "card stack-md", "aria-label": "Grafik Skor per Domain Keamanan" },
    el(
      "div",
      { className: "section-header" },
      el("h3", { className: "section-title" }, "Grafik Skor per Domain Keamanan"),
      el("span", { className: "history-meta" }, "Garis putus-putus menandai ambang 40% dan 70%")
    ),
    el(
      "div",
      { className: "domain-bars" },
      orderedDomainEntries.map(([domainName, rawVal], idx) => {
        const val = Math.max(0, Math.min(100, Number(rawVal || 0)));
        const scale = (val / 100).toFixed(4);
        const meta = getMaturityMeta(val);
        return el(
          "div",
          { className: "bar-row" },
          el(
            "div",
            { className: "bar-head" },
            el("strong", { className: "bar-domain-name" }, domainName),
            el("span", { className: `tabular bar-score-label tone-${meta.tone}` }, `${formatScore(val)}% (${meta.label})`)
          ),
          el(
            "div",
            {
              className: "bar-track",
              role: "progressbar",
              "aria-label": domainName,
              "aria-valuenow": val,
              "aria-valuemin": "0",
              "aria-valuemax": "100"
            },
            el("div", {
              className: `bar-fill bar-${meta.tone}`,
              dataset: { targetScale: scale, delayMs: String(idx * 45) },
              style: { "--bar-scale": "0", "--target-scale": scale }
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
  );

  const recommendationsSection = el(
    "section",
    { className: "stack-md", "aria-label": "Rekomendasi Perbaikan Terkelompok" },
    el(
      "div",
      { className: "section-header" },
      el("h3", { className: "section-title" }, "Rekomendasi Perbaikan Terkelompok"),
      totalFindings > 0
        ? el("span", { className: "history-meta tabular" }, `${totalFindings} temuan`)
        : null
    ),
    recsFilterBar,
    recsNode
  );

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
        { className: "admin-print-meta-right" },
        el("p", null, el("strong", null, "Penilai: "), assessment.userNama || "Pengguna"),
        el("p", null, el("strong", null, "Tanggal: "), formatTimestamp(assessment.createdAt))
      )
    ),
    el(
      "header",
      { className: "editorial-header no-print" },
      el(
        "div",
        { className: "editorial-header-copy" },
        el("span", { className: "eyebrow-badge" }, "Laporan Hasil Audit"),
        el("h2", null, "Hasil Penilaian Keamanan Informasi"),
        el(
          "p",
          { className: "tabular" },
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
      { className: "result-two-col" },
      el("div", { className: "stack-lg result-main-col" }, overviewCard, domainBarsCard, recommendationsSection),
      el("aside", { className: "result-side-col" }, renderIntegritySealCard(assessment, integrityResult))
    )
  );
}
