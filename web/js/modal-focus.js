/**
 * Pengelola aksesibilitas modal berbasis keyboard (Focus Trap Tab/Shift+Tab,
 * tombol Escape, dan pemulihan fokus otomatis ke elemen pemicu saat ditutup).
 */

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[tabindex]:not([tabindex='-1'])"
].join(", ");

const modalStack = [];
const BACKGROUND_SHELL_IDS = ["app-shell", "auth-view", "verify-email-view"];
let scrollLocked = false;

/** Mengunci atau memulihkan gulir latar dan status inert pada shell utama saat modal terbuka. */
function syncModalBackdropIsolation() {
  const hasOpenModal = modalStack.length > 0;

  if (hasOpenModal && !scrollLocked) {
    scrollLocked = true;
    const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    document.documentElement.style.setProperty("--scrollbar-comp", `${scrollbarWidth}px`);
    document.documentElement.classList.add("modal-open");
    document.body.classList.add("modal-open");
    for (const id of BACKGROUND_SHELL_IDS) {
      const shell = document.getElementById(id);
      if (shell) shell.inert = true;
    }
  } else if (!hasOpenModal && scrollLocked) {
    scrollLocked = false;
    document.documentElement.classList.remove("modal-open");
    document.body.classList.remove("modal-open");
    document.documentElement.style.removeProperty("--scrollbar-comp");
    for (const id of BACKGROUND_SHELL_IDS) {
      const shell = document.getElementById(id);
      if (shell) shell.inert = false;
    }
  }
}

/** Mengambil seluruh elemen interaktif yang terlihat dan dapat difokuskan di dalam modal. */
function getFocusableElements(container) {
  return Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter((node) => {
    if (node.offsetParent === null && getComputedStyle(node).position !== "fixed") {
      return false;
    }
    return !node.closest(".hidden");
  });
}

/** Menahan navigasi keyboard (Tab/Shift+Tab) di dalam modal teratas serta menutup saat Escape. */
function handleDocumentKeydown(event) {
  if (modalStack.length === 0) return;
  const top = modalStack[modalStack.length - 1];
  if (!top || top.modalEl.classList.contains("hidden")) return;

  if (event.key === "Escape") {
    if (typeof top.onEscape === "function") {
      event.preventDefault();
      top.onEscape();
    }
    return;
  }

  if (event.key === "Tab") {
    const focusables = getFocusableElements(top.modalEl);
    if (focusables.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;

    if (event.shiftKey) {
      if (active === first || !top.modalEl.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !top.modalEl.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  }
}

let listenerBound = false;
/** Memastikan listener keyboard global hanya didaftarkan satu kali selama siklus hidup halaman. */
function ensureGlobalListener() {
  if (listenerBound) return;
  listenerBound = true;
  document.addEventListener("keydown", handleDocumentKeydown);
}

/** Membuka modal dengan focus trap keyboard aktif, kunci gulir latar, dan isolasi inert. */
export function openAccessibleModal(modalEl, { initialFocusEl = null, onEscape = null } = {}) {
  if (!modalEl) return;
  ensureGlobalListener();

  const existingIdx = modalStack.findIndex((item) => item.modalEl === modalEl);
  if (existingIdx !== -1) {
    modalStack.splice(existingIdx, 1);
  }

  const returnFocusEl =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;

  modalEl.classList.remove("hidden");
  modalStack.push({ modalEl, returnFocusEl, onEscape });
  syncModalBackdropIsolation();

  requestAnimationFrame(() => {
    const target =
      initialFocusEl && !initialFocusEl.disabled
        ? initialFocusEl
        : getFocusableElements(modalEl)[0];
    if (target && typeof target.focus === "function") {
      target.focus();
    }
  });
}

/** Menutup modal, memulihkan gulir latar jika tidak ada modal tersisa, dan mengembalikan fokus. */
export function closeAccessibleModal(modalEl, { restoreFocus = true } = {}) {
  if (!modalEl) return;
  modalEl.classList.add("hidden");

  const idx = modalStack.findIndex((item) => item.modalEl === modalEl);
  if (idx === -1) {
    syncModalBackdropIsolation();
    return;
  }
  const [entry] = modalStack.splice(idx, 1);
  syncModalBackdropIsolation();

  if (
    restoreFocus &&
    entry?.returnFocusEl &&
    document.contains(entry.returnFocusEl) &&
    typeof entry.returnFocusEl.focus === "function"
  ) {
    requestAnimationFrame(() => {
      entry.returnFocusEl.focus();
    });
  }
}
