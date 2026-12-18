/**
 * ============================================================================
 * VERISAKA — Sub-View Panel Admin: Lembar Cetak PDF A4 Rekapitulasi Organisasi
 * ============================================================================
 * Peran Modul     : Menyusun dokumen cetak PDF A4 khusus Administrator berisi
 *                   Ringkasan Eksekutif Organisasi, Tabel Pengguna & Skor 5 Pilar,
 *                   serta Rincian Temuan & Rekomendasi Perbaikan seluruh audit.
 * Kontrol Keamanan: 100% konstruksi DOM aman via `el()` (nol `innerHTML`).
 * Keterkaitan     : Diekspor ulang oleh `web/js/views/admin-view.js` dan
 *                   dirender ke `#admin-print-sheet` sesaat sebelum `window.print()`.
 */
import {
  SECURITY_DOMAINS,
  displayAnswerLabel,
  formatScore,
  formatTimestamp,
  formatVerificationCode,
  getMaturityMeta,
  groupRecommendations
} from "../../data-scoring.js";
import { el } from "../dom-utils.js";

/**
 * Merender lembar cetak PDF A4 Rekapitulasi Semua User (khusus Admin):
 * Ringkasan Eksekutif + Tabel User Terdaftar & Skor 5 Pilar + Temuan Rekomendasi Lengkap.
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
  const auditedUsersCount = users.filter(
    (u) => (auditsByUser.get(String(u.userId || u.id || ""))?.length || 0) > 0
  ).length;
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
          el("strong", { className: "tabular" }, String(users.length)),
          el("div", { className: "history-meta tabular" }, `${adminCount} Admin · ${memberCount} Pengguna`)
        ),
        el(
          "div",
          { className: "admin-print-kpi-box" },
          el("div", { className: "stat-label" }, "Partisipasi Audit"),
          el("strong", { className: "tabular" }, `${auditedUsersCount} / ${users.length}`),
          el("div", { className: "history-meta tabular" }, `${unauditedUsersCount} akun belum audit`)
        ),
        el(
          "div",
          { className: "admin-print-kpi-box" },
          el("div", { className: "stat-label" }, "Total Laporan & Rata-rata"),
          el(
            "strong",
            { className: "tabular" },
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
          el("strong", { className: "tabular" }, `${tinggiCount}T · ${sedangCount}S · ${rendahCount}R`),
          el("div", { className: "history-meta" }, "Tinggi · Sedang · Rendah")
        )
      ),
      el("div", { className: "admin-print-pillars-summary tabular" }, `Rata-rata 5 Pilar SAKA: ${pillarAveragesText}`)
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
                  el("td", { className: "tabular" }, String(idx + 1)),
                  el(
                    "td",
                    null,
                    el("strong", null, u.nama || "Pengguna"),
                    el("div", { className: "history-meta" }, u.email || "-")
                  ),
                  el("td", null, isAdmin ? "Admin" : "Pengguna"),
                  el("td", { className: "tabular" }, `${list.length}x`),
                  el(
                    "td",
                    { className: "tabular" },
                    latest ? `${formatScore(latest.skorTotal)}% (${latestMeta.label})` : "Belum Audit"
                  ),
                  el("td", { className: "tabular" }, pillarsCompact)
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
                      `Tanggal: ${formatTimestamp(ass.createdAt)} · Kode Verifikasi: `,
                      el("span", { className: "mono" }, shortCode)
                    )
                  ),
                  el(
                    "div",
                    { className: "admin-print-audit-score" },
                    el("strong", { className: "tabular" }, `${formatScore(ass.skorTotal)} / 100`),
                    el("span", { className: `badge badge-${meta.tone}` }, ass.tingkat || meta.label)
                  )
                ),
                domainScoresLine ? el("div", { className: "admin-print-domain-line tabular" }, domainScoresLine) : null,
                totalFindings === 0
                  ? el(
                      "p",
                      { className: "admin-print-clean-note" },
                      "✓ Seluruh kontrol keamanan mencapai skor maksimal (100). Tidak ada temuan rekomendasi tertunda."
                    )
                  : el(
                      "div",
                      { className: "admin-print-findings" },
                      el(
                        "div",
                        { className: "admin-print-findings-title tabular" },
                        `Temuan & Rekomendasi Perbaikan (${totalFindings} butir):`
                      ),
                      Array.from(grouped.entries()).map(([domName, items]) =>
                        el(
                          "div",
                          { className: "admin-print-domain-findings" },
                          el("div", { className: "admin-print-domain-name tabular" }, `${domName} (${items.length} temuan)`),
                          items.map((item) =>
                            el(
                              "div",
                              { className: "admin-print-finding-item" },
                              el(
                                "div",
                                null,
                                el("strong", { className: "tabular" }, `[Butir #${item.urutan} · ${displayAnswerLabel(item)} (${item.skor})] `),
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
