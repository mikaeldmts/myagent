// The microphone never connects to the speakers. Measure before gain changes
// so that quieting the recording cannot lower its own detection threshold.
export function voiceInput(ctx, stream, nativeOnly = false) {
  const meter = ctx.createAnalyser()
  const input = ctx.createMediaStreamSource(stream)
  meter.fftSize = 2048
  meter.smoothingTimeConstant = 0
  const samples = new Float32Array(meter.fftSize)
  const spectrum = new Float32Array(meter.frequencyBinCount)
  const binsPerHz = meter.fftSize / ctx.sampleRate
  const low = Math.ceil(140 * binsPerHz)
  const high = Math.min(spectrum.length, Math.floor(4000 * binsPerHz))
  const nodes = [input, meter]
  let output, gain
  let source = input

  function filter(type, hz, q) {
    const node = ctx.createBiquadFilter()
    nodes.push(node)
    node.type = type
    node.frequency.value = Math.min(hz, ctx.sampleRate * .45)
    node.Q.value = q
    source.connect(node)
    source = node
  }

  try {
    // Common mains fundamentals, with linear Q for notch filters.
    filter('notch', 50, 4)
    filter('notch', 60, 4)
    // Fourth-order Butterworth high-pass. Web Audio represents Q for
    // high/low-pass filters in dB. Keep the upper consonants in the recording.
    filter('highpass', 110, -5.33)
    filter('highpass', 110, 2.32)
    filter('lowpass', 7400, -3)
  } catch {
    source = input
  }
  source.connect(meter)

  if (!nativeOnly) {
    try {
      output = ctx.createMediaStreamDestination()
      nodes.push(output)
      try { output.channelCount = 1 } catch { /* some engines fix the destination at stereo */ }
      const delay = ctx.createDelay(.2)
      gain = ctx.createGain()
      nodes.push(delay, gain)
      // Let the meter see the start of a word before it reaches the recorder,
      // including when the visitor interrupts speech.
      delay.delayTime.value = .075
      gain.gain.value = 1
      source.connect(delay).connect(gain).connect(output)
    } catch {
      output?.stream.getTracks().forEach(track => track.stop())
      output = gain = null
    }
  }

  let lastLoud = -Infinity
  let previousGain = 1
  function measure() {
    meter.getFloatTimeDomainData(samples)
    let sum = 0
    for (const sample of samples) sum += sample * sample
    const rms = Math.sqrt(sum / samples.length)
    if (rms < .001 || !meter.getFloatFrequencyData) return rms

    // Reject energy concentrated below the voice band and broadband hiss.
    // Flatness is the geometric/arithmetic mean ratio of bin powers. Use
    // unsmoothed frames so a vowel can open the gate immediately after noise.
    meter.getFloatFrequencyData(spectrum)
    let total = 0, band = 0, logPower = 0
    for (let i = 0; i < spectrum.length; i++) {
      const db = Math.max(-120, spectrum[i])
      const power = 10 ** (db / 10)
      total += power
      if (i >= low && i <= high) {
        band += power
        logPower += db
      }
    }
    // Some mobile engines return an empty spectrum while providing PCM.
    if (!Number.isFinite(total) || total <= spectrum.length * 1.01e-12) return rms
    const count = high - low + 1
    const flatness = 10 ** (logPower / (10 * count)) * count / band
    if (band < total * .22 || flatness > .45 || (flatness > .3 && band < total * .67)) return 0
    return rms * Math.sqrt(band / total)
  }

  return {
    stream: output?.stream || stream,
    measure,
    adjust(rms, threshold, now) {
      if (!gain) return
      if (rms > .075) lastLoud = now
      // Leave a tail for fricatives. Never boost silence. Gentle, bounded
      // gain for soft voices avoids pumping when hardware AGC is also active.
      const quiet = rms < threshold * .75
      const target = quiet ? .22 : now - lastLoud < 350 ? 1 : Math.min(2, Math.max(1, .025 / rms))
      if (target !== previousGain) {
        gain.gain.setTargetAtTime(target, ctx.currentTime, quiet ? .13 : .015)
        previousGain = target
      }
    },
    close() {
      for (const node of nodes) {
        try { node.disconnect() } catch { /* audio route already torn down */ }
      }
      output?.stream.getTracks().forEach(track => track.stop())
    },
  }
}
