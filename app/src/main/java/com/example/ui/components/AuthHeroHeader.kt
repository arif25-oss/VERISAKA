/**
 * Komponen header visual halaman autentikasi dengan ikon vektor perisai dinamis
 * yang otomatis menyesuaikan tema terang maupun gelap tanpa latar kotak statis.
 */
package com.example.ui.components

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.VerifiedUser
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.unit.dp
import com.example.ui.theme.LocalAuditColors
import com.example.ui.theme.TabularScoreStyle

/**
 * Menampilkan kartu sambutan berikon perisai vektor dinamis yang menyatu dengan tema sistem.
 *
 * @param modifier Pengubah tata letak opsional untuk kartu header.
 */
@Composable
fun AuthHeroHeader(modifier: Modifier = Modifier) {
    val colorScheme = MaterialTheme.colorScheme
    val auditColors = LocalAuditColors.current
    val gridColor = colorScheme.primary.copy(alpha = 0.07f)
    val accentGlow = colorScheme.primary.copy(alpha = 0.13f)

    val pulseTransition = rememberInfiniteTransition(label = "shieldPulse")
    val ringScale by pulseTransition.animateFloat(
        initialValue = 1f,
        targetValue = 1.07f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 3200, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "ringScale"
    )
    val ringAlpha by pulseTransition.animateFloat(
        initialValue = 0.45f,
        targetValue = 0.14f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 3200, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "ringAlpha"
    )

    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.large,
        color = colorScheme.surface,
        border = BorderStroke(1.dp, auditColors.border),
        tonalElevation = 0.dp
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .background(
                    Brush.linearGradient(
                        colors = listOf(
                            colorScheme.primaryContainer.copy(alpha = 0.38f),
                            colorScheme.surface
                        )
                    )
                )
        ) {
            // Pola garis grid keamanan halus yang menyesuaikan warna primary tema aktif
            Canvas(modifier = Modifier.matchParentSize()) {
                val step = 28.dp.toPx()
                var x = step
                while (x < size.width) {
                    drawLine(
                        color = gridColor,
                        start = Offset(x, 0f),
                        end = Offset(x, size.height),
                        strokeWidth = 1.dp.toPx()
                    )
                    x += step
                }
                var y = step
                while (y < size.height) {
                    drawLine(
                        color = gridColor,
                        start = Offset(0f, y),
                        end = Offset(size.width, y),
                        strokeWidth = 1.dp.toPx()
                    )
                    y += step
                }
                drawCircle(
                    color = accentGlow,
                    radius = size.height * 0.55f,
                    center = Offset(size.width * 0.92f, size.height * 0.2f)
                )
            }

            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    Box(
                        modifier = Modifier.size(60.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Surface(
                            shape = CircleShape,
                            color = colorScheme.primary.copy(alpha = 0.08f),
                            border = BorderStroke(1.dp, colorScheme.primary.copy(alpha = ringAlpha)),
                            modifier = Modifier
                                .fillMaxSize()
                                .graphicsLayer {
                                    scaleX = ringScale
                                    scaleY = ringScale
                                }
                        ) {}
                        Surface(
                            shape = CircleShape,
                            color = colorScheme.primaryContainer,
                            border = BorderStroke(1.dp, colorScheme.primary.copy(alpha = 0.35f)),
                            modifier = Modifier.size(50.dp)
                        ) {
                            Box(
                                modifier = Modifier.fillMaxSize(),
                                contentAlignment = Alignment.Center
                            ) {
                                Icon(
                                    imageVector = Icons.Outlined.VerifiedUser,
                                    contentDescription = "Perisai Keamanan Informasi",
                                    tint = colorScheme.primary,
                                    modifier = Modifier.size(27.dp)
                                )
                            }
                        }
                    }

                    Column(modifier = Modifier.weight(1f)) {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = colorScheme.primaryContainer.copy(alpha = 0.7f),
                            border = BorderStroke(1.dp, colorScheme.primary.copy(alpha = 0.2f))
                        ) {
                            Text(
                                text = "ISO/IEC 27001 · 5 DOMAIN",
                                style = TabularScoreStyle.copy(
                                    fontSize = MaterialTheme.typography.labelSmall.fontSize,
                                    color = colorScheme.primary
                                ),
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                            )
                        }
                        Spacer(Modifier.height(6.dp))
                        Text(
                            text = "Audit Keamanan Informasi",
                            style = MaterialTheme.typography.titleLarge,
                            color = colorScheme.onSurface
                        )
                    }
                }

                Text(
                    text = "Evaluasi 20 kontrol keamanan secara terstruktur, lihat skor kematangan, rekomendasi perbaikan, dan ekspor PDF siap audit.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = colorScheme.onSurfaceVariant
                )
            }
        }
    }
}
