package com.example.ui.screens

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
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
import androidx.compose.material.icons.outlined.PictureAsPdf
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.data.ScoringEngine
import com.example.model.AnswerOption
import com.example.model.MaturityLevel
import com.example.model.SecurityAssessment
import com.example.pdf.AuditPdfExporter
import com.example.ui.components.DomainBarChart
import com.example.ui.components.EnterpriseCard
import com.example.ui.components.MaturityBadge
import com.example.ui.theme.LocalAuditColors
import com.example.ui.theme.TabularScoreStyle

/**
 * Halaman Hasil Penilaian menampilkan ringkasan skor total, badge tingkat kematangan,
 * grafik perbandingan antar-domain, rekomendasi perbaikan terkelompok, dan tombol Cetak PDF.
 */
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
        val auditColors = LocalAuditColors.current
        val scoreColor = when (maturity) {
            MaturityLevel.TINGGI -> auditColors.tinggiText
            MaturityLevel.SEDANG -> auditColors.sedangText
            MaturityLevel.RENDAH -> auditColors.rendahText
        }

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
                        verticalAlignment = Alignment.Top
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "SKOR KEMATANGAN TOTAL",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Spacer(Modifier.height(4.dp))
                            Row(verticalAlignment = Alignment.Bottom) {
                                Text(
                                    text = ScoringEngine.formatScore(assessment.skorTotal),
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
                        }
                        MaturityBadge(level = maturity)
                    }
                    Spacer(Modifier.height(8.dp))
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
                            text = "Semua pertanyaan dijawab 'Ya'. Pertahankan kepatuhan keamanan informasi dengan tinjauan berkala.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            } else {
                groupedRecs.forEach { (domainName, items) ->
                    item(key = "rec_domain_$domainName") {
                        EnterpriseCard {
                            Text(
                                text = domainName,
                                style = MaterialTheme.typography.titleSmall,
                                color = MaterialTheme.colorScheme.primary
                            )
                            Spacer(Modifier.height(10.dp))
                            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                items.forEachIndexed { index, ans ->
                                    val option = AnswerOption.fromString(ans.jawaban)
                                    val chipBg = if (option == AnswerOption.TIDAK) {
                                        auditColors.rendahContainer
                                    } else {
                                        auditColors.sedangContainer
                                    }
                                    val chipFg = if (option == AnswerOption.TIDAK) {
                                        auditColors.rendahText
                                    } else {
                                        auditColors.sedangText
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
                                                    text = "Jawaban: ${option.label}",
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
