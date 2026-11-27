// All sound is synthesized with the Web Audio API: no audio files, no network.
// A tiny autumn music loop (plucked notes over a soft bass) runs under the game,
// and each event gets its own little sound: gobble, jump boing, corn blip, thud,
// alarm when the farmer closes in, fanfare on escape, sad slide on being caught.

const MUSIC_NOTES = [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25, 440.0];
const MUSIC_BASS = [130.81, 98.0, 110.0, 146.83, 130.81, 98.0, 110.0, 130.81];

export function createAudio() {
  let context = null;
  let muted = false;
  let musicTimer = null;
  let musicStep = 0;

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

  function noise(start, duration, volume, lowpass) {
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
    filter.frequency.value = lowpass;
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
      const note = MUSIC_NOTES[musicStep % MUSIC_NOTES.length];
      const bass = MUSIC_BASS[musicStep % MUSIC_BASS.length];
      tone(note, 0, 0.34, 'triangle', 0.045);
      if (musicStep % 2 === 0) tone(bass, 0, 0.5, 'sine', 0.06);
      musicStep += 1;
    }, 340);
  }

  function stopMusic() {
    if (musicTimer !== null) {
      window.clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  return {
    sounds,
    startMusic,
    stopMusic,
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
