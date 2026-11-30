package ai.spotter.audiofocus

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.Locale
import java.util.UUID
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout

/** Foreground-only audio-focus diagnostic; the workout loop remains provider-neutral. */
class SpotterAudioFocusModule : Module() {
  private val mainHandler = Handler(Looper.getMainLooper())
  private var tts: TextToSpeech? = null
  private var activeAbort: (() -> Unit)? = null

  override fun definition() = ModuleDefinition {
    Name("SpotterAudioFocus")

    AsyncFunction("prepare") Coroutine { ->
      val context = appContext.reactContext ?: error("Android context unavailable")
      withContext(Dispatchers.Main) {
        val ready = tts
        if (ready != null) {
          mapOf("engine" to (ready.defaultEngine ?: "system"), "loadMs" to 0.0)
        } else {
          withTimeout(10_000) {
            suspendCancellableCoroutine { continuation ->
              val start = SystemClock.elapsedRealtimeNanos()
              var candidate: TextToSpeech? = null
              candidate = TextToSpeech(context) { status ->
                mainHandler.post {
                  val engine = candidate
                  if (!continuation.isActive) {
                    engine?.shutdown()
                  } else if (status != TextToSpeech.SUCCESS || engine == null) {
                    engine?.shutdown()
                    continuation.resumeWithException(IllegalStateException("Android TTS initialization failed: $status"))
                  } else {
                    val language = engine.setLanguage(Locale.US)
                    val attributes = engine.setAudioAttributes(cueAudioAttributes())
                    if (language < TextToSpeech.LANG_AVAILABLE || attributes != TextToSpeech.SUCCESS) {
                      engine.shutdown()
                      continuation.resumeWithException(IllegalStateException("Android English TTS voice is unavailable"))
                    } else {
                      tts = engine
                      continuation.resume(mapOf(
                        "engine" to (engine.defaultEngine ?: "system"),
                        "loadMs" to elapsedMs(start)
                      ))
                    }
                  }
                }
              }
              continuation.invokeOnCancellation { mainHandler.post { candidate?.shutdown() } }
            }
          }
        }
      }
    }

    AsyncFunction("playCue") Coroutine { text: String ->
      require(text.isNotBlank() && text.length <= 160) { "Cue must be short and nonempty" }
      check(Build.VERSION.SDK_INT >= 26) { "This audio-focus diagnostic requires Android 8 or later" }
      val context = appContext.reactContext ?: error("Android context unavailable")
      withContext(Dispatchers.Main) {
        val engine = tts ?: error("Prepare Android TTS before playing a cue")
        check(activeAbort == null) { "A cue is already playing" }
        val manager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        suspendCancellableCoroutine { continuation ->
          val startedAt = SystemClock.elapsedRealtimeNanos()
          var focusGrantedAt = 0L
          var cueStartedAt = 0L
          var finished = false
          var timeout: Runnable? = null
          lateinit var request: AudioFocusRequest

          fun cleanup(): Boolean {
            timeout?.let(mainHandler::removeCallbacks)
            activeAbort = null
            return manager.abandonAudioFocusRequest(request) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
          }
          fun fail(message: String) {
            if (finished) return
            finished = true
            engine.stop()
            cleanup()
            if (continuation.isActive) continuation.resumeWithException(IllegalStateException(message))
          }
          fun complete(doneAt: Long) {
            if (finished) return
            finished = true
            val abandoned = cleanup()
            val releasedAt = SystemClock.elapsedRealtimeNanos()
            if (continuation.isActive) continuation.resume(mapOf(
              "engine" to (engine.defaultEngine ?: "system"),
              "focusRequestMs" to ((focusGrantedAt - startedAt) / 1_000_000.0),
              "cueStartMs" to (if (cueStartedAt == 0L) 0.0 else (cueStartedAt - startedAt) / 1_000_000.0),
              "cuePlaybackMs" to (if (cueStartedAt == 0L) 0.0 else (doneAt - cueStartedAt) / 1_000_000.0),
              "releaseAfterDoneMs" to ((releasedAt - doneAt) / 1_000_000.0),
              "focusGranted" to true,
              "focusAbandoned" to abandoned
            ))
          }

          val focusListener = AudioManager.OnAudioFocusChangeListener { change ->
            if (change == AudioManager.AUDIOFOCUS_LOSS || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
              mainHandler.post { fail("Audio focus was interrupted: $change") }
            }
          }
          request = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
            .setAudioAttributes(cueAudioAttributes())
            .setOnAudioFocusChangeListener(focusListener, mainHandler)
            .build()
          val result = manager.requestAudioFocus(request)
          if (result != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
            continuation.resumeWithException(IllegalStateException("Audio focus was not granted: $result"))
          } else {
            focusGrantedAt = SystemClock.elapsedRealtimeNanos()
            val utteranceId = UUID.randomUUID().toString()
            engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
              override fun onStart(id: String) {
                if (id == utteranceId) {
                  val at = SystemClock.elapsedRealtimeNanos()
                  mainHandler.post { cueStartedAt = at }
                }
              }
              override fun onDone(id: String) {
                if (id == utteranceId) {
                  val at = SystemClock.elapsedRealtimeNanos()
                  mainHandler.post { complete(at) }
                }
              }
              override fun onError(id: String) {
                if (id == utteranceId) mainHandler.post { fail("Android TTS playback failed") }
              }
              override fun onError(id: String, errorCode: Int) {
                if (id == utteranceId) mainHandler.post { fail("Android TTS playback failed: $errorCode") }
              }
            })
            activeAbort = { fail("Cue stopped before completion") }
            timeout = Runnable { fail("Cue playback timed out after 15 seconds") }
            mainHandler.postDelayed(timeout!!, 15_000)
            continuation.invokeOnCancellation { mainHandler.post { fail("Cue cancelled") } }
            if (engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, utteranceId) != TextToSpeech.SUCCESS) {
              fail("Android TTS could not queue the cue")
            }
          }
        }
      }
    }

    AsyncFunction("stopCue") Coroutine { ->
      withContext(Dispatchers.Main) { activeAbort?.invoke() }
    }

    OnActivityEntersBackground { mainHandler.post { activeAbort?.invoke() } }
    OnDestroy {
      mainHandler.post {
        activeAbort?.invoke()
        tts?.shutdown()
        tts = null
      }
    }
  }

  private fun cueAudioAttributes() = AudioAttributes.Builder()
    .setUsage(AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY)
    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
    .build()

  private fun elapsedMs(startNs: Long): Double =
    (SystemClock.elapsedRealtimeNanos() - startNs) / 1_000_000.0
}
