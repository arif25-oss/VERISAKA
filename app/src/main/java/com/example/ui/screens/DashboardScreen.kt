package com.example.ui.screens

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.automirrored.outlined.Logout
import androidx.compose.material.icons.outlined.AdminPanelSettings
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material.icons.outlined.History
import androidx.compose.material.icons.outlined.PlayArrow
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material3.Button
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.ScoringEngine
import com.example.model.MaturityLevel
import com.example.model.SecurityAssessment
import com.example.model.UiState
import com.example.model.UserProfile
import com.example.ui.components.ConfirmActionDialog
import com.example.ui.components.EnterpriseCard
import com.example.ui.components.MaturityBadge
import com.example.ui.components.SectionErrorCard
import com.example.ui.components.SectionLoadingCard
import com.example.ui.theme.TabularScoreStyle

/**
 * Halaman utama Dashboard menampilkan identitas pengguna, tombol mulai penilaian baru,
 * ringkasan KPI skor terakhir, dan riwayat penilaian terisolasi.
 */
@Composable
fun DashboardScreen(
    profileState: UiState<UserProfile>,
    historyState: UiState<List<SecurityAssessment>>,
    questionCount: Int,
    onRetryProfile: () -> Unit,
    onRetryHistory: () -> Unit,
    onStartAssessment: () -> Unit,
    onOpenAssessment: (SecurityAssessment) -> Unit,
    onSignOut: () -> Unit
) {
    var showSignOutDialog by remember { mutableStateOf(false) }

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

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .widthIn(max = 840.dp),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // Bagian 1: Identitas Pengguna & Role Badge (terisolasi)
        item {
            when (profileState) {
                is UiState.Loading -> SectionLoadingCard("Memuat profil pengguna...")
                is UiState.Error -> SectionErrorCard(
                    title = "Gagal Memuat Profil",
                    message = profileState.message,
                    onRetry = onRetryProfile
                )
                is UiState.Success -> {
                    val profile = profileState.data
                    EnterpriseCard {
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
                                        style = MaterialTheme.typography.titleLarge,
                                        color = MaterialTheme.colorScheme.onSurface,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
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
                            IconButton(
                                onClick = { showSignOutDialog = true },
                                modifier = Modifier
                                    .size(48.dp)
                                    .testTag("sign_out_button")
                            ) {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Outlined.Logout,
                                    contentDescription = "Keluar dari akun",
                                    tint = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                        }
                    }
                }
            }
        }

        // Bagian 2: Kartu CTA Mulai Penilaian Baru
        item {
            EnterpriseCard(
                containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.42f),
                borderColor = MaterialTheme.colorScheme.primary.copy(alpha = 0.35f)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = MaterialTheme.colorScheme.primaryContainer,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.28f)),
                        modifier = Modifier.size(42.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = Icons.Outlined.Shield,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.size(22.dp)
                            )
                        }
                    }
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "STANDAR ISO/IEC 27001 · 5 DOMAIN",
                            style = TabularScoreStyle.copy(
                                fontSize = MaterialTheme.typography.labelSmall.fontSize,
                                color = MaterialTheme.colorScheme.primary
                            )
                        )
                        Text(
                            text = "Penilaian Kematangan Keamanan",
                            style = MaterialTheme.typography.titleMedium,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                }
                Spacer(Modifier.height(10.dp))
                Text(
                    text = "Jawab $questionCount pertanyaan terstruktur lintas 5 domain keamanan informasi untuk menghitung skor, tingkat kematangan, dan rekomendasi perbaikan.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Spacer(Modifier.height(16.dp))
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
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(Modifier.width(8.dp))
                    Text("Mulai Penilaian Baru")
                }
            }
        }

        // Bagian 3: Ringkasan KPI & Riwayat Penilaian (terisolasi)
        item {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.padding(top = 4.dp)
            ) {
                Icon(
                    imageVector = Icons.Outlined.History,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier.size(20.dp)
                )
                Text(
                    text = "Riwayat Penilaian Saya",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onBackground
                )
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
                        EnterpriseCard {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(14.dp)
                            ) {
                                Surface(
                                    shape = CircleShape,
                                    color = MaterialTheme.colorScheme.surfaceVariant,
                                    modifier = Modifier.size(44.dp)
                                ) {
                                    Box(contentAlignment = Alignment.Center) {
                                        Icon(
                                            imageVector = Icons.Outlined.History,
                                            contentDescription = null,
                                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                            modifier = Modifier.size(22.dp)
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
                                        text = "Tekan tombol Mulai Penilaian Baru di atas untuk melakukan audit keamanan pertama Anda.",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                    }
                } else {
                    val latest = assessments.first()
                    item {
                        var animTriggered by remember(latest.id) { mutableStateOf(false) }
                        LaunchedEffect(latest.id) { animTriggered = true }
                        val animatedLatestScore by animateFloatAsState(
                            targetValue = if (animTriggered) latest.skorTotal.toFloat() else 0f,
                            animationSpec = tween(durationMillis = 550, easing = FastOutSlowInEasing),
                            label = "latestScoreCount"
                        )

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            EnterpriseCard(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Skor Terakhir",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    text = "${ScoringEngine.formatScore(animatedLatestScore.toDouble())} / 100",
                                    style = TabularScoreStyle.copy(
                                        fontSize = MaterialTheme.typography.headlineSmall.fontSize,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                )
                            }
                            EnterpriseCard(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Total Audit",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                Spacer(Modifier.height(4.dp))
                                Text(
                                    text = "${assessments.size} Kali",
                                    style = TabularScoreStyle.copy(
                                        fontSize = MaterialTheme.typography.headlineSmall.fontSize,
                                        color = MaterialTheme.colorScheme.primary
                                    )
                                )
                            }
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

@Composable
private fun RoleChip(isAdmin: Boolean) {
    Surface(
        shape = RoundedCornerShape(6.dp),
        color = if (isAdmin) {
            MaterialTheme.colorScheme.primaryContainer
        } else {
            MaterialTheme.colorScheme.surfaceVariant
        }
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            if (isAdmin) {
                Icon(
                    imageVector = Icons.Outlined.AdminPanelSettings,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = Modifier.size(14.dp)
                )
            }
            Text(
                text = if (isAdmin) "Admin" else "Pengguna",
                style = MaterialTheme.typography.labelMedium,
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
                    modifier = Modifier.size(20.dp)
                )
            }
        }
    }
}
