/**
 * Inisialisasi tema pra-render (sinkron, eksternal agar patuh Content-Security-Policy ketat).
 * Membaca preferensi `verisaka_theme` ('light' | 'dark' | 'system') sebelum halaman digambar
 * sehingga bebas kedipan warna (FOUC).
 */
(function initVerisakaTheme() {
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
