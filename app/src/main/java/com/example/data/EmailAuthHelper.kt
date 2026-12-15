/**
 * Layanan autentikasi Email & Password berbasis Firebase Authentication.
 * Menyediakan fungsi masuk, pendaftaran akun baru, login cepat demo UAS,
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
import com.google.firebase.auth.auth
import com.google.firebase.auth.userProfileChangeRequest
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import java.util.concurrent.ConcurrentHashMap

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
 * Mendaftarkan akun baru menggunakan nama lengkap, email, dan kata sandi.
 *
 * @param nama Nama lengkap pengguna yang akan disimpan ke profil.
 * @param email Alamat email baru.
 * @param password Kata sandi minimal 6 karakter.
 * @param scope CoroutineScope untuk menjalankan tugas asinkron.
 * @param onAuthSuccess Callback ketika registrasi berhasil.
 * @param onAuthError Callback ketika registrasi gagal dengan pesan berbahasa Indonesia.
 */
fun registerWithEmail(
    nama: String,
    email: String,
    password: String,
    scope: CoroutineScope,
    onAuthSuccess: () -> Unit,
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
            onAuthSuccess()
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
 * Masuk cepat untuk akun pengujian emulator/demo UAS.
 * Mencoba login terlebih dahulu; jika gagal karena akun belum terdaftar
 * (`ERROR_USER_NOT_FOUND` maupun `ERROR_INVALID_CREDENTIAL`), otomatis
 * mendaftarkan akun tersebut lalu langsung masuk ke Dashboard.
 *
 * @param defaultName Nama tampilan bawaan saat akun dibuat otomatis.
 * @param email Email akun demo.
 * @param password Kata sandi akun demo.
 * @param scope CoroutineScope untuk menjalankan tugas asinkron.
 * @param onAuthSuccess Callback ketika masuk atau registrasi otomatis berhasil.
 * @param onAuthError Callback ketika proses gagal beserta pesan berbahasa Indonesia.
 */
fun quickSignInOrRegister(
    defaultName: String,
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
        } catch (loginError: Exception) {
            if (!isAccountMissingOrInvalidCredential(loginError)) {
                Log.w("EmailAuth", "Login cepat gagal sebelum fallback daftar", loginError)
                onAuthError(toIndonesianAuthMessage(loginError))
                return@launch
            }
            // Fallback otomatis: daftarkan akun demo jika belum tersedia di Firebase Auth
            try {
                PendingDisplayNameStore.put(cleanEmail, defaultName)
                val regResult = Firebase.auth
                    .createUserWithEmailAndPassword(cleanEmail, password)
                    .await()
                regResult.user?.updateProfile(
                    userProfileChangeRequest { displayName = defaultName }
                )?.await()
                onAuthSuccess()
            } catch (e: CancellationException) {
                throw e
            } catch (regError: Exception) {
                PendingDisplayNameStore.consume(cleanEmail)
                Log.w("EmailAuth", "Registrasi otomatis akun cepat gagal", regError)
                val msg = if (regError is FirebaseAuthUserCollisionException) {
                    "Akun $cleanEmail sudah terdaftar dengan kata sandi berbeda."
                } else {
                    toIndonesianAuthMessage(regError)
                }
                onAuthError(msg)
            }
        }
    }
}

/**
 * Memeriksa apakah error login berasal dari akun yang belum terdaftar atau kredensial invalid
 * (termasuk Email Enumeration Protection di Firebase Auth terbaru).
 *
 * @param error Exception yang dilempar oleh FirebaseAuth.
 * @return True jika layak dicoba pendaftaran otomatis.
 */
private fun isAccountMissingOrInvalidCredential(error: Throwable): Boolean {
    if (error is FirebaseAuthInvalidUserException || error is FirebaseAuthInvalidCredentialsException) {
        return true
    }
    val code = (error as? FirebaseAuthException)?.errorCode.orEmpty()
    val msg = error.message.orEmpty()
    return code in setOf(
        "ERROR_USER_NOT_FOUND",
        "ERROR_INVALID_CREDENTIAL",
        "ERROR_WRONG_PASSWORD",
        "INVALID_LOGIN_CREDENTIALS"
    ) || msg.contains("INVALID_LOGIN_CREDENTIALS", ignoreCase = true) ||
        msg.contains("incorrect, malformed", ignoreCase = true)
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

    return when {
        code == "ERROR_OPERATION_NOT_ALLOWED" || rawMsg.contains("CONFIGURATION_NOT_FOUND", ignoreCase = true) ->
            "Metode login Email & Password belum diaktifkan di Firebase Console proyek ini."
        error is FirebaseAuthWeakPasswordException || code == "ERROR_WEAK_PASSWORD" ->
            "Kata sandi terlalu lemah. Gunakan minimal 6 karakter."
        error is FirebaseAuthUserCollisionException || code == "ERROR_EMAIL_ALREADY_IN_USE" ->
            "Alamat email ini sudah terdaftar. Silakan masuk menggunakan tab Masuk atau Masuk dengan Google."
        error is FirebaseAuthInvalidUserException || code == "ERROR_USER_NOT_FOUND" ->
            "Akun dengan email tersebut belum terdaftar. Silakan beralih ke tab Daftar."
        error is FirebaseAuthInvalidCredentialsException ||
            code == "ERROR_INVALID_CREDENTIAL" ||
            code == "ERROR_WRONG_PASSWORD" ||
            rawMsg.contains("incorrect, malformed", ignoreCase = true) ->
            "Email atau kata sandi salah, akun belum terdaftar, atau akun ini terdaftar lewat Google Sign-In."
        code == "ERROR_INVALID_EMAIL" ->
            "Format alamat email tidak valid."
        code == "ERROR_TOO_MANY_REQUESTS" ->
            "Terlalu banyak percobaan login. Silakan tunggu beberapa saat lalu coba lagi."
        code == "ERROR_NETWORK_REQUEST_FAILED" ->
            "Koneksi internet bermasalah. Periksa jaringan emulator atau perangkat Anda."
        else -> rawMsg.ifBlank { "Terjadi kendala saat proses autentikasi. Silakan coba lagi." }
    }
}
