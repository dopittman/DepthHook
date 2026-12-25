import { sfxVolume } from './input-settings.js'
// The visual receipt always appears. Sound is enabled by an explicit gesture.
export function createBreachAudio() {
  let context: AudioContext | undefined, buffer: Promise<AudioBuffer> | undefined
  function unlock() {
    context ??= new AudioContext()
    void context.resume().catch(() => {})
    const device = context
    buffer ??= fetch('./breach.mp3').then(response => {
      if (!response.ok) throw new Error('Breach sound unavailable')
      return response.arrayBuffer()
    }).then(bytes => device.decodeAudioData(bytes))
    void buffer.catch(() => { buffer = undefined })
  }
  async function play() {
    if (!context || context.state !== 'running' || !buffer || document.hidden) return
    try {
      const loaded = await buffer
      const source = context.createBufferSource(), gain = context.createGain()
      source.buffer = loaded
      gain.gain.value = .65 * sfxVolume()
      source.connect(gain).connect(context.destination)
      source.onended = () => { source.disconnect(); gain.disconnect() }
      source.start()
    } catch { /* The same haul and receipt remain available with sound muted. */ }
  }
  return { unlock, play }
}
