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
 * Representasi satu pilihan jawaban yang dapat dikustomisasi per pertanyaan oleh Admin.
 */
@Keep
@IgnoreExtraProperties
data class QuestionOption(
    val key: String = "",
    val label: String = "",
    val description: String = "",
    val score: Long = 0L
)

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
    val options: List<QuestionOption> = emptyList(),
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    /**
     * Mengembalikan daftar opsi jawaban aktif; bila dokumen lama belum memiliki `options`,
     * otomatis memakai 3 opsi bawaan (Ya 100, Sebagian 50, Tidak 0).
     */
    fun resolvedOptions(): List<QuestionOption> =
        if (options.size >= 2) options else defaultQuestionOptions()
}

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
    val jawaban: String = AnswerOption.TIDAK.label,
    val skor: Long = 0L,
    val rekomendasi: String = ""
) {
    /**
     * Mengembalikan label jawaban yang rapi untuk data lama (`YA`/`SEBAGIAN`/`TIDAK`) maupun kustom.
     */
    fun displayJawabanLabel(): String = when {
        jawaban.equals("YA", ignoreCase = true) -> AnswerOption.YA.label
        jawaban.equals("SEBAGIAN", ignoreCase = true) -> AnswerOption.SEBAGIAN.label
        jawaban.equals("TIDAK", ignoreCase = true) -> AnswerOption.TIDAK.label
        jawaban.isBlank() -> "Tidak"
        else -> jawaban
    }
}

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
    val integrityHash: String = "",
    val sealedAtMillis: Long = 0L,
    @ServerTimestamp val createdAt: Timestamp? = null
)

/**
 * Mengembalikan 3 opsi jawaban standar ISO/IEC 27001 sebagai bawaan setiap soal baru/lama.
 */
fun defaultQuestionOptions(): List<QuestionOption> =
    AnswerOption.entries.map {
        QuestionOption(
            key = it.name,
            label = it.label,
            description = it.description,
            score = it.score.toLong()
        )
    }

/**
 * Representasi state UI terisolasi untuk tiap bagian independen.
 */
sealed interface UiState<out T> {
    /** Status sedang memuat data dari penyimpanan lokal atau Firestore. */
    data object Loading : UiState<Nothing>
    /** Status pemuatan berhasil dengan membawa payload data terbaru. */
    data class Success<T>(val data: T) : UiState<T>
    /** Status gagal memuat data dengan pesan ramah pengguna untuk ditampilkan di UI. */
    data class Error(val message: String) : UiState<Nothing>
}
