package app.pulsescrap.android.watch

import android.content.ContentUris
import android.content.Context
import android.net.Uri
import android.os.Build
import android.provider.MediaStore

/** MediaStore에서 기준 시각 이후의 새 스크린샷을 찾는다. */
object ScreenshotScanner {
    data class Shot(val id: Long, val uri: Uri, val displayName: String?, val takenAtMs: Long, val mimeType: String?)

    fun newShots(context: Context, sinceSec: Long): List<Shot> {
        val collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI
        val cols = buildList {
            add(MediaStore.Images.Media._ID)
            add(MediaStore.Images.Media.DISPLAY_NAME)
            add(MediaStore.Images.Media.DATE_ADDED)
            add(MediaStore.Images.Media.DATE_TAKEN)
            add(MediaStore.Images.Media.MIME_TYPE)
            if (Build.VERSION.SDK_INT >= 29) add(MediaStore.Images.Media.RELATIVE_PATH) else @Suppress("DEPRECATION") add(MediaStore.Images.Media.DATA)
        }.toTypedArray()
        val selection = buildString {
            append("${MediaStore.Images.Media.DATE_ADDED} >= ?")
            if (Build.VERSION.SDK_INT >= 29) append(" AND ${MediaStore.Images.Media.IS_PENDING} = 0")
        }
        val out = mutableListOf<Shot>()
        context.contentResolver.query(collection, cols, selection, arrayOf(sinceSec.toString()), "${MediaStore.Images.Media.DATE_ADDED} ASC")?.use { c ->
            val iId = c.getColumnIndexOrThrow(MediaStore.Images.Media._ID)
            val iName = c.getColumnIndexOrThrow(MediaStore.Images.Media.DISPLAY_NAME)
            val iAdded = c.getColumnIndexOrThrow(MediaStore.Images.Media.DATE_ADDED)
            val iTaken = c.getColumnIndexOrThrow(MediaStore.Images.Media.DATE_TAKEN)
            val iMime = c.getColumnIndexOrThrow(MediaStore.Images.Media.MIME_TYPE)
            val iPath = c.getColumnIndexOrThrow(cols.last())
            while (c.moveToNext()) {
                val name = c.getString(iName)
                val path = c.getString(iPath)
                val isShot = if (Build.VERSION.SDK_INT >= 29) ScreenshotRules.isScreenshot(path, null, name) else ScreenshotRules.isScreenshot(null, path, name)
                if (!isShot) continue
                val id = c.getLong(iId)
                val taken = c.getLong(iTaken).takeIf { it > 0 } ?: (c.getLong(iAdded) * 1000)
                out += Shot(id, ContentUris.withAppendedId(collection, id), name, taken, c.getString(iMime))
            }
        }
        return out
    }
}
