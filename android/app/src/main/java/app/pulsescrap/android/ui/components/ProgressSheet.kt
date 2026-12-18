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
 * 공유 받기·읽는 중 진행 시트. 웹과 같은 M7 '쿨톤 쇼핑앱' 모양: 선 없이 흰 면, 위 모서리 RadiusSheet,
 * 블루 버튼, 보조 버튼은 회색 면. 색은 MaterialTheme(=ScrapTheme, 다크는 시스템 설정)에서 가져온다.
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
                .background(MaterialTheme.colorScheme.surface, RoundedCornerShape(topStart = ScrapTokens.Dimens.RadiusSheet, topEnd = ScrapTokens.Dimens.RadiusSheet))
                .clickable(interactionSource = noRipple, indication = null) {}
                .navigationBarsPadding()
                .padding(horizontal = 24.dp, vertical = 24.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Box(
                    Modifier.size(ScrapTokens.Dimens.Touch).background(
                        if (content.tone == SheetContent.Tone.ERROR) MaterialTheme.colorScheme.surfaceVariant else MaterialTheme.colorScheme.primaryContainer,
                        RoundedCornerShape(ScrapTokens.Dimens.RadiusCard),
                    ),
                    contentAlignment = Alignment.Center,
                ) {
                    if (content.working) {
                        CircularProgressIndicator(Modifier.size(22.dp), color = MaterialTheme.colorScheme.tertiary, strokeWidth = 2.dp)
                    } else {
                        Icon(
                            painterResource(R.drawable.ic_notification),
                            contentDescription = null,
                            tint = if (content.tone == SheetContent.Tone.ERROR) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.tertiary,
                            modifier = Modifier.size(22.dp),
                        )
                    }
                }
                Text(content.title, style = MaterialTheme.typography.titleMedium, color = MaterialTheme.colorScheme.onSurface)
            }
            content.body?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant) }
            if (content.primary != null || content.secondary != null) {
                Spacer(Modifier.size(4.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End)) {
                    content.secondary?.let { (label, action) ->
                        Button(
                            onClick = action,
                            modifier = Modifier.heightIn(min = ScrapTokens.Dimens.Touch),
                            shape = RoundedCornerShape(ScrapTokens.Dimens.RadiusBtn),
                            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.background, contentColor = MaterialTheme.colorScheme.onSurface),
                        ) { Text(label) }
                    }
                    content.primary?.let { (label, action) ->
                        Button(
                            onClick = action,
                            modifier = Modifier.heightIn(min = ScrapTokens.Dimens.Touch),
                            shape = RoundedCornerShape(ScrapTokens.Dimens.RadiusBtn),
                            colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.primary, contentColor = MaterialTheme.colorScheme.onPrimary),
                        ) { Text(label) }
                    }
                }
            }
        }
    }
}
