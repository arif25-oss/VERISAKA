package com.example.data

import com.example.model.AnswerOption
import com.example.model.AnswerSnapshot
import com.example.model.AuditQuestion
import com.example.model.MaturityLevel
import com.example.model.QuestionOption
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
     * Menghitung skor setiap domain (rata-rata bobot opsi jawaban terpilih bernilai 0–100),
     * skor total (rata-rata seluruh domain yang memiliki pertanyaan), serta tingkat kematangan.
     */
    fun compute(
        questions: List<AuditQuestion>,
        selectedAnswers: Map<String, QuestionOption>
    ): ComputedAssessment {
        val sortedQuestions = questions
            .sortedWith(compareBy({ it.domainId }, { it.urutan }))
            .take(50)

        val snapshots = sortedQuestions.map { q ->
            val fallbackOption = q.resolvedOptions().minByOrNull { it.score }
                ?: QuestionOption(key = "TIDAK", label = AnswerOption.TIDAK.label, description = "", score = 0L)
            val choice = selectedAnswers[q.id] ?: fallbackOption
            val safeLabel = choice.label.trim().take(80).ifBlank {
                choice.key.trim().take(80).ifBlank { AnswerOption.TIDAK.label }
            }
            val safeScore = choice.score.coerceIn(0L, 100L)

            AnswerSnapshot(
                questionId = q.id,
                domainId = q.domainId,
                domainNama = q.domainNama.ifBlank { SecurityDomain.fromId(q.domainId.toInt()).nama },
                urutan = q.urutan,
                teksPertanyaan = q.teksPertanyaan,
                jawaban = safeLabel,
                skor = safeScore,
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
     * Mengelompokkan rekomendasi perbaikan per domain untuk seluruh jawaban dengan skor di bawah 100.
     */
    fun groupRecommendations(assessment: SecurityAssessment): Map<String, List<AnswerSnapshot>> {
        return assessment.answers
            .filter { it.skor < 100L }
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
