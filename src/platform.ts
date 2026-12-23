// Browser frame clock. The application advances in elapsed milliseconds.
export function startFrames(advance: (elapsedMs: number) => boolean) {
  let previous = performance.now()
  let handle = requestAnimationFrame(frame)
  function frame(now: number) {
    const elapsed = Math.max(0, now - previous)
    previous = now
    if (advance(elapsed)) handle = requestAnimationFrame(frame)
  }
  return () => cancelAnimationFrame(handle)
}
