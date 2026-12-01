// Cheap synth sound: a handful of WebAudio oscillator blips, no audio files, no network. The
// context is created on the first user gesture (browsers block sound before one), and every
// method is a no-op until then, so the screenshot scenes stay silent and deterministic.

export function createAudio() {
  let ctx = null;
  let master = null;

  function ensure() {
    if (ctx !== null) return true;
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (AudioContext === undefined) return false;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.12;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  function blip(freqFrom, freqTo, duration, type, volume) {
    if (!ensure() || ctx === null || master === null) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqFrom, now);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqTo), now + duration);
      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + duration);
    } catch {
      // Sound is garnish: a failure here must never break the game.
    }
  }

  return {
    /** Call from any user gesture so later sounds are allowed to play. */
    unlock() {
      ensure();
    },
    shoot() {
      blip(880, 420, 0.07, 'square', 0.25);
    },
    hit() {
      blip(220, 60, 0.18, 'sawtooth', 0.5);
    },
    explosion() {
      blip(320, 40, 0.35, 'sawtooth', 0.6);
      blip(160, 30, 0.4, 'triangle', 0.5);
    },
    dash() {
      blip(300, 900, 0.14, 'sine', 0.4);
    },
    waveClear() {
      blip(523, 523, 0.1, 'triangle', 0.4);
      setTimeout(() => blip(659, 659, 0.1, 'triangle', 0.4), 90);
      setTimeout(() => blip(784, 784, 0.16, 'triangle', 0.4), 180);
    },
    gameOver() {
      blip(392, 392, 0.2, 'triangle', 0.5);
      setTimeout(() => blip(311, 311, 0.2, 'triangle', 0.5), 200);
      setTimeout(() => blip(233, 110, 0.5, 'triangle', 0.5), 400);
    },
  };
}
