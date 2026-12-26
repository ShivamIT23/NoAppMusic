package online.noappmusic.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ContentUris
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.provider.MediaStore
import android.util.Base64
import android.util.Size
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class MusicPlaybackService : Service() {

    private var wakeLock: PowerManager.WakeLock? = null
    private lateinit var mediaSession: MediaSession
    private val artExecutor = Executors.newSingleThreadExecutor()

    private var currentTitle: String = "NoAppMusic"
    private var currentArtist: String = "Tap to play music"
    private var currentAlbum: String = "NoAppMusic"
    private var currentCoverUrl: String = ""
    private var currentArtBitmap: Bitmap? = null
    private var currentIsPlaying: Boolean = false
    private var currentPositionMs: Long = 0L
    private var currentDurationMs: Long = 0L

    companion object {
        const val CHANNEL_ID = "noappmusic_playback"
        const val NOTIFICATION_ID = 1001
        const val ACTION_START = "online.noappmusic.app.ACTION_START"
        const val ACTION_STOP = "online.noappmusic.app.ACTION_STOP"
        const val ACTION_UPDATE_MEDIA = "online.noappmusic.app.ACTION_UPDATE_MEDIA"
        const val ACTION_UPDATE_POSITION = "online.noappmusic.app.ACTION_UPDATE_POSITION"
        const val ACTION_PLAY = "online.noappmusic.app.ACTION_PLAY"
        const val ACTION_PAUSE = "online.noappmusic.app.ACTION_PAUSE"
        const val ACTION_NEXT = "online.noappmusic.app.ACTION_NEXT"
        const val ACTION_PREV = "online.noappmusic.app.ACTION_PREV"

        const val EXTRA_TITLE = "title"
        const val EXTRA_ARTIST = "artist"
        const val EXTRA_ALBUM = "album"
        const val EXTRA_COVER_URL = "coverUrl"
        const val EXTRA_IS_PLAYING = "isPlaying"
        const val EXTRA_POSITION_MS = "positionMs"
        const val EXTRA_DURATION_MS = "durationMs"

        @Volatile
        var mediaActionListener: ((action: String, seekSec: Double) -> Unit)? = null
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
        initMediaSession()
    }

    private fun initMediaSession() {
        mediaSession = MediaSession(this, "NoAppMusicSession").apply {
            setCallback(object : MediaSession.Callback() {
                override fun onPlay() {
                    mediaActionListener?.invoke("play", -1.0)
                }

                override fun onPause() {
                    mediaActionListener?.invoke("pause", -1.0)
                }

                override fun onSkipToNext() {
                    mediaActionListener?.invoke("next", -1.0)
                }

                override fun onSkipToPrevious() {
                    mediaActionListener?.invoke("prev", -1.0)
                }

                override fun onSeekTo(pos: Long) {
                    currentPositionMs = pos
                    updatePlaybackState()
                    mediaActionListener?.invoke("seek", pos / 1000.0)
                }

                override fun onStop() {
                    mediaActionListener?.invoke("pause", -1.0)
                }
            })
            isActive = true
        }
        updateMetadata()
        updatePlaybackState()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                mediaActionListener?.invoke("pause", -1.0)
                stopForeground(STOP_FOREGROUND_REMOVE)
                releaseWakeLock()
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_PLAY -> {
                mediaActionListener?.invoke("play", -1.0)
                return START_STICKY
            }
            ACTION_PAUSE -> {
                mediaActionListener?.invoke("pause", -1.0)
                return START_STICKY
            }
            ACTION_NEXT -> {
                mediaActionListener?.invoke("next", -1.0)
                return START_STICKY
            }
            ACTION_PREV -> {
                mediaActionListener?.invoke("prev", -1.0)
                return START_STICKY
            }
            ACTION_UPDATE_MEDIA -> {
                val title = intent.getStringExtra(EXTRA_TITLE)
                val artist = intent.getStringExtra(EXTRA_ARTIST)
                val album = intent.getStringExtra(EXTRA_ALBUM)
                val coverUrl = intent.getStringExtra(EXTRA_COVER_URL) ?: ""
                currentIsPlaying = intent.getBooleanExtra(EXTRA_IS_PLAYING, false)
                currentPositionMs = intent.getLongExtra(EXTRA_POSITION_MS, 0L).coerceAtLeast(0L)
                currentDurationMs = intent.getLongExtra(EXTRA_DURATION_MS, 0L).coerceAtLeast(0L)

                if (!title.isNullOrBlank()) currentTitle = title
                if (!artist.isNullOrBlank()) currentArtist = artist
                if (!album.isNullOrBlank()) currentAlbum = album

                val coverChanged = coverUrl != currentCoverUrl
                currentCoverUrl = coverUrl

                updateMetadata()
                updatePlaybackState()
                refreshForegroundNotification()

                if (coverChanged) {
                    loadCoverArtAsync(coverUrl)
                }
                return START_STICKY
            }
            ACTION_UPDATE_POSITION -> {
                val newPlaying = intent.getBooleanExtra(EXTRA_IS_PLAYING, currentIsPlaying)
                currentPositionMs = intent.getLongExtra(EXTRA_POSITION_MS, currentPositionMs).coerceAtLeast(0L)
                val dur = intent.getLongExtra(EXTRA_DURATION_MS, currentDurationMs).coerceAtLeast(0L)
                val durChanged = dur != currentDurationMs && dur > 0L
                val playingChanged = newPlaying != currentIsPlaying
                currentIsPlaying = newPlaying
                if (dur > 0L) currentDurationMs = dur

                if (durChanged) updateMetadata()
                updatePlaybackState()
                if (playingChanged) {
                    if (currentIsPlaying) acquireWakeLock() else releaseWakeLock()
                    refreshForegroundNotification()
                }
                return START_STICKY
            }
            else -> {
                refreshForegroundNotification()
                if (currentIsPlaying) acquireWakeLock() else releaseWakeLock()
                return START_STICKY
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        artExecutor.shutdownNow()
        try {
            mediaSession.isActive = false
            mediaSession.release()
        } catch (_: Exception) {
        }
        releaseWakeLock()
        super.onDestroy()
    }

    private fun refreshForegroundNotification() {
        val notification = buildNotification()
        val fgsType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
        } else {
            0
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, fgsType)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
        if (currentIsPlaying) {
            acquireWakeLock()
        } else {
            releaseWakeLock()
        }
    }

    private fun updateMetadata() {
        val builder = MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, currentTitle)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, currentArtist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, currentAlbum)
            .putLong(MediaMetadata.METADATA_KEY_DURATION, currentDurationMs)
        currentArtBitmap?.let { bmp ->
            builder.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, bmp)
            builder.putBitmap(MediaMetadata.METADATA_KEY_ART, bmp)
        }
        mediaSession.setMetadata(builder.build())
    }

    private fun updatePlaybackState() {
        val state = if (currentIsPlaying) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED
        val speed = if (currentIsPlaying) 1.0f else 0.0f
        val actions =
            PlaybackState.ACTION_PLAY or
                PlaybackState.ACTION_PAUSE or
                PlaybackState.ACTION_PLAY_PAUSE or
                PlaybackState.ACTION_SKIP_TO_NEXT or
                PlaybackState.ACTION_SKIP_TO_PREVIOUS or
                PlaybackState.ACTION_SEEK_TO or
                PlaybackState.ACTION_STOP

        val playbackState = PlaybackState.Builder()
            .setActions(actions)
            .setState(state, currentPositionMs, speed)
            .build()
        mediaSession.setPlaybackState(playbackState)
    }

    private fun loadCoverArtAsync(coverUrl: String) {
        if (coverUrl.isBlank()) {
            currentArtBitmap = null
            updateMetadata()
            refreshForegroundNotification()
            return
        }
        artExecutor.execute {
            val bitmap: Bitmap? = try {
                when {
                    coverUrl.contains("/__native_media__/art/") -> {
                        val albumId = coverUrl.substringAfterLast("/").toLongOrNull()
                        if (albumId != null && albumId > 0L) {
                            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                                val uri = ContentUris.withAppendedId(
                                    MediaStore.Audio.Albums.EXTERNAL_CONTENT_URI,
                                    albumId
                                )
                                contentResolver.loadThumbnail(uri, Size(256, 256), null)
                            } else {
                                val uri = ContentUris.withAppendedId(
                                    android.net.Uri.parse("content://media/external/audio/albumart"),
                                    albumId
                                )
                                contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) }
                            }
                        } else null
                    }
                    coverUrl.startsWith("data:image/") -> {
                        val base64Part = coverUrl.substringAfter("base64,", "")
                        if (base64Part.isNotEmpty()) {
                            val bytes = Base64.decode(base64Part, Base64.DEFAULT)
                            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
                        } else null
                    }
                    coverUrl.startsWith("https://") -> {
                        val conn = (URL(coverUrl).openConnection() as HttpURLConnection).apply {
                            connectTimeout = 5000
                            readTimeout = 5000
                            doInput = true
                        }
                        conn.connect()
                        conn.inputStream.use { BitmapFactory.decodeStream(it) }
                    }
                    else -> null
                }
            } catch (_: Exception) {
                null
            }

            if (coverUrl == currentCoverUrl) {
                currentArtBitmap = bitmap
                updateMetadata()
                refreshForegroundNotification()
            }
        }
    }

    private fun acquireWakeLock() {
        if (wakeLock?.isHeld == true) return
        val pm = getSystemService(POWER_SERVICE) as PowerManager
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "NoAppMusic::PlaybackWakeLock").apply {
            setReferenceCounted(false)
            acquire()
        }
    }

    private fun releaseWakeLock() {
        try {
            if (wakeLock?.isHeld == true) {
                wakeLock?.release()
            }
        } catch (_: Exception) {
        } finally {
            wakeLock = null
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Music Playback",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Shows the currently playing track with controls on the lock screen and notification shade"
                setShowBadge(false)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
            val manager = getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(channel)
        }
    }

    private fun servicePendingIntent(action: String, requestCode: Int): PendingIntent {
        val intent = Intent(this, MusicPlaybackService::class.java).apply {
            this.action = action
        }
        return PendingIntent.getService(
            this,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun buildNotification(): Notification {
        val openIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val openPendingIntent = PendingIntent.getActivity(
            this,
            0,
            openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val playPauseAction = if (currentIsPlaying) {
            Notification.Action.Builder(
                android.graphics.drawable.Icon.createWithResource(this, android.R.drawable.ic_media_pause),
                "Pause",
                servicePendingIntent(ACTION_PAUSE, 2)
            ).build()
        } else {
            Notification.Action.Builder(
                android.graphics.drawable.Icon.createWithResource(this, android.R.drawable.ic_media_play),
                "Play",
                servicePendingIntent(ACTION_PLAY, 2)
            ).build()
        }

        val prevAction = Notification.Action.Builder(
            android.graphics.drawable.Icon.createWithResource(this, android.R.drawable.ic_media_previous),
            "Previous",
            servicePendingIntent(ACTION_PREV, 1)
        ).build()

        val nextAction = Notification.Action.Builder(
            android.graphics.drawable.Icon.createWithResource(this, android.R.drawable.ic_media_next),
            "Next",
            servicePendingIntent(ACTION_NEXT, 3)
        ).build()

        val mediaStyle = Notification.MediaStyle()
            .setMediaSession(mediaSession.sessionToken)
            .setShowActionsInCompactView(0, 1, 2)

        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, CHANNEL_ID)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }

        builder
            .setSmallIcon(R.drawable.ic_stat_music)
            .setContentTitle(currentTitle)
            .setContentText(currentArtist)
            .setSubText(currentAlbum)
            .setContentIntent(openPendingIntent)
            .setOngoing(currentIsPlaying)
            .setOnlyAlertOnce(true)
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setStyle(mediaStyle)
            .addAction(prevAction)
            .addAction(playPauseAction)
            .addAction(nextAction)

        currentArtBitmap?.let { builder.setLargeIcon(it) }

        return builder.build()
    }
}
