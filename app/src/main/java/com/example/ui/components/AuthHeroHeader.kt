/**
 * Komponen header visual halaman autentikasi dengan ikon vektor perisai dinamis
 * yang otomatis menyesuaikan tema terang maupun gelap tanpa latar kotak statis.
 */
package com.example.ui.components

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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.VerifiedUser
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.unit.dp
import com.example.ui.theme.LocalAuditColors

/**
 * Menampilkan kartu sambutan berikon perisai vektor dinamis yang menyatu dengan tema sistem.
 *
 * @param modifier Pengubah tata letak opsional untuk kartu header.
 */
@Composable
fun AuthHeroHeader(modifier: Modifier = Modifier) {
    val colorScheme = MaterialTheme.colorScheme
    val auditColors = LocalAuditColors.current
    val gridColor = colorScheme.primary.copy(alpha = 0.08f)
    val accentGlow = colorScheme.primary.copy(alpha = 0.14f)

    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.medium,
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
                            colorScheme.primaryContainer.copy(alpha = 0.35f),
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
                    .padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    Surface(
                        shape = CircleShape,
                        color = colorScheme.primaryContainer,
                        border = BorderStroke(1.dp, colorScheme.primary.copy(alpha = 0.35f)),
                        modifier = Modifier.size(56.dp)
                    ) {
                        Box(
                            modifier = Modifier.fillMaxSize(),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Outlined.VerifiedUser,
                                contentDescription = "Perisai Keamanan Informasi",
                                tint = colorScheme.primary,
                                modifier = Modifier.size(30.dp)
                            )
                        }
                    }

                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "AUDIT KEAMANAN INFORMASI",
                            style = MaterialTheme.typography.labelMedium,
                            color = colorScheme.primary
                        )
                        Spacer(Modifier.height(2.dp))
                        Text(
                            text = "Security Maturity Assessment",
                            style = MaterialTheme.typography.titleLarge,
                            color = colorScheme.onSurface
                        )
                    }
                }

                Text(
                    text = "Evaluasi 20 kontrol keamanan di 5 domain ISO/IEC 27001, dapatkan skor otomatis, rekomendasi perbaikan, dan laporan PDF siap audit.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = colorScheme.onSurfaceVariant
                )
            }
        }
    }
}
