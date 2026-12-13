package app.pulsescrap.android.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import app.pulsescrap.android.R

/**
 * 네이티브 화면의 테마. 색·모양은 Tokens.kt(= src/styles/tokens.css, NAT-T1)에서만 가져온다.
 * 화면 대부분은 웹이 그리고, 여기 테마는 공유·읽는 중 시트 같은 네이티브 전용 화면에만 쓴다.
 */
val Pretendard = FontFamily(
    Font(R.font.pretendard_regular, FontWeight.Normal),
    Font(R.font.pretendard_medium, FontWeight.Medium),
    Font(R.font.pretendard_semibold, FontWeight.SemiBold),
    Font(R.font.pretendard_bold, FontWeight.Bold),
)

private val colors = lightColorScheme(
    primary = ScrapTokens.Colors.Primary,
    onPrimary = ScrapTokens.Colors.OnPrimary,
    primaryContainer = ScrapTokens.Colors.PrimaryWeak,
    onPrimaryContainer = ScrapTokens.Colors.Primary,
    background = ScrapTokens.Colors.Bg,
    onBackground = ScrapTokens.Colors.Text,
    surface = ScrapTokens.Colors.Surface,
    onSurface = ScrapTokens.Colors.Text,
    surfaceVariant = ScrapTokens.Colors.Bg,
    onSurfaceVariant = ScrapTokens.Colors.Sub,
    outline = ScrapTokens.Colors.Line,
    outlineVariant = ScrapTokens.Colors.Line,
    error = ScrapTokens.Colors.Drop,
)

private fun TextStyle.pretendard() = copy(fontFamily = Pretendard)

private val typography = Typography().run {
    Typography(
        displayLarge = displayLarge.pretendard(), displayMedium = displayMedium.pretendard(), displaySmall = displaySmall.pretendard(),
        headlineLarge = headlineLarge.pretendard(), headlineMedium = headlineMedium.pretendard(), headlineSmall = headlineSmall.pretendard(),
        titleLarge = titleLarge.pretendard().copy(fontWeight = FontWeight.Bold), titleMedium = titleMedium.pretendard().copy(fontWeight = FontWeight.SemiBold),
        titleSmall = titleSmall.pretendard(), bodyLarge = bodyLarge.pretendard(), bodyMedium = bodyMedium.pretendard(), bodySmall = bodySmall.pretendard(),
        labelLarge = labelLarge.pretendard().copy(fontWeight = FontWeight.SemiBold), labelMedium = labelMedium.pretendard(), labelSmall = labelSmall.pretendard(),
    )
}

private val shapes = Shapes(
    small = RoundedCornerShape(ScrapTokens.Dimens.RadiusInput),
    medium = RoundedCornerShape(ScrapTokens.Dimens.RadiusInput),
    large = RoundedCornerShape(ScrapTokens.Dimens.RadiusCard),
    extraLarge = RoundedCornerShape(ScrapTokens.Dimens.RadiusCard),
)

@Composable
fun ScrapTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = colors, typography = typography, shapes = shapes, content = content)
}
