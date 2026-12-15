/**
 * Layanan autentikasi Email & Password berbasis Firebase Authentication.
 * Menyediakan fungsi masuk, pendaftaran akun baru,
 * serta penerjemah pesan error Firebase Auth ke Bahasa Indonesia.
 */
package com.example.data

import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuthException
import com.google.firebase.auth.FirebaseAuthInvalidCredentialsException
import com.google.firebase.auth.FirebaseAuthInvalidUserException
import com.google.firebase.auth.FirebaseAuthUserCollisionException
import com.google.firebase.auth.FirebaseAuthWeakPasswordException
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.auth
import com.google.firebase.auth.userProfileChangeRequest
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import java.util.concurrent.ConcurrentHashMap

/**
 * Pesan netral anti-enumerasi untuk permintaan pengaturan ulang kata sandi.
 */
const val NEUTRAL_PASSWORD_RESET_MESSAGE =
    "Jika alamat email terdaftar, tautan pengaturan ulang kata sandi telah dikirim ke kotak masuk Anda."

/**
 * Menentukan apakah akun Firebase telah terverifikasi emailnya.
 * Akun yang masuk melalui Google OAuth otomatis dianggap terverifikasi.
 *
 * @param user Objek FirebaseUser aktif saat ini.
 * @return true jika email terverifikasi atau menggunakan provider Google.
 */
fun isUserEmailVerified(user: FirebaseUser?): Boolean {
    if (user == null) return false
    val isGoogleProvider = user.providerData.any { it.providerId == "google.com" }
    return user.isEmailVerified || isGoogleProvider
}

/**
 * Penyimpan sementara nama tampilan saat registrasi email berlangsung agar
 * sinkronisasi profil Firestore tidak terdahului oleh AuthStateListener.
 */
object PendingDisplayNameStore {
    private val pendingNames = ConcurrentHashMap<String, String>()

    /**
     * Menyimpan nama tampilan sementara berdasarkan alamat email.
     *
     * @param email Alamat email pengguna yang sedang mendaftar.
     * @param displayName Nama lengkap yang dimasukkan pengguna.
     */
    fun put(email: String, displayName: String) {
        val key = email.trim().lowercase()
        val value = displayName.trim()
        if (key.isNotBlank() && value.isNotBlank()) {
            pendingNames[key] = value
        }
    }

    /**
     * Mengambil sekaligus menghapus nama tampilan sementara jika tersedia.
     *
     * @param email Alamat email pengguna.
     * @return Nama tampilan jika ada, atau null jika tidak ditemukan.
     */
    fun consume(email: String?): String? {
        val key = email?.trim()?.lowercase()?.takeIf { it.isNotBlank() } ?: return null
        return pendingNames.remove(key)
    }
}

/**
 * Menjalankan login menggunakan email dan kata sandi pada Firebase Authentication.
 *
 * @param email Alamat email pengguna.
 * @param password Kata sandi pengguna.
 * @param scope CoroutineScope untuk menjalankan tugas asinkron.
 * @param onAuthSuccess Callback ketika login berhasil.
 * @param onAuthError Callback ketika login gagal dengan pesan berbahasa Indonesia.
 */
fun signInWithEmail(
    email: String,
    password: String,
    scope: CoroutineScope,
    onAuthSuccess: () -> Unit,
    onAuthError: (String) -> Unit
) {
    val cleanEmail = email.trim()
    scope.launch {
        try {
            Firebase.auth.signInWithEmailAndPassword(cleanEmail, password).await()
            onAuthSuccess()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w("EmailAuth", "Login email gagal", e)
            onAuthError(toIndonesianAuthMessage(e))
        }
    }
}

/**
 * Mendaftarkan akun baru menggunakan nama lengkap, email, dan kata sandi,
 * lalu mengirim tautan verifikasi email secara otomatis.
 *
 * @param nama Nama lengkap pengguna yang akan disimpan ke profil.
 * @param email Alamat email baru.
 * @param password Kata sandi minimal 6 karakter.
 * @param scope CoroutineScope untuk menjalankan tugas asinkron.
 * @param onAuthSuccess Callback ketika registrasi berhasil; parameter Boolean menandakan tautan verifikasi terkirim.
 * @param onAuthError Callback ketika registrasi gagal dengan pesan berbahasa Indonesia.
 */
fun registerWithEmail(
    nama: String,
    email: String,
    password: String,
    scope: CoroutineScope,
    onAuthSuccess: (verificationEmailSent: Boolean) -> Unit,
    onAuthError: (String) -> Unit
) {
    val cleanName = nama.trim()
    val cleanEmail = email.trim()
    scope.launch {
        try {
            PendingDisplayNameStore.put(cleanEmail, cleanName)
            val result = Firebase.auth
                .createUserWithEmailAndPassword(cleanEmail, password)
                .await()
            result.user?.updateProfile(
                userProfileChangeRequest { displayName = cleanName }
            )?.await()
            val verificationSent = try {
                result.user?.sendEmailVerification()?.await()
                true
            } catch (ce: CancellationException) {
                throw ce
            } catch (verifyError: Exception) {
                Log.w("EmailAuth", "Pengiriman awal tautan verifikasi gagal", verifyError)
                false
            }
            onAuthSuccess(verificationSent)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            PendingDisplayNameStore.consume(cleanEmail)
            Log.w("EmailAuth", "Registrasi email gagal", e)
            onAuthError(toIndonesianAuthMessage(e))
        }
    }
}

/**
 * Mengirim ulang tautan verifikasi email untuk pengguna aktif saat ini.
 *
 * @param scope CoroutineScope untuk menjalankan tugas asinkron.
 * @param onSuccess Callback ketika tautan verifikasi berhasil dikirim.
 * @param onError Callback ketika pengiriman gagal.
 */
fun sendVerificationEmail(
    scope: CoroutineScope,
    onSuccess: () -> Unit,
    onError: (String) -> Unit
) {
    scope.launch {
        try {
            val user = Firebase.auth.currentUser
            if (user == null) {
                onError("Sesi login tidak ditemukan. Silakan masuk kembali.")
                return@launch
            }
            user.sendEmailVerification().await()
            onSuccess()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w("EmailAuth", "Kirim ulang verifikasi email gagal", e)
            onError(toIndonesianAuthMessage(e))
        }
    }
}

/**
 * Memuat ulang profil pengguna dari server untuk memeriksa status verifikasi email.
 * Jika sudah terverifikasi, ID token akan disegarkan agar aturan Firestore menerima klaim terbaru.
 *
 * @param scope CoroutineScope untuk menjalankan tugas asinkron.
 * @param onVerified Callback ketika email sudah terverifikasi dan token diperbarui.
 * @param onNotVerified Callback ketika email masih belum terverifikasi.
 * @param onError Callback ketika terjadi kesalahan jaringan atau autentikasi.
 */
fun reloadAndCheckEmailVerified(
    scope: CoroutineScope,
    onVerified: () -> Unit,
    onNotVerified: () -> Unit,
    onError: (String) -> Unit
) {
    scope.launch {
        try {
            val user = Firebase.auth.currentUser
            if (user == null) {
                onError("Sesi login tidak ditemukan. Silakan masuk kembali.")
                return@launch
            }
            user.reload().await()
            val refreshedUser = Firebase.auth.currentUser
            if (isUserEmailVerified(refreshedUser)) {
                refreshedUser?.getIdToken(true)?.await()
                onVerified()
            } else {
                onNotVerified()
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w("EmailAuth", "Pemeriksaan status verifikasi gagal", e)
            onError(toIndonesianAuthMessage(e))
        }
    }
}

/**
 * Mengirim email pengaturan ulang kata sandi dengan perlindungan anti-enumerasi akun.
 *
 * @param email Alamat email tujuan pengaturan ulang kata sandi.
 * @param scope CoroutineScope untuk menjalankan tugas asinkron.
 * @param onNeutralSent Callback sukses dengan pesan netral anti-enumerasi.
 * @param onError Callback untuk kesalahan format email, rate-limit, atau jaringan.
 */
fun sendPasswordReset(
    email: String,
    scope: CoroutineScope,
    onNeutralSent: (String) -> Unit,
    onError: (String) -> Unit
) {
    val cleanEmail = email.trim()
    scope.launch {
        try {
            Firebase.auth.sendPasswordResetEmail(cleanEmail).await()
            onNeutralSent(NEUTRAL_PASSWORD_RESET_MESSAGE)
        } catch (e: CancellationException) {
            throw e
        } catch (e: FirebaseAuthInvalidUserException) {
            onNeutralSent(NEUTRAL_PASSWORD_RESET_MESSAGE)
        } catch (e: FirebaseAuthException) {
            if (e.errorCode == "ERROR_USER_NOT_FOUND" || e.errorCode == "ERROR_INVALID_CREDENTIAL") {
                onNeutralSent(NEUTRAL_PASSWORD_RESET_MESSAGE)
            } else {
                Log.w("EmailAuth", "Reset kata sandi gagal", e)
                onError(toIndonesianAuthMessage(e))
            }
        } catch (e: Exception) {
            Log.w("EmailAuth", "Reset kata sandi gagal", e)
            onError(toIndonesianAuthMessage(e))
        }
    }
}

/**
 * Hasil evaluasi syarat kekuatan kata sandi pendaftaran VERISAKA
 * (minimal 8 karakter, huruf besar, huruf kecil, dan angka tanpa kewajiban simbol).
 */
data class PasswordPolicyCheck(
    val hasMinLength: Boolean,
    val hasUppercase: Boolean,
    val hasLowercase: Boolean,
    val hasDigit: Boolean
) {
    val isAllSatisfied: Boolean
        get() = hasMinLength && hasUppercase && hasLowercase && hasDigit

    /**
     * Menyusun pesan panduan singkat dalam Bahasa Indonesia untuk syarat yang belum terpenuhi.
     */
    fun missingSummary(): String? {
        if (isAllSatisfied) return null
        val missing = buildList {
            if (!hasMinLength) add("minimal 8 karakter")
            if (!hasUppercase) add("huruf besar (A–Z)")
            if (!hasLowercase) add("huruf kecil (a–z)")
            if (!hasDigit) add("angka (0–9)")
        }
        return "Kata sandi belum memenuhi syarat: tambahkan ${missing.joinToString(", ")}."
    }
}

/**
 * Mengevaluasi kata sandi terhadap ketentuan pendaftaran VERISAKA secara real-time.
 */
fun evaluatePasswordPolicy(password: String): PasswordPolicyCheck = PasswordPolicyCheck(
    hasMinLength = password.length >= 8,
    hasUppercase = password.any { it.isUpperCase() },
    hasLowercase = password.any { it.isLowerCase() },
    hasDigit = password.any { it.isDigit() }
)

private val ALLOWED_NAME_REGEX = Regex("^[\\p{L}\\s.,'\\-]+$")

/**
 * Memeriksa apakah nama lengkap wajar digunakan (minimal 2 huruf, tanpa simbol acak).
 */
fun isValidFullName(nama: String): Boolean {
    val clean = nama.trim()
    if (clean.length < 2 || clean.length > 100) return false
    val letterCount = clean.count { it.isLetter() }
    return letterCount >= 2 && ALLOWED_NAME_REGEX.matches(clean)
}

/**
 * Menerjemahkan kode kesalahan Firebase Authentication menjadi pesan Bahasa Indonesia yang jelas.
 *
 * @param error Exception yang diterima dari operasi Firebase Auth.
 * @return Pesan error ramah pengguna dalam Bahasa Indonesia.
 */
fun toIndonesianAuthMessage(error: Throwable): String {
    val authEx = error as? FirebaseAuthException
    val code = authEx?.errorCode.orEmpty()
    val rawMsg = error.localizedMessage.orEmpty()

    if (rawMsg.contains("PASSWORD_DOES_NOT_MEET_REQUIREMENTS", ignoreCase = true) ||
        rawMsg.contains("Missing password requirements", ignoreCase = true)
    ) {
        val missing = buildList {
            if (rawMsg.contains("at least", ignoreCase = true) || rawMsg.contains("length", ignoreCase = true)) {
                add("minimal 8 karakter")
            }
            if (rawMsg.contains("upper case", ignoreCase = true)) add("huruf besar (A–Z)")
            if (rawMsg.contains("lower case", ignoreCase = true)) add("huruf kecil (a–z)")
            if (rawMsg.contains("numeric", ignoreCase = true)) add("angka (0–9)")
            if (rawMsg.contains("non-alphanumeric", ignoreCase = true)) add("karakter khusus")
        }
        return if (missing.isNotEmpty()) {
            "Kata sandi belum memenuhi ketentuan: tambahkan ${missing.joinToString(", ")}."
        } else {
            "Kata sandi belum memenuhi ketentuan keamanan. Gunakan minimal 8 karakter dengan huruf besar, huruf kecil, dan angka."
        }
    }

    return when {
        code == "ERROR_OPERATION_NOT_ALLOWED" || rawMsg.contains("CONFIGURATION_NOT_FOUND", ignoreCase = true) ->
            "Metode login Email & Kata Sandi belum diaktifkan pada proyek ini."
        error is FirebaseAuthWeakPasswordException || code == "ERROR_WEAK_PASSWORD" ->
            "Kata sandi terlalu lemah. Gunakan minimal 8 karakter dengan kombinasi huruf besar, huruf kecil, dan angka."
        error is FirebaseAuthUserCollisionException || code == "ERROR_EMAIL_ALREADY_IN_USE" ->
            "Alamat email ini sudah terdaftar. Silakan masuk lewat tab Masuk atau gunakan Masuk dengan Google."
        error is FirebaseAuthInvalidUserException || code == "ERROR_USER_NOT_FOUND" ->
            "Akun dengan email tersebut belum terdaftar. Silakan buat akun terlebih dahulu di tab Daftar."
        error is FirebaseAuthInvalidCredentialsException ||
            code == "ERROR_INVALID_CREDENTIAL" ||
            code == "ERROR_WRONG_PASSWORD" ||
            rawMsg.contains("incorrect, malformed", ignoreCase = true) ->
            "Email atau kata sandi belum cocok. Periksa kembali penulisan atau gunakan Lupa Kata Sandi?"
        code == "ERROR_INVALID_EMAIL" ->
            "Format alamat email tidak valid. Contoh yang benar: budi.santoso@gmail.com."
        code == "ERROR_TOO_MANY_REQUESTS" ->
            "Terlalu banyak permintaan. Silakan tunggu beberapa saat sebelum mencoba lagi."
        code == "ERROR_NETWORK_REQUEST_FAILED" ->
            "Koneksi internet bermasalah. Periksa jaringan perangkat Anda lalu coba lagi."
        else -> "Terjadi kendala saat proses autentikasi. Silakan periksa data Anda dan coba lagi."
    }
}
