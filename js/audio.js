// === PROCEDURAL AUDIO ENGINE ===
// All sounds generated with Web Audio API — no external files needed.

export class AudioEngine {
    constructor() {
        this.ctx = null;     // AudioContext created on first user interaction
        this.masterGain = null;
        this.volume = 0.5;
        this._initialized = false;
    }

    /** Must be called from a user gesture (click/keypress) to unlock audio. */
    init() {
        if (this._initialized) return;
        try {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            this.masterGain = this.ctx.createGain();
            this.masterGain.gain.value = this.volume;
            this.masterGain.connect(this.ctx.destination);
            this._initialized = true;
        } catch (_) { /* browser doesn't support Web Audio */ }
    }

    _ensureCtx() {
        if (!this._initialized) this.init();
        if (this.ctx?.state === 'suspended') this.ctx.resume();
        return this._initialized;
    }

    // ── SOUND EFFECTS ──────────────────────────────────────

    /** Ball swishing through the net — white noise burst with bandpass */
    swish() {
        if (!this._ensureCtx()) return;
        const t = this.ctx.currentTime;
        const dur = 0.35;

        const noise = this._noiseBuffer(dur);
        const src = this.ctx.createBufferSource();
        src.buffer = noise;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 3000;
        bp.Q.value = 2;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.4, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

        src.connect(bp).connect(gain).connect(this.masterGain);
        src.start(t);
        src.stop(t + dur);
    }

    /** Ball bouncing on hardwood */
    bounce(intensity) {
        if (!this._ensureCtx()) return;
        const t = this.ctx.currentTime;
        const vol = Math.min(1, (intensity || 0.5)) * 0.3;

        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(180, t);
        osc.frequency.exponentialRampToValueAtTime(60, t + 0.1);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(vol, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

        osc.connect(gain).connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.15);
    }

    /** Rim clang — metallic ring */
    rimHit() {
        if (!this._ensureCtx()) return;
        const t = this.ctx.currentTime;

        // Two detuned oscillators for metallic sound
        for (const freq of [800, 1250]) {
            const osc = this.ctx.createOscillator();
            osc.type = 'triangle';
            osc.frequency.value = freq;

            const gain = this.ctx.createGain();
            gain.gain.setValueAtTime(0.2, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

            osc.connect(gain).connect(this.masterGain);
            osc.start(t);
            osc.stop(t + 0.3);
        }
    }

    /** Buzzer — loud square wave honk */
    buzzer() {
        if (!this._ensureCtx()) return;
        const t = this.ctx.currentTime;
        const dur = 1.2;

        const osc = this.ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.value = 220;

        const osc2 = this.ctx.createOscillator();
        osc2.type = 'square';
        osc2.frequency.value = 277;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.25, t);
        gain.gain.setValueAtTime(0.25, t + dur - 0.1);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

        osc.connect(gain);
        osc2.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t);
        osc2.start(t);
        osc.stop(t + dur);
        osc2.stop(t + dur);
    }

    /** Whistle — referee whistle for fouls/violations */
    whistle() {
        if (!this._ensureCtx()) return;
        const t = this.ctx.currentTime;

        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(2800, t);
        osc.frequency.setValueAtTime(3200, t + 0.1);
        osc.frequency.setValueAtTime(2800, t + 0.2);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.2, t);
        gain.gain.setValueAtTime(0.2, t + 0.25);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);

        osc.connect(gain).connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.4);
    }

    /** Crowd cheer — filtered noise swell */
    crowdCheer(duration) {
        if (!this._ensureCtx()) return;
        const t = this.ctx.currentTime;
        const dur = duration || 2.0;

        const noise = this._noiseBuffer(dur);
        const src = this.ctx.createBufferSource();
        src.buffer = noise;

        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1200;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 600;
        bp.Q.value = 0.5;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.01, t);
        gain.gain.linearRampToValueAtTime(0.35, t + 0.3);
        gain.gain.setValueAtTime(0.35, t + dur * 0.6);
        gain.gain.exponentialRampToValueAtTime(0.01, t + dur);

        src.connect(lp).connect(bp).connect(gain).connect(this.masterGain);
        src.start(t);
        src.stop(t + dur);
    }

    /** Sneaker squeak — short filtered noise */
    squeak() {
        if (!this._ensureCtx()) return;
        if (Math.random() > 0.15) return; // only squeak occasionally
        const t = this.ctx.currentTime;

        const noise = this._noiseBuffer(0.06);
        const src = this.ctx.createBufferSource();
        src.buffer = noise;

        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 2000 + Math.random() * 2000;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.06, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);

        src.connect(hp).connect(gain).connect(this.masterGain);
        src.start(t);
        src.stop(t + 0.06);
    }

    /** Dunk slam — deep impact thud */
    dunkSlam() {
        if (!this._ensureCtx()) return;
        const t = this.ctx.currentTime;

        const osc = this.ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(100, t);
        osc.frequency.exponentialRampToValueAtTime(30, t + 0.2);

        const noise = this._noiseBuffer(0.15);
        const nSrc = this.ctx.createBufferSource();
        nSrc.buffer = noise;

        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 400;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.5, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);

        const nGain = this.ctx.createGain();
        nGain.gain.setValueAtTime(0.3, t);
        nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);

        osc.connect(gain).connect(this.masterGain);
        nSrc.connect(lp).connect(nGain).connect(this.masterGain);
        osc.start(t);
        osc.stop(t + 0.3);
        nSrc.start(t);
        nSrc.stop(t + 0.2);
    }

    /** Background crowd ambience — looping low murmur */
    startAmbience() {
        if (!this._ensureCtx()) return;
        if (this._ambienceNode) return;

        const bufLen = this.ctx.sampleRate * 3;
        const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        // Brown noise (integrated white noise) for crowd murmur
        let last = 0;
        for (let i = 0; i < bufLen; i++) {
            const white = Math.random() * 2 - 1;
            last = (last + 0.02 * white) / 1.02;
            data[i] = last * 3.5;
        }

        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;

        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 500;

        const gain = this.ctx.createGain();
        gain.gain.value = 0.08;

        src.connect(lp).connect(gain).connect(this.masterGain);
        src.start();

        this._ambienceNode = src;
        this._ambienceGain = gain;
    }

    stopAmbience() {
        if (this._ambienceNode) {
            this._ambienceNode.stop();
            this._ambienceNode = null;
        }
    }

    // ── Helpers ──

    _noiseBuffer(duration) {
        const len = Math.ceil(this.ctx.sampleRate * duration);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        return buf;
    }

    setVolume(v) {
        this.volume = v;
        if (this.masterGain) this.masterGain.gain.value = v;
    }
}
