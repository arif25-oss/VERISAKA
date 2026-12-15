package com.example.model

import androidx.annotation.Keep
import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.ServerTimestamp

/**
 * Model data profil pengguna di koleksi Firestore `users/{uid}`.
 */
@Keep
@IgnoreExtraProperties
data class UserProfile(
    @DocumentId val id: String = "",
    val userId: String = "",
    val nama: String = "",
    val email: String = "",
    val role: String = "pengguna",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    val isAdminRole: Boolean
        get() = role.equals("admin", ignoreCase = true)
}

/**
 * Model data pertanyaan audit keamanan informasi di koleksi Firestore `questions/{questionId}`.
 */
@Keep
@IgnoreExtraProperties
data class AuditQuestion(
    @DocumentId val id: String = "",
    val domainId: Long = 1L,
    val domainNama: String = SecurityDomain.KEBIJAKAN.nama,
    val urutan: Long = 1L,
    val teksPertanyaan: String = "",
    val rekomendasi: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

/**
 * Snapshot jawaban per pertanyaan yang disimpan permanen di dalam dokumen penilaian.
 */
@Keep
@IgnoreExtraProperties
data class AnswerSnapshot(
    val questionId: String = "",
    val domainId: Long = 1L,
    val domainNama: String = "",
    val urutan: Long = 1L,
    val teksPertanyaan: String = "",
    val jawaban: String = AnswerOption.TIDAK.name,
    val skor: Long = 0L,
    val rekomendasi: String = ""
)

/**
 * Model data hasil penilaian keamanan informasi di koleksi Firestore `assessments/{assessmentId}`.
 */
@Keep
@IgnoreExtraProperties
data class SecurityAssessment(
    @DocumentId val id: String = "",
    val userId: String = "",
    val userNama: String = "",
    val skorTotal: Double = 0.0,
    val tingkat: String = MaturityLevel.RENDAH.label,
    val skorDomain: Map<String, Double> = emptyMap(),
    val answers: List<AnswerSnapshot> = emptyList(),
    @ServerTimestamp val createdAt: Timestamp? = null
)

/**
 * Representasi state UI terisolasi untuk tiap bagian independen.
 */
sealed interface UiState<out T> {
    data object Loading : UiState<Nothing>
    data class Success<T>(val data: T) : UiState<T>
    data class Error(val message: String) : UiState<Nothing>
}
