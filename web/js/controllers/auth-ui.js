/**
 * ============================================================================
 * VERISAKA — Pengendali UI Autentikasi, Verifikasi Email & Reset Kata Sandi
 * ============================================================================
 * Peran Modul     : Mengelola seluruh umpan balik visual pada layar Masuk,
 *                   Daftar, Gerbang Verifikasi Email, dan modal Reset Sandi
 *                   (checklist kekuatan sandi real-time, toggle visibilitas
 *                   sandi, validasi per-field, serta cooldown kirim ulang 60d).
 * Keterkaitan     : Menggunakan `evaluatePasswordPolicy` dari `data-scoring.js`,
 *                   ikon mata dari `dom-utils.js`, serta `appState`/`dom` dari
 *                   `app-state.js`.
 */
import { evaluatePasswordPolicy } from "../../data-scoring.js";
import { eyeIcon, eyeOffIcon } from "../dom-utils.js";
import { appState, dom, runtimeState } from "./app-state.js";

/** Pesan panduan bawaan di bawah masing-masing input pada formulir autentikasi. */
const DEFAULT_FIELD_HINTS = {
  name: "Gunakan nama asli (minimal 2 huruf, tanpa angka/simbol acak).",
  email: "",
  password: "",
  confirm: "Harus sama persis dengan kata sandi di atas."
};

/**
 * Memastikan status verifikasi email secara ketat (`=== true`).
 * Wajib selaras dengan syarat `request.auth.token.email_verified == true` di `firestore.rules`.
 */
export function isUserEmailVerified(firebaseUser) {
  return Boolean(firebaseUser && firebaseUser.emailVerified === true);
}

/** Menampilkan atau menyembunyikan pesan status pada layar Gerbang Verifikasi Email. */
export function setVerifyFeedback(message, tone = "info") {
  if (!dom.verifyEmailFeedback) return;
  if (!message) {
    dom.verifyEmailFeedback.textContent = "";
    dom.verifyEmailFeedback.className = "alert hidden";
    return;
  }
  const toneClass =
    tone === "error" ? "alert-error" : tone === "success" ? "alert-success" : "alert-info";
  dom.verifyEmailFeedback.textContent = message;
  dom.verifyEmailFeedback.className = `alert ${toneClass}`;
}

/** Menyelaraskan teks dan status disable tombol kirim ulang tautan verifikasi sesuai sisa cooldown. */
export function updateVerifyResendButton() {
  if (!dom.btnVerifyResend) return;
  if (runtimeState.verifyResendCooldown > 0) {
    dom.btnVerifyResend.disabled = true;
    dom.btnVerifyResend.textContent = `Kirim Ulang Tautan (${runtimeState.verifyResendCooldown}d)`;
  } else {
    dom.btnVerifyResend.disabled = false;
    dom.btnVerifyResend.textContent = "Kirim Ulang Tautan";
  }
}

/** Memulai hitungan mundur cooldown (default 60 detik) untuk mencegah spam pengiriman email verifikasi. */
export function startVerifyResendCooldown(seconds = 60) {
  if (runtimeState.verifyResendTimer) {
    clearInterval(runtimeState.verifyResendTimer);
    runtimeState.verifyResendTimer = null;
  }
  runtimeState.verifyResendCooldown = Math.max(0, Math.round(seconds));
  updateVerifyResendButton();
  if (runtimeState.verifyResendCooldown > 0) {
    runtimeState.verifyResendTimer = setInterval(() => {
      runtimeState.verifyResendCooldown = Math.max(0, runtimeState.verifyResendCooldown - 1);
      updateVerifyResendButton();
      if (runtimeState.verifyResendCooldown === 0 && runtimeState.verifyResendTimer) {
        clearInterval(runtimeState.verifyResendTimer);
        runtimeState.verifyResendTimer = null;
      }
    }, 1000);
  }
}

/** Menampilkan atau menghapus umpan balik di dalam modal Lupa Kata Sandi. */
export function setResetFeedback(message, tone = "info") {
  if (!dom.resetPasswordFeedback) return;
  if (!message) {
    dom.resetPasswordFeedback.textContent = "";
    dom.resetPasswordFeedback.className = "alert hidden";
    return;
  }
  const toneClass =
    tone === "error" ? "alert-error" : tone === "success" ? "alert-success" : "alert-info";
  dom.resetPasswordFeedback.textContent = message;
  dom.resetPasswordFeedback.className = `alert ${toneClass}`;
}

/** Menyelaraskan teks dan status tombol kirim tautan reset kata sandi (loading vs cooldown). */
export function updateResetSubmitButton() {
  if (!dom.btnSendReset) return;
  if (runtimeState.isSendingReset) {
    dom.btnSendReset.disabled = true;
    dom.btnSendReset.textContent = "Mengirim...";
  } else if (runtimeState.resetPasswordCooldown > 0) {
    dom.btnSendReset.disabled = true;
    dom.btnSendReset.textContent = `Kirim Ulang (${runtimeState.resetPasswordCooldown}d)`;
  } else {
    dom.btnSendReset.disabled = false;
    dom.btnSendReset.textContent = "Kirim Tautan";
  }
}

/** Memulai cooldown 60 detik setelah pengiriman tautan reset kata sandi untuk membatasi penyalahgunaan. */
export function startResetPasswordCooldown(seconds = 60) {
  if (runtimeState.resetPasswordTimer) {
    clearInterval(runtimeState.resetPasswordTimer);
    runtimeState.resetPasswordTimer = null;
  }
  runtimeState.resetPasswordCooldown = Math.max(0, Math.round(seconds));
  updateResetSubmitButton();
  if (runtimeState.resetPasswordCooldown > 0) {
    runtimeState.resetPasswordTimer = setInterval(() => {
      runtimeState.resetPasswordCooldown = Math.max(0, runtimeState.resetPasswordCooldown - 1);
      updateResetSubmitButton();
      if (runtimeState.resetPasswordCooldown === 0 && runtimeState.resetPasswordTimer) {
        clearInterval(runtimeState.resetPasswordTimer);
        runtimeState.resetPasswordTimer = null;
      }
    }, 1000);
  }
}

/** Menampilkan pesan kesalahan autentikasi global di kartu Masuk/Daftar. */
export function setAuthError(message) {
  if (!message) {
    dom.authError.textContent = "";
    dom.authError.classList.add("hidden");
  } else {
    dom.authError.textContent = message;
    dom.authError.classList.remove("hidden");
  }
}

/** Menampilkan pemberitahuan informatif sesi (misalnya alasan logout otomatis idle 15 menit). */
export function setAuthSessionNotice(message) {
  if (!dom.authSessionNotice) return;
  if (!message) {
    dom.authSessionNotice.textContent = "";
    dom.authSessionNotice.classList.add("hidden");
  } else {
    dom.authSessionNotice.textContent = message;
    dom.authSessionNotice.classList.remove("hidden");
  }
}

/** Mengunci tombol submit dan login Google selama permintaan jaringan autentikasi berlangsung. */
export function setAuthBusy(busy) {
  dom.btnAuthSubmit.disabled = busy;
  dom.btnGoogleSignIn.disabled = busy;
}

/** Menampilkan error validasi pada field tertentu atau mengembalikannya ke teks panduan bawaan. */
export function setFieldError(fieldKey, errorMessage) {
  const map = {
    name: { wrap: dom.fieldNameWrap, hint: dom.hintName },
    email: { wrap: dom.fieldEmailWrap, hint: dom.hintEmail },
    password: { wrap: dom.fieldPasswordWrap, hint: dom.hintPassword },
    confirm: { wrap: dom.fieldConfirmWrap, hint: dom.hintConfirm }
  };
  const entry = map[fieldKey];
  if (!entry) return;
  entry.wrap?.classList.remove("has-valid");
  entry.hint?.classList.remove("valid");
  if (errorMessage) {
    entry.wrap?.classList.add("has-error");
    if (entry.hint) {
      entry.hint.textContent = errorMessage;
      entry.hint.classList.add("error");
      entry.hint.classList.remove("hidden");
    }
  } else {
    entry.wrap?.classList.remove("has-error");
    if (entry.hint) {
      const def = DEFAULT_FIELD_HINTS[fieldKey] || "";
      entry.hint.textContent = def;
      entry.hint.classList.remove("error");
      entry.hint.classList.toggle("hidden", !def);
    }
  }
}

/** Menghapus seluruh tanda error validasi di formulir autentikasi. */
export function clearAllFieldErrors() {
  setFieldError("name", "");
  setFieldError("email", "");
  setFieldError("password", "");
  setFieldError("confirm", "");
}

/** Mengatur visibilitas kata sandi secara aman beserta ikon mata/mata-coret dan atribut `aria-pressed`. */
export function setPasswordVisibility(visible) {
  if (!dom.inputPassword || !dom.btnTogglePassword) return;
  const show = Boolean(visible);
  dom.inputPassword.type = show ? "text" : "password";
  dom.btnTogglePassword.setAttribute("aria-pressed", show ? "true" : "false");
  dom.btnTogglePassword.setAttribute(
    "aria-label",
    show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"
  );
  dom.btnTogglePassword.replaceChildren(show ? eyeOffIcon() : eyeIcon());
}

/** Memberikan umpan balik kecocokan konfirmasi kata sandi secara langsung pada mode Daftar. */
export function updateConfirmPasswordFeedback() {
  if (appState.authMode !== "register" || !dom.inputConfirmPassword || !dom.hintConfirm) return;
  const pw = dom.inputPassword?.value || "";
  const confirm = dom.inputConfirmPassword.value || "";
  if (!confirm) {
    setFieldError("confirm", "");
    return;
  }
  if (confirm === pw) {
    dom.fieldConfirmWrap?.classList.remove("has-error");
    dom.fieldConfirmWrap?.classList.add("has-valid");
    dom.hintConfirm.textContent = "Kata sandi cocok.";
    dom.hintConfirm.classList.remove("error", "hidden");
    dom.hintConfirm.classList.add("valid");
  } else {
    dom.fieldConfirmWrap?.classList.remove("has-valid");
    dom.fieldConfirmWrap?.classList.add("has-error");
    dom.hintConfirm.textContent = "Belum sama dengan kata sandi di atas.";
    dom.hintConfirm.classList.remove("valid", "hidden");
    dom.hintConfirm.classList.add("error");
  }
}

/** Memperbarui indikator checklist kekuatan kata sandi (panjang, huruf besar, huruf kecil, angka). */
export function updatePasswordChecklistUi() {
  if (!dom.passwordChecklist) return;
  const check = evaluatePasswordPolicy(dom.inputPassword?.value || "");
  const stateMap = {
    minLength: check.hasMinLength,
    upper: check.hasUpperCase,
    lower: check.hasLowerCase,
    digit: check.hasDigit
  };
  dom.passwordChecklist.querySelectorAll("[data-rule]").forEach((node) => {
    const key = node.dataset.rule;
    node.classList.toggle("met", Boolean(stateMap[key]));
  });
}

/** Mengubah mode formulir autentikasi antara "login" (Masuk) dan "register" (Daftar Akun). */
export function setAuthMode(mode) {
  appState.authMode = mode;
  const isRegister = mode === "register";
  setPasswordVisibility(false);
  dom.tabLogin.classList.toggle("active", !isRegister);
  dom.tabRegister.classList.toggle("active", isRegister);
  dom.tabLogin.setAttribute("aria-selected", String(!isRegister));
  dom.tabRegister.setAttribute("aria-selected", String(isRegister));
  dom.fieldNameWrap.classList.toggle("hidden", !isRegister);
  dom.fieldConfirmWrap?.classList.toggle("hidden", !isRegister);
  dom.passwordChecklist?.classList.toggle("hidden", !isRegister);
  dom.forgotPasswordWrap?.classList.toggle("hidden", isRegister);
  dom.inputName.required = isRegister;
  if (dom.inputConfirmPassword) {
    dom.inputConfirmPassword.required = isRegister;
    if (!isRegister) dom.inputConfirmPassword.value = "";
  }
  dom.inputPassword.autocomplete = isRegister ? "new-password" : "current-password";
  dom.inputPassword.placeholder = isRegister
    ? "Minimal 8 karakter kombinasi"
    : "Masukkan kata sandi akun Anda";
  if (dom.authModeHelper) {
    dom.authModeHelper.textContent = isRegister
      ? "Isi data diri dengan benar. Tautan verifikasi akan dikirim ke email Anda."
      : "Masuk dengan akun email terverifikasi atau akun Google Anda.";
  }
  dom.btnAuthSubmit.textContent = isRegister ? "Daftar Akun" : "Masuk";
  setAuthError("");
  setAuthSessionNotice("");
  clearAllFieldErrors();
  updatePasswordChecklistUi();
}
