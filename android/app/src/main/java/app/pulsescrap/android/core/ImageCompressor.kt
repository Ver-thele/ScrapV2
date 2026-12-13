package app.pulsescrap.android.core

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import java.io.ByteArrayOutputStream

/**
 * 올리기 전에 이미지를 줄인다. 웹(SPEC §7.1)과 같은 기준: 긴 변 2000px, JPEG 품질 0.85, 3.5MB 이하.
 * Vercel 함수의 요청 본문 한도가 4.5MB다.
 */
object ImageCompressor {
    const val MAX_EDGE = 2000
    const val MAX_BYTES = 3_500_000
    const val START_QUALITY = 85

    /** 긴 변이 maxEdge를 넘으면 비율을 지켜 줄인 크기. 넘지 않으면 그대로. */
    fun targetSize(width: Int, height: Int, maxEdge: Int = MAX_EDGE): Pair<Int, Int> {
        val edge = maxOf(width, height)
        if (edge <= maxEdge || edge <= 0) return width to height
        val scale = maxEdge.toDouble() / edge
        return maxOf(1, Math.round(width * scale).toInt()) to maxOf(1, Math.round(height * scale).toInt())
    }

    /** 디코드할 때 메모리를 아끼는 2의 거듭제곱 샘플 크기(목표 크기보다 작아지지 않게). */
    fun sampleSize(width: Int, height: Int, maxEdge: Int = MAX_EDGE): Int {
        var sample = 1
        while (maxOf(width, height) / (sample * 2) >= maxEdge) sample *= 2
        return sample
    }

    fun compress(source: ByteArray): ByteArray? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(source, 0, source.size, bounds)
        if (bounds.outWidth <= 0) return null
        val opts = BitmapFactory.Options().apply { inSampleSize = sampleSize(bounds.outWidth, bounds.outHeight) }
        val decoded = BitmapFactory.decodeByteArray(source, 0, source.size, opts) ?: return null
        return compress(decoded)
    }

    fun compress(bitmap: Bitmap): ByteArray {
        val (w, h) = targetSize(bitmap.width, bitmap.height)
        val scaled = if (w == bitmap.width && h == bitmap.height) bitmap else Bitmap.createScaledBitmap(bitmap, w, h, true)
        var quality = START_QUALITY
        while (true) {
            val out = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.JPEG, quality, out)
            if (out.size() <= MAX_BYTES || quality <= 40) return out.toByteArray()
            quality -= 10
        }
    }
}
