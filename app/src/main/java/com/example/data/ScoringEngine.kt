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

    data class PillarHighlight(
        val domainName: String,
        val score: Double
    )

    data class PillarInsights(
        val weakest: PillarHighlight,
        val strongest: PillarHighlight
    )

    data class ComplianceSummary(
        val fulfilledCount: Int,
        val partialCount: Int,
        val unfulfilledCount: Int
    )

    /**
     * Mengurutkan peta skor domain mengikuti urutan kanonis 5 pilar SAKA (1→5),
     * diikuti domain kustom tambahan jika ada, agar grafik Android dan PDF selalu konsisten.
     */
    fun orderDomainScores(domainScores: Map<String, Double>): LinkedHashMap<String, Double> {
        val ordered = linkedMapOf<String, Double>()
        for (domain in SecurityDomain.entries) {
            val matchedEntry = domainScores.entries.firstOrNull {
                it.key.equals(domain.nama, ignoreCase = true)
            }
            if (matchedEntry != null) {
                ordered[domain.nama] = matchedEntry.value
            }
        }
        domainScores.forEach { (name, score) ->
            if (ordered.keys.none { it.equals(name, ignoreCase = true) }) {
                ordered[name] = score
            }
        }
        return ordered
    }

    /**
     * Mengidentifikasi pilar terlemah (prioritas penguatan Saka Guru) dan pilar terkuat.
     */
    fun analyzePillars(domainScores: Map<String, Double>): PillarInsights? {
        val ordered = orderDomainScores(domainScores)
        if (ordered.isEmpty()) return null
        val weakestEntry = ordered.entries.minByOrNull { it.value } ?: return null
        val strongestEntry = ordered.entries.maxByOrNull { it.value } ?: return null
        return PillarInsights(
            weakest = PillarHighlight(weakestEntry.key, weakestEntry.value),
            strongest = PillarHighlight(strongestEntry.key, strongestEntry.value)
        )
    }

    /**
     * Menghitung distribusi kepatuhan butir jawaban (Terpenuhi >= 70, Sebagian 40..69, Belum < 40).
     */
    fun summarizeCompliance(assessment: SecurityAssessment): ComplianceSummary {
        var fulfilled = 0
        var partial = 0
        var unfulfilled = 0
        assessment.answers.forEach { ans ->
            when {
                ans.skor >= 70L -> fulfilled++
                ans.skor >= 40L -> partial++
                else -> unfulfilled++
            }
        }
        return ComplianceSummary(
            fulfilledCount = fulfilled,
            partialCount = partial,
            unfulfilledCount = unfulfilled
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
