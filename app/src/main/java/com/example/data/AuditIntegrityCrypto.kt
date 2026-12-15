package com.example.data

import com.example.model.AnswerSnapshot
import com.example.model.SecurityAssessment
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.util.Locale
import kotlin.math.roundToInt

/**
 * Status hasil verifikasi segel kriptografi SHA-256 pada dokumen penilaian VERISAKA.
 */
enum class IntegrityStatus {
    /** Hash tersimpan cocok dengan hasil hitung ulang kriptografi atas seluruh isi laporan. */
    VERIFIED,
    /** Hash tersimpan tidak cocok — menandakan isi dokumen pernah diubah setelah penerbitan. */
    TAMPERED,
    /** Dokumen lama sebelum fitur segel integritas SHA-256 diaktifkan. */
    LEGACY
}

/**
 * Ringkasan hasil verifikasi integritas kriptografi sebuah laporan penilaian.
 */
data class IntegrityVerificationResult(
    val status: IntegrityStatus,
    val storedHash: String,
    val computedHash: String,
    val shortCode: String
)

/**
 * Mesin kriptografi integritas dokumen VERISAKA berbasis SHA-256 kanonis (`VERISAKA-SHA256-V1`).
 * Format serialisasi dirancang deterministik dan identik byte-per-byte dengan implementasi
 * Web Crypto API di aplikasi web pendamping agar laporan dapat diverifikasi lintas platform.
 */
object AuditIntegrityCrypto {

    private const val PROTOCOL_HEADER = "VERISAKA-SHA256-V1"
    private val HEX_64_REGEX = Regex("^[a-f0-9]{64}$")

    /**
     * Menghitung digest SHA-256 (64 karakter heksadesimal huruf kecil) dari data penilaian.
     */
    fun computeHash(
        userId: String,
        userNama: String,
        skorTotal: Double,
        tingkat: String,
        skorDomain: Map<String, Double>,
        answers: List<AnswerSnapshot>
    ): String {
        val canonicalPayload = buildCanonicalPayload(
            userId = userId,
            userNama = userNama,
            skorTotal = skorTotal,
            tingkat = tingkat,
            skorDomain = skorDomain,
            answers = answers
        )
        val digest = MessageDigest.getInstance("SHA-256")
            .digest(canonicalPayload.toByteArray(StandardCharsets.UTF_8))
        return digest.joinToString(separator = "") { byte ->
            String.format(Locale.US, "%02x", byte.toInt() and 0xFF)
        }
    }

    /**
     * Menghitung ulang SHA-256 atas objek [SecurityAssessment] dan membandingkannya secara aman
     * (constant-time) terhadap `integrityHash` yang tersimpan.
     */
    fun verify(assessment: SecurityAssessment): IntegrityVerificationResult {
        val computed = computeHash(
            userId = assessment.userId,
            userNama = assessment.userNama,
            skorTotal = assessment.skorTotal,
            tingkat = assessment.tingkat,
            skorDomain = assessment.skorDomain,
            answers = assessment.answers
        )
        val stored = assessment.integrityHash.trim().lowercase(Locale.US)
        if (stored.isEmpty()) {
            return IntegrityVerificationResult(
                status = IntegrityStatus.LEGACY,
                storedHash = "",
                computedHash = computed,
                shortCode = formatShortCode(computed)
            )
        }

        val isMatch = HEX_64_REGEX.matches(stored) && MessageDigest.isEqual(
            stored.toByteArray(StandardCharsets.UTF_8),
            computed.toByteArray(StandardCharsets.UTF_8)
        )
        return IntegrityVerificationResult(
            status = if (isMatch) IntegrityStatus.VERIFIED else IntegrityStatus.TAMPERED,
            storedHash = stored,
            computedHash = computed,
            shortCode = formatShortCode(if (isMatch) stored else computed)
        )
    }

    /**
     * Memformat 12 karakter awal digest SHA-256 menjadi kode verifikasi ringkas `VSK-XXXX-XXXX-XXXX`.
     */
    fun formatShortCode(hash: String): String {
        val clean = hash.trim().uppercase(Locale.US)
        if (clean.length < 12) return "VSK-UNVERIFIED"
        return "VSK-${clean.substring(0, 4)}-${clean.substring(4, 8)}-${clean.substring(8, 12)}"
    }

    /**
     * Menyusun string kanonis deterministik (`VERISAKA-SHA256-V1`) yang identik antara Kotlin dan JavaScript.
     */
    internal fun buildCanonicalPayload(
        userId: String,
        userNama: String,
        skorTotal: Double,
        tingkat: String,
        skorDomain: Map<String, Double>,
        answers: List<AnswerSnapshot>
    ): String {
        val domainsPart = skorDomain.entries
            .sortedBy { it.key.trim() }
            .joinToString(",") { (k, v) -> "${k.trim()}=${formatFixedOne(v)}" }

        val answersPart = answers
            .sortedWith(compareBy<AnswerSnapshot>({ it.domainId }, { it.urutan }, { it.questionId.trim() }))
            .joinToString(";") { ans ->
                "${ans.questionId.trim()}|${ans.domainId}|${ans.urutan}|${ans.jawaban.trim()}|${ans.skor}"
            }

        return buildString {
            append(PROTOCOL_HEADER).append('\n')
            append("uid=").append(userId.trim()).append('\n')
            append("nama=").append(userNama.trim()).append('\n')
            append("skor=").append(formatFixedOne(skorTotal)).append('\n')
            append("tingkat=").append(tingkat.trim()).append('\n')
            append("domains=").append(domainsPart).append('\n')
            append("answers=").append(answersPart)
        }
    }

    /**
     * Memformat angka desimal menjadi tepat 1 angka di belakang koma (locale US) agar
     * payload kanonis SHA-256 identik antara Kotlin Android dan JavaScript Web.
     */
    private fun formatFixedOne(value: Double): String {
        val roundedTenths = (value * 10.0).roundToInt() / 10.0
        return String.format(Locale.US, "%.1f", roundedTenths)
    }
}
