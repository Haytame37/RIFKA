// Alert sounds and vibration (Web Audio). Best effort: blocked until a user gesture
// on some browsers, in which case the vibration and the on-screen alert still work.

export function playPingSound() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    // Loud 6-stage alert sequence over 3.5 seconds
    [0, 0.4, 0.8, 1.2, 1.6, 2.0].forEach((delay, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.type = "sine";
      const freq = idx % 2 === 0 ? 880 : 1320;
      osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
      gain.gain.setValueAtTime(0.8, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.35);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.35);
    });
  } catch {
    // Web Audio unavailable or blocked until a user gesture: vibration still runs
  }

  // Heavy vibration pattern for pocket awareness
  if (navigator.vibrate) {
    navigator.vibrate([400, 150, 400, 150, 400, 150, 600, 200, 800]);
  }
}

export function playRegroupSiren() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8, 2.1].forEach((delay, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain); gain.connect(ctx.destination);
      osc.type = "sawtooth";
      const freq = idx % 2 === 0 ? 750 : 1100;
      osc.frequency.setValueAtTime(freq, ctx.currentTime + delay);
      gain.gain.setValueAtTime(0.7, ctx.currentTime + delay);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.28);
      osc.start(ctx.currentTime + delay);
      osc.stop(ctx.currentTime + delay + 0.28);
    });
  } catch {
    // Web Audio unavailable or blocked until a user gesture: vibration still runs
  }

  if (navigator.vibrate) {
    navigator.vibrate([600, 200, 600, 200, 600, 200, 1000]);
  }
}
