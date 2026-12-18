/**
 * Modul Router Hash URL (#/beranda, #/kuesioner, #/hasil/:id, #/admin/rekap, #/admin/soal)
 * serta Penyimpanan Draft Kuesioner Otomatis di sessionStorage per UID.
 * Tidak pernah menyimpan token, email, atau data pribadi ke penyimpanan browser.
 */
import { isValidDocId, sanitizeText } from "../data-scoring.js";

const DRAFT_KEY_PREFIX = "verisaka_draft_";

/** Memetakan string hash URL menjadi deskriptor rute aplikasi yang aman. */
export function parseHashRoute(rawHash) {
  const clean = String(rawHash || "")
    .replace(/^#\/?/, "")
    .trim();
  if (!clean || clean === "beranda") {
    return { route: "dashboard" };
  }
  if (clean === "masuk") {
    return { route: "auth" };
  }
  if (clean === "verifikasi") {
    return { route: "verify" };
  }
  if (clean === "kuesioner") {
    return { route: "questionnaire" };
  }
  if (clean === "hasil") {
    return { route: "result", assessmentId: null };
  }
  if (clean.startsWith("hasil/")) {
    let id = "";
    try {
      id = decodeURIComponent(clean.slice("hasil/".length)).trim();
    } catch {
      id = "";
    }
    return {
      route: "result",
      assessmentId: isValidDocId(id) ? id : null
    };
  }
  if (clean === "admin" || clean === "admin/rekap") {
    return { route: "admin", adminTab: "recap" };
  }
  if (clean === "admin/soal") {
    return { route: "admin", adminTab: "questions" };
  }
  return { route: "dashboard" };
}

/** Membentuk hash URL kanonis dari state rute saat ini. */
export function buildHashRoute({ route, adminTab = "recap", assessmentId = null }) {
  if (route === "auth") return "#/masuk";
  if (route === "verify") return "#/verifikasi";
  if (route === "questionnaire") return "#/kuesioner";
  if (route === "result") {
    return assessmentId && isValidDocId(assessmentId)
      ? `#/hasil/${encodeURIComponent(assessmentId)}`
      : "#/hasil";
  }
  if (route === "admin") {
    return adminTab === "questions" ? "#/admin/soal" : "#/admin/rekap";
  }
  return "#/beranda";
}

/** Memperbarui hash URL browser dengan aman tanpa memicu siklus navigasi ganda. */
export function syncBrowserHash(targetHash, { replace = false } = {}) {
  if (typeof window === "undefined" || window.location.hash === targetHash) return;
  if (replace && typeof window.history?.replaceState === "function") {
    window.history.replaceState(null, "", targetHash);
  } else {
    window.location.hash = targetHash;
  }
}

/** Menormalisasi nilai skor numerik ke bilangan bulat aman 0..100 (mencegah NaN/Infinity). */
function normalizeDraftScore(rawScore) {
  const numeric = Number(rawScore);
  if (!Number.isFinite(numeric)) return 0;
  return Math.max(0, Math.min(100, Math.round(numeric)));
}

/** Membaca draft jawaban kuesioner per UID dari sessionStorage dengan validasi ketat. */
export function loadQuizDraft(uid) {
  if (!uid || typeof window === "undefined") return {};
  try {
    const raw = window.sessionStorage.getItem(`${DRAFT_KEY_PREFIX}${uid}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};

    const cleanMap = {};
    for (const [qId, choice] of Object.entries(parsed)) {
      if (!isValidDocId(qId) || !choice || typeof choice !== "object") continue;
      const key = sanitizeText(choice.key, 24);
      const label = sanitizeText(choice.label, 60);
      const score = normalizeDraftScore(choice.score);
      if (key && label) {
        cleanMap[qId] = { key, label, score };
      }
    }
    return cleanMap;
  } catch {
    return {};
  }
}

/** Menyimpan draft jawaban kuesioner per UID ke sessionStorage (hanya kunci opsi, label, skor). */
export function saveQuizDraft(uid, selectedAnswers) {
  if (!uid || typeof window === "undefined") return;
  const key = `${DRAFT_KEY_PREFIX}${uid}`;
  try {
    const entries = Object.entries(selectedAnswers || {});
    if (entries.length === 0) {
      window.sessionStorage.removeItem(key);
      return;
    }
    const safePayload = {};
    for (const [qId, choice] of entries) {
      if (!isValidDocId(qId) || !choice || typeof choice !== "object") continue;
      safePayload[qId] = {
        key: sanitizeText(choice.key, 24),
        label: sanitizeText(choice.label, 60),
        score: normalizeDraftScore(choice.score)
      };
    }
    window.sessionStorage.setItem(key, JSON.stringify(safePayload));
  } catch {
    /* Abaikan bila sessionStorage dibatasi kuota atau mode privat */
  }
}

/** Menghapus draft jawaban kuesioner untuk UID tertentu dari sessionStorage. */
export function clearQuizDraft(uid) {
  if (!uid || typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(`${DRAFT_KEY_PREFIX}${uid}`);
  } catch {
    /* Abaikan */
  }
}
