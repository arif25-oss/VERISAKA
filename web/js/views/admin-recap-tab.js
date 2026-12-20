/**
 * ============================================================================
 * VERISAKA — Sub-View Panel Admin: Tab Rekap Penilaian & Direktori Akun
 * ============================================================================
 * Peran Modul     : Merender 4 kartu ringkasan KPI organisasi, direktori akun
 *                   terdaftar, bilah pencarian & filter terpadu (tingkat/peran),
 *                   serta daftar rekap hasil penilaian lintas pengguna (tabel
 *                   Desktop & kartu Mobile).
 * Kontrol Keamanan: 100% konstruksi DOM aman via `el()` (nol `innerHTML`).
 * Keterkaitan     : Dipanggil oleh `web/js/views/admin-view.js` ketika tab
 *                   aktif adalah `"recap"`.
 */
import {
  formatScore,
  formatTimestamp,
  formatVerificationCode,
  getMaturityMeta
} from "../../data-scoring.js";
import {
  checkIcon,
  closeIcon,
  el,
  filterIcon,
  printerIcon,
  renderSectionError,
  renderSkeletonRows,
  searchIcon
} from "../dom-utils.js";

/**
 * Merender isi lengkap Tab Rekap Penilaian Administrator termasuk KPI,
 * direktori akun interaktif, kontrol pencarian/filter, dan daftar hasil audit.
 */
export function renderAdminRecapTab(state) {
  const recapRows = state.adminAssessments ?? [];
  const allUsers = state.adminUsers ?? [];
  const questions = state.questions ?? [];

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
    state.adminHasMoreRecap
      ? el(
          "div",
          { className: "section-header mt-sm" },
          el(
            "span",
            { className: "history-meta tabular" },
            `Menampilkan ${recapRows.length} laporan penilaian terbaru.`
          ),
          el(
            "button",
            {
              type: "button",
              className: "btn btn-outline btn-sm",
              dataset: { action: "load-more-admin-recap" },
              disabled: Boolean(state.adminLoadingMoreRecap)
            },
            state.adminLoadingMoreRecap ? "Memuat..." : "Muat Lebih Banyak"
          )
        )
      : recapRows.length > 100
        ? el(
            "div",
            { className: "history-meta tabular" },
            `Seluruh ${recapRows.length} laporan penilaian telah dimuat.`
          )
        : null
  );

  return el(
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
}
