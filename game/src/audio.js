// Sprout Hollow — every sound is synthesised with WebAudio: short oscillator blips and
// filtered noise, no audio files. The context is created lazily on the first user gesture,
// so the page never needs autoplay permission, and M toggles mute.

export function createAudio() {
  let context = null;
  let muted = false;

  function ctx() {
    if (!context) {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    }
    if (context.state === 'suspended') void context.resume();
    return context;
  }

  /** One oscillator note: frequency, seconds, shape, and how loud. */
  function note(freq, seconds, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
    if (muted) return;
    const ac = ctx();
    if (!ac) return;
    const start = ac.currentTime + when;
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(gain, start + 0.015);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    osc.connect(amp).connect(ac.destination);
    osc.start(start);
    osc.stop(start + seconds + 0.05);
  }

  /** A burst of filtered noise, for water and rustles. */
  function noise(seconds, filterFreq = 1200, gain = 0.1, when = 0) {
    if (muted) return;
    const ac = ctx();
    if (!ac) return;
    const start = ac.currentTime + when;
    const length = Math.max(1, Math.floor(ac.sampleRate * seconds));
    const buffer = ac.createBuffer(1, length, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ac.createBufferSource();
    source.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const amp = ac.createGain();
    amp.gain.setValueAtTime(gain, start);
    amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
    source.connect(filter).connect(amp).connect(ac.destination);
    source.start(start);
  }

  return {
    get muted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    /** Warm up the context from a real gesture so later sounds play at once. */
    unlock() {
      ctx();
    },
    plant() {
      note(320, 0.12, 'sine', 0.12, 0, 520);
      noise(0.08, 900, 0.05);
    },
    water() {
      noise(0.35, 1400, 0.12);
      note(620, 0.18, 'sine', 0.04, 0.05, 380);
    },
    harvest() {
      note(660, 0.14, 'triangle', 0.12);
      note(880, 0.2, 'triangle', 0.12, 0.09);
    },
    coin() {
      note(1180, 0.1, 'sine', 0.09, 0, 1560);
    },
    levelUp() {
      [523, 659, 784, 1047].forEach((freq, i) => note(freq, 0.22, 'triangle', 0.11, i * 0.09));
    },
    pest() {
      note(900, 0.09, 'square', 0.05, 0, 500);
      note(700, 0.09, 'square', 0.05, 0.08, 420);
    },
    dayEnd() {
      [392, 494, 587].forEach((freq, i) => note(freq, 0.3, 'sine', 0.09, i * 0.13));
    },
    click() {
      note(500, 0.06, 'sine', 0.06);
    },
    error() {
      note(180, 0.14, 'sawtooth', 0.05, 0, 140);
    },
  };
}
