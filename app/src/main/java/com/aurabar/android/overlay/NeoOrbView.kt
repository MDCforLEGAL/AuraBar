package com.aurabar.android.overlay

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.os.Handler
import android.os.Looper
import android.view.MotionEvent
import android.view.View
import android.view.animation.DecelerateInterpolator
import android.view.animation.OvershootInterpolator
import com.aurabar.android.data.LiquidPreset
import kotlin.math.abs
import kotlin.math.min
import kotlin.random.Random

class NeoOrbView(context: Context) : View(context) {

    interface Listener {
        fun onNeoTap()
        fun onNeoDragStart()
        fun onNeoDrag(dx: Float, dy: Float)
        fun onNeoDragEnd()
        fun onNeoRageWarning()
        fun onNeoRageClose()
    }

    var listener: Listener? = null
    var interactive: Boolean = true
    var cleanGlass: Boolean = false
    var liquidPreset: String = LiquidPreset.HYDRO

    private val handler = Handler(Looper.getMainLooper())
    private val spherePaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val rimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val eyePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF080D14.toInt() }
    private val shadowPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        color = 0x557CC4FF
    }

    private var blinking = false
    private var bounce = 0f
    private var lift = 0f
    private var gazeX = 0f
    private var gazeY = 0f
    private var rage = false
    private var thinking = false
    private var pressTime = 0L
    private var downX = 0f
    private var downY = 0f
    private var lastX = 0f
    private var lastY = 0f
    private var dragging = false
    private var tapTimes = mutableListOf<Long>()
    private var warned = false
    private var glowPulse = 0f
    private var glowAnimator: ValueAnimator? = null
    private var blinkAnimator: ValueAnimator? = null

    private val blinkRunnable = object : Runnable {
        override fun run() {
            blink()
        }
    }

    init {
        isClickable = true
        isFocusable = false
        scheduleBlink()
    }

    fun setThinking(value: Boolean) {
        thinking = value
        startGlow(value || rage)
        invalidate()
    }

    fun setRage(value: Boolean) {
        rage = value
        warned = value
        if (value) {
            startGlow(true)
            shake()
        } else {
            tapTimes.clear()
            warned = false
            startGlow(thinking)
        }
        invalidate()
    }

    fun isRaging(): Boolean = rage

    fun bounceNow() {
        bounceAnimator(1.18f)?.start()
    }

    fun sadNow() {
        bounceAnimator(0.9f)?.start()
    }

    fun shake() {
        animate()
            .translationX(dp(9f))
            .setDuration(50)
            .withEndAction {
                animate().translationX(dp(-9f)).setDuration(55).withEndAction {
                    animate().translationX(dp(6f)).setDuration(45).withEndAction {
                        animate().translationX(0f).setDuration(60).start()
                    }.start()
                }.start()
            }
            .start()
    }

    private fun bounceAnimator(peak: Float): ValueAnimator? {
        return ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 640
            interpolator = OvershootInterpolator(1.4f)
            addUpdateListener { animator ->
                val t = animator.animatedValue as Float
                bounce = (peak - 1f) * (1f - t) * (1f - t)
                lift = -dp(14f) * (1f - t) * (1f - t)
                invalidate()
            }
            start()
        }
    }

    private fun scheduleBlink() {
        handler.postDelayed(blinkRunnable, Random.nextLong(2400, 5600))
    }

    private fun blink() {
        blinkAnimator?.cancel()
        blinkAnimator = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 170
            addUpdateListener { animator ->
                val t = animator.animatedValue as Float
                blinking = t > 0.15f && t < 0.75f
                invalidate()
            }
            start()
        }
        scheduleBlink()
    }

    private fun startGlow(active: Boolean) {
        glowAnimator?.cancel()

        if (!active) {
            glowPulse = 0f
            invalidate()
            return
        }

        glowAnimator = ValueAnimator.ofFloat(0.35f, 0.95f).apply {
            duration = if (rage) 320 else 1500
            repeatCount = ValueAnimator.INFINITE
            repeatMode = ValueAnimator.REVERSE
            addUpdateListener { animator ->
                glowPulse = animator.animatedValue as Float
                invalidate()
            }
            start()
        }
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)

        val cx = width / 2f
        val cy = height / 2f + lift
        val radius = min(width, height) * 0.4f
        val scale = 1f + bounce

        canvas.save()
        canvas.scale(scale, scale, cx, cy)

        shadowPaint.shader = RadialGradient(
            cx + radius * 0.1f,
            cy + radius * 0.55f,
            radius * 1.25f,
            intArrayOf(0x66000000, 0x22000000, 0x00000000),
            floatArrayOf(0f, 0.55f, 1f),
            Shader.TileMode.CLAMP
        )
        canvas.drawCircle(cx + radius * 0.1f, cy + radius * 0.55f, radius * 1.25f, shadowPaint)

        val colors = if (rage) {
            intArrayOf(
                0xFFFFC9C9.toInt(),
                0xFFFF6B6B.toInt(),
                0xFFDC2626.toInt(),
                0xFF7F1D1D.toInt()
            )
        } else {
            intArrayOf(
                0xFFE3F2FF.toInt(),
                0xFF7CC4FF.toInt(),
                0xFF3B82F6.toInt(),
                0xFF1D4ED8.toInt()
            )
        }

        spherePaint.shader = RadialGradient(
            cx - radius * 0.36f,
            cy - radius * 0.42f,
            radius * 1.55f,
            colors,
            floatArrayOf(0f, 0.32f, 0.68f, 1f),
            Shader.TileMode.CLAMP
        )
        canvas.drawCircle(cx, cy, radius, spherePaint)
        spherePaint.shader = null

        rimPaint.strokeWidth = dp(1.2f)
                rimPaint.color = when {
                    rage -> 0x66FFB4B4
                    cleanGlass && liquidPreset == LiquidPreset.PRISM -> 0x77E6D7FF
                    cleanGlass -> 0x66CFEBFF
                    else -> 0x557CC4FF
                }
        canvas.drawCircle(cx, cy, radius - dp(0.6f), rimPaint)

        if (!rage && cleanGlass) {
            drawCleanOptics(canvas, cx, cy, radius)
        }

        val glowColor = if (rage) 0x88FF3B3B.toInt() else 0x667CC4FF
        glowPaint.color = glowColor
        glowPaint.alpha = (glowPulse * 255).toInt().coerceIn(0, 255)
        glowPaint.strokeWidth = dp(2.2f)
        canvas.drawCircle(cx, cy, radius + dp(5f), glowPaint)

        if (rage) {
            drawRageEyes(canvas, cx, cy, radius)
        } else {
            drawEyes(canvas, cx, cy, radius)
        }

        canvas.restore()
    }

    private fun drawCleanOptics(canvas: Canvas, cx: Float, cy: Float, radius: Float) {
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)

        when (liquidPreset) {
            LiquidPreset.PRISM -> {
                // 1px chromatic rim: warm on one side, cool on the other.
                paint.style = Paint.Style.STROKE
                paint.strokeWidth = dp(1.2f)
                paint.color = 0x55FF7EA8
                canvas.drawCircle(cx - dp(0.8f), cy, radius + dp(0.6f), paint)
                paint.color = 0x5595E5FF
                canvas.drawCircle(cx + dp(0.8f), cy, radius + dp(1.2f), paint)
                paint.color = 0x99FFFFFF.toInt()
                canvas.drawCircle(cx, cy, radius - dp(0.6f), paint)
            }

            LiquidPreset.VELVET -> {
                // Satin frost: a soft white veil over the upper hemisphere.
                paint.shader = RadialGradient(
                    cx - radius * 0.32f,
                    cy - radius * 0.5f,
                    radius * 1.1f,
                    intArrayOf(0x44FFFFFF, 0x14FFFFFF, 0x00FFFFFF),
                    floatArrayOf(0f, 0.55f, 1f),
                    Shader.TileMode.CLAMP
                )
                canvas.drawCircle(cx, cy, radius, paint)
                paint.shader = null
                paint.style = Paint.Style.STROKE
                paint.strokeWidth = dp(1f)
                paint.color = 0x66E8F1FF
                canvas.drawCircle(cx, cy, radius - dp(1f), paint)
            }

            else -> {
                // Hydro Drop: clear water bead with a crisp crown highlight.
                paint.shader = RadialGradient(
                    cx - radius * 0.42f,
                    cy - radius * 0.5f,
                    radius * 0.9f,
                    intArrayOf(0x99FFFFFF.toInt(), 0x22FFFFFF, 0x00FFFFFF),
                    floatArrayOf(0f, 0.5f, 1f),
                    Shader.TileMode.CLAMP
                )
                canvas.drawCircle(cx, cy, radius, paint)
                paint.shader = null
                paint.style = Paint.Style.STROKE
                paint.strokeWidth = dp(1f)
                paint.color = 0x88D6EEFF.toInt()
                canvas.drawCircle(cx, cy, radius - dp(1f), paint)
            }
        }
    }

    private fun drawEyes(canvas: Canvas, cx: Float, cy: Float, radius: Float) {
        val eyeWidth = radius * 0.3f
        val eyeHeight = if (blinking) radius * 0.045f else radius * 0.36f
        val offsetX = radius * 0.31f
        val eyeY = cy + radius * 0.04f
        val wander = if (thinking) radius * 0.035f else 0f
        val lookX = gazeX.coerceIn(-1f, 1f) * radius * 0.06f + wander
        val lookY = gazeY.coerceIn(-1f, 1f) * radius * 0.05f

        val left = RectF(
            cx - offsetX - eyeWidth / 2f + lookX,
            eyeY - eyeHeight / 2f + lookY,
            cx - offsetX + eyeWidth / 2f + lookX,
            eyeY + eyeHeight / 2f + lookY
        )
        val right = RectF(
            cx + offsetX - eyeWidth / 2f + lookX,
            eyeY - eyeHeight / 2f + lookY,
            cx + offsetX + eyeWidth / 2f + lookX,
            eyeY + eyeHeight / 2f + lookY
        )

        val radiusRound = eyeWidth / 2f
        canvas.drawRoundRect(left, radiusRound, radiusRound, eyePaint)
        canvas.drawRoundRect(right, radiusRound, radiusRound, eyePaint)
    }

    private fun drawRageEyes(canvas: Canvas, cx: Float, cy: Float, radius: Float) {
        val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = 0xFF1A0505.toInt()
            style = Paint.Style.STROKE
            strokeWidth = radius * 0.1f
            strokeCap = Paint.Cap.ROUND
        }

        val offsetX = radius * 0.34f
        val eyeY = cy + radius * 0.02f
        val size = radius * 0.16f

        canvas.drawLine(cx - offsetX - size, eyeY - size, cx - offsetX + size, eyeY, stroke)
        canvas.drawLine(cx - offsetX + size, eyeY, cx - offsetX - size, eyeY + size, stroke)

        canvas.drawLine(cx + offsetX + size, eyeY - size, cx + offsetX - size, eyeY, stroke)
        canvas.drawLine(cx + offsetX - size, eyeY, cx + offsetX + size, eyeY + size, stroke)
    }

    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (!interactive) {
            return false
        }

        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                downX = event.rawX
                downY = event.rawY
                lastX = downX
                lastY = downY
                pressTime = System.currentTimeMillis()
                dragging = false
                setGaze(event.x - width / 2f, event.y - height / 2f)
                return true
            }

            MotionEvent.ACTION_MOVE -> {
                val dx = event.rawX - lastX
                val dy = event.rawY - lastY

                if (!dragging && abs(event.rawX - downX) + abs(event.rawY - downY) > dp(6f)) {
                    dragging = true
                    listener?.onNeoDragStart()
                }

                if (dragging) {
                    listener?.onNeoDrag(dx, dy)
                    setGaze(event.x - width / 2f, event.y - height / 2f)
                }

                lastX = event.rawX
                lastY = event.rawY
                return true
            }

            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                if (dragging) {
                    dragging = false
                    listener?.onNeoDragEnd()
                } else if (System.currentTimeMillis() - pressTime < 500) {
                    handleTap()
                }

                handler.postDelayed({
                    gazeX = 0f
                    gazeY = 0f
                    invalidate()
                }, 650)

                return true
            }
        }

        return super.onTouchEvent(event)
    }

    private fun handleTap() {
        if (rage) {
            listener?.onNeoRageClose()
            return
        }

        val now = System.currentTimeMillis()
        tapTimes.add(now)
        tapTimes.removeAll { now - it > 2100 }

        if (tapTimes.size >= 5) {
            setRage(true)
            listener?.onNeoRageWarning()
            return
        }

        bounceNow()
        listener?.onNeoTap()
    }

    private fun setGaze(x: Float, y: Float) {
        val radius = min(width, height) * 0.4f
        gazeX = (x / radius).coerceIn(-1f, 1f)
        gazeY = (y / radius).coerceIn(-1f, 1f)
        invalidate()
    }

    override fun onDetachedFromWindow() {
        handler.removeCallbacksAndMessages(null)
        glowAnimator?.cancel()
        blinkAnimator?.cancel()
        super.onDetachedFromWindow()
    }

    private fun dp(value: Float): Float = value * resources.displayMetrics.density
}
