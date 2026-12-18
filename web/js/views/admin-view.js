/**
 * ============================================================================
 * VERISAKA — Facade View Panel Administrator & Lembar Cetak PDF A4 Organisasi
 * ============================================================================
 * Peran Modul     : Menyusun kerangka header & navigasi tab Panel Administrator
 *                   lalu mendelegasikan isi masing-masing tab ke sub-modul
 *                   terfokus (`admin-recap-tab.js`, `admin-questions-tab.js`,
 *                   dan `admin-print-sheet.js`).
 * Kontrol Keamanan: Nol `innerHTML` (anti-XSS); seluruh aksi tulis/hapus tetap
 *                   ditegakkan di server oleh aturan `isAdmin()` pada `firestore.rules`.
 */
import { el } from "../dom-utils.js";
import { renderAdminQuestionsTab } from "./admin-questions-tab.js";
import { renderAdminRecapTab } from "./admin-recap-tab.js";

export { renderAdminRecapPrintSheet } from "./admin-print-sheet.js";

/**
 * Merender kerangka utama Panel Administrator (header + tab Rekap/Soal)
 * dan memanggil sub-perender tab aktif berdasarkan `state.adminTab`.
 */
export function renderAdminView(state) {
  const activeTab = state.adminTab || "recap";
  const tabBody =
    activeTab === "recap" ? renderAdminRecapTab(state) : renderAdminQuestionsTab(state);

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
