// lab-kit · tone.js (Kit 1.3)
// Sounds that are part of the lesson (a note, a chord, a timbre, a beep to react to), with Web Audio. Apart from the kit's
// interface sounds (kit.js sound()): these play because the user asked for them, so the settings' Sounds switch doesn't mute them.
let ac = null,
  bus = null;

export function audio() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
    bus = ac.createDynamicsCompressor(); // several notes at once never clip
    bus.threshold.value = -14;
    bus.connect(ac.destination);
  }
  if (ac.state === "suspended") ac.resume();
  return ac;
}

const waves = new Map();
/** A periodic wave from amplitudes of the harmonics: cos[k], sin[k] with k = 1, 2, … (index 0 is the fundamental). */
export function wave(sin, cos = []) {
  const a = audio();
  if (!a) return null;
  const key = JSON.stringify([sin, cos]);
  if (!waves.has(key)) {
    const n = Math.max(sin.length, cos.length) + 1,
      re = new Float32Array(n),
      im = new Float32Array(n);
    for (let k = 1; k < n; k++) {
      re[k] = cos[k - 1] || 0;
      im[k] = sin[k - 1] || 0;
    }
    if (waves.size > 40) waves.clear();
    waves.set(key, a.createPeriodicWave(re, im));
  }
  return waves.get(key);
}
// the sound of the lab's keyboards: a soft organ, rich enough for beats between harmonics to be heard
export const ORGAN = [1, 0.5, 0.33, 0.2, 0.12, 0.08];

/** Starts a note; returns { stop(), set(freq) }. timbre: ORGAN-like amplitudes, or "sine". seconds: stops by itself. */
export function note(freq, { gain = 0.16, timbre = ORGAN, seconds = 0, attack = 0.012, release = 0.12 } = {}) {
  const a = audio();
  if (!a) return { stop() {}, set() {}, shape() {}, gain() {} };
  const o = a.createOscillator(),
    v = a.createGain(),
    now = a.currentTime;
  if (Array.isArray(timbre)) o.setPeriodicWave(wave(timbre));
  else o.type = timbre;
  o.frequency.value = freq;
  v.gain.setValueAtTime(0, now);
  v.gain.linearRampToValueAtTime(gain, now + attack);
  o.connect(v).connect(bus);
  o.onended = () => {
    try {
      o.disconnect();
      v.disconnect();
    } catch {}
  };
  o.start(now);
  let stopAt = Infinity;
  const stop = (at = a.currentTime) => {
    if (at >= stopAt) return;
    stopAt = at;
    if (typeof v.gain.cancelAndHoldAtTime === "function") v.gain.cancelAndHoldAtTime(at);
    else {
      v.gain.cancelScheduledValues(at);
      if (at <= a.currentTime + 1e-4) v.gain.setValueAtTime(v.gain.value, at);
    }
    v.gain.setTargetAtTime(0, at, release / 3);
    try {
      o.stop(at + release * 2);
    } catch {
      /* already stopped */
    }
  };
  if (seconds > 0) stop(now + seconds);
  return {
    stop: () => stop(),
    set: (f) => o.frequency.setTargetAtTime(f, a.currentTime, 0.015),
    shape: (sin, cos) => o.setPeriodicWave(wave(sin, cos)),
    gain: (x) => v.gain.setTargetAtTime(x, a.currentTime, 0.02),
  };
}

/** Plays samples (−1 … 1) at `rate` per second. Returns { stop(), time() }: seconds since it started, or null when it is over. */
export function play(samples, rate, { gain = 0.5, onEnd } = {}) {
  const a = audio();
  if (!a || !samples?.length) {
    onEnd?.();
    return { stop() {}, time: () => null };
  }
  const buf = a.createBuffer(1, samples.length, rate),
    src = a.createBufferSource(),
    v = a.createGain(),
    t0 = a.currentTime;
  buf.copyToChannel(samples instanceof Float32Array ? samples : Float32Array.from(samples), 0);
  src.buffer = buf;
  v.gain.value = gain;
  src.connect(v).connect(bus);
  let live = true;
  src.onended = () => {
    if (live) onEnd?.();
    live = false;
    try {
      src.disconnect();
      v.disconnect();
    } catch {}
  };
  src.start();
  return {
    stop() {
      if (!live) return;
      live = false;
      const at = a.currentTime;
      v.gain.cancelScheduledValues(at);
      v.gain.setValueAtTime(v.gain.value, at);
      v.gain.setTargetAtTime(0, at, 0.02);
      try {
        src.stop(at + 0.1);
      } catch {
        /* already stopped */
      }
    },
    time: () => (live ? a.currentTime - t0 : null),
  };
}
