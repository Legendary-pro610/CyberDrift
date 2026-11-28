/**
 * CYBER DRIFT 3D - Synthwave Procedural Audio Engine
 * Pure Web Audio API synthesis: driving synthwave bassline arpeggio,
 * dynamic engine acceleration pitch, nitro whoosh, shard chimes, and crash impacts.
 */

class SynthwaveAudio {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem('cyberdrift_muted') === 'true';
    this.isPlayingMusic = false;

    // Engine sound nodes
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;

    // Music loop interval & state
    this.musicTimer = null;
    this.stepIndex = 0;

    // Driving 16-step Synthwave Bassline frequencies (D Minor / Cyberpunk vibe)
    // Notes: D2 (73.42Hz), F2 (87.31Hz), G2 (98.00Hz), A2 (110.00Hz), C3 (130.81Hz)
    this.bassPattern = [
      73.42, 73.42, 146.83, 73.42,
      87.31, 87.31, 174.61, 87.31,
      98.00, 98.00, 196.00, 98.00,
      110.00, 98.00, 87.31, 73.42
    ];
  }

  init() {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch (e) {}
  }

  startAudio() {
    try {
      this.init();
      if (!this.ctx || this.muted) return;
      this.startEngineSound();
      this.startMusic();
    } catch (e) {}
  }

  stopAudio() {
    try {
      this.stopMusic();
      this.stopEngineSound();
    } catch (e) {}
  }

  toggleMute() {
    try {
      this.muted = !this.muted;
      try { localStorage.setItem('cyberdrift_muted', this.muted); } catch (e) {}
      if (this.muted) {
        this.stopAudio();
      } else {
        this.startAudio();
      }
    } catch (e) {}
    return this.muted;
  }

  // --- Dynamic Engine Sound ---
  startEngineSound() {
    if (this.engineOsc || this.muted) return;
    try {
      this.engineOsc = this.ctx.createOscillator();
      this.engineGain = this.ctx.createGain();
      this.engineFilter = this.ctx.createBiquadFilter();

      this.engineOsc.type = 'sawtooth';
      this.engineOsc.frequency.setValueAtTime(45, this.ctx.currentTime); // Low idle rumble

      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.setValueAtTime(180, this.ctx.currentTime);
      this.engineFilter.Q.setValueAtTime(3, this.ctx.currentTime);

      this.engineGain.gain.setValueAtTime(0.08, this.ctx.currentTime);

      this.engineOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);

      this.engineOsc.start();
    } catch (e) {
      console.warn('Engine audio start error:', e);
    }
  }

  updateEngineSpeed(speedRatio) {
    if (!this.engineOsc || this.muted) return;
    // speedRatio is 0.0 to 2.0 (idle to nitro)
    const baseFreq = 45 + speedRatio * 85;
    const filterFreq = 180 + speedRatio * 400;
    const now = this.ctx.currentTime;

    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.08);
    this.engineFilter.frequency.setTargetAtTime(filterFreq, now, 0.08);
  }

  stopEngineSound() {
    if (this.engineOsc) {
      try {
        this.engineOsc.stop();
        this.engineOsc.disconnect();
      } catch (e) {}
      this.engineOsc = null;
    }
  }

  // --- Synthwave Bassline Arpeggio ---
  startMusic() {
    if (this.isPlayingMusic || this.muted) return;
    this.isPlayingMusic = true;
    this.stepIndex = 0;

    // 132 BPM Synthwave 16th-note pulse (approx 113ms per step)
    const stepDuration = 113;
    this.musicTimer = setInterval(() => {
      this.playBassStep();
    }, stepDuration);
  }

  stopMusic() {
    this.isPlayingMusic = false;
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  playBassStep() {
    if (this.muted || !this.ctx) return;
    try {
      const freq = this.bassPattern[this.stepIndex];
      this.stepIndex = (this.stepIndex + 1) % this.bassPattern.length;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(380, this.ctx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(80, this.ctx.currentTime + 0.1);
      filter.Q.setValueAtTime(4, this.ctx.currentTime);

      gain.gain.setValueAtTime(0.06, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.1);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(this.ctx.currentTime);
      osc.stop(this.ctx.currentTime + 0.11);
    } catch (e) {}
  }

  // --- Sound Effects ---

  // Arcade Golden Coin Pick-up Ding
  playShardCollect() {
    if (this.muted) return;
    this.init();
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      // Classic iconic two-tone coin arpeggio (B5 -> E6)
      osc.frequency.setValueAtTime(987.77, now);
      osc.frequency.setValueAtTime(1318.51, now + 0.08);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.setValueAtTime(0.25, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.48);
    } catch (e) {}
  }

  // Nitro Turbo Activation Whoosh
  playNitro() {
    if (this.muted) return;
    this.init();
    try {
      // Noise buffer for jet thruster whoosh
      const bufferSize = this.ctx.sampleRate * 0.6;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(400, this.ctx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(2200, this.ctx.currentTime + 0.5);
      filter.Q.setValueAtTime(3, this.ctx.currentTime);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.55);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.ctx.destination);

      noise.start(this.ctx.currentTime);
    } catch (e) {}
  }

  // Vehicle Collision / Crash
  playCrash() {
    if (this.muted) return;
    this.init();
    try {
      // Low impact thud
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(150, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(25, this.ctx.currentTime + 0.5);

      gain.gain.setValueAtTime(0.35, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.5);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(this.ctx.currentTime);
      osc.stop(this.ctx.currentTime + 0.55);

      // Metal crunch noise
      const bufferSize = this.ctx.sampleRate * 0.4;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      const noiseFilter = this.ctx.createBiquadFilter();
      noiseFilter.type = 'lowpass';
      noiseFilter.frequency.setValueAtTime(800, this.ctx.currentTime);

      const noiseGain = this.ctx.createGain();
      noiseGain.gain.setValueAtTime(0.25, this.ctx.currentTime);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.4);

      noise.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(this.ctx.destination);
      noise.start(this.ctx.currentTime);
    } catch (e) {}
  }
}

window.soundEngine = new SynthwaveAudio();
