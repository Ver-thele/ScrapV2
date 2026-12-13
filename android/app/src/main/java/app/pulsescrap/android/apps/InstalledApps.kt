package app.pulsescrap.android.apps

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.util.Base64
import java.io.ByteArrayOutputStream

/** 런처에 뜨는 앱 목록(앱 고르기·파일 이름 판정용). `<queries>`의 LAUNCHER 인텐트로만 본다. */
object InstalledApps {
    data class App(val packageName: String, val label: String, val shopping: Boolean)

    private fun launchables(context: Context): List<ResolveInfo> {
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        return context.packageManager.query(intent)
    }

    fun list(context: Context): List<App> {
        val pm = context.packageManager
        return launchables(context)
            .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }
            .filter { it.first != context.packageName }
            .distinctBy { it.first }
            .map { (pkg, label) -> App(pkg, label, KnownShoppingApps.isShopping(pkg)) }
            .sortedWith(compareByDescending<App> { it.shopping }.thenBy { it.label })
    }

    /** 패키지 → 앱 이름. only가 있으면 그 패키지만. */
    fun labels(context: Context, only: Set<String>?): Map<String, String> {
        val pm = context.packageManager
        return launchables(context)
            .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }
            .filter { only == null || it.first in only }
            .toMap()
    }

    /** 홈 화면 앱(스크린샷 판정에서 뺀다) */
    fun launcherPackages(context: Context): Set<String> {
        val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
        return context.packageManager.query(intent)
            .map { it.activityInfo.packageName }
            .toSet()
    }

    /** 앱 고르기 화면용 작은 아이콘(data URL, PNG 64px) */
    fun iconDataUrl(context: Context, packageName: String, sizePx: Int = 64): String? = try {
        val d = context.packageManager.getApplicationIcon(packageName)
        val bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
        d.setBounds(0, 0, sizePx, sizePx)
        d.draw(Canvas(bmp))
        val out = ByteArrayOutputStream()
        bmp.compress(Bitmap.CompressFormat.PNG, 100, out)
        "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
    } catch (_: Exception) {
        null
    }
}

private fun PackageManager.query(intent: Intent): List<ResolveInfo> =
    if (android.os.Build.VERSION.SDK_INT >= 33) {
        queryIntentActivities(intent, PackageManager.ResolveInfoFlags.of(0L))
    } else {
        @Suppress("DEPRECATION")
        queryIntentActivities(intent, 0)
    }
