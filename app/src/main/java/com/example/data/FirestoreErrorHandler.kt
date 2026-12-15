package com.example.data

import android.util.Log
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.CancellationException
import org.json.JSONObject

/**
 * Jenis operasi CRUD Firestore yang dilampirkan pada log error terstruktur untuk diagnosa izin.
 */
enum class OperationType(val value: String) {
    CREATE("create"),
    UPDATE("update"),
    DELETE("delete"),
    LIST("list"),
    GET("get"),
    WRITE("write"),
}

/**
 * Mencatat error Firestore dalam format JSON terstruktur sesuai standar observabilitas
 * dan mengembalikan pesan kesalahan berbahasa Indonesia untuk ditampilkan di UI.
 */
fun handleFirestoreError(
    exception: Throwable,
    operationType: OperationType,
    path: String?
): String {
    val causes = generateSequence(exception) { it.cause }
    val rootError = causes.firstOrNull { it is FirebaseFirestoreException }
        ?: causes.firstOrNull { it !is CancellationException }
        ?: exception

    val isSignedIn = try {
        FirebaseAuth.getInstance().currentUser != null
    } catch (_: Exception) {
        false
    }

    val errorInfoJson = JSONObject().apply {
        put("error", rootError.message ?: rootError.toString())
        put("operationType", operationType.value)
        put("path", path)
        put("authenticated", isSignedIn)
    }

    val jsonString = errorInfoJson.toString()
    Log.e("FirestoreError", "Firestore Error: $jsonString")
    return jsonString
}

/**
 * Menerjemahkan kode kesalahan teknis Firestore menjadi pesan Bahasa Indonesia yang aman ditampilkan di UI.
 */
fun toIndonesianFirestoreMessage(error: Throwable): String {
    val firestoreException = generateSequence(error) { it.cause }
        .filterIsInstance<FirebaseFirestoreException>()
        .firstOrNull()
    return when (firestoreException?.code) {
        FirebaseFirestoreException.Code.PERMISSION_DENIED ->
            "Akses ditolak oleh aturan keamanan Firestore. Pastikan sesi akun Anda sesuai."
        FirebaseFirestoreException.Code.UNAVAILABLE ->
            "Koneksi ke server Firestore sedang terganggu. Silakan coba muat ulang."
        FirebaseFirestoreException.Code.RESOURCE_EXHAUSTED ->
            "Kuota harian Firestore tercapai. Silakan coba lagi nanti."
        FirebaseFirestoreException.Code.NOT_FOUND ->
            "Data yang diminta tidak ditemukan."
        else -> error.localizedMessage ?: "Terjadi kesalahan saat memproses data."
    }
}
