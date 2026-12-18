package app.pulsescrap.android.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.darkColorScheme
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

/**
 * 웹과 같은 색 역할. primary = 흰(다크는 검은) 글자를 얹는 버튼 색(primary-strong), tertiary = 점·진행 표시 같은 포인트(primary).
 * surfaceVariant = 사진 자리(thumb), outline = 1px 헤어라인(line).
 */
private val lightColors = lightColorScheme(
    primary = ScrapTokens.Colors.PrimaryStrong,
    onPrimary = ScrapTokens.Colors.OnPrimary,
    primaryContainer = ScrapTokens.Colors.PrimaryWeak,
    onPrimaryContainer = ScrapTokens.Colors.PrimaryText,
    tertiary = ScrapTokens.Colors.Primary,
    background = ScrapTokens.Colors.Bg,
    onBackground = ScrapTokens.Colors.Text,
    surface = ScrapTokens.Colors.Surface,
    onSurface = ScrapTokens.Colors.Text,
    surfaceVariant = ScrapTokens.Colors.Thumb,
    onSurfaceVariant = ScrapTokens.Colors.Sub,
    outline = ScrapTokens.Colors.Line,
    outlineVariant = ScrapTokens.Colors.Line,
    error = ScrapTokens.Colors.Drop,
)

private val darkColors = darkColorScheme(
    primary = ScrapTokens.DarkColors.PrimaryStrong,
    onPrimary = ScrapTokens.DarkColors.OnPrimary,
    primaryContainer = ScrapTokens.DarkColors.PrimaryWeak,
    onPrimaryContainer = ScrapTokens.DarkColors.PrimaryText,
    tertiary = ScrapTokens.DarkColors.Primary,
    background = ScrapTokens.DarkColors.Bg,
    onBackground = ScrapTokens.DarkColors.Text,
    surface = ScrapTokens.DarkColors.Surface,
    onSurface = ScrapTokens.DarkColors.Text,
    surfaceVariant = ScrapTokens.DarkColors.Thumb,
    onSurfaceVariant = ScrapTokens.DarkColors.Sub,
    outline = ScrapTokens.DarkColors.Line,
    outlineVariant = ScrapTokens.DarkColors.Line,
    error = ScrapTokens.DarkColors.Drop,
)

private fun TextStyle.pretendard() = copy(fontFamily = Pretendard)

private val typography = Typography().run {
    Typography(
        displayLarge = displayLarge.pretendard(), displayMedium = displayMedium.pretendard(), displaySmall = displaySmall.pretendard(),
        headlineLarge = headlineLarge.pretendard(), headlineMedium = headlineMedium.pretendard(), headlineSmall = headlineSmall.pretendard(),
        titleLarge = titleLarge.pretendard().copy(fontWeight = FontWeight.Bold), titleMedium = titleMedium.pretendard().copy(fontWeight = FontWeight.Bold),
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
    // 다크는 시스템 설정을 따른다(웹의 prefers-color-scheme과 같다)
    MaterialTheme(colorScheme = if (isSystemInDarkTheme()) darkColors else lightColors, typography = typography, shapes = shapes, content = content)
}
