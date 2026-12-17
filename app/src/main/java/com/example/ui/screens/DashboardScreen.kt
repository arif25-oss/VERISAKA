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
import androidx.compose.material.icons.automirrored.outlined.TrendingDown
import androidx.compose.material.icons.automirrored.outlined.TrendingFlat
import androidx.compose.material.icons.automirrored.outlined.TrendingUp
import androidx.compose.material.icons.outlined.AdminPanelSettings
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material.icons.outlined.PlayArrow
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

            // Bagian 2: Hero Banner & Kartu Ringkasan Skor Kematangan (selaras Web Mobile & Desktop)
            item(key = "dashboard_cta_section") {
                val activeUserName = (profileState as? UiState.Success)?.data?.nama?.ifBlank { "Pengguna Audit" }
                    ?: "Pengguna Audit"
                val totalAuditCount = assessmentsSuccess?.size ?: 0
                if (isWide) {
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
                                userName = activeUserName,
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
                                totalAudits = totalAuditCount,
                                questionCount = questionCount,
                                modifier = Modifier.fillMaxHeight()
                            )
                        }
                    }
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        AssessmentStartCtaCard(
                            userName = activeUserName,
                            questionCount = questionCount,
                            onStartAssessment = onStartAssessment
                        )
                        LatestMaturitySummaryCard(
                            latest = latestAssessment,
                            previous = previousAssessment,
                            totalAudits = totalAuditCount,
                            questionCount = questionCount
                        )
                    }
                }
            }

            // Kartu 5 Pilar Kontrol saat belum ada riwayat (posisi selaras Web Mobile)
            if (historyState is UiState.Success && historyState.data.isEmpty()) {
                item(key = "dashboard_five_pillars_empty") {
                    FivePillarsOverviewCard()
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
                            text = "Riwayat Penilaian Anda",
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
                                            text = "Mulai penilaian pertama Anda untuk melihat skor kematangan dan rekomendasi perbaikan.",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }
                        }
                    } else {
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
 * Hero Banner aksi utama memulai penilaian yang selaras dengan versi Web Mobile,
 * menampilkan sapaan pengguna, cakupan 5 pilar, serta tombol CTA Mulai Penilaian Baru.
 */
@Composable
private fun AssessmentStartCtaCard(
    userName: String,
    questionCount: Int,
    onStartAssessment: () -> Unit,
    modifier: Modifier = Modifier
) {
    EnterpriseCard(
        modifier = modifier,
        containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.30f),
        borderColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.28f),
        contentPadding = PaddingValues(16.dp)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(10.dp),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.25f)),
                modifier = Modifier.size(36.dp)
            ) {
                Image(
                    painter = painterResource(id = R.drawable.ic_launcher_art),
                    contentDescription = stringResource(R.string.brand_logo_content_desc),
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.clip(RoundedCornerShape(10.dp))
                )
            }
            Surface(
                shape = RoundedCornerShape(999.dp),
                color = MaterialTheme.colorScheme.primaryContainer
            ) {
                Text(
                    text = "VERISAKA · 5 PILAR SAKA",
                    style = TabularScoreStyle.copy(
                        fontSize = MaterialTheme.typography.labelSmall.fontSize,
                        color = MaterialTheme.colorScheme.onPrimaryContainer
                    ),
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                )
            }
        }
        Spacer(Modifier.height(10.dp))
        Text(
            text = "Halo, $userName",
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onSurface,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Spacer(Modifier.height(4.dp))
        Text(
            text = "Verifikasi $questionCount butir kontrol lintas 5 domain keamanan informasi dan terbitkan laporan PDF A4 bersegel SHA-256.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Spacer(Modifier.height(14.dp))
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
 * Kartu ringkasan 2 metrik (Skor Audit Terakhir + Total Riwayat Audit) beserta tren
 * dan Pilar Prioritas (Saka Terlemah) yang selaras dengan versi Web Mobile.
 */
@Composable
private fun LatestMaturitySummaryCard(
    latest: SecurityAssessment?,
    previous: SecurityAssessment?,
    totalAudits: Int,
    questionCount: Int,
    modifier: Modifier = Modifier
) {
    val latestMaturity = latest?.let { MaturityLevel.fromString(it.tingkat) }
    val pillarInsights = latest?.let { ScoringEngine.analyzePillars(it.skorDomain) }
    var animTriggered by remember(latest?.id) { mutableStateOf(false) }
    LaunchedEffect(latest?.id) { animTriggered = true }
    val animatedLatestScore by animateFloatAsState(
        targetValue = if (animTriggered && latest != null) latest.skorTotal.toFloat() else 0f,
        animationSpec = tween(durationMillis = 550, easing = FastOutSlowInEasing),
        label = "latestScoreCount"
    )
    val auditColors = LocalAuditColors.current
    val scoreColor = when (latestMaturity) {
        MaturityLevel.TINGGI -> auditColors.tinggiText
        MaturityLevel.SEDANG -> auditColors.sedangText
        MaturityLevel.RENDAH -> auditColors.rendahText
        null -> MaterialTheme.colorScheme.onSurfaceVariant
    }

    EnterpriseCard(
        modifier = modifier,
        contentPadding = PaddingValues(16.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.Top
        ) {
            // Metrik Kiri: Skor Audit Terakhir
            Column(modifier = Modifier.weight(1.25f)) {
                Text(
                    text = "Skor Audit Terakhir",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(Modifier.height(4.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = if (latest != null) "${ScoringEngine.formatScore(animatedLatestScore.toDouble())}%" else "—",
                        style = TabularScoreStyle.copy(
                            fontSize = MaterialTheme.typography.headlineSmall.fontSize,
                            color = scoreColor
                        )
                    )
                    if (latestMaturity != null) {
                        MaturityBadge(level = latestMaturity)
                    } else {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant
                        ) {
                            Text(
                                text = "Belum Ada Data",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                            )
                        }
                    }
                }
                if (latest != null && previous != null) {
                    val delta = latest.skorTotal - previous.skorTotal
                    val (trendIcon, trendColor, trendText) = when {
                        delta > 0.05 -> Triple(
                            Icons.AutoMirrored.Outlined.TrendingUp,
                            auditColors.tinggiText,
                            "+${ScoringEngine.formatScore(delta)} poin dibanding audit sebelumnya"
                        )
                        delta < -0.05 -> Triple(
                            Icons.AutoMirrored.Outlined.TrendingDown,
                            auditColors.rendahText,
                            "-${ScoringEngine.formatScore(-delta)} poin dibanding audit sebelumnya"
                        )
                        else -> Triple(
                            Icons.AutoMirrored.Outlined.TrendingFlat,
                            MaterialTheme.colorScheme.onSurfaceVariant,
                            "Stabil dibanding audit sebelumnya"
                        )
                    }
                    Spacer(Modifier.height(6.dp))
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(
                            imageVector = trendIcon,
                            contentDescription = null,
                            tint = trendColor,
                            modifier = Modifier.size(14.dp)
                        )
                        Text(
                            text = trendText,
                            style = MaterialTheme.typography.labelSmall,
                            color = trendColor
                        )
                    }
                }
            }

            // Metrik Kanan: Total Riwayat Audit
            Column(modifier = Modifier.weight(0.75f)) {
                Text(
                    text = "Total Riwayat Audit",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(Modifier.height(4.dp))
                Text(
                    text = "$totalAudits",
                    style = TabularScoreStyle.copy(
                        fontSize = MaterialTheme.typography.headlineSmall.fontSize,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                )
                Spacer(Modifier.height(2.dp))
                Text(
                    text = "$questionCount pertanyaan aktif",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        if (pillarInsights != null) {
            val weakestColor = when (MaturityLevel.fromScore(pillarInsights.weakest.score)) {
                MaturityLevel.TINGGI -> auditColors.tinggiText
                MaturityLevel.SEDANG -> auditColors.sedangText
                MaturityLevel.RENDAH -> auditColors.rendahText
            }
            Spacer(Modifier.height(10.dp))
            HorizontalDivider(color = auditColors.border)
            Spacer(Modifier.height(8.dp))
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Pilar Prioritas (Saka Terlemah):",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = "${pillarInsights.weakest.domainName} (${ScoringEngine.formatScore(pillarInsights.weakest.score)}%)",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Bold,
                    color = weakestColor,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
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
                    text = subtitleOverride ?: "Penilaian ${ScoringEngine.formatTimestamp(assessment.createdAt)}",
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.height(3.dp))
                Text(
                    text = "${assessment.userNama.ifBlank { "Pengguna" }} · ${assessment.answers.size} butir kontrol",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Spacer(Modifier.width(10.dp))
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = ScoringEngine.formatScore(assessment.skorTotal),
                    style = TabularScoreStyle.copy(
                        fontSize = MaterialTheme.typography.titleSmall.fontSize,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                )
                MaturityBadge(level = level)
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
