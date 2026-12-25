// 자동 생성 파일이에요. 고치지 말고 src/styles/tokens.css를 고친 뒤 npm run gen:android-tokens를 돌리세요.
package app.pulsescrap.android.ui.theme

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

data class TokenShadow(val x: Dp, val y: Dp, val blur: Dp, val color: Color)

object ScrapTokens {
    object Colors {
        val Bg = Color(0xFFF2F4F6)
        val Surface = Color(0xFFFFFFFF)
        val Thumb = Color(0xFFE9ECEF)
        val Text = Color(0xFF191F28)
        val Sub = Color(0xFF4E5968)
        val Muted = Color(0xFF636E7B)
        val Line = Color(0xFFE5E8EB)
        val Primary = Color(0xFF2F6FED)
        val PrimaryStrong = Color(0xFF2862D9)
        val PrimaryText = Color(0xFF2558C4)
        val PrimaryWeak = Color(0xFFEAF0FD)
        val OnPrimary = Color(0xFFFFFFFF)
        val Buy = Color(0xFF12805A)
        val Drop = Color(0xFFD92B3A)
        val Star = Color(0xFF2F6FED)
        val QrFg = Color(0xFF191F28)
        val QrBg = Color(0xFFFFFFFF)
    }

    /** 시스템 다크 모드 */
    object DarkColors {
        val Bg = Color(0xFF101214)
        val Surface = Color(0xFF1B1E22)
        val Thumb = Color(0xFF2A2E33)
        val Text = Color(0xFFECEEF1)
        val Sub = Color(0xFFA9B1BB)
        val Muted = Color(0xFF868E99)
        val Line = Color(0xFF2A2E33)
        val Primary = Color(0xFF5B8DF5)
        val PrimaryStrong = Color(0xFF5B8DF5)
        val PrimaryText = Color(0xFF8FB4FF)
        val PrimaryWeak = Color(0xFF1C2943)
        val OnPrimary = Color(0xFF101214)
        val Buy = Color(0xFF4CC38A)
        val Drop = Color(0xFFFF6B76)
        val Star = Color(0xFF5B8DF5)
        val QrFg = Color(0xFF191F28)
        val QrBg = Color(0xFFFFFFFF)
    }

    object Dimens {
        val RadiusCard = 12.dp
        val RadiusBtn = 10.dp
        val RadiusInput = 10.dp
        val RadiusChip = 999.dp
        val RadiusSheet = 20.dp
        val RadiusThumb = 8.dp
        val RadiusBadge = 6.dp
        val NavW = 220.dp
        val TabbarH = 64.dp
        val ComposerH = 64.dp
        val ComposerMax = 720.dp
        val ContentMax = 1080.dp
        val Touch = 44.dp
    }

    object Shadows {
        val ShadowRaised = TokenShadow(0.dp, 4.dp, 16.dp, Color(0x1400143C))
    }
}
