package com.example.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.ErrorOutline
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Shield
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.ScoringEngine
import com.example.model.MaturityLevel
import com.example.ui.theme.LocalAuditColors
import com.example.ui.theme.TabularScoreStyle
import kotlinx.coroutines.delay

// =============================================================================
// KARTU DASAR & BADGE STATUS KEMATANGAN
// =============================================================================

/**
 * Kartu berpermukaan datar dengan garis batas tipis bergaya Enterprise Security Audit
 * dan respons sentuhan taktil yang halus saat dapat diklik.
 */
@Composable
fun EnterpriseCard(
    modifier: Modifier = Modifier,
    containerColor: Color = MaterialTheme.colorScheme.surface,
    borderColor: Color = LocalAuditColors.current.border,
    contentPadding: PaddingValues = PaddingValues(16.dp),
    onClick: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    val animatedContainer by animateColorAsState(
        targetValue = containerColor,
        animationSpec = tween(durationMillis = 200),
        label = "cardContainer"
    )
    val animatedBorder by animateColorAsState(
        targetValue = borderColor,
        animationSpec = tween(durationMillis = 200),
        label = "cardBorder"
    )

    if (onClick != null) {
        val interactionSource = remember { MutableInteractionSource() }
        val isPressed by interactionSource.collectIsPressedAsState()
        val pressScale by animateFloatAsState(
            targetValue = if (isPressed) 0.985f else 1f,
            animationSpec = tween(durationMillis = 120, easing = FastOutSlowInEasing),
            label = "cardPressScale"
        )

        Surface(
            onClick = onClick,
            interactionSource = interactionSource,
            modifier = modifier
                .fillMaxWidth()
                .graphicsLayer {
                    scaleX = pressScale
                    scaleY = pressScale
                },
            shape = MaterialTheme.shapes.medium,
            color = animatedContainer,
            border = BorderStroke(1.dp, animatedBorder),
            tonalElevation = 0.dp,
            shadowElevation = 0.dp
        ) {
            Column(
                modifier = Modifier.padding(contentPadding),
                content = content
            )
        }
    } else {
        Surface(
            modifier = modifier.fillMaxWidth(),
            shape = MaterialTheme.shapes.medium,
            color = animatedContainer,
            border = BorderStroke(1.dp, animatedBorder),
            tonalElevation = 0.dp,
            shadowElevation = 0.dp
        ) {
            Column(
                modifier = Modifier.padding(contentPadding),
                content = content
            )
        }
    }
}

/**
 * Badge status tingkat kematangan (Rendah / Sedang / Tinggi) dengan warna semantik dan garis tepi halus.
 */
@Composable
fun MaturityBadge(
    level: MaturityLevel,
    modifier: Modifier = Modifier
) {
    val auditColors = LocalAuditColors.current
    val (bg, fg, icon) = when (level) {
        MaturityLevel.TINGGI -> Triple(
            auditColors.tinggiContainer,
            auditColors.tinggiText,
            Icons.Outlined.CheckCircle
        )
        MaturityLevel.SEDANG -> Triple(
            auditColors.sedangContainer,
            auditColors.sedangText,
            Icons.Outlined.WarningAmber
        )
        MaturityLevel.RENDAH -> Triple(
            auditColors.rendahContainer,
            auditColors.rendahText,
            Icons.Outlined.ErrorOutline
        )
    }

    Surface(
        modifier = modifier,
        shape = RoundedCornerShape(999.dp),
        color = bg,
        border = BorderStroke(1.dp, fg.copy(alpha = 0.25f))
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = fg,
                modifier = Modifier.size(15.dp)
            )
            Text(
                text = level.label,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.SemiBold,
                color = fg
            )
        }
    }
}

// =============================================================================
// STATUS ISOLASI ERROR & LOADING PER BAGIAN
// =============================================================================

/**
 * Kartu isolasi error untuk bagian tertentu tanpa memengaruhi fitur lain di halaman.
 */
@Composable
fun SectionErrorCard(
    title: String,
    message: String,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier
) {
    val auditColors = LocalAuditColors.current
    EnterpriseCard(
        modifier = modifier,
        containerColor = auditColors.rendahContainer.copy(alpha = 0.35f),
        borderColor = auditColors.rendahText.copy(alpha = 0.4f)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Icon(
                imageVector = Icons.Outlined.ErrorOutline,
                contentDescription = null,
                tint = auditColors.rendahText,
                modifier = Modifier.size(22.dp)
            )
            Text(
                text = title,
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onSurface
            )
        }
        Spacer(Modifier.height(6.dp))
        Text(
            text = message,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Spacer(Modifier.height(12.dp))
        OutlinedButton(
            onClick = onRetry,
            modifier = Modifier
                .heightIn(min = 48.dp)
                .testTag("retry_section_button")
        ) {
            Icon(
                imageVector = Icons.Outlined.Refresh,
                contentDescription = null,
                modifier = Modifier.size(18.dp)
            )
            Spacer(Modifier.width(8.dp))
            Text("Muat Ulang Bagian Ini")
        }
    }
}

/**
 * Kartu indikator loading ringkas agar pemuatan data suatu bagian tidak memblokir seluruh layar.
 */
@Composable
fun SectionLoadingCard(
    label: String,
    modifier: Modifier = Modifier
) {
    EnterpriseCard(modifier = modifier) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            CircularProgressIndicator(
                modifier = Modifier.size(22.dp),
                strokeWidth = 2.5.dp
            )
            Text(
                text = label,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

// =============================================================================
// VISUALISASI GRAFIK SKOR 5 PILAR DOMAIN
// =============================================================================

/**
 * Grafik perbandingan skor antar-domain menggunakan Compose Canvas dengan animasi bertahap,
 * urutan kanonis 5 pilar SAKA, serta garis ambang batas 40% dan 70%.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DomainBarChart(
    domainScores: Map<String, Double>,
    modifier: Modifier = Modifier
) {
    val auditColors = LocalAuditColors.current
    val trackColor = MaterialTheme.colorScheme.surfaceVariant
    val guideColor = MaterialTheme.colorScheme.outline
    val orderedScores = remember(domainScores) { ScoringEngine.orderDomainScores(domainScores) }

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        orderedScores.entries.forEachIndexed { index, (domainName, score) ->
            val level = MaturityLevel.fromScore(score)
            val barColor = when (level) {
                MaturityLevel.TINGGI -> auditColors.tinggiText
                MaturityLevel.SEDANG -> auditColors.sedangText
                MaturityLevel.RENDAH -> auditColors.rendahText
            }
            val targetFraction = (score.coerceIn(0.0, 100.0) / 100.0).toFloat()
            val animatedFraction = remember(domainName, targetFraction) { Animatable(0f) }

            LaunchedEffect(domainName, targetFraction) {
                animatedFraction.snapTo(0f)
                delay(index * 65L)
                animatedFraction.animateTo(
                    targetValue = targetFraction,
                    animationSpec = tween(durationMillis = 550, easing = FastOutSlowInEasing)
                )
            }

            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = domainName,
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = "${ScoringEngine.formatScore(score)}%",
                        style = TabularScoreStyle.copy(
                            fontSize = MaterialTheme.typography.titleSmall.fontSize,
                            color = barColor
                        )
                    )
                }

                Canvas(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(14.dp)
                ) {
                    val corner = CornerRadius(7.dp.toPx(), 7.dp.toPx())
                    drawRoundRect(
                        color = trackColor,
                        topLeft = Offset.Zero,
                        size = size,
                        cornerRadius = corner
                    )
                    val progressFraction = animatedFraction.value
                    val filledWidth = if (score > 0.0 && progressFraction > 0f) {
                        (size.width * progressFraction).coerceAtLeast(6.dp.toPx())
                    } else {
                        0f
                    }
                    if (filledWidth > 0f) {
                        drawRoundRect(
                            color = barColor,
                            topLeft = Offset.Zero,
                            size = Size(filledWidth.coerceAtMost(size.width), size.height),
                            cornerRadius = corner
                        )
                    }
                    // Garis ambang batas 40% (Sedang) dan 70% (Tinggi)
                    val dashEffect = PathEffect.dashPathEffect(floatArrayOf(6f, 4f), 0f)
                    val x40 = size.width * 0.4f
                    val x70 = size.width * 0.7f
                    drawLine(
                        color = guideColor,
                        start = Offset(x40, 0f),
                        end = Offset(x40, size.height),
                        strokeWidth = 1.dp.toPx(),
                        pathEffect = dashEffect
                    )
                    drawLine(
                        color = guideColor,
                        start = Offset(x70, 0f),
                        end = Offset(x70, size.height),
                        strokeWidth = 1.dp.toPx(),
                        pathEffect = dashEffect
                    )
                }
            }
        }

        // Legenda ambang kematangan yang membungkus otomatis pada layar sempit dan skala teks besar
        FlowRow(
            modifier = Modifier
                .fillMaxWidth()
                .padding(top = 2.dp),
            horizontalArrangement = Arrangement.spacedBy(14.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            LegendDot(color = auditColors.rendahText, text = "0–39 Rendah")
            LegendDot(color = auditColors.sedangText, text = "40–69 Sedang")
            LegendDot(color = auditColors.tinggiText, text = "70–100 Tinggi")
        }
    }
}

/**
 * Item legenda berbentuk titik warna dan keterangan rentang skor di bawah grafik domain.
 */
@Composable
private fun LegendDot(color: Color, text: String) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        Box(
            modifier = Modifier
                .size(8.dp)
                .background(color, CircleShape)
        )
        Text(
            text = text,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
}

// =============================================================================
// DIALOG KONFIRMASI & BANNER PERINGATAN INLINE
// =============================================================================

/**
 * Dialog konfirmasi generik untuk aksi penting atau destruktif (seperti hapus soal, hapus rekap, atau keluar akun).
 */
@Composable
fun ConfirmActionDialog(
    title: String,
    message: String,
    confirmLabel: String,
    isDestructive: Boolean = false,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = {
            Icon(
                imageVector = if (isDestructive) Icons.Outlined.WarningAmber else Icons.Outlined.Shield,
                contentDescription = null
            )
        },
        title = { Text(title) },
        text = { Text(message) },
        confirmButton = {
            Button(
                onClick = onConfirm,
                colors = if (isDestructive) {
                    ButtonDefaults.buttonColors(
                        containerColor = MaterialTheme.colorScheme.error,
                        contentColor = MaterialTheme.colorScheme.onError
                    )
                } else {
                    ButtonDefaults.buttonColors()
                },
                modifier = Modifier.heightIn(min = 48.dp)
            ) {
                Text(confirmLabel)
            }
        },
        dismissButton = {
            TextButton(
                onClick = onDismiss,
                modifier = Modifier.heightIn(min = 48.dp)
            ) {
                Text("Batal")
            }
        }
    )
}

/**
 * Banner peringatan inline datar tanpa kartu bersarang untuk menampilkan error validasi atau sinkronisasi.
 */
@Composable
fun InlineErrorBanner(
    message: String,
    modifier: Modifier = Modifier,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null
) {
    val auditColors = LocalAuditColors.current
    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(
                color = auditColors.rendahContainer.copy(alpha = 0.42f),
                shape = MaterialTheme.shapes.small
            )
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Row(
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                imageVector = Icons.Outlined.ErrorOutline,
                contentDescription = null,
                tint = auditColors.rendahText,
                modifier = Modifier
                    .padding(top = 1.dp)
                    .size(18.dp)
            )
            Text(
                text = message,
                style = MaterialTheme.typography.bodySmall,
                color = auditColors.rendahText,
                modifier = Modifier.weight(1f)
            )
        }
        if (actionLabel != null && onAction != null) {
            TextButton(
                onClick = onAction,
                modifier = Modifier.heightIn(min = 48.dp)
            ) {
                Text(actionLabel)
            }
        }
    }
}
