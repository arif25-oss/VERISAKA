/**
 * Modul Router Hash URL (#/beranda, #/kuesioner, #/hasil/:id, #/admin/rekap, #/admin/soal),
 * Penyimpanan Draft Kuesioner Otomatis di sessionStorage per UID, serta
 * Persistensi Timestamp Aktivitas Idle Lintas Refresh (tanpa token atau PII).
 */
import { isValidDocId, sanitizeText } from "../data-scoring.js";

const DRAFT_KEY_PREFIX = "verisaka_draft_";
const SESSION_ACTIVITY_KEY_PREFIX = "verisaka_activity_";
const SUBMIT_COOLDOWN_KEY_PREFIX = "verisaka_submit_";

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

/** Mengembalikan instance `window.sessionStorage` jika berjalan di browser (aman untuk pengujian Node.js). */
function getDefaultSessionStorage() {
  return typeof window !== "undefined" ? window.sessionStorage : null;
}

/**
 * Membaca timestamp aktivitas sesi terakhir (epoch ms) dari sessionStorage per UID.
 * Nilai non-finit/rusak dikembalikan null; nilai masa depan dijepit ke `nowMs` agar
 * timer idle tidak dapat dimanipulasi untuk memperpanjang sesi secara tidak sah.
 */
export function loadSessionLastActivity(uid, nowMs = Date.now(), storage = getDefaultSessionStorage()) {
  if (!uid || !isValidDocId(uid) || !storage) return null;
  try {
    const raw = storage.getItem(`${SESSION_ACTIVITY_KEY_PREFIX}${uid}`);
    if (raw === null || raw === undefined || raw === "") return null;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    const safeNow = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();
    return Math.min(Math.floor(parsed), safeNow);
  } catch {
    return null;
  }
}

/** Menyimpan timestamp aktivitas sesi terakhir (hanya angka epoch ms) ke sessionStorage. */
export function saveSessionLastActivity(uid, timestampMs = Date.now(), storage = getDefaultSessionStorage()) {
  if (!uid || !isValidDocId(uid) || !storage) return;
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return;
  try {
    storage.setItem(`${SESSION_ACTIVITY_KEY_PREFIX}${uid}`, String(Math.floor(timestampMs)));
  } catch {
    /* Abaikan bila sessionStorage dibatasi */
  }
}

/** Menghapus catatan timestamp aktivitas sesi untuk UID tertentu dari sessionStorage. */
export function clearSessionLastActivity(uid, storage = getDefaultSessionStorage()) {
  if (!uid || !isValidDocId(uid) || !storage) return;
  try {
    storage.removeItem(`${SESSION_ACTIVITY_KEY_PREFIX}${uid}`);
  } catch {
    /* Abaikan */
  }
}

/** Membersihkan seluruh catatan timestamp aktivitas sesi pada tab saat ini (saat keluar). */
export function clearAllSessionActivity(storage = getDefaultSessionStorage()) {
  if (!storage) return;
  try {
    const keysToRemove = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (typeof key === "string" && key.startsWith(SESSION_ACTIVITY_KEY_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      storage.removeItem(key);
    }
  } catch {
    /* Abaikan */
  }
}

/**
 * Mengevaluasi status idle sesi dari timestamp aktivitas terakhir secara murni & deterministik.
 * Menjamin nilai rusak atau masa depan tidak pernah melewati batas `timeoutMs`.
 */
export function evaluatePersistedIdleState(
  lastActivityAt,
  nowMs,
  timeoutMs = 900_000,
  warningMs = 840_000
) {
  const safeNow = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();
  const hasValidTs = Number.isFinite(lastActivityAt) && lastActivityAt > 0;
  const effectiveLastActivityAt = hasValidTs
    ? Math.min(Math.floor(lastActivityAt), safeNow)
    : safeNow;
  const elapsedMs = Math.max(0, safeNow - effectiveLastActivityAt);
  const remainingMs = Math.max(0, timeoutMs - elapsedMs);
  const expired = elapsedMs >= timeoutMs;
  const warning = !expired && elapsedMs >= warningMs;

  return {
    effectiveLastActivityAt,
    elapsedMs,
    remainingMs,
    expired,
    warning
  };
}

/**
 * Membaca timestamp pengiriman penilaian terakhir per UID dari sessionStorage
 * untuk menegakkan jeda anti-kirim ganda tanpa menyimpan PII.
 */
export function loadLastSubmitTimestamp(uid, nowMs = Date.now(), storage = getDefaultSessionStorage()) {
  if (!uid || !isValidDocId(uid) || !storage) return 0;
  try {
    const raw = storage.getItem(`${SUBMIT_COOLDOWN_KEY_PREFIX}${uid}`);
    if (!raw) return 0;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    const safeNow = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();
    return Math.min(Math.floor(parsed), safeNow);
  } catch {
    return 0;
  }
}

/** Menyimpan timestamp pengiriman penilaian terakhir (epoch ms) ke sessionStorage. */
export function saveLastSubmitTimestamp(uid, timestampMs = Date.now(), storage = getDefaultSessionStorage()) {
  if (!uid || !isValidDocId(uid) || !storage) return;
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return;
  try {
    storage.setItem(`${SUBMIT_COOLDOWN_KEY_PREFIX}${uid}`, String(Math.floor(timestampMs)));
  } catch {
    /* Abaikan bila sessionStorage dibatasi */
  }
}

/** Menghitung sisa waktu jeda (ms) antar pengiriman penilaian di sisi klien. */
export function getRemainingSubmitCooldownMs(lastSubmittedAt, nowMs = Date.now(), cooldownMs = 30_000) {
  if (!Number.isFinite(lastSubmittedAt) || lastSubmittedAt <= 0) return 0;
  if (!Number.isFinite(cooldownMs) || cooldownMs <= 0) return 0;
  const safeNow = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();
  const elapsed = safeNow - Math.floor(lastSubmittedAt);
  if (elapsed < 0) return 0;
  return Math.max(0, Math.floor(cooldownMs) - elapsed);
}

/**
 * Menggabungkan daftar penilaian terbaru (live snapshot) dan halaman lama (pagination kursor)
 * tanpa duplikasi ID dokumen dengan mempertahankan urutan terbaru ke terlama.
 */
export function mergeUniqueAssessments(primaryItems = [], olderItems = []) {
  const seen = new Set();
  const merged = [];
  for (const list of [primaryItems, olderItems]) {
    if (!Array.isArray(list)) continue;
    for (const item of list) {
      const id = String(item?.id || "");
      if (!id || seen.has(id)) continue;
      seen.add(id);
      merged.push(item);
    }
  }
  return merged;
}


