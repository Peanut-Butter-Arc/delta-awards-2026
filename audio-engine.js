// Motor de Audio Cinemático para Delta Awards 2026 (100% Web Audio API + soporte MP3 opcional)
class DeltaAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.compressor = null;
    this.reverbNode = null;
    this.noiseBuffer = null;

    this.masterVolume = 0.85;
    this.musicEnabled = true;
    this.sfxEnabled = true;
    this.muted = false;

    this.suspenseTimer = null;
    this.riserNodes = [];
    this.suspenseStep = 0;
    this.suspenseIntensity = 0; // 0 = off, 1 = suspense, 2 = tension escalation
    this.lastTickTime = 0;

    // Soporte opcional de archivos MP3 propios
    this.customSuspenseEl = null;
    this.customRevealEl = null;
    this.customSuspenseUrl = null;
    this.customRevealUrl = null;
  }

  init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 6;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.22;

      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      // Delay / Echo cinemático ligero para profundidad de auditorio
      const delay = this.ctx.createDelay(1.0);
      delay.delayTime.value = 0.24;
      const delayFeedback = this.ctx.createGain();
      delayFeedback.gain.value = 0.28;
      const delayFilter = this.ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 2600;

      delay.connect(delayFilter);
      delayFilter.connect(delayFeedback);
      delayFeedback.connect(delay);
      delayFilter.connect(this.compressor);
      this.reverbNode = delay;

      this.musicGain.connect(this.compressor);
      this.sfxGain.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this._createNoiseBuffer(2.0);
      this._syncVolumes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  _createNoiseBuffer(seconds) {
    const length = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  _syncVolumes() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const master = this.muted ? 0 : this.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.03);
    this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.58 : 0, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? 0.92 : 0, now, 0.03);

    if (this.customSuspenseEl) {
      this.customSuspenseEl.volume = this.muted || !this.musicEnabled ? 0 : Math.min(1, this.masterVolume * 0.85);
    }
    if (this.customRevealEl) {
      this.customRevealEl.volume = this.muted || !this.sfxEnabled ? 0 : Math.min(1, this.masterVolume);
    }
  }

  setVolume(val) {
    this.masterVolume = Math.max(0, Math.min(1, val));
    this._syncVolumes();
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = enabled;
    if (!enabled) this.stopSuspense();
    this._syncVolumes();
  }

  setSfxEnabled(enabled) {
    this.sfxEnabled = enabled;
    this._syncVolumes();
  }

  toggleMute() {
    this.muted = !this.muted;
    this._syncVolumes();
    return this.muted;
  }

  setCustomTrack(type, url) {
    if (type === 'suspense') {
      if (this.customSuspenseUrl) URL.revokeObjectURL(this.customSuspenseUrl);
      this.customSuspenseUrl = url;
      if (this.customSuspenseEl) {
        this.customSuspenseEl.pause();
        this.customSuspenseEl = null;
      }
      if (url) {
        this.customSuspenseEl = new Audio(url);
        this.customSuspenseEl.loop = true;
      }
    } else if (type === 'reveal') {
      if (this.customRevealUrl) URL.revokeObjectURL(this.customRevealUrl);
      this.customRevealUrl = url;
      if (this.customRevealEl) {
        this.customRevealEl.pause();
        this.customRevealEl = null;
      }
      if (url) {
        this.customRevealEl = new Audio(url);
      }
    }
    this._syncVolumes();
  }

  // =========================================================
  // MÚSICA DE SUSPENSO (2 NIVELES: MISTERIO -> ESCALACIÓN)
  // =========================================================
  startSuspense(intensity = 1) {
    this.init();
    if (!this.musicEnabled) return;

    // Si hay MP3 personalizado de suspenso
    if (this.customSuspenseEl) {
      this._stopSynthLoop();
      this.suspenseIntensity = intensity;
      if (this.customSuspenseEl.paused) {
        this.customSuspenseEl.currentTime = 0;
        this.customSuspenseEl.play().catch(() => {});
      }
      if (intensity >= 2) this._playEscalationRiser();
      return;
    }

    if (this.suspenseIntensity === intensity && this.suspenseTimer) return;
    this._stopSynthLoop();
    this.suspenseIntensity = intensity;
    this.suspenseStep = 0;

    const stepMs = intensity === 2 ? 125 : 155;
    const notesBass = [73.42, 73.42, 87.31, 65.41]; // D2, D2, F2, C2
    const arpMystery = [293.66, 349.23, 415.30, 440.00, 349.23, 415.30, 523.25, 440.00]; // Dm tensión
    const arpTension = [349.23, 415.30, 466.16, 554.37, 415.30, 466.16, 587.33, 659.25];

    const tick = () => {
      if (!this.musicEnabled || this.suspenseIntensity === 0) return;
      const now = this.ctx.currentTime;
      const s = this.suspenseStep;

      // 1. Pulso sub-grave en los tiempos 0 y 8 (y 4/12 en tensión)
      if (s % 8 === 0 || (intensity === 2 && s % 4 === 0)) {
        const barIdx = Math.floor(s / 8) % notesBass.length;
        this._playBassPulse(notesBass[barIdx], now, intensity === 2 ? 0.42 : 0.55);
      }

      // 2. Latido de corazón cinematográfico (lub-dub)
      if (s % 8 === 0 || s % 8 === 2) {
        this._playHeartbeat(now, s % 8 === 0 ? 0.34 : 0.22);
      }

      // 3. Reloj / Arpegio de misterio
      if (s % 2 === 0 || intensity === 2) {
        const pool = intensity === 2 ? arpTension : arpMystery;
        const freq = pool[s % pool.length];
        this._playTensionPluck(freq, now, intensity === 2 ? 0.14 : 0.10);
      }

      // 4. Hi-hat / tic-tac metálico en tensión
      if (s % 2 === 1) {
        this._playTickHat(now, intensity === 2 ? 0.09 : 0.045);
      }

      // 5. Redoble de tarola progresivo en Fase 2
      if (intensity === 2) {
        this._playSnareRollHit(now, 0.06 + ((s % 16) / 16) * 0.12);
      }

      this.suspenseStep = (s + 1) % 32;
    };

    tick();
    this.suspenseTimer = setInterval(tick, stepMs);

    if (intensity === 2) {
      this._playEscalationRiser();
    }
  }

  escalateSuspense() {
    this.startSuspense(2);
  }

  stopSuspense() {
    this.suspenseIntensity = 0;
    this._stopSynthLoop();
    if (this.customSuspenseEl && !this.customSuspenseEl.paused) {
      this.customSuspenseEl.pause();
    }
  }

  _stopSynthLoop() {
    if (this.suspenseTimer) {
      clearInterval(this.suspenseTimer);
      this.suspenseTimer = null;
    }
    for (const node of this.riserNodes) {
      try { node.stop(); } catch (_) {}
    }
    this.riserNodes = [];
  }

  _playBassPulse(freq, time, dur) {
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, time);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 0.5, time);

    filter.type = 'lowpass';
    filter.Q.value = 5.5;
    filter.frequency.setValueAtTime(340, time);
    filter.frequency.exponentialRampToValueAtTime(95, time + dur);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.32, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);

    osc.start(time);
    osc2.start(time);
    osc.stop(time + dur + 0.02);
    osc2.stop(time + dur + 0.02);
  }

  _playHeartbeat(time, vol) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, time);
    osc.frequency.exponentialRampToValueAtTime(38, time + 0.14);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);

    osc.connect(gain);
    gain.connect(this.musicGain);
    osc.start(time);
    osc.stop(time + 0.18);
  }

  _playTensionPluck(freq, time, vol) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq * 2, time);
    filter.Q.value = 2.4;

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(vol, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    gain.connect(this.reverbNode);

    osc.start(time);
    osc.stop(time + 0.24);
  }

  _playTickHat(time, vol) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6800;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(time);
    src.stop(time + 0.05);
  }

  _playSnareRollHit(time, vol) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1850;
    filter.Q.value = 1.6;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.075);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    src.start(time);
    src.stop(time + 0.08);
  }

  _playEscalationRiser() {
    const now = this.ctx.currentTime;
    const dur = 3.8;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + dur);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(300, now);
    filter.frequency.exponentialRampToValueAtTime(2800, now + dur);
    filter.Q.value = 3.5;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + dur * 0.9);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    gain.connect(this.reverbNode);

    osc.start(now);
    osc.stop(now + dur + 0.05);
    this.riserNodes.push(osc);
  }

  // =========================================================
  // EFECTOS DE SONIDO (SFX)
  // =========================================================
  playIntroPowerUp() {
    this.init();
    if (!this.sfxEnabled) return;
    const now = this.ctx.currentTime;

    // Turbina / Power-Up ascendente
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(65, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.55);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

    const flt = this.ctx.createBiquadFilter();
    flt.type = 'lowpass';
    flt.frequency.setValueAtTime(220, now);
    flt.frequency.exponentialRampToValueAtTime(4200, now + 0.55);

    osc.connect(flt);
    flt.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.72);

    // Acorde heroico Delta
    setTimeout(() => this._playFanfareChord([146.83, 220, 293.66, 369.99, 440, 587.33], 0.9), 260);
  }

  playTransitionWhoosh() {
    this.init();
    if (!this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 1.8;
    filter.frequency.setValueAtTime(240, now);
    filter.frequency.exponentialRampToValueAtTime(2600, now + 0.18);
    filter.frequency.exponentialRampToValueAtTime(180, now + 0.45);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.26, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.48);
  }

  playClawSlash() {
    this.init();
    if (!this.sfxEnabled) return;
    const now = this.ctx.currentTime;

    // Corte metálico rápido
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 4.2;
    filter.frequency.setValueAtTime(4200, now);
    filter.frequency.exponentialRampToValueAtTime(480, now + 0.28);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.42, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.32);

    // Golpe grave
    this._playSubDrop(now, 0.38);
  }

  playLaserLock() {
    this.init();
    if (!this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    [520, 780, 1040].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.065);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.18, now + i * 0.065 + 0.06);
      gain.gain.setValueAtTime(0.14, now + i * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.065 + 0.09);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + i * 0.065);
      osc.stop(now + i * 0.065 + 0.1);
    });
  }

  playTypeTick() {
    if (!this.ctx || !this.sfxEnabled) return;
    const nowMs = performance.now();
    if (nowMs - this.lastTickTime < 75) return;
    this.lastTickTime = nowMs;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1400 + Math.random() * 400, now);
    gain.gain.setValueAtTime(0.032, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  playCameraShutter() {
    this.init();
    if (!this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    [0, 0.06].forEach((offset, idx) => {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = idx === 0 ? 2200 : 3200;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(idx === 0 ? 0.35 : 0.25, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.045);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      src.start(now + offset);
      src.stop(now + offset + 0.05);
    });
  }

  playRevealFanfare() {
    this.init();
    this.stopSuspense();

    if (!this.sfxEnabled) return;

    // Si hay archivo MP3 personalizado de revelación
    if (this.customRevealEl) {
      this.customRevealEl.currentTime = 0;
      this.customRevealEl.play().catch(() => {});
      this.playCameraShutter();
      return;
    }

    const now = this.ctx.currentTime;

    // 1. Sub-drop explosivo
    this._playSubDrop(now, 0.65);

    // 2. Disparo de cámara DSLR
    this.playCameraShutter();

    // 3. Acorde triunfal de metales/synth (Re Mayor 9)
    this._playFanfareChord([146.83, 220.0, 293.66, 369.99, 440.0, 554.37, 659.25], 1.35);

    // 4. Cascada brillante ascendente
    const sparkle = [587.33, 739.99, 880.0, 1174.66, 1479.98];
    sparkle.forEach((freq, i) => {
      const t = now + 0.08 + i * 0.075;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.16, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.55);
      osc.connect(g);
      g.connect(this.sfxGain);
      g.connect(this.reverbNode);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  playFinaleFirework() {
    this.init();
    if (!this.sfxEnabled) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.setValueAtTime(1600, now);
    flt.frequency.exponentialRampToValueAtTime(320, now + 0.45);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.sfxGain);
    g.connect(this.reverbNode);
    src.start(now);
    src.stop(now + 0.5);
  }

  _playSubDrop(time, dur) {
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, time);
    osc.frequency.exponentialRampToValueAtTime(34, time + dur);
    g.gain.setValueAtTime(0.55, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(time);
    osc.stop(time + dur + 0.03);
  }

  _playFanfareChord(freqs, dur) {
    const now = this.ctx.currentTime;
    freqs.forEach((freq) => {
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(freq, now);
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq * 1.005, now); // Detune cálido tipo metales

      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(700, now);
      flt.frequency.exponentialRampToValueAtTime(3800, now + 0.14);
      flt.frequency.exponentialRampToValueAtTime(1400, now + dur);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.045);
      g.gain.setValueAtTime(0.075, now + dur * 0.45);
      g.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc1.connect(flt);
      osc2.connect(flt);
      flt.connect(g);
      g.connect(this.sfxGain);
      g.connect(this.reverbNode);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + dur + 0.04);
      osc2.stop(now + dur + 0.04);
    });
  }
}

window.deltaAudio = new DeltaAudioEngine();
