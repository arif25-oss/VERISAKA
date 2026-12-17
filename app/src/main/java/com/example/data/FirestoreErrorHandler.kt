package com.example.data

import android.util.Log
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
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
        ?: causes.firstOrNull { it is TimeoutCancellationException }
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
 * Menerjemahkan kode kesalahan teknis Firestore dan timeout jaringan menjadi pesan Bahasa Indonesia
 * yang ramah dan aman ditampilkan di UI tanpa membocorkan detail internal.
 */
fun toIndonesianFirestoreMessage(error: Throwable): String {
    val chain = generateSequence(error) { it.cause }.toList()
    if (chain.any { it is TimeoutCancellationException }) {
        return "Koneksi internet tidak tersedia atau waktu penyimpanan habis. Periksa jaringan Anda lalu coba lagi."
    }
    val firestoreException = chain.filterIsInstance<FirebaseFirestoreException>().firstOrNull()
    return when (firestoreException?.code) {
        FirebaseFirestoreException.Code.PERMISSION_DENIED ->
            "Akses ditolak oleh aturan keamanan server. Pastikan sesi dan peran akun Anda sesuai."
        FirebaseFirestoreException.Code.UNAVAILABLE,
        FirebaseFirestoreException.Code.DEADLINE_EXCEEDED ->
            "Koneksi ke server sedang terganggu. Periksa internet Anda lalu coba muat ulang."
        FirebaseFirestoreException.Code.RESOURCE_EXHAUSTED ->
            "Batas penggunaan layanan harian tercapai. Silakan coba lagi nanti."
        FirebaseFirestoreException.Code.NOT_FOUND ->
            "Data yang diminta tidak ditemukan."
        else -> "Terjadi kendala saat memproses data. Silakan coba lagi beberapa saat lagi."
    }
}
