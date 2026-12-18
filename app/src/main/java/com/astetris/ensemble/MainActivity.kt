package com.astetris.ensemble

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.view.Surface
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.BufferedReader
import java.io.File
import java.io.FileOutputStream
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.sqrt

class MainActivity : AppCompatActivity(), SensorEventListener {

    private lateinit var webView: WebView
    private lateinit var sensorManager: SensorManager
    private lateinit var audioManager: AudioManager
    private lateinit var vibrator: Vibrator

    private var accelSensor: Sensor? = null
    private var stepSensor: Sensor? = null
    private var lightSensor: Sensor? = null

    private val handler = Handler(Looper.getMainLooper())
    private var isWebReady = false

    // センサー生値
    private var accelX = 0f
    private var accelY = 9.8f
    private var accelZ = 0f
    private var lightLux = 50f

    // 歩数永続管理
    private var lastRawStep = -1f
    private var totalSteps = 0L
    private var todaySteps = 0L
    private var todayKey = ""

    // バッテリー・充電時間
    private var batteryLevel = 80
    private var isCharging = false
    private var chargeAccumulatedSec = 0L
    private var lastChargeTickMs = 0L

    // マイク音量監視
    @Volatile private var micRunning = false
    @Volatile private var micLevel = 0f
    @Volatile private var micPeak = 0f
    private var micThread: Thread? = null

    // アップデート管理（権限許可後の自動再開対応）
    @Volatile private var isDownloading = false
    private var pendingInstallApk: File? = null

    private val prefs by lazy { getSharedPreferences("ansanko_v2_prefs", Context.MODE_PRIVATE) }

    private fun currentDateKey(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

    private fun appVersionName(): String {
        return try {
            packageManager.getPackageInfo(packageName, 0).versionName ?: "2.2.0"
        } catch (_: Exception) {
            "2.2.0"
        }
    }

    private fun getDisplayRotationDeg(): Int {
        val rot = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            display?.rotation ?: Surface.ROTATION_0
        } else {
            @Suppress("DEPRECATION")
            windowManager.defaultDisplay.rotation
        }
        return when (rot) {
            Surface.ROTATION_90 -> 90
            Surface.ROTATION_180 -> 180
            Surface.ROTATION_270 -> 270
            else -> 0
        }
    }

    private val batteryReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            intent ?: return
            val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
            val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, 100)
            if (level >= 0 && scale > 0) batteryLevel = (level * 100) / scale

            val status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
            val nowCharging = (status == BatteryManager.BATTERY_STATUS_CHARGING ||
                               status == BatteryManager.BATTERY_STATUS_FULL)

            val now = System.currentTimeMillis()
            if (isCharging && lastChargeTickMs > 0L) {
                val deltaSec = ((now - lastChargeTickMs) / 1000L).coerceAtLeast(0L)
                val multiplier = if (batteryLevel in 75..85) 1.5 else 1.0
                chargeAccumulatedSec += (deltaSec * multiplier).toLong()
                prefs.edit().putLong("charge_sec", chargeAccumulatedSec).apply()
            }
            isCharging = nowCharging
            lastChargeTickMs = if (nowCharging) now else 0L
        }
    }

    private val updateRunnable = object : Runnable {
        override fun run() {
            val dk = currentDateKey()
            if (dk != todayKey) {
                todayKey = dk
                todaySteps = 0L
                prefs.edit().putString("today_key", todayKey).putLong("today_steps", 0L).apply()
            }

            if (isCharging) {
                val now = System.currentTimeMillis()
                if (lastChargeTickMs > 0L) {
                    val deltaSec = (now - lastChargeTickMs) / 1000L
                    if (deltaSec >= 1L) {
                        val multiplier = if (batteryLevel in 75..85) 1.5 else 1.0
                        chargeAccumulatedSec += (deltaSec * multiplier).toLong()
                        lastChargeTickMs = now
                        prefs.edit().putLong("charge_sec", chargeAccumulatedSec).apply()
                    }
                } else {
                    lastChargeTickMs = now
                }
            }

            pushStateToWeb()
            handler.postDelayed(this, 100L)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        chargeAccumulatedSec = prefs.getLong("charge_sec", 60L)
        totalSteps = prefs.getLong("total_steps", 0L)
        todayKey = prefs.getString("today_key", currentDateKey()) ?: currentDateKey()
        todaySteps = if (todayKey == currentDateKey()) prefs.getLong("today_steps", 0L) else 0L
        todayKey = currentDateKey()
        lastRawStep = prefs.getFloat("last_raw_step", -1f)

        sensorManager = getSystemService(Context.SENSOR_SERVICE) as SensorManager
        audioManager = getSystemService(Context.AUDIO_SERVICE) as AudioManager
        accelSensor = sensorManager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
        stepSensor = sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
        lightSensor = sensorManager.getDefaultSensor(Sensor.TYPE_LIGHT)

        vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager
            vm.defaultVibrator
        } else {
            @Suppress("DEPRECATION")
            getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
        }

        webView = WebView(this)
        setContentView(webView)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = true
            mediaPlaybackRequiresUserGesture = false
            cacheMode = WebSettings.LOAD_NO_CACHE
            setSupportZoom(false)
            builtInZoomControls = false
            displayZoomControls = false
        }
        webView.webChromeClient = WebChromeClient()
        webView.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                isWebReady = true
                pushStateToWeb()
            }
        }
        webView.addJavascriptInterface(AndroidBridge(), "AndroidBridge")
        webView.loadUrl("file:///android_asset/www/index.html")

        requestInitialPermissions()
    }

    private fun requestInitialPermissions() {
        val list = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.ACTIVITY_RECOGNITION) != PackageManager.PERMISSION_GRANTED
        ) {
            list.add(Manifest.permission.ACTIVITY_RECOGNITION)
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            list.add(Manifest.permission.RECORD_AUDIO)
        }
        if (list.isNotEmpty()) {
            ActivityCompat.requestPermissions(this, list.toTypedArray(), 2001)
        }
    }

    override fun onResume() {
        super.onResume()
        accelSensor?.let { sensorManager.registerListener(this, it, SensorManager.SENSOR_DELAY_GAME) }
        stepSensor?.let { sensorManager.registerListener(this, it, SensorManager.SENSOR_DELAY_UI) }
        lightSensor?.let { sensorManager.registerListener(this, it, SensorManager.SENSOR_DELAY_UI) }
        registerReceiver(batteryReceiver, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        startMicMonitor()
        handler.post(updateRunnable)

        // インストール権限の許可画面から戻ったら、そのままインストーラーを自動起動
        val pending = pendingInstallApk
        if (pending != null && pending.exists()) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || packageManager.canRequestPackageInstalls()) {
                pendingInstallApk = null
                installApkFile(pending)
            }
        }
    }

    override fun onPause() {
        super.onPause()
        sensorManager.unregisterListener(this)
        try { unregisterReceiver(batteryReceiver) } catch (_: Exception) {}
        stopMicMonitor()
        handler.removeCallbacks(updateRunnable)
        vibrator.cancel()
    }

    private fun startMicMonitor() {
        if (micRunning) return
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            return
        }
        micRunning = true
        micThread = Thread {
            var recorder: AudioRecord? = null
            try {
                val sampleRate = 8000
                val minBuf = AudioRecord.getMinBufferSize(
                    sampleRate,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT
                )
                if (minBuf <= 0) return@Thread
                recorder = AudioRecord(
                    MediaRecorder.AudioSource.MIC,
                    sampleRate,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    minBuf
                )
                if (recorder.state != AudioRecord.STATE_INITIALIZED) return@Thread
                val buf = ShortArray(minBuf / 2)
                recorder.startRecording()
                while (micRunning) {
                    val read = recorder.read(buf, 0, buf.size)
                    if (read > 0) {
                        var sum = 0.0
                        var peak = 0
                        for (i in 0 until read) {
                            val v = buf[i].toInt()
                            val absV = if (v < 0) -v else v
                            if (absV > peak) peak = absV
                            sum += v.toDouble() * v.toDouble()
                        }
                        val rms = sqrt(sum / read) / 32768.0
                        micLevel = (rms * 4.5).coerceIn(0.0, 1.0).toFloat()
                        val pk = (peak / 32768.0).toFloat()
                        if (pk > micPeak) micPeak = pk
                    }
                    Thread.sleep(60)
                }
            } catch (_: Exception) {
            } finally {
                try { recorder?.stop() } catch (_: Exception) {}
                try { recorder?.release() } catch (_: Exception) {}
                micRunning = false
            }
        }.apply { isDaemon = true; start() }
    }

    private fun stopMicMonitor() {
        micRunning = false
        micThread = null
    }

    override fun onSensorChanged(event: SensorEvent?) {
        event ?: return
        when (event.sensor.type) {
            Sensor.TYPE_ACCELEROMETER -> {
                accelX = accelX * 0.7f + event.values[0] * 0.3f
                accelY = accelY * 0.7f + event.values[1] * 0.3f
                accelZ = accelZ * 0.7f + event.values[2] * 0.3f
            }
            Sensor.TYPE_LIGHT -> {
                lightLux = event.values[0]
            }
            Sensor.TYPE_STEP_COUNTER -> {
                val raw = event.values[0]
                if (lastRawStep < 0f) {
                    lastRawStep = raw
                    prefs.edit().putFloat("last_raw_step", lastRawStep).apply()
                } else if (raw < lastRawStep) {
                    val diff = raw.toLong().coerceAtLeast(0L)
                    if (diff > 0L) {
                        totalSteps += diff
                        todaySteps += diff
                    }
                    lastRawStep = raw
                    prefs.edit()
                        .putLong("total_steps", totalSteps)
                        .putLong("today_steps", todaySteps)
                        .putString("today_key", todayKey)
                        .putFloat("last_raw_step", lastRawStep)
                        .apply()
                } else {
                    val diff = (raw - lastRawStep).toLong()
                    if (diff > 0L) {
                        totalSteps += diff
                        todaySteps += diff
                        lastRawStep = raw
                        prefs.edit()
                            .putLong("total_steps", totalSteps)
                            .putLong("today_steps", todaySteps)
                            .putString("today_key", todayKey)
                            .putFloat("last_raw_step", lastRawStep)
                            .apply()
                    }
                }
            }
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {}

    private fun getMediaVolumeRatio(): Float {
        return try {
            val cur = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
            val max = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
            cur.toFloat() / max.toFloat()
        } catch (_: Exception) {
            0.7f
        }
    }

    private fun buildStateJson(): String {
        val peak = micPeak
        micPeak = 0f
        val obj = JSONObject()
        obj.put("ax", accelX.toDouble())
        obj.put("ay", accelY.toDouble())
        obj.put("az", accelZ.toDouble())
        obj.put("displayRotation", getDisplayRotationDeg())
        obj.put("lux", lightLux.toDouble())
        obj.put("micLevel", micLevel.toDouble())
        obj.put("micPeak", peak.toDouble())
        obj.put("hasMicPerm", ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
        obj.put("mediaVol", getMediaVolumeRatio().toDouble())
        obj.put("totalSteps", totalSteps)
        obj.put("todaySteps", todaySteps)
        obj.put("battery", batteryLevel)
        obj.put("charging", isCharging)
        obj.put("chargeSec", chargeAccumulatedSec)
        obj.put("version", appVersionName())
        return obj.toString()
    }

    private fun pushStateToWeb() {
        if (!isWebReady) return
        val json = buildStateJson()
        runOnUiThread {
            webView.evaluateJavascript("if(window.onNativeSensorUpdate){window.onNativeSensorUpdate($json);}", null)
        }
    }

    private fun emitUpdateEvent(obj: JSONObject) {
        val json = obj.toString()
        runOnUiThread {
            webView.evaluateJavascript("if(window.onNativeUpdateEvent){window.onNativeUpdateEvent($json);}", null)
        }
    }

    private fun openConnectionFollowRedirects(urlStr: String): HttpURLConnection {
        var currentUrl = urlStr
        var redirects = 0
        while (redirects < 6) {
            val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = true
                connectTimeout = 15000
                readTimeout = 30000
                setRequestProperty("User-Agent", "AnsankoEnsemble-Android/${appVersionName()}")
            }
            val code = conn.responseCode
            if (code in 301..308) {
                val loc = conn.getHeaderField("Location") ?: return conn
                conn.disconnect()
                currentUrl = loc
                redirects++
            } else {
                return conn
            }
        }
        throw RuntimeException("リダイレクト回数が上限を超えました")
    }

    private fun installApkFile(apkFile: File) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
            pendingInstallApk = apkFile
            emitUpdateEvent(JSONObject().apply {
                put("type", "need_install_perm")
                put("message", "「この提供元のアプリを許可」をONにして戻ると、自動で更新画面が開きます。")
            })
            val intent = Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES).apply {
                data = Uri.parse("package:$packageName")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(intent)
            return
        }

        val apkUri = FileProvider.getUriForFile(this, "$packageName.fileprovider", apkFile)
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(apkUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        startActivity(intent)
    }

    inner class AndroidBridge {
        @JavascriptInterface
        fun vibrateOneShot(durationMs: Long, amplitude: Int) {
            try {
                if (!vibrator.hasVibrator()) return
                val amp = amplitude.coerceIn(1, 255)
                val dur = durationMs.coerceIn(10L, 2000L)
                vibrator.vibrate(VibrationEffect.createOneShot(dur, amp))
            } catch (_: Exception) {}
        }

        @JavascriptInterface
        fun vibratePattern(timingsCsv: String, amplitudesCsv: String) {
            try {
                if (!vibrator.hasVibrator()) return
                val timings = timingsCsv.split(",").mapNotNull { it.trim().toLongOrNull() }.toLongArray()
                val amps = amplitudesCsv.split(",").mapNotNull { it.trim().toIntOrNull()?.coerceIn(0, 255) }.toIntArray()
                if (timings.isNotEmpty() && timings.size == amps.size) {
                    vibrator.vibrate(VibrationEffect.createWaveform(timings, amps, -1))
                }
            } catch (_: Exception) {}
        }

        @JavascriptInterface
        fun consumeChargeSec(amountSec: Long) {
            chargeAccumulatedSec = (chargeAccumulatedSec - amountSec).coerceAtLeast(0L)
            prefs.edit().putLong("charge_sec", chargeAccumulatedSec).apply()
        }

        @JavascriptInterface
        fun addDebugSteps(delta: Long) {
            totalSteps = (totalSteps + delta).coerceAtLeast(0L)
            todaySteps = (todaySteps + delta).coerceAtLeast(0L)
            prefs.edit()
                .putLong("total_steps", totalSteps)
                .putLong("today_steps", todaySteps)
                .apply()
        }

        @JavascriptInterface
        fun requestPermissionsAgain() {
            runOnUiThread {
                requestInitialPermissions()
                startMicMonitor()
            }
        }

        @JavascriptInterface
        fun openUrlInBrowser(urlStr: String) {
            try {
                val intent = Intent(Intent.ACTION_VIEW, Uri.parse(urlStr)).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                startActivity(intent)
            } catch (_: Exception) {}
        }

        @JavascriptInterface
        fun getAppVersion(): String = appVersionName()

        @JavascriptInterface
        fun checkUpdate(repoSlug: String, silent: Boolean) {
            Thread {
                try {
                    val apiUrl = "https://api.github.com/repos/$repoSlug/releases/latest"
                    val conn = openConnectionFollowRedirects(apiUrl)
                    conn.setRequestProperty("Accept", "application/vnd.github+json")
                    val code = conn.responseCode
                    if (code != 200) {
                        emitUpdateEvent(JSONObject().apply {
                            put("type", "check_error")
                            put("silent", silent)
                            put("message", "リリース取得失敗 (HTTP $code)")
                        })
                        return@Thread
                    }
                    val bodyText = BufferedReader(InputStreamReader(conn.inputStream)).use { it.readText() }
                    val json = JSONObject(bodyText)
                    val tag = json.optString("tag_name", "")
                    val notes = json.optString("body", "")
                    val releaseUrl = json.optString("html_url", "https://github.com/$repoSlug/releases")
                    val assets = json.optJSONArray("assets")
                    var apkUrl = ""
                    var apkName = ""
                    if (assets != null) {
                        for (i in 0 until assets.length()) {
                            val a = assets.getJSONObject(i)
                            val name = a.optString("name", "")
                            if (name.endsWith(".apk")) {
                                apkUrl = a.optString("browser_download_url", "")
                                apkName = name
                                break
                            }
                        }
                    }
                    emitUpdateEvent(JSONObject().apply {
                        put("type", "check_result")
                        put("silent", silent)
                        put("currentVersion", appVersionName())
                        put("latestTag", tag)
                        put("notes", notes)
                        put("releaseUrl", releaseUrl)
                        put("apkUrl", apkUrl)
                        put("apkName", apkName)
                    })
                } catch (e: Exception) {
                    emitUpdateEvent(JSONObject().apply {
                        put("type", "check_error")
                        put("silent", silent)
                        put("message", "通信エラー: ${e.message}")
                    })
                }
            }.start()
        }

        @JavascriptInterface
        fun downloadAndInstallApk(apkUrl: String) {
            if (isDownloading || apkUrl.isBlank()) return
            isDownloading = true
            Thread {
                try {
                    emitUpdateEvent(JSONObject().apply {
                        put("type", "dl_progress")
                        put("percent", 0)
                        put("message", "ダウンロードを開始しています…")
                    })
                    val conn = openConnectionFollowRedirects(apkUrl)
                    val totalBytes = conn.contentLengthLong
                    val dir = File(cacheDir, "updates").apply { mkdirs() }
                    val outFile = File(dir, "ansanko-update.apk")

                    conn.inputStream.use { input ->
                        FileOutputStream(outFile).use { output ->
                            val buf = ByteArray(16384)
                            var downloaded = 0L
                            var lastPct = -1
                            while (true) {
                                val n = input.read(buf)
                                if (n <= 0) break
                                output.write(buf, 0, n)
                                downloaded += n
                                val pct = if (totalBytes > 0) ((downloaded * 100) / totalBytes).toInt() else -1
                                if (pct != lastPct && (pct % 3 == 0 || pct == 100 || pct < 0)) {
                                    lastPct = pct
                                    val mb = String.format(Locale.US, "%.1f", downloaded / (1024.0 * 1024.0))
                                    val totMb = if (totalBytes > 0) String.format(Locale.US, "/%.1fMB", totalBytes / (1024.0 * 1024.0)) else "MB"
                                    emitUpdateEvent(JSONObject().apply {
                                        put("type", "dl_progress")
                                        put("percent", pct.coerceAtLeast(0))
                                        put("message", if (pct >= 0) "ダウンロード中... $pct% ($mb$totMb)" else "ダウンロード中... ${mb}MB")
                                    })
                                }
                            }
                        }
                    }
                    emitUpdateEvent(JSONObject().apply {
                        put("type", "dl_complete")
                        put("message", "ダウンロード完了！更新画面を開きます…")
                    })
                    runOnUiThread { installApkFile(outFile) }
                } catch (e: Exception) {
                    emitUpdateEvent(JSONObject().apply {
                        put("type", "dl_error")
                        put("message", "ダウンロード失敗: ${e.message}")
                    })
                } finally {
                    isDownloading = false
                }
            }.start()
        }
    }
}
