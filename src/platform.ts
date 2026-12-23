// Browser frame clock. The application advances in elapsed milliseconds.
export function startFrames(advance: (elapsedMs: number) => boolean) {
  let previous = performance.now()
  let handle = requestAnimationFrame(frame)
  const resetClock = () => { previous = performance.now() }
  document.addEventListener('visibilitychange', resetClock)
  function stop() {
    cancelAnimationFrame(handle)
    document.removeEventListener('visibilitychange', resetClock)
  }
  function frame(now: number) {
    const elapsed = document.hidden ? 0 : Math.max(0, now - previous)
    previous = now
    if (advance(elapsed)) handle = requestAnimationFrame(frame)
    else stop()
  }
  return stop
}
