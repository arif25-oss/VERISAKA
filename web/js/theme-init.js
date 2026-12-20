/**
 * Inisialisasi tema & penjaga anti-Clickjacking pra-render (sinkron & eksternal agar patuh CSP ketat).
 * 1. Membaca preferensi `verisaka_theme` ('light' | 'dark' | 'system') sebelum halaman digambar (tanpa FOUC).
 * 2. Pada domain produksi GitHub Pages (`arif25-oss.github.io`), memblokir pemuatan halaman di dalam iframe
 *    asing (kompensasi batas GitHub Pages yang tidak mendukung header HTTP `X-Frame-Options`).
 */
(function initVerisakaBootGuards() {
  try {
    if (
      window.location &&
      window.location.hostname === "arif25-oss.github.io" &&
      window.self !== window.top
    ) {
      document.documentElement.style.display = "none";
      try {
        window.top.location = window.self.location.href;
      } catch (_) {
        /* Tetap sembunyikan halaman bila cross-origin iframe memblokir navigasi top */
      }
      return;
    }
  } catch (_) {
    /* Abaikan bila akses window.top dibatasi sandbox */
  }

  try {
    var saved = window.localStorage.getItem("verisaka_theme");
    if (saved === "light" || saved === "dark") {
      document.documentElement.setAttribute("data-theme", saved);
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
  } catch (_) {
    /* Abaikan bila penyimpanan lokal dibatasi mode privat peramban */
  }
})();
