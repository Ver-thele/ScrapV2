// 자동 생성 파일이에요. 고치지 말고 src/styles/tokens.css를 고친 뒤 npm run gen:android-tokens를 돌리세요.
package app.pulsescrap.android.ui.theme

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

data class TokenShadow(val x: Dp, val y: Dp, val blur: Dp, val color: Color)

object ScrapTokens {
    object Colors {
        val Bg = Color(0xFFF5F6F8)
        val Surface = Color(0xFFFFFFFF)
        val Text = Color(0xFF191F28)
        val Sub = Color(0xFF6B7684)
        val Muted = Color(0xFFADB5BD)
        val Line = Color(0xFFE9ECEF)
        val Primary = Color(0xFF6C5CE7)
        val PrimaryWeak = Color(0xFFEFEDFD)
        val OnPrimary = Color(0xFFFFFFFF)
        val Buy = Color(0xFF2F6BFF)
        val Drop = Color(0xFFF04452)
        val Star = Color(0xFFFFB020)
        val CatTop = Color(0xFF6C5CE7)
        val CatBottom = Color(0xFF2F6BFF)
        val CatOuter = Color(0xFF00A37A)
        val CatDress = Color(0xFFE8579A)
        val CatShoes = Color(0xFFFF8A3D)
        val CatBag = Color(0xFF8D6E63)
        val CatAcc = Color(0xFFFFB020)
        val CatEtc = Color(0xFF868E96)
    }

    object Dimens {
        val RadiusCard = 20.dp
        val RadiusBtn = 999.dp
        val RadiusInput = 14.dp
        val NavW = 220.dp
        val TabbarH = 64.dp
        val ComposerH = 64.dp
        val ComposerMax = 720.dp
        val ContentMax = 960.dp
        val Touch = 44.dp
    }

    object Shadows {
        val Shadow = TokenShadow(0.dp, 2.dp, 12.dp, Color(0x0F191F28))
        val ShadowRaised = TokenShadow(0.dp, 6.dp, 24.dp, Color(0x1F191F28))
    }
}
