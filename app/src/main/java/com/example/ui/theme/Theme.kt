package com.example.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/**
 * Token warna semantik khusus audit (garis batas halus serta pasangan warna teks/kontainer
 * untuk tingkat kematangan Tinggi, Sedang, dan Rendah) yang tersedia lewat [LocalAuditColors].
 */
@Immutable
data class AuditSemanticColors(
    val border: Color,
    val tinggiText: Color,
    val tinggiContainer: Color,
    val sedangText: Color,
    val sedangContainer: Color,
    val rendahText: Color,
    val rendahContainer: Color
)

private val LightSemanticColors = AuditSemanticColors(
    border = LightBorder,
    tinggiText = EmeraldLight,
    tinggiContainer = EmeraldContainerLight,
    sedangText = AmberLight,
    sedangContainer = AmberContainerLight,
    rendahText = RoseLight,
    rendahContainer = RoseContainerLight
)

private val DarkSemanticColors = AuditSemanticColors(
    border = DarkBorder,
    tinggiText = EmeraldDark,
    tinggiContainer = EmeraldContainerDark,
    sedangText = AmberDark,
    sedangContainer = AmberContainerDark,
    rendahText = RoseDark,
    rendahContainer = RoseContainerDark
)

val LocalAuditColors = staticCompositionLocalOf { LightSemanticColors }

private val LightColorScheme = lightColorScheme(
    primary = LightPrimary,
    onPrimary = Color.White,
    primaryContainer = LightPrimaryContainer,
    onPrimaryContainer = LightOnPrimaryContainer,
    secondary = LightSecondary,
    onSecondary = Color.White,
    background = LightBackground,
    onBackground = LightTextPrimary,
    surface = LightSurface,
    onSurface = LightTextPrimary,
    surfaceVariant = LightSurfaceVariant,
    onSurfaceVariant = LightTextSecondary,
    outline = LightBorder,
    error = RoseLight,
    onError = Color.White,
    errorContainer = RoseContainerLight,
    onErrorContainer = RoseLight
)

private val DarkColorScheme = darkColorScheme(
    primary = DarkPrimary,
    onPrimary = Color(0xFF042F2E),
    primaryContainer = DarkPrimaryContainer,
    onPrimaryContainer = DarkOnPrimaryContainer,
    secondary = DarkSecondary,
    onSecondary = Color(0xFF0F172A),
    background = DarkBackground,
    onBackground = DarkTextPrimary,
    surface = DarkSurface,
    onSurface = DarkTextPrimary,
    surfaceVariant = DarkSurfaceVariant,
    onSurfaceVariant = DarkTextSecondary,
    outline = DarkBorder,
    error = RoseDark,
    onError = Color(0xFF4C0519),
    errorContainer = RoseContainerDark,
    onErrorContainer = RoseContainerLight
)

private val AuditShapes = Shapes(
    small = RoundedCornerShape(8.dp),
    medium = RoundedCornerShape(12.dp),
    large = RoundedCornerShape(16.dp)
)

/**
 * Tema Material 3 utama VERISAKA yang menyuntikkan palet terang/gelap, tipografi,
 * bentuk sudut, dan token warna semantik [LocalAuditColors] ke seluruh pohon Compose.
 */
@Composable
fun AuditKeamananTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    val colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme
    val semanticColors = if (darkTheme) DarkSemanticColors else LightSemanticColors

    CompositionLocalProvider(LocalAuditColors provides semanticColors) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = AuditTypography,
            shapes = AuditShapes,
            content = content
        )
    }
}
