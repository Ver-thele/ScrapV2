package app.pulsescrap.android.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import app.pulsescrap.android.R
import app.pulsescrap.android.ui.theme.ScrapTokens

/** 시트에 보일 내용. 문장은 해요체. */
data class SheetContent(
    val title: String,
    val body: String?,
    val working: Boolean,
    val tone: Tone = Tone.NEUTRAL,
    val primary: Pair<String, () -> Unit>? = null,
    val secondary: Pair<String, () -> Unit>? = null,
) {
    enum class Tone { NEUTRAL, SUCCESS, ERROR }
}

/**
 * 공유 받기·읽는 중 진행 시트. 웹의 카드(흰 면 + 옅은 그림자, 20px 모서리, pill 버튼)와 같은 모양이다.
 * 바깥(어두운 막)을 누르면 onDismiss.
 */
@Composable
fun ProgressSheet(content: SheetContent, onDismiss: () -> Unit) {
    val noRipple = remember { MutableInteractionSource() }
    Box(
        Modifier.fillMaxSize().clickable(interactionSource = noRipple, indication = null, onClick = onDismiss),
        contentAlignment = Alignment.BottomCenter,
    ) {
        Column(
            Modifier
                .widthIn(max = ScrapTokens.Dimens.ComposerMax)
                .fillMaxWidth()
                .shadow(ScrapTokens.Shadows.ShadowRaised.blur, RoundedCornerShape(topStart = ScrapTokens.Dimens.RadiusCard, topEnd = ScrapTokens.Dimens.RadiusCard), ambientColor = ScrapTokens.Shadows.ShadowRaised.color, spotColor = ScrapTokens.Shadows.ShadowRaised.color)
                .background(ScrapTokens.Colors.Surface, RoundedCornerShape(topStart = ScrapTokens.Dimens.RadiusCard, topEnd = ScrapTokens.Dimens.RadiusCard))
                .clickable(interactionSource = noRipple, indication = null) {}
                .navigationBarsPadding()
                .padding(horizontal = 24.dp, vertical = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(
                    Modifier.size(ScrapTokens.Dimens.Touch).background(
                        if (content.tone == SheetContent.Tone.ERROR) ScrapTokens.Colors.Bg else ScrapTokens.Colors.PrimaryWeak,
                        RoundedCornerShape(14.dp),
                    ),
                    contentAlignment = Alignment.Center,
                ) {
                    if (content.working) {
                        CircularProgressIndicator(Modifier.size(22.dp), color = ScrapTokens.Colors.Primary, strokeWidth = 2.5.dp)
                    } else {
                        Icon(
                            painterResource(R.drawable.ic_notification),
                            contentDescription = null,
                            tint = if (content.tone == SheetContent.Tone.ERROR) ScrapTokens.Colors.Drop else ScrapTokens.Colors.Primary,
                            modifier = Modifier.size(22.dp),
                        )
                    }
                }
                Text(content.title, style = MaterialTheme.typography.titleMedium, color = ScrapTokens.Colors.Text)
            }
            content.body?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = ScrapTokens.Colors.Sub) }
            if (content.primary != null || content.secondary != null) {
                Spacer(Modifier.size(4.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)) {
                    content.secondary?.let { (label, action) ->
                        Button(
                            onClick = action,
                            modifier = Modifier.heightIn(min = ScrapTokens.Dimens.Touch),
                            shape = RoundedCornerShape(ScrapTokens.Dimens.RadiusBtn),
                            colors = ButtonDefaults.buttonColors(containerColor = ScrapTokens.Colors.Bg, contentColor = ScrapTokens.Colors.Text),
                        ) { Text(label) }
                    }
                    content.primary?.let { (label, action) ->
                        Button(
                            onClick = action,
                            modifier = Modifier.heightIn(min = ScrapTokens.Dimens.Touch),
                            shape = RoundedCornerShape(ScrapTokens.Dimens.RadiusBtn),
                            colors = ButtonDefaults.buttonColors(containerColor = ScrapTokens.Colors.Primary, contentColor = ScrapTokens.Colors.OnPrimary),
                        ) { Text(label) }
                    }
                }
            }
        }
    }
}
