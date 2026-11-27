// All sound is synthesized with the Web Audio API: no audio files, no network.
// A fuller autumn music loop (plucked lead, walking bass, soft hats) runs under
// the game, farm ambience (birdsong, wind in the trees) drifts behind it, and
// each event gets its own little sound: gobble, jump boing, corn blip, dash
// whoosh, lane swish, farmer taunt, thud, alarm when the farmer closes in,
// fanfare on escape, sad slide on being caught.

const MUSIC_LEAD = [523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33, 523.25, 587.33, 659.25, 523.25, 440.0, 523.25, 587.33, 659.25];
const MUSIC_BASS = [130.81, 98.0, 110.0, 146.83, 130.81, 98.0, 110.0, 130.81, 130.81, 98.0, 110.0, 146.83, 130.81, 98.0, 110.0, 130.81];

export function createAudio() {
  let context = null;
  let muted = false;
  let musicTimer = null;
  let musicStep = 0;
  let ambienceTimer = null;
  let windNodes = null;

  function ensure() {
    if (context) {
      if (context.state === 'suspended') context.resume();
      return context;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  function tone(freq, start, duration, type, volume, slideTo) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const now = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  function noise(start, duration, volume, lowpass, slideTo) {
    const ctx = ensure();
    if (!ctx || muted) return;
    const now = ctx.currentTime + start;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(lowpass, now);
    if (slideTo) filter.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start(now);
  }

  const sounds = {
    /** The turkey's signature: three quick low gobbles. */
    gobble() {
      tone(180, 0, 0.09, 'sawtooth', 0.12, 120);
      tone(180, 0.11, 0.09, 'sawtooth', 0.12, 110);
      tone(220, 0.22, 0.14, 'sawtooth', 0.14, 130);
    },
    jump() {
      tone(280, 0, 0.16, 'sine', 0.16, 620);
    },
    doubleJump() {
      tone(420, 0, 0.14, 'sine', 0.14, 840);
    },
    slide() {
      noise(0, 0.18, 0.1, 900);
    },
    /** Dash: a rising whoosh. */
    dash() {
      noise(0, 0.28, 0.18, 400, 3200);
      tone(220, 0, 0.24, 'sine', 0.08, 660);
    },
    /** Lane switch: a quick swish. */
    lane() {
      noise(0, 0.09, 0.08, 1400, 2400);
    },
    /** The farmer's taunt: two gruff honks. */
    taunt() {
      tone(140, 0, 0.14, 'square', 0.1, 100);
      tone(130, 0.18, 0.18, 'square', 0.1, 90);
    },
    corn() {
      tone(880, 0, 0.07, 'triangle', 0.16);
      tone(1318, 0.06, 0.1, 'triangle', 0.14);
    },
    goldenCorn() {
      tone(880, 0, 0.08, 'triangle', 0.16);
      tone(1108, 0.07, 0.08, 'triangle', 0.16);
      tone(1318, 0.14, 0.14, 'triangle', 0.16);
    },
    shield() {
      tone(523, 0, 0.12, 'sine', 0.14, 784);
      tone(784, 0.1, 0.18, 'sine', 0.12, 1046);
    },
    feather() {
      tone(659, 0, 0.1, 'sine', 0.14);
      tone(988, 0.09, 0.16, 'sine', 0.14);
    },
    stumble() {
      noise(0, 0.22, 0.22, 500);
      tone(160, 0, 0.22, 'sawtooth', 0.14, 70);
    },
    hide() {
      noise(0, 0.3, 0.08, 600);
    },
    alarm() {
      tone(660, 0, 0.12, 'square', 0.07);
      tone(660, 0.16, 0.12, 'square', 0.07);
    },
    sprint() {
      tone(392, 0, 0.1, 'triangle', 0.12, 784);
    },
    escape() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      notes.forEach((freq, i) => tone(freq, i * 0.13, 0.22, 'triangle', 0.16));
    },
    caught() {
      const notes = [392, 370, 349, 311];
      notes.forEach((freq, i) => tone(freq, i * 0.22, 0.3, 'sawtooth', 0.1));
    },
    click() {
      tone(700, 0, 0.05, 'square', 0.06);
    },
  };

  function startMusic() {
    if (musicTimer !== null) return;
    ensure();
    musicTimer = window.setInterval(() => {
      if (muted || !context) return;
      const lead = MUSIC_LEAD[musicStep % MUSIC_LEAD.length];
      const bass = MUSIC_BASS[musicStep % MUSIC_BASS.length];
      tone(lead, 0, 0.32, 'triangle', 0.04);
      if (musicStep % 2 === 0) tone(bass, 0, 0.5, 'sine', 0.055);
      if (musicStep % 4 === 2) noise(0, 0.05, 0.02, 6000);
      musicStep += 1;
    }, 320);
  }

  function stopMusic() {
    if (musicTimer !== null) {
      window.clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  /** Farm ambience: a looping wind bed plus random birdsong. */
  function startAmbience() {
    if (ambienceTimer !== null) return;
    const ctx = ensure();
    if (!ctx) return;
    try {
      const length = Math.floor(ctx.sampleRate * 3);
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      const gain = ctx.createGain();
      gain.gain.value = 0.015;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.11;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.008;
      lfo.connect(lfoGain).connect(gain.gain);
      source.connect(filter).connect(gain).connect(ctx.destination);
      source.start();
      lfo.start();
      windNodes = { source, lfo, gain };
    } catch {
      windNodes = null;
    }
    ambienceTimer = window.setInterval(() => {
      if (muted || !context) return;
      if (Math.random() < 0.6) {
        const base = 2200 + Math.random() * 1400;
        const chirps = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < chirps; i += 1) {
          tone(base + Math.random() * 300, i * 0.09, 0.06, 'sine', 0.025, base * 1.2);
        }
      }
    }, 2600);
  }

  function stopAmbience() {
    if (ambienceTimer !== null) {
      window.clearInterval(ambienceTimer);
      ambienceTimer = null;
    }
    if (windNodes) {
      try {
        windNodes.source.stop();
        windNodes.lfo.stop();
      } catch {
        // Already stopped.
      }
      windNodes = null;
    }
  }

  return {
    sounds,
    startMusic,
    stopMusic,
    startAmbience,
    stopAmbience,
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
    /** Unlock audio on the first user gesture; browsers block sound before one. */
    unlock() {
      ensure();
    },
  };
}
