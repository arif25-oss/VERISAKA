/**
 * ============================================================================
 * VERISAKA — View Panel Administrator & Lembar Cetak PDF A4 Organisasi
 * ============================================================================
 * Peran Modul     : Merender rekap penilaian lintas pengguna dengan pencarian &
 *                   filter terpadu, direktori akun, lembar cetak PDF rekap semua
 *                   audit, serta manajemen CRUD bank soal (+ sinkronisasi 20 soal A-E).
 * Kontrol Keamanan: Nol `innerHTML` (anti-XSS); seluruh aksi tulis/hapus tetap
 *                   ditegakkan di server oleh aturan `isAdmin()` pada `firestore.rules`.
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
} from "../../data-scoring.js";
import {
  checkIcon,
  closeIcon,
  editIcon,
  el,
  filterIcon,
  printerIcon,
  renderSectionError,
  renderSkeletonRows,
  searchIcon,
  trashIcon
} from "../dom-utils.js";

/** Merender daftar ringkas bobot opsi jawaban (chip tabular rapi) untuk Bank Soal. */
function buildQuestionOptionChips(qOptions) {
  return el(
    "div",
    { className: "q-options-chips", "aria-label": `Daftar ${qOptions.length} opsi jawaban` },
    qOptions.map((o) => {
      const shortKey = String(o.key || o.label || "").trim().slice(0, 14);
      return el(
        "span",
        { className: "q-opt-chip tabular", title: `${o.label} (Skor ${o.score})` },
        el("span", { className: "q-opt-chip-key" }, shortKey),
        el("span", { className: "q-opt-chip-score" }, String(o.score))
      );
    })
  );
}

/** Merender Panel Admin khusus peran 'admin'. */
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

    // 4 kartu ringkasan memakai state yang sudah tersedia (tanpa logika perhitungan baru)
    const kpiStrip = el(
      "section",
      { className: "admin-kpi-strip", "aria-label": "Ringkasan Organisasi" },
      el(
        "div",
        { className: "admin-kpi-card" },
        el("span", { className: "stat-label" }, "Total Penilaian"),
        el("strong", { className: "stat-value tabular" }, String(recapRows.length)),
        el(
          "div",
          { className: "admin-kpi-sub tabular" },
          el("span", { className: "tone-emerald" }, `${tinggiCount}T`),
          el("span", { className: "meta-sep", "aria-hidden": "true" }, "·"),
          el("span", { className: "tone-amber" }, `${sedangCount}S`),
          el("span", { className: "meta-sep", "aria-hidden": "true" }, "·"),
          el("span", { className: "tone-rose" }, `${rendahCount}R`)
        )
      ),
      el(
        "div",
        { className: "admin-kpi-card" },
        el("span", { className: "stat-label" }, "Rata-rata Skor"),
        el(
          "strong",
          {
            className: `stat-value tabular ${recapRows.length > 0 ? `tone-${avgMeta.tone}` : ""}`.trim()
          },
          recapRows.length > 0 ? `${formatScore(avgAll)}%` : "—"
        ),
        el(
          "span",
          { className: "admin-kpi-sub" },
          recapRows.length > 0 ? `Tingkat ${avgMeta.label}` : "Belum ada laporan"
        )
      ),
      el(
        "div",
        { className: "admin-kpi-card" },
        el("span", { className: "stat-label" }, "Akun Terdaftar"),
        el("strong", { className: "stat-value tabular" }, String(allUsers.length)),
        el("span", { className: "admin-kpi-sub tabular" }, `${adminUsersCount} Admin · ${memberUsersCount} Pengguna`)
      ),
      el(
        "div",
        { className: "admin-kpi-card" },
        el("span", { className: "stat-label" }, "Bank Soal Aktif"),
        el("strong", { className: "stat-value tabular" }, String(questions.length)),
        el("span", { className: "admin-kpi-sub" }, "5 pilar SAKA · ISO/IEC 27001")
      )
    );

    let usersListContent;
    if (state.adminUsersLoading) {
      usersListContent = renderSkeletonRows(3, "Memuat daftar akun...");
    } else if (state.adminUsersError) {
      usersListContent = renderSectionError(state.adminUsersError, "retry-admin-users");
    } else if (filteredUsers.length === 0) {
      usersListContent = el(
        "p",
        { className: "history-meta meta-zero" },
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
                el("span", { className: "meta-sep", "aria-hidden": "true" }, "·"),
                el("span", { className: `role-badge ${isAdmin ? "admin" : ""}`.trim() }, isAdmin ? "Admin" : "Pengguna")
              ),
              el(
                "span",
                { className: "admin-user-meta" },
                `${u.email || "-"} · `,
                el("span", { className: "mono" }, shortUid)
              )
            ),
            el("span", { className: "admin-user-count tabular" }, `${count} audit`)
          );
        })
      );
    }

    const usersCard = el(
      "div",
      { className: "card card-compact stack-sm admin-recap-users-slot" },
      el(
        "div",
        { className: "section-header" },
        el(
          "div",
          null,
          el("strong", { className: "meta-block-title" }, "Direktori Akun"),
          el(
            "div",
            { className: "history-meta tabular" },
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
              { className: "history-meta" },
              "Klik salah satu akun untuk menyaring rekap penilaiannya."
            ),
            usersListContent,
            allUsers.length >= 200
              ? el("div", { className: "history-meta" }, "Menampilkan hingga 200 akun pertama.")
              : null
          )
        : null
    );

    const searchFilterBar = el(
      "div",
      { className: "stack-sm admin-recap-search-slot" },
      el(
        "div",
        { className: "admin-search-row" },
        el(
          "div",
          { className: "admin-search-input-wrap" },
          el("span", { className: "admin-search-icon", "aria-hidden": "true" }, searchIcon()),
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
                closeIcon()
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
            filterIcon(),
            el("span", null, "Filter"),
            activeFilterCount > 0
              ? el("span", { className: "admin-filter-badge tabular" }, String(activeFilterCount))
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
                    maturityFilter === tier ? checkIcon() : null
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
                    roleFilter === roleOpt ? checkIcon() : null
                  )
                ),
                hasAnyActiveFilter ? el("div", { className: "admin-filter-divider" }) : null,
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
                  el("span", null, `Tingkat: ${maturityFilter}`),
                  closeIcon()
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
                  el("span", null, `Peran: ${roleFilter}`),
                  closeIcon()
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
                  el("span", null, `Akun: ${selectedUserObj.nama}`),
                  closeIcon()
                )
              : null,
            el(
              "button",
              {
                type: "button",
                className: "btn-link reset-link-inline",
                dataset: { action: "reset-admin-filters" }
              },
              "Reset"
            )
          )
        : null
    );

    let recapListNode;
    if (state.adminRecapLoading) {
      recapListNode = renderSkeletonRows(3, "Memuat rekap penilaian...");
    } else if (state.adminRecapError) {
      recapListNode = renderSectionError(state.adminRecapError, "retry-admin-recap");
    } else if (filteredRecap.length === 0) {
      recapListNode = el(
        "div",
        { className: "card card-compact" },
        el(
          "strong",
          { className: "meta-block-title" },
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
    } else if (!state.isMobileViewport) {
      recapListNode = el(
        "div",
        { className: "table-wrap" },
        el(
          "table",
          { className: "data-table admin-recap-table" },
          el(
            "thead",
            null,
            el(
              "tr",
              null,
              el("th", null, "Pengguna & Waktu"),
              el("th", null, "Skor"),
              el("th", null, "Integritas"),
              el("th", null, "Aksi")
            )
          ),
          el(
            "tbody",
            null,
            filteredRecap.map((row) => {
              const meta = getMaturityMeta(row.skorTotal);
              const profile = usersById.get(String(row.userId || ""));
              const isAdmin = String(profile?.role || "").toLowerCase() === "admin";
              const shortUid = `#${String(row.userId || "").slice(0, 6).toUpperCase()}`;
              const shortCode = row.integrityHash ? formatVerificationCode(row.integrityHash) : null;

              return el(
                "tr",
                null,
                el(
                  "td",
                  null,
                  el(
                    "div",
                    { className: "admin-recap-identity" },
                    el("strong", { className: "admin-recap-name" }, row.userNama || "Pengguna"),
                    profile ? el("span", { className: "meta-sep", "aria-hidden": "true" }, "·") : null,
                    profile
                      ? el("span", { className: `role-badge ${isAdmin ? "admin" : ""}`.trim() }, isAdmin ? "Admin" : "Pengguna")
                      : null
                  ),
                  el(
                    "div",
                    { className: "history-meta tabular" },
                    `${formatTimestamp(row.createdAt)} · `,
                    el("span", { className: "mono" }, shortUid),
                    profile?.email ? ` · ${profile.email}` : ""
                  )
                ),
                el(
                  "td",
                  null,
                  el(
                    "div",
                    { className: "admin-recap-score" },
                    el("strong", { className: "tabular" }, formatScore(row.skorTotal)),
                    el("span", { className: `badge badge-${meta.tone}` }, meta.label)
                  )
                ),
                el(
                  "td",
                  null,
                  shortCode
                    ? el("span", { className: "admin-sha-tag mono" }, shortCode)
                    : el("span", { className: "history-meta" }, "Pra-Segel")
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
          )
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
                profile ? el("span", { className: "meta-sep", "aria-hidden": "true" }, "·") : null,
                profile
                  ? el("span", { className: `role-badge ${isAdmin ? "admin" : ""}`.trim() }, isAdmin ? "Admin" : "Pengguna")
                  : null
              ),
              row.integrityHash ? el("span", { className: "admin-sha-tag mono" }, "SHA-256") : null
            ),
            el(
              "div",
              { className: "admin-recap-meta tabular" },
              `${formatTimestamp(row.createdAt)} · `,
              el("span", { className: "mono" }, shortUid),
              profile?.email ? ` · ${profile.email}` : ""
            ),
            el(
              "div",
              { className: "admin-recap-bottom" },
              el(
                "div",
                { className: "admin-recap-score" },
                el("strong", { className: "tabular" }, `Skor ${formatScore(row.skorTotal)}`),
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
        className: "btn btn-primary btn-sm admin-export-pdf-btn",
        dataset: { action: "open-admin-export-pdf" },
        disabled: recapRows.length === 0 && allUsers.length === 0
      },
      printerIcon(),
      el("span", { className: "tabular" }, exportBtnLabel)
    );

    const recapListWrap = el(
      "div",
      { className: "stack-sm admin-recap-results-slot" },
      el(
        "div",
        { className: "section-header" },
        el(
          "div",
          { className: "meta-inline-row" },
          el("strong", { className: "section-heading-sm" }, "Hasil Penilaian"),
          el("span", { className: "meta-sep", "aria-hidden": "true" }, "·"),
          el(
            "span",
            { className: "history-meta tabular" },
            filteredRecap.length === recapRows.length
              ? `${recapRows.length} laporan`
              : `${filteredRecap.length} dari ${recapRows.length} laporan`
          )
        ),
        exportPdfButton
      ),
      recapListNode,
      recapRows.length >= 100
        ? el("div", { className: "history-meta" }, "Menampilkan 100 laporan penilaian terbaru.")
        : null
    );

    tabBody = el(
      "div",
      { className: "stack-md" },
      kpiStrip,
      el(
        "div",
        { className: "admin-recap-grid" },
        el("div", { className: "stack-md admin-recap-side" }, usersCard),
        el("div", { className: "stack-md admin-recap-main" }, searchFilterBar, recapListWrap)
      )
    );
  } else {
    const existingIds = new Set(questions.map((q) => q.id));
    const missingDefaultCount = state.usingStarterFallback
      ? DEFAULT_QUESTIONS.length
      : DEFAULT_QUESTIONS.filter((d) => !existingIds.has(d.id)).length;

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
    } else {
      const domainFilter = Number(state.adminQuestionDomainFilter ?? 0);
      const filteredDesktopQuestions = questions.filter(
        (q) => domainFilter === 0 || Number(q.domainId) === domainFilter
      );

      tabBody = el(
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
  }

  return el(
    "div",
    { className: "stack-lg" },
    el(
      "header",
      { className: "admin-top-header" },
      el(
        "div",
        null,
        el("span", { className: "eyebrow-badge" }, "Panel Administrator"),
        el("h2", { className: "page-title" }, "Rekap Audit & Manajemen Bank Soal")
      ),
      el(
        "div",
        {
          className: "segmented-tabs admin-top-tabs",
          role: "tablist",
          "aria-label": "Tab Panel Administrator"
        },
        el(
          "button",
          {
            type: "button",
            className: `seg-tab ${activeTab === "recap" ? "active" : ""}`.trim(),
            dataset: { action: "switch-admin-tab", tab: "recap" },
            role: "tab",
            "aria-selected": activeTab === "recap" ? "true" : "false"
          },
          "Rekap Penilaian"
        ),
        el(
          "button",
          {
            type: "button",
            className: `seg-tab ${activeTab === "questions" ? "active" : ""}`.trim(),
            dataset: { action: "switch-admin-tab", tab: "questions" },
            role: "tab",
            "aria-selected": activeTab === "questions" ? "true" : "false"
          },
          "Manajemen Soal"
        )
      )
    ),
    tabBody
  );
}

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
