/**
 * Modul perender tampilan HTML murni untuk Dashboard, Kuesioner 5 Domain,
 * Hasil Penilaian + Grafik Batang + Rekomendasi, dan Panel Admin.
 * Semua teks dinamis disanitasi melalui escapeHtml untuk keamanan XSS.
 */
import {
  ANSWER_OPTIONS,
  SECURITY_DOMAINS,
  formatScore,
  formatTimestamp,
  getMaturityMeta
} from "./data-scoring.js";

/**
 * Mengamankan string dari karakter HTML berbahaya sebelum dirender ke DOM.
 */
export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Merender blok error terisolasi dengan tombol "Muat Ulang Bagian Ini".
 */
function renderSectionError(message, retryAction) {
  return `
    <div class="alert alert-error stack-sm" role="alert">
      <div><strong>Gagal memuat bagian ini:</strong> ${escapeHtml(message)}</div>
      <div>
        <button type="button" class="btn btn-outline btn-sm" data-action="${escapeHtml(retryAction)}">
          Muat Ulang Bagian Ini
        </button>
      </div>
    </div>
  `;
}

/**
 * Merender halaman Beranda (Ringkasan Kematangan + Tombol Mulai + Riwayat Snapshot).
 */
export function renderDashboardView(state) {
  const latest = state.history?.[0] ?? null;
  const latestMaturity = latest ? getMaturityMeta(latest.skorTotal) : null;

  let historyHtml = "";
  if (state.historyLoading) {
    historyHtml = `<div class="card card-compact"><span class="history-meta">Memuat riwayat penilaian...</span></div>`;
  } else if (state.historyError) {
    historyHtml = renderSectionError(state.historyError, "retry-history");
  } else if (!state.history || state.history.length === 0) {
    historyHtml = `
      <div class="card card-compact">
        <p class="history-meta" style="margin:0;">
          Belum ada riwayat penilaian tersimpan. Mulai penilaian pertama Anda untuk melihat skor kematangan dan rekomendasi perbaikan.
        </p>
      </div>
    `;
  } else {
    historyHtml = `
      <div class="history-list">
        ${state.history
          .map((item) => {
            const meta = getMaturityMeta(item.skorTotal);
            return `
              <button type="button" class="history-item" data-action="open-assessment" data-id="${escapeHtml(item.id)}">
                <div>
                  <div style="font-weight:700;">Penilaian ${escapeHtml(formatTimestamp(item.createdAt))}</div>
                  <div class="history-meta">${escapeHtml(item.userNama || "Pengguna")} · ${(item.answers?.length ?? 0)} butir kontrol</div>
                </div>
                <div class="history-score">
                  <span class="mono" style="font-size:1.15rem;font-weight:700;">${escapeHtml(formatScore(item.skorTotal))}</span>
                  <span class="badge badge-${meta.tone}">${escapeHtml(meta.label)}</span>
                </div>
              </button>
            `;
          })
          .join("")}
      </div>
    `;
  }

  return `
    <div class="stack-lg">
      <div class="hero-banner">
        <div>
          <span class="eyebrow-badge">DASHBOARD KEMATANGAN KEAMANAN</span>
          <h2>Selamat datang, ${escapeHtml(state.profile?.nama || "Pengguna Audit")}</h2>
          <p>
            Lakukan evaluasi kontrol keamanan informasi pada 5 domain utama (20 pertanyaan standar) dan cetak laporan audit PDF A4.
          </p>
        </div>
        <button type="button" class="btn btn-primary" data-action="start-assessment">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M9 11l3 3L22 4" />
            <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
          </svg>
          <span>Mulai Penilaian Baru</span>
        </button>
      </div>

      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">Skor Audit Terakhir</div>
          <div class="stat-value">${latest ? escapeHtml(formatScore(latest.skorTotal)) : "—"}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Status Kematangan Terakhir</div>
          <div class="stat-value" style="font-size:1.25rem;">
            ${
              latestMaturity
                ? `<span class="badge badge-${latestMaturity.tone}">${escapeHtml(latestMaturity.label)}</span>`
                : `<span class="badge badge-neutral">Belum Ada Data</span>`
            }
          </div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Total Riwayat Audit</div>
          <div class="stat-value">${state.history?.length ?? 0}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Bank Pertanyaan Aktif</div>
          <div class="stat-value">${state.questions?.length ?? 0}</div>
        </div>
      </div>

      <div class="stack-md">
        <div class="section-header">
          <h3>Riwayat Penilaian Anda</h3>
          <button type="button" class="btn btn-outline btn-sm" data-action="retry-history">
            Segarkan Riwayat
          </button>
        </div>
        ${historyHtml}
      </div>
    </div>
  `;
}

/**
 * Merender halaman Kuesioner 5 Domain dengan stepper domain, progres, dan tombol Simpan.
 */
export function renderQuestionnaireView(state) {
  if (state.questionsLoading) {
    return `<div class="card"><span class="history-meta">Memuat bank pertanyaan audit...</span></div>`;
  }

  const questions = state.questions ?? [];
  const totalCount = questions.length;
  const answeredCount = questions.filter((q) => Boolean(state.selectedAnswers?.[q.id])).length;
  const progressPct = totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;

  const activeDomainId = state.activeDomainId || 1;
  const activeDomain = SECURITY_DOMAINS.find((d) => d.id === activeDomainId) ?? SECURITY_DOMAINS[0];
  const domainQuestions = questions
    .filter((q) => Number(q.domainId) === activeDomainId)
    .sort((a, b) => Number(a.urutan) - Number(b.urutan));

  const domainIdx = SECURITY_DOMAINS.findIndex((d) => d.id === activeDomainId);
  const prevDomain = domainIdx > 0 ? SECURITY_DOMAINS[domainIdx - 1] : null;
  const nextDomain = domainIdx < SECURITY_DOMAINS.length - 1 ? SECURITY_DOMAINS[domainIdx + 1] : null;

  return `
    <div class="stack-lg">
      ${
        state.questionsError
          ? renderSectionError(state.questionsError, "retry-questions")
          : ""
      }

      ${
        state.usingStarterFallback
          ? `<div class="alert alert-info">Menampilkan 20 pertanyaan bawaan standar ISO/IEC 27001 karena bank soal Firestore masih kosong.</div>`
          : ""
      }

      <div class="progress-box">
        <div class="section-header">
          <div>
            <strong>Progres Pengisian Kuesioner</strong>
            <div class="history-meta">Skor: Ya (100) · Sebagian (50) · Tidak (0)</div>
          </div>
          <span class="mono" style="font-weight:700;">${answeredCount} / ${totalCount} terjawab (${progressPct}%)</span>
        </div>
        <div class="progress-track" aria-hidden="true">
          <div class="progress-fill" style="width:${progressPct}%;"></div>
        </div>
      </div>

      <div class="domain-pills" role="tablist" aria-label="Pilih Domain Penilaian">
        ${SECURITY_DOMAINS.map((d) => {
          const dQuestions = questions.filter((q) => Number(q.domainId) === d.id);
          const dDone = dQuestions.filter((q) => Boolean(state.selectedAnswers?.[q.id])).length;
          return `
            <button
              type="button"
              class="domain-pill ${d.id === activeDomainId ? "active" : ""}"
              data-action="select-domain"
              data-domain-id="${d.id}"
            >
              <span>${d.id}. ${escapeHtml(d.nama)}</span>
              <span class="mono" style="font-size:0.78rem;opacity:0.85;">${dDone}/${dQuestions.length}</span>
            </button>
          `;
        }).join("")}
      </div>

      <div class="section-header">
        <div>
          <h3>Domain ${activeDomain.id}: ${escapeHtml(activeDomain.nama)}</h3>
          <div class="history-meta">${escapeHtml(activeDomain.subtitle)}</div>
        </div>
      </div>

      <div class="stack-md">
        ${
          domainQuestions.length === 0
            ? `<div class="card card-compact"><span class="history-meta">Belum ada pertanyaan pada domain ini.</span></div>`
            : domainQuestions
                .map((q, idx) => {
                  const chosen = state.selectedAnswers?.[q.id] ?? "";
                  return `
                    <article class="question-card">
                      <div class="history-meta mono">Butir #${q.urutan || idx + 1} · ${escapeHtml(q.domainNama)}</div>
                      <h4 class="question-title">${escapeHtml(q.teksPertanyaan)}</h4>
                      <div class="answer-group" role="radiogroup" aria-label="Pilih jawaban kontrol">
                        ${Object.values(ANSWER_OPTIONS)
                          .map((opt) => {
                            const isSelected = chosen === opt.key;
                            const selectedClass = isSelected ? `selected-${opt.key.toLowerCase()}` : "";
                            return `
                              <button
                                type="button"
                                class="answer-option ${selectedClass}"
                                data-action="select-answer"
                                data-question-id="${escapeHtml(q.id)}"
                                data-choice="${opt.key}"
                                aria-pressed="${isSelected ? "true" : "false"}"
                              >
                                <strong>${escapeHtml(opt.label)} (${opt.score})</strong>
                                <span>${escapeHtml(opt.description)}</span>
                              </button>
                            `;
                          })
                          .join("")}
                      </div>
                    </article>
                  `;
                })
                .join("")
        }
      </div>

      <div class="wizard-footer">
        <div class="actions-row">
          ${
            prevDomain
              ? `<button type="button" class="btn btn-outline" data-action="select-domain" data-domain-id="${prevDomain.id}">
                  Sebelumnya: ${escapeHtml(prevDomain.nama)}
                </button>`
              : `<span></span>`
          }
        </div>
        <div class="actions-row">
          ${
            nextDomain
              ? `<button type="button" class="btn btn-outline-primary" data-action="select-domain" data-domain-id="${nextDomain.id}">
                  Berikutnya: ${escapeHtml(nextDomain.nama)}
                </button>`
              : ""
          }
          <button
            type="button"
            class="btn btn-primary"
            data-action="submit-assessment"
            ${state.submittingAssessment || totalCount === 0 ? "disabled" : ""}
          >
            ${state.submittingAssessment ? "Menyimpan..." : "Simpan & Hitung Hasil"}
          </button>
        </div>
      </div>
    </div>
  `;
}

/**
 * Merender halaman Hasil Penilaian: Skor Total, Status Kematangan, Grafik Batang,
 * Rekomendasi Terkelompok, dan tombol Cetak / Simpan PDF.
 */
export function renderResultView(state, groupedRecommendations) {
  const assessment = state.activeAssessment;
  if (!assessment) {
    return `
      <div class="card stack-md">
        <h3>Belum Ada Hasil Penilaian Dipilih</h3>
        <p class="history-meta" style="margin:0;">
          Selesaikan pengisian kuesioner atau pilih salah satu riwayat penilaian dari Beranda.
        </p>
        <div>
          <button type="button" class="btn btn-primary" data-action="start-assessment">Mulai Penilaian</button>
        </div>
      </div>
    `;
  }

  const maturity = getMaturityMeta(assessment.skorTotal);
  const orderedDomainEntries = SECURITY_DOMAINS.map((d) => [
    d.nama,
    assessment.skorDomain?.[d.nama]
  ]).filter(([, val]) => val !== undefined && val !== null);

  for (const [k, v] of Object.entries(assessment.skorDomain ?? {})) {
    if (!orderedDomainEntries.some(([name]) => name === k)) {
      orderedDomainEntries.push([k, v]);
    }
  }

  let recsHtml = "";
  if (groupedRecommendations.size === 0) {
    recsHtml = `
      <div class="alert alert-info">
        Seluruh butir kontrol dijawab <strong>Ya (100)</strong>. Tidak ada rekomendasi perbaikan yang tertunda — pertahankan kepatuhan melalui audit berkala.
      </div>
    `;
  } else {
    recsHtml = Array.from(groupedRecommendations.entries())
      .map(
        ([domainName, items]) => `
        <div class="rec-domain-card">
          <div class="rec-domain-header">${escapeHtml(domainName)} (${items.length} temuan)</div>
          ${items
            .map((item) => {
              const isNo = item.jawaban === "TIDAK";
              return `
                <div class="rec-item">
                  <div class="section-header">
                    <span class="mono history-meta">Butir #${item.urutan}</span>
                    <span class="badge ${isNo ? "badge-rose" : "badge-amber"}">
                      Jawaban: ${isNo ? "Tidak (0)" : "Sebagian (50)"}
                    </span>
                  </div>
                  <div style="font-weight:600;">${escapeHtml(item.teksPertanyaan)}</div>
                  <div class="history-meta"><strong>Rekomendasi:</strong> ${escapeHtml(item.rekomendasi)}</div>
                </div>
              `;
            })
            .join("")}
        </div>
      `
      )
      .join("");
  }

  return `
    <div class="stack-lg">
      <!-- Kop Laporan Khusus Saat Cetak PDF -->
      <div class="print-only-header">
        <div>
          <h1>Laporan Hasil Penilaian Keamanan Informasi</h1>
          <p>Kerangka Kerja 5 Domain Kontrol · ISO/IEC 27001 Self-Assessment</p>
        </div>
        <div style="text-align:right;">
          <p><strong>Penilai:</strong> ${escapeHtml(assessment.userNama || "Pengguna")}</p>
          <p><strong>Tanggal:</strong> ${escapeHtml(formatTimestamp(assessment.createdAt))}</p>
        </div>
      </div>

      <div class="section-header no-print">
        <div>
          <h3>Hasil Penilaian Keamanan Informasi</h3>
          <div class="history-meta">
            Penilai: ${escapeHtml(assessment.userNama || "Pengguna")} · ${escapeHtml(formatTimestamp(assessment.createdAt))}
          </div>
        </div>
        <div class="actions-row">
          <button type="button" class="btn btn-outline" data-action="goto-dashboard">Kembali ke Beranda</button>
          <button type="button" class="btn btn-primary" data-action="print-report">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <polyline points="6 9 6 2 18 2 18 9" />
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
              <rect x="6" y="14" width="12" height="8" />
            </svg>
            <span>Cetak / Simpan PDF</span>
          </button>
        </div>
      </div>

      <!-- Ringkasan Skor Utama -->
      <div class="card result-summary">
        <div>
          <span class="eyebrow-badge">SKOR KEMATANGAN KESELURUHAN</span>
          <div class="score-dial" style="margin-top:8px;">
            <span class="score-number">${escapeHtml(formatScore(assessment.skorTotal))}</span>
            <span class="score-max">/ 100</span>
          </div>
          <p class="history-meta" style="margin:8px 0 0;max-width:520px;">
            ${escapeHtml(maturity.description)}
          </p>
        </div>
        <div style="text-align:right;">
          <div class="history-meta" style="margin-bottom:6px;">Tingkat Kematangan</div>
          <span class="badge badge-${maturity.tone}" style="font-size:1rem;padding:8px 16px;">
            ${escapeHtml(assessment.tingkat || maturity.label)}
          </span>
        </div>
      </div>

      <!-- Grafik Batang Skor per Domain -->
      <div class="card stack-md">
        <div class="section-header">
          <h3>Grafik Skor per Domain Keamanan</h3>
          <span class="history-meta">Ambang: Rendah (&lt;40) · Sedang (40–69) · Tinggi (70–100)</span>
        </div>
        <div class="bar-chart">
          ${orderedDomainEntries
            .map(([domainName, rawVal]) => {
              const val = Math.max(0, Math.min(100, Number(rawVal || 0)));
              const meta = getMaturityMeta(val);
              return `
                <div class="bar-row">
                  <div class="bar-meta">
                    <span>${escapeHtml(domainName)}</span>
                    <span class="mono">${escapeHtml(formatScore(val))} / 100 (${escapeHtml(meta.label)})</span>
                  </div>
                  <div class="bar-track" role="progressbar" aria-valuenow="${val}" aria-valuemin="0" aria-valuemax="100">
                    <div class="bar-fill bar-${meta.tone}" style="width:${val}%;"></div>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>

      <!-- Rekomendasi Perbaikan Terkelompok -->
      <div class="stack-md">
        <h3>Rekomendasi Perbaikan Terkelompok</h3>
        ${recsHtml}
      </div>
    </div>
  `;
}

/**
 * Merender Panel Admin khusus role 'admin': Rekap Penilaian + Manajemen CRUD Soal.
 */
export function renderAdminView(state) {
  const activeTab = state.adminTab || "recap";

  const recapRows = state.adminAssessments ?? [];
  const questions = state.questions ?? [];

  let tabBody = "";
  if (activeTab === "recap") {
    if (state.adminRecapLoading) {
      tabBody = `<div class="card card-compact"><span class="history-meta">Memuat rekap seluruh penilaian pengguna...</span></div>`;
    } else if (state.adminRecapError) {
      tabBody = renderSectionError(state.adminRecapError, "retry-admin-recap");
    } else if (recapRows.length === 0) {
      tabBody = `<div class="card card-compact"><span class="history-meta">Belum ada data penilaian dari pengguna mana pun.</span></div>`;
    } else {
      const avgAll =
        recapRows.reduce((s, r) => s + Number(r.skorTotal || 0), 0) / recapRows.length;
      tabBody = `
        <div class="stack-md">
          <div class="stats-grid">
            <div class="stat-card">
              <div class="stat-label">Total Penilaian Masuk</div>
              <div class="stat-value">${recapRows.length}</div>
            </div>
            <div class="stat-card">
              <div class="stat-label">Rata-rata Skor Seluruh Audit</div>
              <div class="stat-value">${escapeHtml(formatScore(avgAll))}</div>
            </div>
          </div>

          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Penilai</th>
                  <th>Tanggal</th>
                  <th>Skor</th>
                  <th>Tingkat</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                ${recapRows
                  .map((row) => {
                    const meta = getMaturityMeta(row.skorTotal);
                    return `
                      <tr>
                        <td><strong>${escapeHtml(row.userNama || "Pengguna")}</strong></td>
                        <td>${escapeHtml(formatTimestamp(row.createdAt))}</td>
                        <td class="mono"><strong>${escapeHtml(formatScore(row.skorTotal))}</strong></td>
                        <td><span class="badge badge-${meta.tone}">${escapeHtml(meta.label)}</span></td>
                        <td>
                          <div class="actions-row">
                            <button type="button" class="btn btn-outline btn-sm" data-action="open-admin-assessment" data-id="${escapeHtml(row.id)}">
                              Detail
                            </button>
                            <button type="button" class="btn btn-danger-outline btn-sm" data-action="delete-assessment" data-id="${escapeHtml(row.id)}">
                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    `;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }
  } else {
    tabBody = `
      <div class="stack-md">
        <div class="section-header">
          <div>
            <strong>Manajemen Bank Pertanyaan (${questions.length} butir)</strong>
            <div class="history-meta">Tambah, ubah, hapus soal, atau muat 20 soal standar ISO/IEC 27001.</div>
          </div>
          <div class="actions-row">
            <button type="button" class="btn btn-outline-primary btn-sm" data-action="seed-default-questions" ${state.seedingQuestions ? "disabled" : ""}>
              ${state.seedingQuestions ? "Memuat..." : "Muat 20 Soal Bawaan"}
            </button>
            <button type="button" class="btn btn-primary btn-sm" data-action="open-add-question">
              + Tambah Soal
            </button>
          </div>
        </div>

        ${state.questionsError ? renderSectionError(state.questionsError, "retry-questions") : ""}

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Urutan</th>
                <th>Domain</th>
                <th>Pertanyaan & Rekomendasi</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${questions
                .map(
                  (q) => `
                  <tr>
                    <td class="mono">#${q.urutan}</td>
                    <td><strong>${escapeHtml(q.domainNama)}</strong></td>
                    <td>
                      <div style="font-weight:600;">${escapeHtml(q.teksPertanyaan)}</div>
                      <div class="history-meta" style="margin-top:4px;">Rekomendasi: ${escapeHtml(q.rekomendasi)}</div>
                    </td>
                    <td>
                      <div class="actions-row">
                        ${
                          state.usingStarterFallback
                            ? `<span class="history-meta">Klik Muat 20 Soal terlebih dahulu</span>`
                            : `
                              <button type="button" class="btn btn-outline btn-sm" data-action="edit-question" data-id="${escapeHtml(q.id)}">Edit</button>
                              <button type="button" class="btn btn-danger-outline btn-sm" data-action="delete-question" data-id="${escapeHtml(q.id)}">Hapus</button>
                            `
                        }
                      </div>
                    </td>
                  </tr>
                `
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  return `
    <div class="stack-lg">
      <div class="section-header">
        <div>
          <span class="eyebrow-badge">PANEL ADMINISTRATOR</span>
          <h3 style="margin-top:4px;">Rekap Audit & Manajemen Bank Soal</h3>
        </div>
        <div class="segmented-tabs" style="margin:0;min-width:290px;" role="tablist">
          <button
            type="button"
            class="seg-tab ${activeTab === "recap" ? "active" : ""}"
            data-action="switch-admin-tab"
            data-tab="recap"
          >
            Rekap Penilaian
          </button>
          <button
            type="button"
            class="seg-tab ${activeTab === "questions" ? "active" : ""}"
            data-action="switch-admin-tab"
            data-tab="questions"
          >
            Manajemen Soal
          </button>
        </div>
      </div>
      ${tabBody}
    </div>
  `;
}
