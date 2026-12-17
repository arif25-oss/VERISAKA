package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowBack
import androidx.compose.material.icons.outlined.Assessment
import androidx.compose.material.icons.outlined.Build
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ContentCopy
import androidx.compose.material.icons.outlined.PictureAsPdf
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.VerifiedUser
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import android.content.ClipData
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch
import com.example.data.AuditIntegrityCrypto
import com.example.data.IntegrityStatus
import com.example.data.ScoringEngine
import com.example.model.MaturityLevel
import com.example.model.SecurityAssessment
import com.example.pdf.AuditPdfExporter
import com.example.ui.components.DomainBarChart
import com.example.ui.components.EnterpriseCard
import com.example.ui.components.MaturityBadge
import com.example.ui.theme.LocalAuditColors
import com.example.ui.theme.TabularScoreStyle
import kotlin.math.roundToInt

// =============================================================================
// LAYAR HASIL PENILAIAN, SEGEL SHA-256, GRAFIK DOMAIN & REKOMENDASI
// =============================================================================

/**
 * Halaman Hasil Penilaian menampilkan ringkasan skor total, badge tingkat kematangan,
 * analisis pilar SAKA (terlemah/terkuat & distribusi kepatuhan), grafik perbandingan antar-domain,
 * rekomendasi perbaikan terkelompok, dan tombol Cetak PDF.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ResultScreen(
    assessment: SecurityAssessment?,
    onExportFeedback: (String) -> Unit,
    onBack: () -> Unit
) {
    BackHandler(onBack = onBack)
    val context = LocalContext.current

    Column(
        modifier = Modifier
            .fillMaxSize()
            .widthIn(max = 840.dp)
    ) {
        Surface(
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, LocalAuditColors.current.border)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(
                    onClick = onBack,
                    modifier = Modifier.size(48.dp)
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Outlined.ArrowBack,
                        contentDescription = "Kembali"
                    )
                }
                Text(
                    text = "Hasil Penilaian Keamanan",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
        }

        if (assessment == null) {
            Column(modifier = Modifier.padding(16.dp)) {
                EnterpriseCard {
                    Text(
                        text = "Data Penilaian Tidak Tersedia",
                        style = MaterialTheme.typography.titleMedium
                    )
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = "Silakan pilih salah satu riwayat penilaian atau mulai penilaian baru dari Dashboard.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Spacer(Modifier.height(14.dp))
                    OutlinedButton(
                        onClick = onBack,
                        modifier = Modifier.heightIn(min = 48.dp)
                    ) {
                        Text("Kembali ke Dashboard")
                    }
                }
            }
            return
        }

        val maturity = MaturityLevel.fromString(assessment.tingkat)
        val groupedRecs = ScoringEngine.groupRecommendations(assessment)
        val pillarInsights = remember(assessment.id, assessment.skorDomain) {
            ScoringEngine.analyzePillars(assessment.skorDomain)
        }
        val complianceSummary = remember(assessment.id, assessment.answers) {
            ScoringEngine.summarizeCompliance(assessment)
        }
        val integrity = remember(
            assessment.id,
            assessment.integrityHash,
            assessment.sealedAtMillis,
            assessment.skorTotal,
            assessment.answers
        ) {
            AuditIntegrityCrypto.verify(assessment)
        }
        val clipboard = LocalClipboard.current
        val coroutineScope = rememberCoroutineScope()
        val auditColors = LocalAuditColors.current
        val scoreColor = when (maturity) {
            MaturityLevel.TINGGI -> auditColors.tinggiText
            MaturityLevel.SEDANG -> auditColors.sedangText
            MaturityLevel.RENDAH -> auditColors.rendahText
        }

        var animStarted by remember(assessment.id) { mutableStateOf(false) }
        LaunchedEffect(assessment.id) { animStarted = true }
        val animatedScore by animateFloatAsState(
            targetValue = if (animStarted) assessment.skorTotal.toFloat() else 0f,
            animationSpec = tween(durationMillis = 700, easing = FastOutSlowInEasing),
            label = "resultTotalScore"
        )
        val gaugeTrackColor = MaterialTheme.colorScheme.surfaceVariant

        LazyColumn(
            modifier = Modifier.weight(1f),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Kartu Ringkasan Skor Total & Tingkat Kematangan
            item {
                EnterpriseCard {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "SKOR KEMATANGAN TOTAL",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Spacer(Modifier.height(6.dp))
                            Row(verticalAlignment = Alignment.Bottom) {
                                Text(
                                    text = ScoringEngine.formatScore(animatedScore.toDouble()),
                                    style = TabularScoreStyle.copy(
                                        fontSize = MaterialTheme.typography.displaySmall.fontSize,
                                        color = scoreColor
                                    )
                                )
                                Text(
                                    text = " / 100",
                                    style = TabularScoreStyle.copy(
                                        fontSize = MaterialTheme.typography.titleMedium.fontSize,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    ),
                                    modifier = Modifier.padding(bottom = 5.dp)
                                )
                            }
                            Spacer(Modifier.height(8.dp))
                            MaturityBadge(level = maturity)
                        }

                        // Cincin indikator kematangan animasi
                        Box(
                            modifier = Modifier.size(84.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Canvas(modifier = Modifier.fillMaxSize()) {
                                val stroke = 8.dp.toPx()
                                drawArc(
                                    color = gaugeTrackColor,
                                    startAngle = -90f,
                                    sweepAngle = 360f,
                                    useCenter = false,
                                    style = Stroke(width = stroke, cap = StrokeCap.Round)
                                )
                                val sweep = (animatedScore.coerceIn(0f, 100f) / 100f) * 360f
                                if (sweep > 0f) {
                                    drawArc(
                                        color = scoreColor,
                                        startAngle = -90f,
                                        sweepAngle = sweep,
                                        useCenter = false,
                                        style = Stroke(width = stroke, cap = StrokeCap.Round)
                                    )
                                }
                            }
                            Text(
                                text = "${animatedScore.roundToInt()}%",
                                style = TabularScoreStyle.copy(
                                    fontSize = MaterialTheme.typography.titleSmall.fontSize,
                                    color = scoreColor
                                )
                            )
                        }
                    }
                    Spacer(Modifier.height(12.dp))
                    Text(
                        text = maturity.description,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Spacer(Modifier.height(10.dp))
                    HorizontalDivider(color = auditColors.border)
                    Spacer(Modifier.height(10.dp))
                    Text(
                        text = "Auditor: ${assessment.userNama}  •  ${ScoringEngine.formatTimestamp(assessment.createdAt)}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            // Tombol Cetak / Simpan PDF
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Button(
                        onClick = {
                            val launched = AuditPdfExporter.printOrSavePdf(context, assessment)
                            if (!launched) {
                                onExportFeedback("Layanan cetak PDF tidak tersedia pada perangkat ini.")
                            }
                        },
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp)
                            .testTag("export_pdf_button")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.PictureAsPdf,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(Modifier.width(8.dp))
                        Text("Cetak / Simpan PDF")
                    }
                    OutlinedButton(
                        onClick = onBack,
                        modifier = Modifier.heightIn(min = 48.dp)
                    ) {
                        Text("Dashboard")
                    }
                }
            }

            // Segel Integritas Kriptografi (SHA-256)
            item {
                val (badgeBg, badgeFg, statusLabel, statusDesc, statusIcon) = when (integrity.status) {
                    IntegrityStatus.VERIFIED -> Quintuple(
                        auditColors.tinggiContainer,
                        auditColors.tinggiText,
                        "Terverifikasi Utuh (SHA-256)",
                        "Sidik jari kriptografi cocok dengan seluruh rincian jawaban dan skor laporan.",
                        Icons.Outlined.VerifiedUser
                    )
                    IntegrityStatus.TAMPERED -> Quintuple(
                        auditColors.rendahContainer,
                        auditColors.rendahText,
                        "Terdeteksi Perubahan Data",
                        "Sidik jari SHA-256 tidak cocok dengan segel awal — data mungkin telah dimodifikasi.",
                        Icons.Outlined.WarningAmber
                    )
                    IntegrityStatus.LEGACY -> Quintuple(
                        MaterialTheme.colorScheme.surfaceVariant,
                        MaterialTheme.colorScheme.onSurfaceVariant,
                        "Dokumen Pra-Segel",
                        "Laporan diterbitkan sebelum segel SHA-256 diaktifkan; sidik jari dihitung langsung dari isi laporan.",
                        Icons.Outlined.Shield
                    )
                }

                EnterpriseCard(
                    borderColor = if (integrity.status == IntegrityStatus.TAMPERED) {
                        auditColors.rendahText.copy(alpha = 0.6f)
                    } else {
                        auditColors.border
                    }
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(
                                imageVector = statusIcon,
                                contentDescription = null,
                                tint = badgeFg,
                                modifier = Modifier.size(20.dp)
                            )
                            Text(
                                text = "Integritas Dokumen",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                        IconButton(
                            onClick = {
                                val hashToCopy = integrity.storedHash.ifBlank { integrity.computedHash }
                                coroutineScope.launch {
                                    clipboard.setClipEntry(
                                        ClipEntry(ClipData.newPlainText("VERISAKA SHA-256", hashToCopy))
                                    )
                                    onExportFeedback("Sidik jari SHA-256 disalin ke papan klip.")
                                }
                            },
                            modifier = Modifier
                                .size(48.dp)
                                .testTag("copy_sha256_button")
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.ContentCopy,
                                contentDescription = "Salin sidik jari SHA-256",
                                tint = MaterialTheme.colorScheme.primary
                            )
                        }
                    }

                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = badgeBg
                    ) {
                        Text(
                            text = statusLabel,
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.SemiBold,
                            color = badgeFg,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                        )
                    }
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = statusDesc,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Spacer(Modifier.height(10.dp))
                    HorizontalDivider(color = auditColors.border)
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = "Kode Verifikasi: ${integrity.shortCode}",
                        style = TabularScoreStyle.copy(
                            fontSize = MaterialTheme.typography.labelLarge.fontSize,
                            color = MaterialTheme.colorScheme.primary
                        )
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = "SHA-256: ${integrity.storedHash.ifBlank { integrity.computedHash }}",
                        style = TabularScoreStyle.copy(
                            fontSize = MaterialTheme.typography.labelSmall.fontSize,
                            fontWeight = FontWeight.Normal,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    )
                }
            }

            // Analisis Pilar SAKA & Distribusi Kepatuhan Kontrol
            if (pillarInsights != null || assessment.answers.isNotEmpty()) {
                item {
                    EnterpriseCard {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.Shield,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(20.dp)
                            )
                            Text(
                                text = "Analisis Pilar SAKA",
                                style = MaterialTheme.typography.titleMedium,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }

                        if (pillarInsights != null) {
                            Spacer(Modifier.height(12.dp))
                            val weakColor = when (MaturityLevel.fromScore(pillarInsights.weakest.score)) {
                                MaturityLevel.TINGGI -> auditColors.tinggiText
                                MaturityLevel.SEDANG -> auditColors.sedangText
                                MaturityLevel.RENDAH -> auditColors.rendahText
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = "PILAR PRIORITAS (SAKA TERLEMAH)",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                    Spacer(Modifier.height(2.dp))
                                    Text(
                                        text = pillarInsights.weakest.domainName,
                                        style = MaterialTheme.typography.titleSmall,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                }
                                Spacer(Modifier.width(12.dp))
                                Text(
                                    text = "${ScoringEngine.formatScore(pillarInsights.weakest.score)}%",
                                    style = TabularScoreStyle.copy(
                                        fontSize = MaterialTheme.typography.titleMedium.fontSize,
                                        color = weakColor
                                    )
                                )
                            }
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = if (pillarInsights.weakest.score < 100.0) {
                                    "Prioritaskan pembenahan kontrol pada pilar ini agar struktur tata kelola tetap seimbang."
                                } else {
                                    "Seluruh pilar kontrol telah mencapai kepatuhan penuh."
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )

                            if (pillarInsights.strongest.domainName != pillarInsights.weakest.domainName) {
                                val strongColor = when (MaturityLevel.fromScore(pillarInsights.strongest.score)) {
                                    MaturityLevel.TINGGI -> auditColors.tinggiText
                                    MaturityLevel.SEDANG -> auditColors.sedangText
                                    MaturityLevel.RENDAH -> auditColors.rendahText
                                }
                                Spacer(Modifier.height(10.dp))
                                HorizontalDivider(color = auditColors.border)
                                Spacer(Modifier.height(10.dp))
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = "PILAR TERKUAT",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Spacer(Modifier.height(2.dp))
                                        Text(
                                            text = pillarInsights.strongest.domainName,
                                            style = MaterialTheme.typography.titleSmall,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                    }
                                    Spacer(Modifier.width(12.dp))
                                    Text(
                                        text = "${ScoringEngine.formatScore(pillarInsights.strongest.score)}%",
                                        style = TabularScoreStyle.copy(
                                            fontSize = MaterialTheme.typography.titleMedium.fontSize,
                                            color = strongColor
                                        )
                                    )
                                }
                            }
                        }

                        if (assessment.answers.isNotEmpty()) {
                            Spacer(Modifier.height(12.dp))
                            HorizontalDivider(color = auditColors.border)
                            Spacer(Modifier.height(10.dp))
                            Text(
                                text = "Distribusi Kepatuhan (${assessment.answers.size} kontrol)",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Spacer(Modifier.height(8.dp))
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                CompliancePill(
                                    label = "${complianceSummary.fulfilledCount} Terpenuhi",
                                    containerColor = auditColors.tinggiContainer,
                                    contentColor = auditColors.tinggiText
                                )
                                CompliancePill(
                                    label = "${complianceSummary.partialCount} Sebagian",
                                    containerColor = auditColors.sedangContainer,
                                    contentColor = auditColors.sedangText
                                )
                                CompliancePill(
                                    label = "${complianceSummary.unfulfilledCount} Belum",
                                    containerColor = auditColors.rendahContainer,
                                    contentColor = auditColors.rendahText
                                )
                            }
                        }
                    }
                }
            }

            // Grafik Perbandingan Skor Antar-Domain
            item {
                EnterpriseCard {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.Assessment,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(20.dp)
                        )
                        Text(
                            text = "Grafik Skor per Domain",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                    Spacer(Modifier.height(14.dp))
                    DomainBarChart(domainScores = assessment.skorDomain)
                }
            }

            // Rekomendasi Perbaikan Otomatis
            item {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.padding(top = 4.dp)
                ) {
                    Icon(
                        imageVector = Icons.Outlined.Build,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(20.dp)
                    )
                    Text(
                        text = "Rekomendasi Perbaikan",
                        style = MaterialTheme.typography.titleMedium,
                        color = MaterialTheme.colorScheme.onBackground
                    )
                }
            }

            if (groupedRecs.isEmpty()) {
                item {
                    EnterpriseCard(
                        containerColor = auditColors.tinggiContainer.copy(alpha = 0.35f),
                        borderColor = auditColors.tinggiText.copy(alpha = 0.45f)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.CheckCircle,
                                contentDescription = null,
                                tint = auditColors.tinggiText
                            )
                            Text(
                                text = "Seluruh Kontrol Terpenuhi",
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }
                        Spacer(Modifier.height(6.dp))
                        Text(
                            text = "Seluruh kontrol keamanan telah mencapai skor maksimal (100). Pertahankan kepatuhan keamanan informasi dengan tinjauan berkala.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            } else {
                groupedRecs.forEach { (domainName, items) ->
                    item(key = "rec_domain_$domainName") {
                        Box(modifier = Modifier.animateItem()) {
                            EnterpriseCard {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = domainName,
                                        style = MaterialTheme.typography.titleSmall,
                                        color = MaterialTheme.colorScheme.primary
                                    )
                                    Surface(
                                        shape = RoundedCornerShape(999.dp),
                                        color = MaterialTheme.colorScheme.surfaceVariant
                                    ) {
                                        Text(
                                            text = "${items.size} temuan",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                                        )
                                    }
                                }
                                Spacer(Modifier.height(10.dp))
                                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                items.forEachIndexed { index, ans ->
                                    val (chipBg, chipFg) = when {
                                        ans.skor >= 70L -> auditColors.tinggiContainer to auditColors.tinggiText
                                        ans.skor >= 40L -> auditColors.sedangContainer to auditColors.sedangText
                                        else -> auditColors.rendahContainer to auditColors.rendahText
                                    }

                                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = "Pertanyaan ${ans.urutan}",
                                                style = MaterialTheme.typography.labelMedium,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                            Surface(
                                                shape = RoundedCornerShape(4.dp),
                                                color = chipBg
                                            ) {
                                                Text(
                                                    text = "Jawaban: ${ans.displayJawabanLabel()} (${ans.skor})",
                                                    style = MaterialTheme.typography.labelMedium,
                                                    fontWeight = FontWeight.SemiBold,
                                                    color = chipFg,
                                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                                                )
                                            }
                                        }
                                        Text(
                                            text = ans.teksPertanyaan,
                                            style = MaterialTheme.typography.bodyMedium,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        Text(
                                            text = "Tindakan: ${ans.rekomendasi}",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        if (index < items.lastIndex) {
                                            Spacer(Modifier.height(4.dp))
                                            HorizontalDivider(color = auditColors.border)
                                        }
                                    }
                                }
                            }
                        }
                        }
                    }
                }
            }
        }
    }
}

// =============================================================================
// KOMPONEN & STRUKTUR BANTU LAYAR HASIL
// =============================================================================

/**
 * Pil ringkas berwarna semantik untuk menampilkan jumlah kontrol Terpenuhi, Sebagian, atau Belum.
 */
@Composable
private fun CompliancePill(
    label: String,
    containerColor: androidx.compose.ui.graphics.Color,
    contentColor: androidx.compose.ui.graphics.Color
) {
    Surface(
        shape = RoundedCornerShape(999.dp),
        color = containerColor
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.SemiBold,
            color = contentColor,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
        )
    }
}

/**
 * Tuple 5 nilai ringan untuk mengelompokkan warna, teks, dan ikon status segel integritas SHA-256.
 */
private data class Quintuple<A, B, C, D, E>(
    val first: A,
    val second: B,
    val third: C,
    val fourth: D,
    val fifth: E
)
