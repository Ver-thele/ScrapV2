// 자동 생성 파일이에요. 고치지 말고 src/styles/tokens.css를 고친 뒤 npm run gen:android-tokens를 돌리세요.
package app.pulsescrap.android.ui.theme

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

data class TokenShadow(val x: Dp, val y: Dp, val blur: Dp, val color: Color)

object ScrapTokens {
    object Colors {
        val Bg = Color(0xFFFAFAF8)
        val Surface = Color(0xFFFFFFFF)
        val Thumb = Color(0xFFECEBE6)
        val Text = Color(0xFF161616)
        val Sub = Color(0xFF6B6A65)
        val Muted = Color(0xFF8F8E88)
        val Line = Color(0xFFE5E4DE)
        val Primary = Color(0xFFD9572B)
        val PrimaryStrong = Color(0xFFBF4A1F)
        val PrimaryText = Color(0xFFB5441C)
        val PrimaryWeak = Color(0xFFF7E7DF)
        val OnPrimary = Color(0xFFFFFFFF)
        val Buy = Color(0xFF2E7D5B)
        val Drop = Color(0xFFC23B22)
        val Star = Color(0xFFD9572B)
    }

    /** 시스템 다크 모드 */
    object DarkColors {
        val Bg = Color(0xFF141413)
        val Surface = Color(0xFF1C1C1A)
        val Thumb = Color(0xFF24231F)
        val Text = Color(0xFFF2F1EC)
        val Sub = Color(0xFFA5A49E)
        val Muted = Color(0xFF7C7B76)
        val Line = Color(0xFF2E2D2A)
        val Primary = Color(0xFFE8693D)
        val PrimaryStrong = Color(0xFFE8693D)
        val PrimaryText = Color(0xFFF0875F)
        val PrimaryWeak = Color(0xFF3A241B)
        val OnPrimary = Color(0xFF141413)
        val Buy = Color(0xFF5DBB8F)
        val Drop = Color(0xFFF0806A)
        val Star = Color(0xFFE8693D)
    }

    object Dimens {
        val RadiusCard = 4.dp
        val RadiusBtn = 6.dp
        val RadiusInput = 6.dp
        val RadiusChip = 4.dp
        val NavW = 220.dp
        val TabbarH = 64.dp
        val ComposerH = 64.dp
        val ComposerMax = 720.dp
        val ContentMax = 960.dp
        val Touch = 44.dp
    }

    object Shadows {
    }
}
