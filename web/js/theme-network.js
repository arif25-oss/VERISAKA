/**
 * Pengelola Tema Manual (Sistem / Terang / Gelap) serta Deteksi Jaringan Offline Real-Time.
 * Seluruh pembaruan ikon dilakukan melalui DOM aman (tanpa innerHTML).
 */
import { el, monitorIcon, moonIcon, sunIcon } from "./dom-utils.js";

const THEME_STORAGE_KEY = "verisaka_theme";
const THEME_CYCLE = ["system", "light", "dark"];

const THEME_META = {
  system: { label: "Sistem", nextLabel: "Terang" },
  light: { label: "Terang", nextLabel: "Gelap" },
  dark: { label: "Gelap", nextLabel: "Sistem" }
};

/** Membaca mode tema tersimpan dari localStorage secara aman. */
export function readStoredTheme() {
  try {
    const val = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (val === "light" || val === "dark" || val === "system") return val;
  } catch {
    /* Mode privat peramban */
  }
  return "system";
}

/** Menerapkan tema ke elemen root dokumen serta memperbarui meta theme-color. */
export function applyThemeMode(mode) {
  const safeMode = THEME_CYCLE.includes(mode) ? mode : "system";
  if (safeMode === "light" || safeMode === "dark") {
    document.documentElement.setAttribute("data-theme", safeMode);
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
  try {
    if (safeMode === "system") {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      window.localStorage.setItem(THEME_STORAGE_KEY, safeMode);
    }
  } catch {
    /* Abaikan jika penyimpanan lokal dibatasi */
  }

  const prefersDark =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  const effectiveDark = safeMode === "dark" || (safeMode === "system" && prefersDark);
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", effectiveDark ? "#11171e" : "#ffffff");
  }
  return safeMode;
}

/** Menghasilkan ikon SVG sesuai mode tema aktif. */
function iconForTheme(mode) {
  if (mode === "light") return sunIcon();
  if (mode === "dark") return moonIcon();
  return monitorIcon();
}

/**
 * Menginisialisasi tombol pengalih tema (Terang / Gelap / Sistem) di header, layar masuk,
 * serta pilihan 3-mode di Mobile Account Bottom Sheet.
 */
export function initThemeManager(toggleButtons = [], choiceButtons = []) {
  const buttons = toggleButtons.filter(Boolean);
  const choices = choiceButtons.filter(Boolean);
  let currentMode = applyThemeMode(readStoredTheme());

  const syncButtons = () => {
    const meta = THEME_META[currentMode] || THEME_META.system;
    for (const btn of buttons) {
      btn.replaceChildren(
        iconForTheme(currentMode),
        el("span", { className: "theme-label" }, meta.label)
      );
      btn.setAttribute("aria-label", `Tema: ${meta.label}. Klik untuk beralih ke ${meta.nextLabel}`);
      btn.setAttribute("title", `Tema: ${meta.label} (klik untuk ubah)`);
      btn.dataset.themeMode = currentMode;
    }
    for (const choiceBtn of choices) {
      const targetMode = choiceBtn.dataset.themeChoice;
      const isSelected = targetMode === currentMode;
      choiceBtn.classList.toggle("active", isSelected);
      choiceBtn.setAttribute("aria-pressed", isSelected ? "true" : "false");
    }
  };

  syncButtons();

  for (const btn of buttons) {
    btn.addEventListener("click", () => {
      const idx = THEME_CYCLE.indexOf(currentMode);
      const next = THEME_CYCLE[(idx + 1) % THEME_CYCLE.length];
      currentMode = applyThemeMode(next);
      syncButtons();
    });
  }

  for (const choiceBtn of choices) {
    choiceBtn.addEventListener("click", () => {
      const next = choiceBtn.dataset.themeChoice;
      if (!THEME_CYCLE.includes(next)) return;
      currentMode = applyThemeMode(next);
      syncButtons();
    });
  }

  if (typeof window.matchMedia === "function") {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onSchemeChange = () => {
      if (currentMode === "system") applyThemeMode("system");
    };
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onSchemeChange);
    }
  }

  return {
    getMode: () => currentMode,
    setMode: (mode) => {
      currentMode = applyThemeMode(mode);
      syncButtons();
    }
  };
}

/**
 * Menginisialisasi banner status jaringan offline/online secara real-time.
 */
export function initNetworkBanner(bannerEl, onStatusChange = null) {
  if (!bannerEl) return { isOnline: () => navigator.onLine !== false };

  const syncNetworkUi = (notify = false) => {
    const online = navigator.onLine !== false;
    bannerEl.classList.toggle("hidden", online);
    if (notify && typeof onStatusChange === "function") {
      onStatusChange(online);
    }
  };

  syncNetworkUi(false);
  window.addEventListener("offline", () => syncNetworkUi(true));
  window.addEventListener("online", () => syncNetworkUi(true));

  return {
    isOnline: () => navigator.onLine !== false
  };
}
