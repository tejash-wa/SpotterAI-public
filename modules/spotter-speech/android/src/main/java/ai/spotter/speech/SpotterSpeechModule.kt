package ai.spotter.speech

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import com.k2fsa.sherpa.onnx.FeatureConfig
import com.k2fsa.sherpa.onnx.OfflineModelConfig
import com.k2fsa.sherpa.onnx.OfflineRecognizer
import com.k2fsa.sherpa.onnx.OfflineRecognizerConfig
import com.k2fsa.sherpa.onnx.OfflineSenseVoiceModelConfig
import com.k2fsa.sherpa.onnx.OfflineTransducerModelConfig
import com.k2fsa.sherpa.onnx.OfflineTts
import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsKokoroModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig
import com.k2fsa.sherpa.onnx.SileroVadModelConfig
import com.k2fsa.sherpa.onnx.Vad
import com.k2fsa.sherpa.onnx.VadModelConfig
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.math.abs
import kotlin.math.max
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext

/** Device-only diagnostic adapter. Model files are prepared outside Git. */
class SpotterSpeechModule : Module() {
  private var recognizer: OfflineRecognizer? = null
  private var recognizerId: String? = null
  private var vad: Vad? = null
  private var synthesizer: OfflineTts? = null
  private var cachedCueText: String? = null
  private var cachedCueSamples: FloatArray? = null
  private var cachedCueRate = 0
  @Volatile private var activePlatformRecognizer: SpeechRecognizer? = null
  @Volatile private var activeAudioRecorder: AudioRecord? = null

  override fun definition() = ModuleDefinition {
    Name("SpotterSpeech")

    AsyncFunction("prepareModels") Coroutine { ->
      val context = appContext.reactContext ?: error("Android context unavailable")
      val asrLoadMs = if (recognizer == null) loadRecognizer(context, "zipformer-small-en-int8") else 0.0

      val ttsStart = SystemClock.elapsedRealtimeNanos()
      if (synthesizer == null) {
        val base = "models/kokoro"
        synthesizer = OfflineTts(
          assetManager = context.assets,
          config = OfflineTtsConfig(
            model = OfflineTtsModelConfig(
              kokoro = OfflineTtsKokoroModelConfig(
                model = "$base/model.int8.onnx",
                voices = "$base/voices.bin",
                tokens = "$base/tokens.txt",
                dataDir = ensureEspeakData(context)
              ),
              numThreads = 2
            )
          )
        )
      }
      mapOf("asrLoadMs" to asrLoadMs, "ttsLoadMs" to elapsedMs(ttsStart))
    }

    AsyncFunction("prepareRecognizer") Coroutine { modelId: String ->
      val context = appContext.reactContext ?: error("Android context unavailable")
      val asrLoadMs = loadRecognizer(context, modelId)
      mapOf("modelId" to modelId, "asrLoadMs" to asrLoadMs, "vadLoadMs" to loadVad(context))
    }

    AsyncFunction("preparePlatformRecognizer") Coroutine { modelId: String ->
      require(modelId == "android-on-device" || modelId == "android-default") { "Unknown Android recognizer: $modelId" }
      val context = appContext.reactContext ?: error("Android context unavailable")
      check(context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
        "Microphone permission is required"
      }
      val available = withContext(Dispatchers.Main) {
        if (modelId == "android-on-device")
          Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
        else SpeechRecognizer.isRecognitionAvailable(context)
      }
      check(available) { "$modelId speech recognition is unavailable on this phone" }
      mapOf("modelId" to modelId, "asrLoadMs" to 0.0, "vadLoadMs" to 0.0)
    }

    AsyncFunction("recordWithPlatformRecognizer") Coroutine { modelId: String ->
      require(modelId == "android-on-device" || modelId == "android-default") { "Unknown Android recognizer: $modelId" }
      val context = appContext.reactContext ?: error("Android context unavailable")
      check(context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
        "Microphone permission is required"
      }
      withContext(Dispatchers.Main) {
        val available = if (modelId == "android-on-device")
          Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
        else SpeechRecognizer.isRecognitionAvailable(context)
        check(available) {
          "$modelId speech recognition is unavailable on this phone"
        }
        suspendCancellableCoroutine { continuation ->
          val platformRecognizer = if (modelId == "android-on-device") SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
            else SpeechRecognizer.createSpeechRecognizer(context)
          activePlatformRecognizer = platformRecognizer
          val handler = Handler(Looper.getMainLooper())
          val start = SystemClock.elapsedRealtimeNanos()
          var beginning: Long? = null
          var endpoint: Long? = null
          var timeout: Runnable? = null
          var finished = false
          fun cleanup() {
            timeout?.let(handler::removeCallbacks)
            if (activePlatformRecognizer === platformRecognizer) activePlatformRecognizer = null
            platformRecognizer.destroy()
          }
          fun finish(transcript: String) {
            if (finished) return
            finished = true
            val endedAt = endpoint
            val now = SystemClock.elapsedRealtimeNanos()
            cleanup()
            if (continuation.isActive) continuation.resume(mapOf(
              "transcript" to transcript,
              "captureMs" to ((endedAt ?: now) - start) / 1_000_000.0,
              "decodeMs" to (if (endedAt == null) 0.0 else (now - endedAt) / 1_000_000.0),
              "sampleCount" to 0,
              "speechMs" to (if (beginning == null || endedAt == null) 0.0 else (endedAt - beginning!!) / 1_000_000.0),
              "endpointDetected" to (endedAt != null)
            ))
          }
          fun fail(message: String) {
            if (finished) return
            finished = true
            cleanup()
            if (continuation.isActive) continuation.resumeWithException(IllegalStateException(message))
          }
          platformRecognizer.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) = Unit
            override fun onBeginningOfSpeech() { beginning = SystemClock.elapsedRealtimeNanos() }
            override fun onRmsChanged(rmsdB: Float) = Unit
            override fun onBufferReceived(buffer: ByteArray?) = Unit
            override fun onEndOfSpeech() { endpoint = SystemClock.elapsedRealtimeNanos() }
            override fun onError(error: Int) {
              if (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) finish("")
              else fail("$modelId recognizer error $error")
            }
            override fun onResults(results: Bundle?) {
              finish(results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty())
            }
            override fun onPartialResults(partialResults: Bundle?) = Unit
            override fun onEvent(eventType: Int, params: Bundle?) = Unit
          })
          timeout = Runnable { fail("$modelId recognizer timed out after 10 seconds") }
          handler.postDelayed(timeout!!, 10_000)
          continuation.invokeOnCancellation { handler.post { if (!finished) { finished = true; cleanup() } } }
          platformRecognizer.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
          })
        }
      }
    }

    AsyncFunction("cancelRecognition") Coroutine { ->
      withContext(Dispatchers.Main) { activePlatformRecognizer?.cancel() }
      val recorder = activeAudioRecorder
      if (recorder?.recordingState == AudioRecord.RECORDSTATE_RECORDING) recorder.stop()
    }

    AsyncFunction("recordAndTranscribe") Coroutine { durationMs: Int ->
      require(durationMs in 1000..10000) { "Capture must be 1–10 seconds" }
      val context = appContext.reactContext ?: error("Android context unavailable")
      check(context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
        "Microphone permission is required"
      }
      val model = recognizer ?: error("Prepare speech models first")
      val rate = 16000
      val minBuffer = AudioRecord.getMinBufferSize(
        rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT
      )
      check(minBuffer > 0) { "16 kHz microphone capture is unavailable" }
      val recorder = AudioRecord(
        MediaRecorder.AudioSource.VOICE_RECOGNITION,
        rate,
        AudioFormat.CHANNEL_IN_MONO,
        AudioFormat.ENCODING_PCM_16BIT,
        max(minBuffer, 4096)
      )
      val count = rate * durationMs / 1000
      val samples = FloatArray(count)
      val buffer = ShortArray(2048)
      var copied = 0
      val captureStart = SystemClock.elapsedRealtimeNanos()
      try {
        check(recorder.state == AudioRecord.STATE_INITIALIZED) { "Microphone failed to initialize" }
        activeAudioRecorder = recorder
        recorder.startRecording()
        while (copied < count) {
          val read = recorder.read(buffer, 0, minOf(buffer.size, count - copied), AudioRecord.READ_BLOCKING)
          check(read > 0) { "Microphone read failed: $read" }
          for (index in 0 until read) samples[copied + index] = buffer[index] / 32768.0f
          copied += read
        }
      } finally {
        if (activeAudioRecorder === recorder) activeAudioRecorder = null
        if (recorder.recordingState == AudioRecord.RECORDSTATE_RECORDING) recorder.stop()
        recorder.release()
      }
      val captureMs = elapsedMs(captureStart)
      val stream = model.createStream()
      try {
        stream.acceptWaveform(samples, rate)
        val decodeStart = SystemClock.elapsedRealtimeNanos()
        model.decode(stream)
        mapOf(
          "transcript" to model.getResult(stream).text,
          "captureMs" to captureMs,
          "decodeMs" to elapsedMs(decodeStart),
          "sampleCount" to copied
        )
      } finally {
        stream.release()
      }
    }

    AsyncFunction("recordUntilSilence") Coroutine { ->
      val context = appContext.reactContext ?: error("Android context unavailable")
      check(context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
        "Microphone permission is required"
      }
      val model = recognizer ?: error("Prepare a speech recognizer first")
      val detector = vad ?: error("Prepare voice activity detection first")
      val rate = 16000
      val windowSize = 512
      val minBuffer = AudioRecord.getMinBufferSize(
        rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT
      )
      check(minBuffer > 0) { "16 kHz microphone capture is unavailable" }
      val recorder = AudioRecord(
        MediaRecorder.AudioSource.VOICE_RECOGNITION,
        rate,
        AudioFormat.CHANNEL_IN_MONO,
        AudioFormat.ENCODING_PCM_16BIT,
        max(minBuffer, 4096)
      )
      val buffer = ShortArray(windowSize)
      var segment: FloatArray? = null
      var heardSpeech = false
      var endpointDetected = false
      val captureStart = SystemClock.elapsedRealtimeNanos()
      try {
        check(recorder.state == AudioRecord.STATE_INITIALIZED) { "Microphone failed to initialize" }
        detector.reset()
        activeAudioRecorder = recorder
        recorder.startRecording()
        while (elapsedMs(captureStart) < 8000 && segment == null) {
          var filled = 0
          while (filled < windowSize) {
            val read = recorder.read(buffer, filled, windowSize - filled, AudioRecord.READ_BLOCKING)
            check(read > 0) { "Microphone read failed: $read" }
            filled += read
          }
          detector.acceptWaveform(FloatArray(windowSize) { buffer[it] / 32768.0f })
          heardSpeech = heardSpeech || detector.isSpeechDetected()
          if (!detector.empty()) {
            segment = detector.front().samples.copyOf()
            detector.pop()
            endpointDetected = true
          }
          if (!heardSpeech && elapsedMs(captureStart) >= 2500) break
        }
        if (segment == null && heardSpeech) {
          detector.flush()
          if (!detector.empty()) {
            segment = detector.front().samples.copyOf()
            detector.pop()
          }
        }
      } finally {
        if (activeAudioRecorder === recorder) activeAudioRecorder = null
        if (recorder.recordingState == AudioRecord.RECORDSTATE_RECORDING) recorder.stop()
        recorder.release()
      }
      val captureMs = elapsedMs(captureStart)
      val samples = segment
      if (samples == null) {
        mapOf(
          "transcript" to "", "captureMs" to captureMs, "decodeMs" to 0.0,
          "sampleCount" to 0, "speechMs" to 0.0, "endpointDetected" to false
        )
      } else {
        val stream = model.createStream()
        try {
          stream.acceptWaveform(samples, rate)
          val decodeStart = SystemClock.elapsedRealtimeNanos()
          model.decode(stream)
          mapOf(
            "transcript" to model.getResult(stream).text,
            "captureMs" to captureMs,
            "decodeMs" to elapsedMs(decodeStart),
            "sampleCount" to samples.size,
            "speechMs" to samples.size * 1000.0 / rate,
            "endpointDetected" to endpointDetected
          )
        } finally {
          stream.release()
        }
      }
    }

    AsyncFunction("speak") Coroutine { text: String ->
      require(text.isNotBlank() && text.length <= 160) { "Use a short, nonempty cue" }
      val model = synthesizer ?: error("Prepare speech models first")
      val start = SystemClock.elapsedRealtimeNanos()
      var firstChunkMs = 0.0
      val audio = model.generateWithCallback(text, callback = { samples ->
        if (firstChunkMs == 0.0 && samples.isNotEmpty()) firstChunkMs = elapsedMs(start)
        1
      })
      val generationMs = elapsedMs(start)
      check(audio.samples.isNotEmpty()) { "TTS returned no audio" }
      playAudio(audio.samples, audio.sampleRate, start, generationMs, firstChunkMs)
    }

    AsyncFunction("prepareCachedCue") Coroutine { text: String ->
      require(text.isNotBlank() && text.length <= 160) { "Use a short, nonempty cue" }
      val model = synthesizer ?: error("Prepare speech models first")
      val start = SystemClock.elapsedRealtimeNanos()
      val audio = model.generate(text)
      check(audio.samples.isNotEmpty()) { "TTS returned no audio" }
      cachedCueText = text
      cachedCueSamples = audio.samples.copyOf()
      cachedCueRate = audio.sampleRate
      mapOf(
        "generationMs" to elapsedMs(start),
        "audioDurationMs" to (audio.samples.size * 1000.0 / audio.sampleRate)
      )
    }

    AsyncFunction("playCachedCue") Coroutine { text: String ->
      check(cachedCueText == text) { "Prepare this cue before playback" }
      val samples = cachedCueSamples ?: error("Prepare this cue before playback")
      val start = SystemClock.elapsedRealtimeNanos()
      playAudio(samples, cachedCueRate, start, 0.0, 0.0)
    }

    AsyncFunction("releaseModels") Coroutine { ->
      recognizer?.release()
      synthesizer?.release()
      vad?.release()
      recognizer = null
      recognizerId = null
      synthesizer = null
      vad = null
      cachedCueText = null
      cachedCueSamples = null
      cachedCueRate = 0
    }

    OnDestroy {
      recognizer?.release()
      synthesizer?.release()
      vad?.release()
      recognizer = null
      recognizerId = null
      synthesizer = null
      vad = null
      cachedCueText = null
      cachedCueSamples = null
      cachedCueRate = 0
    }
  }

  private fun playAudio(
    samples: FloatArray, sampleRate: Int, start: Long, generationMs: Double, firstChunkMs: Double
  ): Map<String, Double> {
    var clipped = 0
    var run = 0
    var longestRun = 0
    for (sample in samples) {
      if (abs(sample) >= 0.99f) {
        clipped++
        run++
        longestRun = max(longestRun, run)
      } else {
        run = 0
      }
    }
    val track = AudioTrack.Builder()
      .setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY)
          .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
          .build()
      )
      .setAudioFormat(
        AudioFormat.Builder()
          .setEncoding(AudioFormat.ENCODING_PCM_FLOAT)
          .setSampleRate(sampleRate)
          .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
          .build()
      )
      .setBufferSizeInBytes(max(4096, sampleRate * 4))
      .setTransferMode(AudioTrack.MODE_STREAM)
      .build()
    return try {
      check(track.state == AudioTrack.STATE_INITIALIZED) { "AudioTrack failed to initialize" }
      track.play()
      var firstWriteMs = 0.0
      var written = 0
      while (written < samples.size) {
        val firstBuffer = written == 0
        val count = track.write(
          samples, written,
          if (firstBuffer) minOf(1024, samples.size) else samples.size - written,
          AudioTrack.WRITE_BLOCKING
        )
        check(count > 0) { "AudioTrack write failed: $count" }
        if (firstBuffer) firstWriteMs = elapsedMs(start)
        written += count
      }
      val playbackDeadline = SystemClock.elapsedRealtime() + 30000
      while (track.playbackHeadPosition < written && SystemClock.elapsedRealtime() < playbackDeadline) {
        Thread.sleep(20)
      }
      mapOf(
        "generationMs" to generationMs,
        "firstChunkMs" to firstChunkMs,
        "firstWriteMs" to firstWriteMs,
        "playbackMs" to elapsedMs(start),
        "audioDurationMs" to (samples.size * 1000.0 / sampleRate),
        "clippedFraction" to (clipped.toDouble() / samples.size),
        "longestClippedRunMs" to (longestRun * 1000.0 / sampleRate)
      )
    } finally {
      track.stop()
      track.release()
    }
  }

  private fun elapsedMs(startNs: Long): Double =
    (SystemClock.elapsedRealtimeNanos() - startNs) / 1_000_000.0

  private fun loadRecognizer(context: Context, modelId: String): Double {
    require(modelId == "zipformer-small-en-int8" || modelId == "sensevoice-small-int8") {
      "Unknown speech recognizer: $modelId"
    }
    if (recognizer != null && recognizerId == modelId) return 0.0
    recognizer?.release()
    recognizer = null
    recognizerId = null
    val start = SystemClock.elapsedRealtimeNanos()
    val modelConfig = if (modelId == "zipformer-small-en-int8") {
      val base = "models/zipformer"
      OfflineModelConfig(
        transducer = OfflineTransducerModelConfig(
          encoder = "$base/encoder-epoch-99-avg-1.int8.onnx",
          decoder = "$base/decoder-epoch-99-avg-1.int8.onnx",
          joiner = "$base/joiner-epoch-99-avg-1.int8.onnx"
        ),
        tokens = "$base/tokens.txt",
        numThreads = 2
      )
    } else {
      val base = "models/sensevoice"
      OfflineModelConfig(
        senseVoice = OfflineSenseVoiceModelConfig(
          model = "$base/model.int8.onnx",
          language = "en",
          useInverseTextNormalization = true
        ),
        tokens = "$base/tokens.txt",
        numThreads = 2
      )
    }
    recognizer = OfflineRecognizer(
      assetManager = context.assets,
      config = OfflineRecognizerConfig(
        featConfig = FeatureConfig(sampleRate = 16000, featureDim = 80),
        modelConfig = modelConfig
      )
    )
    recognizerId = modelId
    return elapsedMs(start)
  }

  private fun loadVad(context: Context): Double {
    if (vad != null) return 0.0
    val start = SystemClock.elapsedRealtimeNanos()
    vad = Vad(
      assetManager = context.assets,
      config = VadModelConfig(
        sileroVadModelConfig = SileroVadModelConfig(
          model = "models/vad/silero_vad.onnx",
          threshold = 0.5f,
          minSilenceDuration = 0.25f,
          minSpeechDuration = 0.25f,
          windowSize = 512,
          maxSpeechDuration = 7.0f
        ),
        sampleRate = 16000,
        numThreads = 1
      )
    )
    return elapsedMs(start)
  }

  private fun ensureEspeakData(context: Context): String {
    val source = "models/kokoro/espeak-ng-data"
    val destination = File(context.filesDir, "speech/espeak-ng-data")
    val marker = File(destination, ".spotter-kokoro-0_19-complete")
    if (!marker.isFile) {
      copyAssetDirectory(context, source, destination)
      marker.writeText("kokoro-int8-en-v0_19")
    }
    return destination.absolutePath
  }

  private fun copyAssetDirectory(context: Context, source: String, destination: File) {
    val children = context.assets.list(source) ?: error("Missing asset directory: $source")
    check(children.isNotEmpty()) { "Empty asset directory: $source" }
    check(destination.mkdirs() || destination.isDirectory) { "Cannot create $destination" }
    for (child in children) {
      val asset = "$source/$child"
      val target = File(destination, child)
      val descendants = context.assets.list(asset) ?: error("Cannot list asset: $asset")
      if (descendants.isEmpty()) {
        context.assets.open(asset).use { input ->
          target.outputStream().use { output -> input.copyTo(output) }
        }
      } else {
        copyAssetDirectory(context, asset, target)
      }
    }
  }
}
