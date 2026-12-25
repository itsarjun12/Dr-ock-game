/**
 * Procedural Web Audio synthesizer for all mechanical tentacle, flight,
 * slicing steel, laser plasma, explosion, and city impact sound effects.
 */
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuffer = null;
    this.muted = false;
    this.initialized = false;

    // Continuous loop nodes
    this.rotorGain = null;
    this.rotorFilter = null;
    this.rotorOsc = null;
    this.rotorOscGain = null;
    this.rotorLfo = null;
    this.rotorLfoGain = null;

    this.laserGain = null;
    this.laserOscA = null;
    this.laserOscB = null;
    this.laserFilter = null;
    this.laserNoiseGain = null;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.42;

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 18;
      comp.ratio.value = 6;
      comp.attack.value = 0.005;
      comp.release.value = 0.16;
      this.master.connect(comp);
      comp.connect(this.ctx.destination);

      // Shared white-noise buffer (2 seconds)
      const len = Math.floor(this.ctx.sampleRate * 2.0);
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      this._setupLoops();
      this.initialized = true;
    } catch {
      // Ignore if audio is blocked
    }
  }

  _setupLoops() {
    const ctx = this.ctx;

    // Propeller flight continuous loop (chopped wind + metallic turbine hum)
    const rotorNoise = ctx.createBufferSource();
    rotorNoise.buffer = this.noiseBuffer;
    rotorNoise.loop = true;

    this.rotorFilter = ctx.createBiquadFilter();
    this.rotorFilter.type = 'bandpass';
    this.rotorFilter.frequency.value = 320;
    this.rotorFilter.Q.value = 1.6;

    this.rotorGain = ctx.createGain();
    this.rotorGain.gain.value = 0.0001;

    this.rotorLfo = ctx.createOscillator();
    this.rotorLfo.type = 'triangle';
    this.rotorLfo.frequency.value = 13.5;
    this.rotorLfoGain = ctx.createGain();
    this.rotorLfoGain.gain.value = 0.0;

    rotorNoise.connect(this.rotorFilter);
    this.rotorFilter.connect(this.rotorGain);
    this.rotorGain.connect(this.master);

    this.rotorOsc = ctx.createOscillator();
    this.rotorOsc.type = 'sawtooth';
    this.rotorOsc.frequency.value = 92;
    const rotorOscFilter = ctx.createBiquadFilter();
    rotorOscFilter.type = 'lowpass';
    rotorOscFilter.frequency.value = 420;
    this.rotorOscGain = ctx.createGain();
    this.rotorOscGain.gain.value = 0.0001;

    this.rotorLfo.connect(this.rotorLfoGain);
    this.rotorLfoGain.connect(this.rotorFilter.frequency);

    this.rotorOsc.connect(rotorOscFilter);
    rotorOscFilter.connect(this.rotorOscGain);
    this.rotorOscGain.connect(this.master);

    rotorNoise.start();
    this.rotorOsc.start();
    this.rotorLfo.start();

    // Laser barrage continuous loop (dual detuned sawtooth + plasma sizzle)
    this.laserOscA = ctx.createOscillator();
    this.laserOscA.type = 'sawtooth';
    this.laserOscA.frequency.value = 145;

    this.laserOscB = ctx.createOscillator();
    this.laserOscB.type = 'square';
    this.laserOscB.frequency.value = 294;

    this.laserFilter = ctx.createBiquadFilter();
    this.laserFilter.type = 'bandpass';
    this.laserFilter.frequency.value = 1150;
    this.laserFilter.Q.value = 3.2;

    this.laserGain = ctx.createGain();
    this.laserGain.gain.value = 0.0001;

    const laserNoise = ctx.createBufferSource();
    laserNoise.buffer = this.noiseBuffer;
    laserNoise.loop = true;
    const laserNoiseFilter = ctx.createBiquadFilter();
    laserNoiseFilter.type = 'highpass';
    laserNoiseFilter.frequency.value = 2400;
    this.laserNoiseGain = ctx.createGain();
    this.laserNoiseGain.gain.value = 0.0001;

    this.laserOscA.connect(this.laserFilter);
    this.laserOscB.connect(this.laserFilter);
    this.laserFilter.connect(this.laserGain);
    this.laserGain.connect(this.master);

    laserNoise.connect(laserNoiseFilter);
    laserNoiseFilter.connect(this.laserNoiseGain);
    this.laserNoiseGain.connect(this.master);

    this.laserOscA.start();
    this.laserOscB.start();
    laserNoise.start();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  updateFlightRotor(intensity, speedNorm = 0) {
    if (!this.initialized || !this.rotorGain) return;
    const now = this.ctx.currentTime;
    const active = Math.max(0, Math.min(1, intensity));
    this.rotorGain.gain.setTargetAtTime(active * 0.42, now, 0.06);
    this.rotorOscGain.gain.setTargetAtTime(active * 0.12, now, 0.07);
    this.rotorFilter.frequency.setTargetAtTime(240 + active * 260 + speedNorm * 220, now, 0.08);
    this.rotorOsc.frequency.setTargetAtTime(78 + active * 58 + speedNorm * 38, now, 0.08);
    this.rotorLfo.frequency.setTargetAtTime(9 + active * 10 + speedNorm * 6, now, 0.08);
    this.rotorLfoGain.gain.setTargetAtTime(active * 170, now, 0.08);
  }

  updateLaserBeam(active, burning = false) {
    if (!this.initialized || !this.laserGain) return;
    const now = this.ctx.currentTime;
    const lvl = active ? 1 : 0;
    this.laserGain.gain.setTargetAtTime(lvl * 0.22, now, 0.03);
    this.laserNoiseGain.gain.setTargetAtTime(lvl * (burning ? 0.18 : 0.09), now, 0.04);
    this.laserFilter.frequency.setTargetAtTime(burning ? 1680 : 1080, now, 0.05);
    this.laserOscA.frequency.setTargetAtTime(burning ? 172 : 142, now, 0.04);
    this.laserOscB.frequency.setTargetAtTime(burning ? 350 : 288, now, 0.04);
  }

  playTentacleStretch(pitch = 1.0) {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(480 * pitch, now + 0.11);
    osc.frequency.exponentialRampToValueAtTime(240 * pitch, now + 0.22);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(600 * pitch, now);
    filter.frequency.exponentialRampToValueAtTime(1900 * pitch, now + 0.14);
    filter.Q.value = 4.0;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playClawClank(strength = 1.0) {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Metallic transient ping
    const freqs = [520, 880, 1430];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'square';
      osc.frequency.setValueAtTime(f * (0.94 + Math.random() * 0.12), now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.65, now + 0.09 + idx * 0.02);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11 * strength / (idx + 1), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11 + idx * 0.025);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.16 + idx * 0.02);
    });
  }

  playThrow() {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // High-velocity air whoosh
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(2100, now + 0.12);
    filter.frequency.exponentialRampToValueAtTime(380, now + 0.34);
    filter.Q.value = 1.4;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.55, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    src.start(now);
    src.stop(now + 0.38);

    this.playTentacleStretch(1.25);
  }

  playSlash(hitMetal = false) {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Blade whoosh
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.setValueAtTime(hitMetal ? 3400 : 1900, now);
    f.frequency.exponentialRampToValueAtTime(380, now + (hitMetal ? 0.36 : 0.2));
    f.Q.value = hitMetal ? 3.2 : 1.5;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(hitMetal ? 0.72 : 0.42, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + (hitMetal ? 0.38 : 0.22));
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + 0.4);

    if (hitMetal) {
      // Piercing steel-shearing screech
      const screech = ctx.createOscillator();
      screech.type = 'sawtooth';
      screech.frequency.setValueAtTime(1650, now);
      screech.frequency.exponentialRampToValueAtTime(310, now + 0.28);

      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.28, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      const sh = ctx.createBiquadFilter();
      sh.type = 'highpass';
      sh.frequency.value = 600;

      screech.connect(sh);
      sh.connect(sg);
      sg.connect(this.master);
      screech.start(now);
      screech.stop(now + 0.32);

      // Sub impact punch
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(150, now);
      sub.frequency.exponentialRampToValueAtTime(38, now + 0.22);
      const subG = ctx.createGain();
      subG.gain.setValueAtTime(0.55, now);
      subG.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      sub.connect(subG);
      subG.connect(this.master);
      sub.start(now);
      sub.stop(now + 0.25);
    }
  }

  playExplosion(scale = 1.0) {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Deep booming sub drop
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(125, now);
    sub.frequency.exponentialRampToValueAtTime(24, now + 0.72 * scale);

    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.82, now);
    subGain.gain.exponentialRampToValueAtTime(0.001, now + 0.85 * scale);
    sub.connect(subGain);
    subGain.connect(this.master);
    sub.start(now);
    sub.stop(now + 0.9 * scale);

    // Layered filtered roar noise
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2200, now);
    lp.frequency.exponentialRampToValueAtTime(130, now + 0.95 * scale);

    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.01, now);
    ng.gain.linearRampToValueAtTime(0.75, now + 0.025);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 1.15 * scale);

    src.connect(lp);
    lp.connect(ng);
    ng.connect(this.master);
    src.start(now);
    src.stop(now + 1.2 * scale);
  }

  playImpact(strength = 0.7) {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const s = Math.max(0.15, Math.min(1.2, strength));

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110 + Math.random() * 40, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.14);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.32 * s, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playStepTap() {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(210 + Math.random() * 80, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.05);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  // --- Dr. Doom Magical & Sorcery SFX ---
  playMagicCast(pitch = 1.0) {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(260 * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(640 * pitch, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(190 * pitch, now + 0.28);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(520 * pitch, now);
    osc2.frequency.exponentialRampToValueAtTime(980 * pitch, now + 0.16);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.24, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(g);
    osc2.connect(g);
    g.connect(this.master);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.32);
    osc2.stop(now + 0.32);
  }

  playMagicLightning() {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2800, now);
    bp.frequency.exponentialRampToValueAtTime(420, now + 0.38);
    bp.Q.value = 1.9;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.55, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.master);
    src.start(now);
    src.stop(now + 0.42);

    const zap = ctx.createOscillator();
    zap.type = 'sawtooth';
    zap.frequency.setValueAtTime(920, now);
    zap.frequency.exponentialRampToValueAtTime(95, now + 0.25);
    const zg = ctx.createGain();
    zg.gain.setValueAtTime(0.22, now);
    zg.gain.exponentialRampToValueAtTime(0.001, now + 0.27);
    zap.connect(zg);
    zg.connect(this.master);
    zap.start(now);
    zap.stop(now + 0.28);
  }

  playMagicTeleport() {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.26);

    const shimmer = ctx.createOscillator();
    shimmer.type = 'triangle';
    shimmer.frequency.setValueAtTime(1320, now);
    shimmer.frequency.exponentialRampToValueAtTime(440, now + 0.22);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(g);
    shimmer.connect(g);
    g.connect(this.master);
    osc.start(now);
    shimmer.start(now);
    osc.stop(now + 0.3);
    shimmer.stop(now + 0.3);
  }

  playShieldHit(shattered = false) {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const freqs = shattered ? [1200, 740, 380, 180] : [960, 1480];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = shattered ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.02);
      osc.frequency.exponentialRampToValueAtTime(f * (shattered ? 0.35 : 1.15), now + 0.14 + idx * 0.04);
      const g = ctx.createGain();
      g.gain.setValueAtTime(shattered ? 0.2 : 0.1, now + idx * 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18 + idx * 0.05);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now + idx * 0.02);
      osc.stop(now + 0.22 + idx * 0.06);
    });
  }

  playRuneEruption() {
    if (!this.initialized || this.muted) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.45);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    sub.connect(g);
    g.connect(this.master);
    sub.start(now);
    sub.stop(now + 0.52);
    this.playMagicCast(0.75);
  }
}
