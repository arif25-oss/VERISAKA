/**
 * Komponen header visual halaman autentikasi dengan emblem logo resmi VERISAKA
 * serta tombol interaktif menuju dialog filosofi VERI dan SAKA.
 */
package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Info
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.ui.theme.LocalAuditColors
import com.example.ui.theme.TabularScoreStyle

/**
 * Menampilkan kartu sambutan berlogo VERISAKA dengan tagline 5 pilar keamanan informasi
 * dan tombol untuk membuka dialog filosofi Tentang VERISAKA.
 *
 * @param modifier Pengubah tata letak opsional untuk kartu header.
 */
@Composable
fun AuthHeroHeader(modifier: Modifier = Modifier) {
    val colorScheme = MaterialTheme.colorScheme
    val auditColors = LocalAuditColors.current
    var showAboutDialog by remember { mutableStateOf(false) }

    if (showAboutDialog) {
        AboutVerisakaDialog(onDismiss = { showAboutDialog = false })
    }

    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.large,
        color = colorScheme.surface,
        border = BorderStroke(1.dp, auditColors.border),
        tonalElevation = 0.dp
    ) {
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
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    border = BorderStroke(1.dp, auditColors.border),
                    modifier = Modifier.size(56.dp)
                ) {
                    Image(
                        painter = painterResource(id = R.drawable.ic_launcher_art),
                        contentDescription = stringResource(R.string.brand_logo_content_desc),
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.clip(RoundedCornerShape(14.dp))
                    )
                }

                Column(modifier = Modifier.weight(1f)) {
                    Surface(
                        shape = RoundedCornerShape(999.dp),
                        color = colorScheme.primaryContainer.copy(alpha = 0.7f),
                        border = BorderStroke(1.dp, colorScheme.primary.copy(alpha = 0.2f))
                    ) {
                        Text(
                            text = stringResource(R.string.brand_eyebrow),
                            style = TabularScoreStyle.copy(
                                fontSize = MaterialTheme.typography.labelSmall.fontSize,
                                color = colorScheme.primary
                            ),
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                        )
                    }
                    Spacer(Modifier.height(6.dp))
                    Text(
                        text = stringResource(R.string.brand_display_name),
                        style = MaterialTheme.typography.headlineSmall,
                        color = colorScheme.onSurface
                    )
                }
            }

            Text(
                text = stringResource(R.string.brand_tagline),
                style = MaterialTheme.typography.bodyMedium,
                color = colorScheme.onSurfaceVariant
            )

            TextButton(
                onClick = { showAboutDialog = true },
                contentPadding = PaddingValues(horizontal = 4.dp, vertical = 4.dp),
                modifier = Modifier
                    .heightIn(min = 48.dp)
                    .testTag("auth_about_verisaka_button")
            ) {
                Icon(
                    imageVector = Icons.Outlined.Info,
                    contentDescription = null,
                    modifier = Modifier.size(18.dp)
                )
                Spacer(Modifier.width(6.dp))
                Text(text = stringResource(R.string.about_verisaka_button))
            }
        }
    }
}
