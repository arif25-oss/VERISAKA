package com.example.ui.screens

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.outlined.AdminPanelSettings
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.TrendingDown
import androidx.compose.material.icons.outlined.TrendingFlat
import androidx.compose.material.icons.outlined.TrendingUp
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.ScoringEngine
import com.example.model.MaturityLevel
import com.example.model.SecurityAssessment
import com.example.model.SecurityDomain
import com.example.model.UiState
import com.example.model.UserProfile
import com.example.ui.components.AboutVerisakaDialog
import com.example.ui.components.ConfirmActionDialog
import com.example.ui.components.EnterpriseCard
import com.example.ui.components.InlineErrorBanner
import com.example.ui.components.MaturityBadge
import com.example.ui.components.SectionErrorCard
import com.example.ui.components.SectionLoadingCard
import com.example.ui.theme.LocalAuditColors
import com.example.ui.theme.TabularScoreStyle

// =============================================================================
// LAYAR UTAMA DASHBOARD PENGGUNA
// =============================================================================

/**
 * Halaman utama Dashboard yang ringkas, minimalis, dan adaptif (HP hingga Tablet/Desktop),
 * menampilkan header akun terbuka tanpa kartu berat, CTA penilaian, ringkasan kematangan,
 * dan riwayat penilaian terisolasi.
 */
@Composable
fun DashboardScreen(
    profileState: UiState<UserProfile>,
    profileSyncError: String? = null,
    historyState: UiState<List<SecurityAssessment>>,
    questionCount: Int,
    onRetryProfile: () -> Unit,
    onRetryHistory: () -> Unit,
    onStartAssessment: () -> Unit,
    onOpenAssessment: (SecurityAssessment) -> Unit,
    onSignOut: () -> Unit
) {
    var showSignOutDialog by remember { mutableStateOf(false) }
    var showAboutDialog by remember { mutableStateOf(false) }

    if (showSignOutDialog) {
        ConfirmActionDialog(
            title = "Keluar dari Akun?",
            message = "Anda dapat masuk kembali kapan saja menggunakan akun Anda.",
            confirmLabel = "Keluar",
            onConfirm = {
                showSignOutDialog = false
                onSignOut()
            },
            onDismiss = { showSignOutDialog = false }
        )
    }

    if (showAboutDialog) {
        AboutVerisakaDialog(onDismiss = { showAboutDialog = false })
    }

    BoxWithConstraints(
        modifier = Modifier.fillMaxSize(),
        contentAlignment = Alignment.TopCenter
    ) {
        val isWide = maxWidth >= 720.dp
        val horizontalPadding = if (isWide) 24.dp else 14.dp
        val assessmentsSuccess = (historyState as? UiState.Success)?.data
        val latestAssessment = assessmentsSuccess?.firstOrNull()
        val previousAssessment = assessmentsSuccess?.getOrNull(1)

        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .widthIn(max = 1080.dp),
            contentPadding = PaddingValues(horizontal = horizontalPadding, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Bagian 1: Header identitas terbuka & ringkas tanpa kartu bertumpuk
            item(key = "dashboard_profile_header") {
                when (profileState) {
                    is UiState.Loading -> SectionLoadingCard("Memuat profil pengguna...")
                    is UiState.Error -> SectionErrorCard(
                        title = "Gagal Memuat Profil",
                        message = profileState.message,
                        onRetry = onRetryProfile
                    )
                    is UiState.Success -> {
                        val profile = profileState.data
                        val auditColors = LocalAuditColors.current
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 2.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        Text(
                                            text = profile.nama,
                                            style = MaterialTheme.typography.titleMedium,
                                            fontWeight = FontWeight.SemiBold,
                                            color = MaterialTheme.colorScheme.onBackground,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis,
                                            modifier = Modifier.weight(1f, fill = false)
                                        )
                                        RoleChip(isAdmin = profile.isAdminRole)
                                    }
                                    Spacer(Modifier.height(2.dp))
                                    Text(
                                        text = profile.email,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    IconButton(
                                        onClick = { showAboutDialog = true },
                                        modifier = Modifier
                                            .size(48.dp)
                                            .testTag("dashboard_about_verisaka_button")
                                    ) {
                                        Icon(
                                            imageVector = Icons.Outlined.Info,
                                            contentDescription = stringResource(R.string.about_verisaka_button),
                                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.size(20.dp)
                                        )
                                    }
                                    IconButton(
                                        onClick = { showSignOutDialog = true },
                                        modifier = Modifier
                                            .size(48.dp)
                                            .testTag("sign_out_button")
                                    ) {
                                        Icon(
                                            imageVector = Icons.AutoMirrored.Outlined.Logout,
                                            contentDescription = "Keluar dari akun",
                                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.size(20.dp)
                                        )
                                    }
                                }
                            }
                            if (profileSyncError != null) {
                                Spacer(Modifier.height(8.dp))
                                InlineErrorBanner(
                                    message = "Sinkronisasi profil tertunda: $profileSyncError",
                                    actionLabel = "Coba Sinkronkan Lagi",
                                    onAction = onRetryProfile
                                )
                            }
                            Spacer(Modifier.height(8.dp))
                            HorizontalDivider(color = auditColors.border.copy(alpha = 0.7f))
                        }
                    }
                }
            }

            // Bagian 2: CTA Mulai Penilaian & (pada layar lebar) Ringkasan Kematangan Terakhir berdampingan
            item(key = "dashboard_cta_section") {
                if (isWide && latestAssessment != null) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(IntrinsicSize.Max),
                        horizontalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .weight(1.05f)
                                .fillMaxHeight()
                        ) {
                            AssessmentStartCtaCard(
                                questionCount = questionCount,
                                onStartAssessment = onStartAssessment,
                                modifier = Modifier.fillMaxHeight()
                            )
                        }
                        Box(
                            modifier = Modifier
                                .weight(0.95f)
                                .fillMaxHeight()
                        ) {
                            LatestMaturitySummaryCard(
                                latest = latestAssessment,
                                previous = previousAssessment,
                                totalAudits = assessmentsSuccess.size,
                                modifier = Modifier.fillMaxHeight()
                            )
                        }
                    }
                } else {
                    AssessmentStartCtaCard(
                        questionCount = questionCount,
                        onStartAssessment = onStartAssessment
                    )
                }
            }

            // Bagian 3: Header Riwayat Penilaian
            item(key = "dashboard_history_header") {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 2.dp, start = 2.dp, end = 2.dp)
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.History,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.size(18.dp)
                        )
                        Text(
                            text = "Riwayat Penilaian Saya",
                            style = MaterialTheme.typography.titleSmall,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.onBackground
                        )
                    }
                    if (!assessmentsSuccess.isNullOrEmpty()) {
                        Text(
                            text = "${assessmentsSuccess.size} laporan",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }

            when (historyState) {
                is UiState.Loading -> {
                    item { SectionLoadingCard("Memuat riwayat penilaian...") }
                }
                is UiState.Error -> {
                    item {
                        SectionErrorCard(
                            title = "Gagal Memuat Riwayat Penilaian",
                            message = historyState.message,
                            onRetry = onRetryHistory
                        )
                    }
                }
                is UiState.Success -> {
                    val assessments = historyState.data
                    if (assessments.isEmpty()) {
                        item {
                            EnterpriseCard(
                                contentPadding = PaddingValues(14.dp)
                            ) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    Surface(
                                        shape = CircleShape,
                                        color = MaterialTheme.colorScheme.surfaceVariant,
                                        modifier = Modifier.size(40.dp)
                                    ) {
                                        Box(contentAlignment = Alignment.Center) {
                                            Icon(
                                                imageVector = Icons.Outlined.History,
                                                contentDescription = null,
                                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                                modifier = Modifier.size(20.dp)
                                            )
                                        }
                                    }
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = "Belum Ada Riwayat Penilaian",
                                            style = MaterialTheme.typography.titleSmall,
                                            color = MaterialTheme.colorScheme.onSurface
                                        )
                                        Spacer(Modifier.height(2.dp))
                                        Text(
                                            text = "Tekan Mulai Penilaian Baru di atas untuk verifikasi 5 pilar pertama Anda.",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }
                        }
                        item {
                            FivePillarsOverviewCard()
                        }
                    } else {
                        if (!isWide && latestAssessment != null) {
                            item(key = "latest_summary_compact") {
                                LatestMaturitySummaryCard(
                                    latest = latestAssessment,
                                    previous = previousAssessment,
                                    totalAudits = assessments.size
                                )
                            }
                        }

                        items(assessments, key = { it.id }) { item ->
                            Box(modifier = Modifier.animateItem()) {
                                AssessmentHistoryRow(
                                    assessment = item,
                                    onClick = { onOpenAssessment(item) }
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

// =============================================================================
// KARTU RINGKASAN CTA, KEMATANGAN TERAKHIR & 5 PILAR SAKA
// =============================================================================

/**
 * Kartu aksi utama memulai penilaian yang dirancang ringkas agar tidak memenuhi layar ponsel.
 */
@Composable
private fun AssessmentStartCtaCard(
    questionCount: Int,
    onStartAssessment: () -> Unit,
    modifier: Modifier = Modifier
) {
    EnterpriseCard(
        modifier = modifier,
        containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.32f),
        borderColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.30f),
        contentPadding = PaddingValues(14.dp)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.25f)),
                modifier = Modifier.size(38.dp)
            ) {
                Image(
                    painter = painterResource(id = R.drawable.ic_launcher_art),
                    contentDescription = stringResource(R.string.brand_logo_content_desc),
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.clip(RoundedCornerShape(10.dp))
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = stringResource(R.string.brand_eyebrow),
                    style = TabularScoreStyle.copy(
                        fontSize = MaterialTheme.typography.labelSmall.fontSize,
                        color = MaterialTheme.colorScheme.primary
                    )
                )
                Text(
                    text = "Penilaian 5 Pilar ${stringResource(R.string.brand_display_name)}",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface
                )
            }
        }
        Spacer(Modifier.height(8.dp))
        Text(
            text = "$questionCount butir audit lintas 5 domain keamanan informasi untuk mengukur skor kematangan & rekomendasi.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Spacer(Modifier.height(12.dp))
        Button(
            onClick = onStartAssessment,
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .testTag("start_assessment_button")
        ) {
            Icon(
                imageVector = Icons.Outlined.PlayArrow,
                contentDescription = null,
                modifier = Modifier.size(18.dp)
            )
            Spacer(Modifier.width(8.dp))
            Text("Mulai Penilaian Baru")
        }
    }
}

/**
 * Kartu ringkasan skor kematangan terakhir beserta tren dan pilar prioritas.
 */
@Composable
private fun LatestMaturitySummaryCard(
    latest: SecurityAssessment,
    previous: SecurityAssessment?,
    totalAudits: Int,
    modifier: Modifier = Modifier
) {
    val latestMaturity = MaturityLevel.fromString(latest.tingkat)
    val pillarInsights = ScoringEngine.analyzePillars(latest.skorDomain)
    var animTriggered by remember(latest.id) { mutableStateOf(false) }
    LaunchedEffect(latest.id) { animTriggered = true }
    val animatedLatestScore by animateFloatAsState(
        targetValue = if (animTriggered) latest.skorTotal.toFloat() else 0f,
        animationSpec = tween(durationMillis = 550, easing = FastOutSlowInEasing),
        label = "latestScoreCount"
    )
    val auditColors = LocalAuditColors.current
    val scoreColor = when (latestMaturity) {
        MaturityLevel.TINGGI -> auditColors.tinggiText
        MaturityLevel.SEDANG -> auditColors.sedangText
        MaturityLevel.RENDAH -> auditColors.rendahText
    }

    EnterpriseCard(
        modifier = modifier,
        contentPadding = PaddingValues(14.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.Top
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "KEMATANGAN TERAKHIR",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(Modifier.height(2.dp))
                Row(verticalAlignment = Alignment.Bottom) {
                    Text(
                        text = ScoringEngine.formatScore(animatedLatestScore.toDouble()),
                        style = TabularScoreStyle.copy(
                            fontSize = MaterialTheme.typography.headlineSmall.fontSize,
                            color = scoreColor
                        )
                    )
                    Text(
                        text = " / 100",
                        style = TabularScoreStyle.copy(
                            fontSize = MaterialTheme.typography.labelLarge.fontSize,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        ),
                        modifier = Modifier.padding(bottom = 2.dp)
                    )
                }
            }
            MaturityBadge(level = latestMaturity)
        }

        if (previous != null) {
            val delta = latest.skorTotal - previous.skorTotal
            val (trendIcon, trendColor, trendText) = when {
                delta > 0.05 -> Triple(
                    Icons.Outlined.TrendingUp,
                    auditColors.tinggiText,
                    "+${ScoringEngine.formatScore(delta)} poin dari audit sebelumnya"
                )
                delta < -0.05 -> Triple(
                    Icons.Outlined.TrendingDown,
                    auditColors.rendahText,
                    "-${ScoringEngine.formatScore(-delta)} poin dari audit sebelumnya"
                )
                else -> Triple(
                    Icons.Outlined.TrendingFlat,
                    MaterialTheme.colorScheme.onSurfaceVariant,
                    "Stabil dibanding audit sebelumnya"
                )
            }
            Spacer(Modifier.height(6.dp))
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Icon(
                    imageVector = trendIcon,
                    contentDescription = null,
                    tint = trendColor,
                    modifier = Modifier.size(15.dp)
                )
                Text(
                    text = trendText,
                    style = MaterialTheme.typography.bodySmall,
                    color = trendColor
                )
            }
        }

        Spacer(Modifier.height(10.dp))
        HorizontalDivider(color = auditColors.border)
        Spacer(Modifier.height(8.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "Pilar Prioritas",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = pillarInsights?.let {
                        "${it.weakest.domainName} (${ScoringEngine.formatScore(it.weakest.score)}%)"
                    } ?: "Semua pilar terukur",
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Spacer(Modifier.width(12.dp))
            Column(horizontalAlignment = Alignment.End) {
                Text(
                    text = "Total Audit",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = "$totalAudits Kali",
                    style = TabularScoreStyle.copy(
                        fontSize = MaterialTheme.typography.bodySmall.fontSize,
                        color = MaterialTheme.colorScheme.primary
                    )
                )
            }
        }
    }
}

/**
 * Menampilkan ringkasan 5 pilar SAKA ISO/IEC 27001 agar pengguna memahami ruang lingkup penilaian sejak awal.
 */
@Composable
private fun FivePillarsOverviewCard() {
    val auditColors = LocalAuditColors.current
    EnterpriseCard(contentPadding = PaddingValues(14.dp)) {
        Text(
            text = "5 Pilar Kontrol VERISAKA",
            style = MaterialTheme.typography.titleSmall,
            color = MaterialTheme.colorScheme.onSurface
        )
        Spacer(Modifier.height(2.dp))
        Text(
            text = "Setiap pilar menopang struktur keamanan informasi organisasi secara setara.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Spacer(Modifier.height(10.dp))
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            SecurityDomain.entries.forEachIndexed { index, domain ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.7f),
                        modifier = Modifier.size(28.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text(
                                text = "${domain.id}",
                                style = TabularScoreStyle.copy(
                                    fontSize = MaterialTheme.typography.labelMedium.fontSize,
                                    color = MaterialTheme.colorScheme.primary
                                )
                            )
                        }
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = domain.nama,
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.Medium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        Text(
                            text = domain.subtitle,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                if (index < SecurityDomain.entries.lastIndex) {
                    HorizontalDivider(color = auditColors.border)
                }
            }
        }
    }
}

/**
 * Chip peran akun (Admin / Pengguna) yang digunakan ulang di Dashboard dan Panel Admin.
 */
@Composable
internal fun RoleChip(
    isAdmin: Boolean,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(6.dp),
        color = if (isAdmin) {
            MaterialTheme.colorScheme.primaryContainer
        } else {
            MaterialTheme.colorScheme.surfaceVariant
        }
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            if (isAdmin) {
                Icon(
                    imageVector = Icons.Outlined.AdminPanelSettings,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = Modifier.size(13.dp)
                )
            }
            Text(
                text = if (isAdmin) "Admin" else "Pengguna",
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.SemiBold,
                color = if (isAdmin) {
                    MaterialTheme.colorScheme.onPrimaryContainer
                } else {
                    MaterialTheme.colorScheme.onSurfaceVariant
                }
            )
        }
    }
}

// =============================================================================
// ITEM DAFTAR RIWAYAT PENILAIAN
// =============================================================================

/**
 * Kartu satu baris riwayat penilaian yang menampilkan waktu/label, skor total, badge tingkat kematangan,
 * serta tombol hapus opsional saat dipakai kembali di tampilan administratif.
 */
@Composable
fun AssessmentHistoryRow(
    assessment: SecurityAssessment,
    onClick: () -> Unit,
    subtitleOverride: String? = null,
    onDelete: (() -> Unit)? = null
) {
    val level = MaturityLevel.fromString(assessment.tingkat)
    EnterpriseCard(
        onClick = onClick,
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
        modifier = Modifier.testTag("history_item_${assessment.id}")
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = subtitleOverride ?: ScoringEngine.formatTimestamp(assessment.createdAt),
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.height(4.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = "Skor ${ScoringEngine.formatScore(assessment.skorTotal)}",
                        style = TabularScoreStyle.copy(
                            fontSize = MaterialTheme.typography.bodyMedium.fontSize,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    )
                    MaturityBadge(level = level)
                }
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (onDelete != null) {
                    IconButton(
                        onClick = onDelete,
                        modifier = Modifier
                            .size(48.dp)
                            .testTag("delete_assessment_${assessment.id}")
                    ) {
                        Icon(
                            imageVector = Icons.Outlined.DeleteOutline,
                            contentDescription = "Hapus hasil penilaian",
                            tint = MaterialTheme.colorScheme.error
                        )
                    }
                }
                Icon(
                    imageVector = Icons.AutoMirrored.Outlined.ArrowForward,
                    contentDescription = "Lihat detail hasil penilaian",
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(18.dp)
                )
            }
        }
    }
}
