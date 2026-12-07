// Web Audio API によるリアルなアジング音響エンジン（外部アセット不要・完全合成）

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.ambientGain = null;
    this.ambientStarted = false;
    this.lastDragClick = 0;
    this.dragPhase = 0;
    this.noiseBuffer = null;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.createNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    if (this.enabled && !this.ambientStarted) {
      this.startAmbientWaves();
    }
  }

  createNoiseBuffer() {
    if (!this.ctx) return;
    const len = Math.floor(this.ctx.sampleRate * 0.25);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  setEnabled(flag) {
    this.enabled = flag;
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(flag ? 0.045 : 0, this.ctx.currentTime, 0.2);
    }
    if (flag) this.unlock();
  }

  // 夜の漁港の穏やかな波音
  startAmbientWaves() {
    if (!this.ctx || this.ambientStarted) return;
    this.ambientStarted = true;
    const bufferSize = this.ctx.sampleRate * 4;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 2.5;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    // ゆっくりとした波のうねりLFO
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    lfo.frequency.value = 0.14;
    lfoGain.gain.value = 130;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start();

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = this.enabled ? 0.045 : 0;

    noise.connect(filter);
    filter.connect(this.ambientGain);
    this.ambientGain.connect(this.ctx.destination);
    noise.start();
  }

  // キャストの「シュッ！」
  playCast() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.24);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / bufferSize) * Math.PI);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.frequency.exponentialRampToValueAtTime(520, now + 0.22);
    filter.Q.value = 2.0;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(now);
  }

  // 軽量ジグヘッドの着水「ポチャン」
  playSplash(intensity = 0.7) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(410, now + 0.16);

    gain.gain.setValueAtTime(0.18 * intensity, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  // カウントダウンの繊細なティック音
  playCountTick() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  // トゥイッチ（チョンチョン）
  playTwitch() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.07);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  // アジング特有のバイト音（'kon' = コンッ!, 'mozo' = モゾッ, 'nuke' = フッ…抜け）
  playBite(type = 'kon') {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    if (type === 'kon') {
      // エステルライン越しの硬質な「コンッ！」
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1450, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.06);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (type === 'nuke') {
      // 張力がフッと消える「フッ…」という上昇ハーモニー
      osc.type = 'sine';
      osc.frequency.setValueAtTime(740, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + 0.14);
      gain.gain.setValueAtTime(0.18, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    } else {
      // 低活性の「モゾッ…」
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.linearRampToValueAtTime(170, now + 0.12);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    }
  }

  // アワセ成功音
  playHookSet() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.12);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  // ドラグノブの「カチッ」音（金属クリック音）
  playDragKnobClick(up = true) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const base = up ? 2550 : 1950;

    // 金属ピン衝撃
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 0.55, now + 0.018);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.025);

    // 短い高域ノイズアタック
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = up ? 5200 : 3800;
      bp.Q.value = 3.0;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.14, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.006);
      src.connect(bp);
      bp.connect(ng);
      ng.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.008);
    }
  }

  // スピニングリールのリアルなドラグ音（ライン放出速度に連動してラチェット音をサブフレーム精度で連打合成）
  // lineOutSpeed: ライン放出速度 (m/s), tone: 'entry' | 'mid' | 'high' | 'flagship' | 'custom'
  playDragStream(dt, lineOutSpeed = 1.5, tone = 'entry') {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    // 放出速度に応じて 15Hz（チッ・チッ）〜 92Hz（ジィィィィー!!）まで滑らかに変化
    const clicksPerSec = Math.max(15, Math.min(92, 15 + lineOutSpeed * 21));
    this.dragPhase += clicksPerSec * dt;
    const count = Math.min(5, Math.floor(this.dragPhase));
    if (count <= 0) return;
    this.dragPhase -= count;

    const intensity = Math.max(0.25, Math.min(1.0, lineOutSpeed / 3.8));
    const step = dt / count;
    for (let i = 0; i < count; i++) {
      this.scheduleDragPin(now + i * step, intensity, tone);
    }
  }

  // 単発のドラグクリック（ラチェット爪の衝撃＋アルミ/チタンスプールの金属共鳴モデル）
  scheduleDragPin(t, intensity = 0.8, tone = 'entry') {
    const profiles = {
      entry:    { base: 2450, ratios: [1.0, 1.42],       decay: 0.011, ring: 0.55, noiseFreq: 4200 },
      mid:      { base: 3000, ratios: [1.0, 1.52, 2.24], decay: 0.015, ring: 0.72, noiseFreq: 5000 },
      high:     { base: 3600, ratios: [1.0, 1.58, 2.38], decay: 0.019, ring: 0.86, noiseFreq: 5800 },
      flagship: { base: 4200, ratios: [1.0, 1.618, 2.48], decay: 0.024, ring: 1.0, noiseFreq: 6600 },
      custom:   { base: 4700, ratios: [1.0, 1.645, 2.55], decay: 0.028, ring: 1.12, noiseFreq: 7200 },
    };
    const p = profiles[tone] || profiles.entry;

    // ギア歯ごとの微小なピッチ・音量揺らぎ（機械的なリアルさ）
    const jitter = 0.985 + Math.random() * 0.03;
    const vol = (0.045 + intensity * 0.055) * (0.9 + Math.random() * 0.2);

    // 1. クリック爪がギア歯を弾く極短トランジェント（硬質な「チッ」）
    if (this.noiseBuffer) {
      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(p.noiseFreq * jitter, t);
      bp.Q.value = 3.2;

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(vol * 1.6, t);
      nGain.gain.exponentialRampToValueAtTime(0.0008, t + 0.0035);

      nSrc.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.ctx.destination);
      nSrc.start(t, Math.random() * 0.12, 0.006);
    }

    // 2. スプール本体の金属共鳴（非整数倍音による澄んだ「チリリィィー！」）
    const bus = this.ctx.createGain();
    bus.gain.setValueAtTime(vol * p.ring, t);
    bus.gain.exponentialRampToValueAtTime(0.0008, t + p.decay);
    bus.connect(this.ctx.destination);

    p.ratios.forEach((ratio, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      const freq = p.base * ratio * jitter * (1 + intensity * 0.08);
      osc.frequency.setValueAtTime(freq, t);
      // 弾かれた直後にわずかにピッチが落ち着く
      osc.frequency.exponentialRampToValueAtTime(freq * 0.94, t + p.decay);

      const partGain = this.ctx.createGain();
      partGain.gain.value = idx === 0 ? 0.65 : idx === 1 ? 0.42 : 0.22;

      osc.connect(partGain);
      partGain.connect(bus);
      osc.start(t);
      osc.stop(t + p.decay + 0.004);
    });
  }

  // 単発互換ラッパー（試聴用などにも使用可能）
  playDragClick(intensity = 1.0, tone = 'entry') {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const minInterval = Math.max(0.016, 0.055 - intensity * 0.035);
    if (now - this.lastDragClick < minInterval) return;
    this.lastDragClick = now;
    this.scheduleDragPin(now, intensity, tone);
  }

  // リール購入・装備時のドラグ音プレビュー（「チリリリィィー！」と鳴らしてワクワク演出）
  playDragPreview(tone = 'entry') {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 14; i++) {
      const t = now + i * 0.017;
      const env = Math.sin((i / 13) * Math.PI);
      this.scheduleDragPin(t, 0.45 + env * 0.55, tone);
    }
  }

  // キャッチ成功ファンファーレ
  playCatch(isBig = false) {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = isBig ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.085;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  // バラシ音
  playMiss() {
    if (!this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.28);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }
}

export function vibrate(pattern) {
  if (navigator.vibrate) {
    try {
      navigator.vibrate(pattern);
    } catch (_) {
      // ignore unsupported
    }
  }
}
