package online.noappmusic.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.database.ContentObserver
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.provider.MediaStore
import android.provider.Settings
import android.util.Size
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.FilterInputStream
import java.io.InputStream
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    private val appHost = "noappmusic.online"
    private val appUrl = "https://$appHost"
    private val nativeMediaPrefix = "/__native_media__/"
    private val trustedBridgeOrigins = setOf(
        "https://noappmusic.online",
        "https://www.noappmusic.online"
    )
    private val allowedMediaActions = setOf("play", "pause", "next", "prev", "seek")

    private val ioExecutor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())
    private var mediaObserver: ContentObserver? = null
    private var observerRegistered = false
    private val pendingScanRunnable = Runnable {
        if (hasAudioPermission()) {
            queryMediaStoreAsync()
        }
    }

    private val audioPermission: String
        get() = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            Manifest.permission.READ_MEDIA_AUDIO
        } else {
            Manifest.permission.READ_EXTERNAL_STORAGE
        }

    /**
     * Prevents Chromium WebView from suspending audio playback when the app
     * moves to recent apps or when the screen is locked.
     */
    private class BackgroundWebView(context: Context) : WebView(context) {
        override fun onWindowVisibilityChanged(visibility: Int) {
            if (visibility != View.GONE && visibility != View.INVISIBLE) {
                super.onWindowVisibilityChanged(visibility)
            }
        }
    }

    private val startupPermissionsLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { _ ->
        val audioGranted = hasAudioPermission()
        notifyJsPermission(audioGranted)
        if (audioGranted) {
            registerMediaObserver()
            queryMediaStoreAsync()
        }
        // After startup permissions complete, prompt for unrestricted battery if needed
        requestUnrestrictedBatteryIfNeeded()
    }

    private val audioPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        notifyJsPermission(granted)
        if (granted) {
            registerMediaObserver()
            queryMediaStoreAsync()
        }
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback ?: return@registerForActivityResult
        filePathCallback = null

        val data = result.data
        val uris = mutableListOf<Uri>()
        if (result.resultCode == RESULT_OK && data != null) {
            val clipData = data.clipData
            if (clipData != null) {
                for (i in 0 until clipData.itemCount) {
                    clipData.getItemAt(i).uri?.let { uris.add(it) }
                }
            } else {
                data.data?.let { uris.add(it) }
            }
        }
        callback.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
    }

    private fun hasAudioPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            this,
            audioPermission
        ) == PackageManager.PERMISSION_GRANTED
    }

    private fun registerMediaObserver() {
        if (observerRegistered) return
        val observer = object : ContentObserver(mainHandler) {
            override fun onChange(selfChange: Boolean) {
                mainHandler.removeCallbacks(pendingScanRunnable)
                mainHandler.postDelayed(pendingScanRunnable, 1500L)
            }
        }
        try {
            contentResolver.registerContentObserver(
                MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                true,
                observer
            )
            mediaObserver = observer
            observerRegistered = true
        } catch (_: Exception) {
        }
    }

    private fun unregisterMediaObserver() {
        if (!observerRegistered) return
        mainHandler.removeCallbacks(pendingScanRunnable)
        mediaObserver?.let {
            try {
                contentResolver.unregisterContentObserver(it)
            } catch (_: Exception) {
            }
        }
        mediaObserver = null
        observerRegistered = false
    }

    private fun notifyJsPermission(granted: Boolean) {
        if (!::webView.isInitialized) return
        mainHandler.post {
            webView.evaluateJavascript(
                "window.__noAppMusicOnPermissionResult && window.__noAppMusicOnPermissionResult($granted);",
                null
            )
        }
    }

    private fun queryMediaStoreAsync() {
        if (!hasAudioPermission()) {
            notifyJsPermission(false)
            return
        }
        ioExecutor.execute {
            val tracksArray = JSONArray()
            val collection = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL)
            } else {
                MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
            }

            val projectionList = mutableListOf(
                MediaStore.Audio.Media._ID,
                MediaStore.Audio.Media.TITLE,
                MediaStore.Audio.Media.ARTIST,
                MediaStore.Audio.Media.ALBUM,
                MediaStore.Audio.Media.ALBUM_ID,
                MediaStore.Audio.Media.DURATION,
                MediaStore.Audio.Media.SIZE,
                MediaStore.Audio.Media.DATE_MODIFIED,
                MediaStore.Audio.Media.DISPLAY_NAME,
                MediaStore.Audio.Media.MIME_TYPE,
                MediaStore.Audio.Media.IS_MUSIC
            )
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                projectionList.add(MediaStore.Audio.Media.RELATIVE_PATH)
                projectionList.add(MediaStore.Audio.Media.BUCKET_DISPLAY_NAME)
            } else {
                @Suppress("DEPRECATION")
                projectionList.add(MediaStore.Audio.Media.DATA)
            }

            val selection = "${MediaStore.Audio.Media.IS_MUSIC} != 0 OR ${MediaStore.Audio.Media.DURATION} >= 10000"
            val sortOrder = "${MediaStore.Audio.Media.DATE_MODIFIED} DESC"

            try {
                contentResolver.query(
                    collection,
                    projectionList.toTypedArray(),
                    selection,
                    null,
                    sortOrder
                )?.use { cursor ->
                    val idCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
                    val titleCol = cursor.getColumnIndex(MediaStore.Audio.Media.TITLE)
                    val artistCol = cursor.getColumnIndex(MediaStore.Audio.Media.ARTIST)
                    val albumCol = cursor.getColumnIndex(MediaStore.Audio.Media.ALBUM)
                    val albumIdCol = cursor.getColumnIndex(MediaStore.Audio.Media.ALBUM_ID)
                    val durationCol = cursor.getColumnIndex(MediaStore.Audio.Media.DURATION)
                    val sizeCol = cursor.getColumnIndex(MediaStore.Audio.Media.SIZE)
                    val dateModCol = cursor.getColumnIndex(MediaStore.Audio.Media.DATE_MODIFIED)
                    val displayNameCol = cursor.getColumnIndex(MediaStore.Audio.Media.DISPLAY_NAME)
                    val mimeCol = cursor.getColumnIndex(MediaStore.Audio.Media.MIME_TYPE)
                    val relPathCol = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        cursor.getColumnIndex(MediaStore.Audio.Media.RELATIVE_PATH)
                    } else -1
                    val bucketCol = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                        cursor.getColumnIndex(MediaStore.Audio.Media.BUCKET_DISPLAY_NAME)
                    } else -1
                    @Suppress("DEPRECATION")
                    val dataCol = if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                        cursor.getColumnIndex(MediaStore.Audio.Media.DATA)
                    } else -1

                    while (cursor.moveToNext()) {
                        val id = cursor.getLong(idCol)
                        val displayName = if (displayNameCol >= 0) cursor.getString(displayNameCol) ?: "" else ""
                        val rawTitle = if (titleCol >= 0) cursor.getString(titleCol) ?: "" else ""
                        val title = rawTitle.ifBlank {
                            displayName.substringBeforeLast('.').ifBlank { "Track $id" }
                        }
                        val rawArtist = if (artistCol >= 0) cursor.getString(artistCol) ?: "" else ""
                        val artist = if (rawArtist.isBlank() || rawArtist == "<unknown>") "Unknown Artist" else rawArtist
                        val rawAlbum = if (albumCol >= 0) cursor.getString(albumCol) ?: "" else ""
                        val album = if (rawAlbum.isBlank() || rawAlbum == "<unknown>") "Unknown Album" else rawAlbum
                        val albumId = if (albumIdCol >= 0) cursor.getLong(albumIdCol) else 0L
                        val durationMs = if (durationCol >= 0) cursor.getLong(durationCol) else 0L
                        val size = if (sizeCol >= 0) cursor.getLong(sizeCol) else 0L
                        val dateModifiedSec = if (dateModCol >= 0) cursor.getLong(dateModCol) else 0L
                        val mimeType = if (mimeCol >= 0) cursor.getString(mimeCol) ?: "audio/mpeg" else "audio/mpeg"

                        var folderPath = "Device Music"
                        var bucketName = "Device Music"
                        if (relPathCol >= 0) {
                            val rel = (cursor.getString(relPathCol) ?: "").trim('/')
                            if (rel.isNotBlank()) folderPath = rel
                        } else if (dataCol >= 0) {
                            val dataPath = cursor.getString(dataCol) ?: ""
                            val lastSlash = dataPath.lastIndexOf('/')
                            if (lastSlash > 0) folderPath = dataPath.substring(0, lastSlash).trim('/')
                        }
                        if (bucketCol >= 0) {
                            val b = cursor.getString(bucketCol) ?: ""
                            if (b.isNotBlank()) bucketName = b
                        } else if (folderPath.contains('/')) {
                            bucketName = folderPath.substringAfterLast('/')
                        } else if (folderPath.isNotBlank()) {
                            bucketName = folderPath
                        }

                        val obj = JSONObject().apply {
                            put("id", id)
                            put("title", title)
                            put("artistName", artist)
                            put("albumName", album)
                            put("albumId", albumId)
                            put("duration", durationMs / 1000.0)
                            put("fileSize", size)
                            put("lastModified", dateModifiedSec * 1000L)
                            put("fileName", displayName.ifBlank { "$title.mp3" })
                            put("mimeType", mimeType)
                            put("folderPath", folderPath)
                            put("folderName", bucketName)
                            put("relativePath", if (folderPath.isNotBlank()) "$folderPath/${displayName.ifBlank { "$title.mp3" }}" else displayName)
                            put("audioUrl", "$appUrl${nativeMediaPrefix}audio/$id")
                            put("coverUrl", if (albumId > 0L) "$appUrl${nativeMediaPrefix}art/$albumId" else "")
                        }
                        tracksArray.put(obj)
                    }
                }
            } catch (_: Exception) {
            }

            val jsonPayload = tracksArray.toString()
            mainHandler.post {
                if (!::webView.isInitialized) return@post
                webView.evaluateJavascript(
                    "window.__noAppMusicOnMediaStoreTracks && window.__noAppMusicOnMediaStoreTracks($jsonPayload);",
                    null
                )
            }
        }
    }

    private fun handleNativeMediaRequest(request: WebResourceRequest): WebResourceResponse? {
        val uri = request.url ?: return null
        if (uri.scheme != "https" || uri.host != appHost) return null
        val path = uri.path ?: return null
        if (!path.startsWith(nativeMediaPrefix)) return null

        val subPath = path.removePrefix(nativeMediaPrefix)
        return when {
            subPath.startsWith("audio/") -> {
                val mediaId = subPath.removePrefix("audio/").toLongOrNull() ?: return notFoundResponse()
                if (mediaId <= 0L) return notFoundResponse()
                serveAudioStream(mediaId, request.requestHeaders)
            }
            subPath.startsWith("art/") -> {
                val albumId = subPath.removePrefix("art/").toLongOrNull() ?: return notFoundResponse()
                if (albumId <= 0L) return notFoundResponse()
                serveAlbumArt(albumId)
            }
            else -> notFoundResponse()
        }
    }

    private fun serveAudioStream(mediaId: Long, headers: Map<String, String>?): WebResourceResponse {
        if (!hasAudioPermission()) {
            return WebResourceResponse(
                "text/plain",
                "utf-8",
                403,
                "Forbidden",
                mapOf("Access-Control-Allow-Origin" to appUrl),
                ByteArrayInputStream("Permission required".toByteArray())
            )
        }
        val contentUri = ContentUris.withAppendedId(
            MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
            mediaId
        )
        val mimeType = try {
            contentResolver.getType(contentUri) ?: "audio/mpeg"
        } catch (_: Exception) {
            "audio/mpeg"
        }

        val totalSize = try {
            contentResolver.openAssetFileDescriptor(contentUri, "r")?.use { it.length } ?: -1L
        } catch (_: Exception) {
            -1L
        }

        val rawStream = try {
            contentResolver.openInputStream(contentUri)
        } catch (_: Exception) {
            null
        } ?: return notFoundResponse()

        val rangeHeader = headers?.entries
            ?.firstOrNull { it.key.equals("Range", ignoreCase = true) }
            ?.value

        if (rangeHeader != null && rangeHeader.startsWith("bytes=") && totalSize > 0L) {
            val spec = rangeHeader.removePrefix("bytes=").substringBefore(',').trim()
            val dash = spec.indexOf('-')
            if (dash >= 0) {
                val startStr = spec.substring(0, dash).trim()
                val endStr = spec.substring(dash + 1).trim()
                val start = if (startStr.isNotEmpty()) startStr.toLongOrNull() ?: 0L else 0L
                val end = if (endStr.isNotEmpty()) {
                    (endStr.toLongOrNull() ?: (totalSize - 1L)).coerceAtMost(totalSize - 1L)
                } else {
                    totalSize - 1L
                }
                if (start in 0..end && start < totalSize) {
                    val skipped = skipFully(rawStream, start)
                    val remaining = end - skipped + 1L
                    val limited = BoundedInputStream(rawStream, remaining)
                    val respHeaders = mapOf(
                        "Accept-Ranges" to "bytes",
                        "Content-Range" to "bytes $skipped-$end/$totalSize",
                        "Content-Length" to remaining.toString(),
                        "Access-Control-Allow-Origin" to appUrl,
                        "Cache-Control" to "private, max-age=3600"
                    )
                    return WebResourceResponse(mimeType, null, 206, "Partial Content", respHeaders, limited)
                }
            }
        }

        val respHeaders = mutableMapOf(
            "Accept-Ranges" to "bytes",
            "Access-Control-Allow-Origin" to appUrl,
            "Cache-Control" to "private, max-age=3600"
        )
        if (totalSize > 0L) {
            respHeaders["Content-Length"] = totalSize.toString()
        }
        return WebResourceResponse(mimeType, null, 200, "OK", respHeaders, rawStream)
    }

    private fun serveAlbumArt(albumId: Long): WebResourceResponse {
        if (!hasAudioPermission()) return notFoundResponse()
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val albumUri = ContentUris.withAppendedId(
                    MediaStore.Audio.Albums.EXTERNAL_CONTENT_URI,
                    albumId
                )
                val bitmap = contentResolver.loadThumbnail(albumUri, Size(256, 256), null)
                val out = ByteArrayOutputStream()
                bitmap.compress(Bitmap.CompressFormat.JPEG, 82, out)
                bitmap.recycle()
                return WebResourceResponse(
                    "image/jpeg",
                    null,
                    200,
                    "OK",
                    mapOf(
                        "Access-Control-Allow-Origin" to appUrl,
                        "Cache-Control" to "private, max-age=86400"
                    ),
                    ByteArrayInputStream(out.toByteArray())
                )
            } else {
                val artUri = ContentUris.withAppendedId(
                    Uri.parse("content://media/external/audio/albumart"),
                    albumId
                )
                val stream = contentResolver.openInputStream(artUri) ?: return notFoundResponse()
                return WebResourceResponse(
                    "image/jpeg",
                    null,
                    200,
                    "OK",
                    mapOf(
                        "Access-Control-Allow-Origin" to appUrl,
                        "Cache-Control" to "private, max-age=86400"
                    ),
                    stream
                )
            }
        } catch (_: Exception) {
            return notFoundResponse()
        }
    }

    private fun notFoundResponse(): WebResourceResponse {
        return WebResourceResponse(
            "text/plain",
            "utf-8",
            404,
            "Not Found",
            mapOf("Access-Control-Allow-Origin" to appUrl),
            ByteArrayInputStream(ByteArray(0))
        )
    }

    private fun skipFully(stream: InputStream, bytesToSkip: Long): Long {
        var remaining = bytesToSkip
        while (remaining > 0) {
            val s = stream.skip(remaining)
            if (s > 0) {
                remaining -= s
            } else {
                if (stream.read() == -1) break
                remaining -= 1
            }
        }
        return bytesToSkip - remaining
    }

    private class BoundedInputStream(
        input: InputStream,
        private var remaining: Long
    ) : FilterInputStream(input) {
        override fun read(): Int {
            if (remaining <= 0) return -1
            val result = super.read()
            if (result >= 0) remaining--
            return result
        }

        override fun read(b: ByteArray, off: Int, len: Int): Int {
            if (remaining <= 0) return -1
            val toRead = len.toLong().coerceAtMost(remaining).toInt()
            val count = super.read(b, off, toRead)
            if (count > 0) remaining -= count
            return count
        }
    }

    private fun dispatchUpdateNowPlaying(
        title: String,
        artist: String,
        album: String,
        coverUrl: String,
        isPlaying: Boolean,
        positionSec: Double,
        durationSec: Double
    ) {
        val safePos = if (positionSec.isFinite() && positionSec >= 0.0) (positionSec * 1000.0).toLong() else 0L
        val safeDur = if (durationSec.isFinite() && durationSec >= 0.0) (durationSec * 1000.0).toLong() else 0L
        val intent = Intent(this, MusicPlaybackService::class.java).apply {
            action = MusicPlaybackService.ACTION_UPDATE_MEDIA
            putExtra(MusicPlaybackService.EXTRA_TITLE, title)
            putExtra(MusicPlaybackService.EXTRA_ARTIST, artist)
            putExtra(MusicPlaybackService.EXTRA_ALBUM, album)
            putExtra(MusicPlaybackService.EXTRA_COVER_URL, coverUrl)
            putExtra(MusicPlaybackService.EXTRA_IS_PLAYING, isPlaying)
            putExtra(MusicPlaybackService.EXTRA_POSITION_MS, safePos)
            putExtra(MusicPlaybackService.EXTRA_DURATION_MS, safeDur)
        }
        try {
            ContextCompat.startForegroundService(this, intent)
        } catch (_: Exception) {
        }
    }

    private fun dispatchUpdatePlaybackPosition(
        isPlaying: Boolean,
        positionSec: Double,
        durationSec: Double
    ) {
        val safePos = if (positionSec.isFinite() && positionSec >= 0.0) (positionSec * 1000.0).toLong() else 0L
        val safeDur = if (durationSec.isFinite() && durationSec >= 0.0) (durationSec * 1000.0).toLong() else 0L
        val intent = Intent(this, MusicPlaybackService::class.java).apply {
            action = MusicPlaybackService.ACTION_UPDATE_POSITION
            putExtra(MusicPlaybackService.EXTRA_IS_PLAYING, isPlaying)
            putExtra(MusicPlaybackService.EXTRA_POSITION_MS, safePos)
            putExtra(MusicPlaybackService.EXTRA_DURATION_MS, safeDur)
        }
        try {
            startService(intent)
        } catch (_: Exception) {
        }
    }

    private fun handleBridgeMessage(
        rawMessage: String,
        replyProxy: JavaScriptReplyProxy?
    ) {
        val json = try {
            JSONObject(rawMessage)
        } catch (_: Exception) {
            return
        }
        when (json.optString("action")) {
            "ping" -> {
                val reply = JSONObject().apply {
                    put("action", "ready")
                    put("hasAudioPermission", hasAudioPermission())
                }
                replyProxy?.postMessage(reply.toString())
            }
            "hasAudioPermission" -> {
                val reply = JSONObject().apply {
                    put("action", "permissionStatus")
                    put("granted", hasAudioPermission())
                }
                replyProxy?.postMessage(reply.toString())
            }
            "requestAudioPermission" -> {
                mainHandler.post {
                    if (hasAudioPermission()) {
                        registerMediaObserver()
                        notifyJsPermission(true)
                        queryMediaStoreAsync()
                    } else {
                        audioPermissionLauncher.launch(audioPermission)
                    }
                }
            }
            "scanMediaStore" -> {
                if (hasAudioPermission()) {
                    registerMediaObserver()
                    queryMediaStoreAsync()
                } else {
                    mainHandler.post {
                        audioPermissionLauncher.launch(audioPermission)
                    }
                }
            }
            "updateNowPlaying" -> {
                dispatchUpdateNowPlaying(
                    title = json.optString("title", "NoAppMusic"),
                    artist = json.optString("artist", "Local Artist"),
                    album = json.optString("album", "NoAppMusic"),
                    coverUrl = json.optString("coverUrl", ""),
                    isPlaying = json.optBoolean("isPlaying", false),
                    positionSec = json.optDouble("positionSec", 0.0),
                    durationSec = json.optDouble("durationSec", 0.0)
                )
            }
            "updatePlaybackPosition" -> {
                dispatchUpdatePlaybackPosition(
                    isPlaying = json.optBoolean("isPlaying", false),
                    positionSec = json.optDouble("positionSec", 0.0),
                    durationSec = json.optDouble("durationSec", 0.0)
                )
            }
        }
    }

    inner class NoAppMusicBridge {
        @JavascriptInterface
        fun isNativeApp(): Boolean = true

        @JavascriptInterface
        fun hasAudioPermission(): Boolean = this@MainActivity.hasAudioPermission()

        @JavascriptInterface
        fun requestAudioPermission() {
            mainHandler.post {
                if (this@MainActivity.hasAudioPermission()) {
                    registerMediaObserver()
                    notifyJsPermission(true)
                    queryMediaStoreAsync()
                } else {
                    audioPermissionLauncher.launch(audioPermission)
                }
            }
        }

        @JavascriptInterface
        fun scanMediaStore() {
            if (this@MainActivity.hasAudioPermission()) {
                registerMediaObserver()
                queryMediaStoreAsync()
            } else {
                mainHandler.post {
                    audioPermissionLauncher.launch(audioPermission)
                }
            }
        }

        @JavascriptInterface
        fun updateNowPlaying(
            title: String,
            artist: String,
            album: String,
            coverUrl: String,
            isPlaying: Boolean,
            positionSec: Double,
            durationSec: Double
        ) {
            dispatchUpdateNowPlaying(title, artist, album, coverUrl, isPlaying, positionSec, durationSec)
        }

        @JavascriptInterface
        fun updatePlaybackPosition(
            isPlaying: Boolean,
            positionSec: Double,
            durationSec: Double
        ) {
            dispatchUpdatePlaybackPosition(isPlaying, positionSec, durationSec)
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        webView = BackgroundWebView(this)
        webView.setBackgroundColor(Color.parseColor("#0c0c0c"))

        val rootContainer = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#0c0c0c"))
            addView(
                webView,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            )
        }

        // Keep WebView safely clear of camera cutouts, notches, status bar, and nav bar
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, windowInsets ->
            val insets = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            view.setPadding(insets.left, insets.top, insets.right, insets.bottom)
            WindowInsetsCompat.CONSUMED
        }

        val insetsController = WindowCompat.getInsetsController(window, rootContainer)
        insetsController.isAppearanceLightStatusBars = false
        insetsController.isAppearanceLightNavigationBars = false

        setContentView(rootContainer)
        ViewCompat.requestApplyInsets(rootContainer)

        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        // Mark user agent with the real app version so the website can hide the prompt or offer updates
        val appVersion = try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                packageManager.getPackageInfo(packageName, PackageManager.PackageInfoFlags.of(0)).versionName
            } else {
                @Suppress("DEPRECATION")
                packageManager.getPackageInfo(packageName, 0).versionName
            }
        } catch (_: Exception) {
            null
        } ?: "1.0.0"
        settings.userAgentString = "${settings.userAgentString} NoAppMusicApp/$appVersion"

        // Prefer origin-restricted WebMessageListener (main frame + exact HTTPS allowlist);
        // fall back to addJavascriptInterface only on older System WebView APKs lacking support.
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(
                webView,
                "NoAppMusicBridge",
                trustedBridgeOrigins
            ) { _, message: WebMessageCompat, sourceOrigin: Uri, isMainFrame: Boolean, replyProxy: JavaScriptReplyProxy ->
                if (!isMainFrame || sourceOrigin.toString() !in trustedBridgeOrigins) {
                    return@addWebMessageListener
                }
                val raw = message.data ?: return@addWebMessageListener
                handleBridgeMessage(raw, replyProxy)
            }
        } else {
            webView.addJavascriptInterface(NoAppMusicBridge(), "NoAppMusicNative")
        }

        MusicPlaybackService.mediaActionListener = { action, seekSec ->
            if (action in allowedMediaActions) {
                val safeSeek = if (seekSec.isFinite()) seekSec else -1.0
                mainHandler.post {
                    if (!::webView.isInitialized) return@post
                    webView.evaluateJavascript(
                        "window.__noAppMusicOnMediaAction && window.__noAppMusicOnMediaAction('$action', $safeSeek);",
                        null
                    )
                }
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                return handleNativeMediaRequest(request) ?: super.shouldInterceptRequest(view, request)
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val uri = request.url
                val host = uri.host ?: return false
                // Keep navigation inside the app only for HTTPS noappmusic.online URLs
                if (uri.scheme == "https" && (host == appHost || host.endsWith(".$appHost"))) {
                    return false
                }
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, uri))
                } catch (_: Exception) {
                }
                return true
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                view: WebView,
                callback: ValueCallback<Array<Uri>>,
                params: FileChooserParams
            ): Boolean {
                filePathCallback?.onReceiveValue(null)
                filePathCallback = callback

                val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "audio/*"
                    putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                }
                return try {
                    fileChooserLauncher.launch(Intent.createChooser(intent, "Select Music Files"))
                    true
                } catch (e: Exception) {
                    filePathCallback?.onReceiveValue(null)
                    filePathCallback = null
                    false
                }
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    // Move to recent apps instead of finishing so music keeps playing
                    moveTaskToBack(true)
                }
            }
        })

        if (hasAudioPermission()) {
            registerMediaObserver()
        }

        requestStartupPermissionsIfNeeded()

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
        } else {
            webView.loadUrl(appUrl)
        }
    }

    override fun onResume() {
        super.onResume()
        webView.resumeTimers()
        if (hasAudioPermission()) {
            registerMediaObserver()
        }
    }

    // Intentionally do not call webView.onPause() or webView.pauseTimers()
    // so audio keeps playing in recent apps and on the lock screen.

    private fun requestStartupPermissionsIfNeeded() {
        val toRequest = mutableListOf<String>()
        if (!hasAudioPermission()) {
            toRequest.add(audioPermission)
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(
                    this,
                    Manifest.permission.POST_NOTIFICATIONS
                ) != PackageManager.PERMISSION_GRANTED
            ) {
                toRequest.add(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
        if (toRequest.isNotEmpty()) {
            startupPermissionsLauncher.launch(toRequest.toTypedArray())
            return
        }
        requestUnrestrictedBatteryIfNeeded()
    }

    private fun requestUnrestrictedBatteryIfNeeded() {
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        if (pm.isIgnoringBatteryOptimizations(packageName)) return

        val prefs = getSharedPreferences("noappmusic_prefs", Context.MODE_PRIVATE)
        if (prefs.getBoolean("battery_tip_shown", false)) return
        prefs.edit().putBoolean("battery_tip_shown", true).apply()

        androidx.appcompat.app.AlertDialog.Builder(this)
            .setTitle("Keep Music Playing in Background")
            .setMessage("To prevent Android from stopping music in recent apps or on the lock screen, open Battery settings and select Unrestricted.")
            .setPositiveButton("Open Settings") { _, _ ->
                try {
                    val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                        data = Uri.parse("package:$packageName")
                    }
                    startActivity(intent)
                } catch (_: Exception) {
                    try {
                        startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
                    } catch (_: Exception) {
                    }
                }
            }
            .setNegativeButton("Later", null)
            .show()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onDestroy() {
        MusicPlaybackService.mediaActionListener = null
        unregisterMediaObserver()
        ioExecutor.shutdownNow()
        filePathCallback?.onReceiveValue(null)
        filePathCallback = null
        webView.destroy()
        super.onDestroy()
    }
}
