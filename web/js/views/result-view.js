/**
 * Renderer halaman Hasil Penilaian, Grafik Batang 5 Domain, Analisis Pilar SAKA,
 * Rekomendasi Perbaikan Terkelompok, dan Kartu Segel Integritas SHA-256.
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
          className: `score-ring-value tone-${tone}`,
          dataset: { scoreTarget: String(Number(scoreVal || 0)) }
        },
        formatScore(scoreVal)
      ),
      el("span", { className: "score-ring-unit mono" }, "/ 100")
    )
  );
}

/** Merender kartu Verifikasi Integritas Kriptografi SHA-256 (V2 / V1). */
function renderIntegritySealCard(assessment, integrityResult) {
  const protocolLabel =
    Number(assessment?.sealedAtMillis) > 0 ? "SEGEL INTEGRITAS VERISAKA-SHA256-V2" : "SEGEL INTEGRITAS VERISAKA-SHA256-V1";

  if (!integrityResult) {
    return el(
      "div",
      { className: "card stack-sm" },
      el("span", { className: "eyebrow-badge" }, protocolLabel),
      el("div", { className: "history-meta" }, "Memverifikasi digest SHA-256 laporan secara lokal...")
    );
  }

  let badgeClass = "badge-neutral";
  let badgeLabel = "Dokumen Pra-Segel";
  let description =
    "Laporan ini diterbitkan sebelum fitur segel integritas SHA-256 aktif. Digest referensi dihitung ulang secara lokal dari isi laporan saat ini.";

  if (integrityResult.status === "VERIFIED") {
    badgeClass = "badge-emerald";
    badgeLabel = "Terverifikasi Utuh (SHA-256)";
    description =
      "Seluruh skor, 5 domain, dan rincian jawaban cocok secara kriptografis dengan sidik jari SHA-256 saat laporan disegel.";
  } else if (integrityResult.status === "TAMPERED") {
    badgeClass = "badge-rose";
    badgeLabel = "Terdeteksi Perubahan Data";
    description =
      "Peringatan: digest SHA-256 hasil hitung ulang tidak cocok dengan segel tersimpan. Isi laporan kemungkinan telah berubah.";
  }

  const displayHash = integrityResult.storedHash || integrityResult.computedHash || "";

  return el(
    "section",
    { className: "card stack-md", "aria-label": "Verifikasi Integritas Dokumen" },
    el(
      "div",
      { className: "section-header" },
      el(
        "div",
        null,
        el("span", { className: "eyebrow-badge" }, protocolLabel),
        el("h3", { className: "section-title", style: { marginTop: "4px" } }, "Integritas Dokumen Audit")
      ),
      el("span", { className: `badge ${badgeClass}` }, badgeLabel)
    ),
    el("p", { className: "history-meta", style: { margin: "0" } }, description),
    el(
      "div",
      { className: "section-header" },
      el(
        "div",
        null,
        el("div", { className: "stat-label" }, "Kode Verifikasi Ringkas"),
        el("strong", { className: "mono", style: { fontSize: "1.02rem" } }, integrityResult.shortCode || "VSK-UNVERIFIED")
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
      el("div", { className: "stat-label" }, "SHA-256 Digest (64-hex)"),
      el("code", { className: "mono integrity-digest" }, displayHash || "-"),
      integrityResult.status === "TAMPERED" && integrityResult.computedHash
        ? el(
            "div",
            { className: "mt-sm" },
            el("div", { className: "stat-label" }, "SHA-256 Hasil Hitung Ulang"),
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
      { className: "card stack-md" },
      el("h3", { className: "section-title" }, "Belum Ada Hasil Penilaian Dipilih"),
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
      { className: "alert alert-success" },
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
          el(
            "div",
            { className: "rec-domain-header" },
            el("span", null, domainName),
            el("span", { className: "mono history-meta" }, `${items.length} temuan`)
          ),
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
              el("div", { style: { fontWeight: "600", fontSize: "0.92rem" } }, item.teksPertanyaan),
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
      "header",
      { className: "editorial-header no-print" },
      el(
        "div",
        { className: "editorial-header-copy" },
        el("span", { className: "eyebrow-badge" }, "LAPORAN HASIL AUDIT"),
        el("h2", null, "Hasil Penilaian Keamanan Informasi"),
        el(
          "p",
          null,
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
      "section",
      { className: "card result-score-hero", "aria-label": "Ringkasan Skor Kematangan" },
      buildScoreRingSvg(assessment.skorTotal, maturity.tone),
      el(
        "div",
        { className: "stack-sm" },
        el("span", { className: "eyebrow-badge" }, "SKOR KEMATANGAN KESELURUHAN"),
        el(
          "div",
          { className: "actions-row" },
          el(
            "span",
            { className: `badge badge-${maturity.tone}` },
            `Tingkat: ${assessment.tingkat || maturity.label}`
          ),
          totalAnswers > 0
            ? el("span", { className: "history-meta mono" }, `${totalAnswers} butir kontrol`)
            : null
        ),
        el("p", { className: "history-meta", style: { margin: "0", maxWidth: "560px" } }, maturity.description),
        totalAnswers > 0
          ? el(
              "div",
              { className: "compliance-pills mt-sm" },
              el("span", { className: "badge badge-emerald" }, `${compliance.fulfilled} Terpenuhi`),
              el("span", { className: "badge badge-amber" }, `${compliance.partial} Sebagian`),
              el("span", { className: "badge badge-rose" }, `${compliance.unfulfilled} Belum`)
            )
          : null
      )
    ),
    pillarInsights
      ? el(
          "section",
          { className: "card stack-md", "aria-label": "Analisis Pilar SAKA" },
          el(
            "div",
            { className: "section-header" },
            el("h3", { className: "section-title" }, "Analisis Keseimbangan Pilar SAKA"),
            el("span", { className: "history-meta" }, "Pemetaan pilar terkuat dan prioritas pembenahan")
          ),
          el(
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
                  { className: `mono tone-${getMaturityMeta(pillarInsights.weakest.score).tone}`, style: { fontWeight: "700" } },
                  `${formatScore(pillarInsights.weakest.score)}%`
                )
              ),
              el(
                "span",
                { className: "history-meta" },
                pillarInsights.weakest.score < 100
                  ? "Prioritaskan perbaikan kontrol pada pilar ini agar struktur tata kelola tetap seimbang."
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
                  { className: `mono tone-${getMaturityMeta(pillarInsights.strongest.score).tone}`, style: { fontWeight: "700" } },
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
        )
      : null,
    el(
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
          const meta = getMaturityMeta(val);
          return el(
            "div",
            { className: "bar-row" },
            el(
              "div",
              { className: "bar-head" },
              el("strong", { style: { fontWeight: "600" } }, domainName),
              el("span", { className: `mono tone-${meta.tone}`, style: { fontWeight: "700" } }, `${formatScore(val)}% (${meta.label})`)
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
                dataset: { targetWidth: `${val}%`, delayMs: String(idx * 55) },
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
    el(
      "section",
      { className: "stack-md", "aria-label": "Rekomendasi Perbaikan Terkelompok" },
      el("h3", { className: "section-title" }, "Rekomendasi Perbaikan Terkelompok"),
      recsNode
    ),
    renderIntegritySealCard(assessment, integrityResult)
  );
}
