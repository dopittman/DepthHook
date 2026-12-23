// Let Phaser boot on its usual clock. Drive the cast and toggle controls through
// their DOM handlers, reacting to the same warning a player sees in the shaft.
export async function play(cast, { respond, expected }) {
  return cast.evaluate((cast, { respond, expected }) => {
    const reel = document.querySelector('[data-testid="reel"]');
    const threat = document.querySelector('#threat');
    const pending = new Map();
    const request = window.requestAnimationFrame;
    const cancel = window.cancelAnimationFrame;
    const clock = Object.getOwnPropertyDescriptor(performance, 'now');
    const ticks = [];
    const labels = new Set();
    let now = 0;
    let nextId = 0;
    try {
      window.requestAnimationFrame = callback => {
        pending.set(++nextId, callback);
        return nextId;
      };
      window.cancelAnimationFrame = id => pending.delete(id);
      Object.defineProperty(performance, 'now', { configurable: true, value: () => now });
      cast.click();
      for (let frame = 1; frame <= 1600; frame++) {
        if (!pending.size) break;
        now = Math.ceil(frame * 1_000_000 / 30) / 1000;
        const callbacks = [...pending.values()];
        pending.clear();
        for (const callback of callbacks) callback(now);
        const { tick, phase, capture, contact, threat: cue } = window.gravehookSnapshot;
        ticks.push({ tick, phase, capture, contact, threat: cue });
        const visible = threat.checkVisibility() && threat.getBoundingClientRect().height > 0;
        if (visible !== Boolean(cue)) throw Error('Warning visibility mismatch at tick ' + tick);
        if (visible) labels.add(threat.textContent);
        if (phase === expected) break;
        if (!reel.disabled) {
          const shouldHold = !respond || !visible;
          if (shouldHold !== (reel.getAttribute('aria-pressed') === 'true')) reel.click();
        }
      }
      return { ticks, labels: [...labels], state: window.gravehookSnapshot,
        events: window.gravehookEvents, commands: window.gravehookCommands };
    } finally {
      window.requestAnimationFrame = request;
      window.cancelAnimationFrame = cancel;
      if (clock) Object.defineProperty(performance, 'now', clock);
      else delete performance.now;
    }
  }, { respond, expected });
}

