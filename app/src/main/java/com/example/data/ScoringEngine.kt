package com.example.data

import com.example.model.AnswerOption
import com.example.model.AnswerSnapshot
import com.example.model.AuditQuestion
import com.example.model.MaturityLevel
import com.example.model.SecurityAssessment
import com.example.model.SecurityDomain
import com.google.firebase.Timestamp
import java.text.SimpleDateFormat
import java.util.Locale
import kotlin.math.roundToInt

/**
 * Fungsi murni perhitungan skor kematangan keamanan informasi per domain, skor total, dan rekomendasi.
 */
object ScoringEngine {

    data class ComputedAssessment(
        val skorTotal: Double,
        val tingkat: MaturityLevel,
        val skorDomain: Map<String, Double>,
        val answers: List<AnswerSnapshot>
    )

    /**
     * Menghitung skor setiap domain (rata-rata bobot jawaban Ya=100, Sebagian=50, Tidak=0),
     * skor total (rata-rata seluruh domain yang memiliki pertanyaan), serta tingkat kematangan.
     */
    fun compute(
        questions: List<AuditQuestion>,
        selectedAnswers: Map<String, AnswerOption>
    ): ComputedAssessment {
        val sortedQuestions = questions.sortedWith(compareBy({ it.domainId }, { it.urutan }))

        val snapshots = sortedQuestions.map { q ->
            val choice = selectedAnswers[q.id] ?: AnswerOption.TIDAK
            AnswerSnapshot(
                questionId = q.id,
                domainId = q.domainId,
                domainNama = q.domainNama.ifBlank { SecurityDomain.fromId(q.domainId.toInt()).nama },
                urutan = q.urutan,
                teksPertanyaan = q.teksPertanyaan,
                jawaban = choice.name,
                skor = choice.score.toLong(),
                rekomendasi = q.rekomendasi
            )
        }

        // Kelompokkan skor berdasarkan 5 domain tetap agar urutan grafik konsisten
        val domainScores = linkedMapOf<String, Double>()
        for (domain in SecurityDomain.entries) {
            val domainAnswers = snapshots.filter {
                it.domainId.toInt() == domain.id || it.domainNama.equals(domain.nama, ignoreCase = true)
            }
            if (domainAnswers.isNotEmpty()) {
                val avg = domainAnswers.map { it.skor.toDouble() }.average()
                domainScores[domain.nama] = roundOneDecimal(avg)
            }
        }

        // Tambah domain kustom jika admin membuat nama domain berbeda
        snapshots.groupBy { it.domainNama }.forEach { (domainName, items) ->
            if (!domainScores.containsKey(domainName) && items.isNotEmpty()) {
                domainScores[domainName] = roundOneDecimal(items.map { it.skor.toDouble() }.average())
            }
        }

        val totalScore = if (domainScores.isNotEmpty()) {
            roundOneDecimal(domainScores.values.average())
        } else {
            0.0
        }

        val maturity = MaturityLevel.fromScore(totalScore)

        return ComputedAssessment(
            skorTotal = totalScore,
            tingkat = maturity,
            skorDomain = domainScores,
            answers = snapshots
        )
    }

    /**
     * Mengelompokkan rekomendasi perbaikan per domain hanya untuk jawaban Tidak atau Sebagian.
     */
    fun groupRecommendations(assessment: SecurityAssessment): Map<String, List<AnswerSnapshot>> {
        return assessment.answers
            .filter {
                val opt = AnswerOption.fromString(it.jawaban)
                opt == AnswerOption.TIDAK || opt == AnswerOption.SEBAGIAN
            }
            .sortedWith(compareBy({ it.domainId }, { it.urutan }))
            .groupBy { it.domainNama }
    }

    fun formatTimestamp(timestamp: Timestamp?): String {
        val date = timestamp?.toDate() ?: return "Baru saja"
        val formatter = SimpleDateFormat("dd MMM yyyy, HH:mm", Locale.forLanguageTag("id-ID"))
        return formatter.format(date)
    }

    fun formatScore(score: Double): String {
        val rounded = (score * 10.0).roundToInt() / 10.0
        return if (rounded % 1.0 == 0.0) {
            rounded.toInt().toString()
        } else {
            String.format(Locale.US, "%.1f", rounded)
        }
    }

    private fun roundOneDecimal(value: Double): Double =
        (value * 10.0).roundToInt() / 10.0
}
