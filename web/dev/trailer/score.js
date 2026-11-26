// Epic 120 BPM (32s) Guofeng Hybrid Trailer Score: D-Gong Pentatonic + Taiko + Braams + Guzheng Glissando + Palace Reverb.
// 100% procedural Web Audio synthesis — zero external audio files.

const D_PENT = [
  146.83, 164.81, 185.00, 220.00, 246.94, // D3 E3 F#3 A3 B3
  293.66, 329.63, 369.99, 440.00, 493.88, // D4 E4 F#4 A4 B4
  587.33, 659.25, 739.99, 880.00, 987.77, // D5 E5 F#5 A5 B5
  1174.66,                                // D6
];

function createNoiseBuffer(ctx, seconds = 2.5) {
  const len = Math.max(1, Math.round(seconds * ctx.sampleRate));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let s = 1337 + ch * 7919;
    for (let i = 0; i < len; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      data[i] = (s / 0xffffffff) * 2 - 1;
    }
  }
  return buf;
}

function createReverbImpulse(ctx, seconds = 2.4, decay = 2.8) {
  const len = Math.round(seconds * ctx.sampleRate);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = ir.getChannelData(ch);
    let seed = 918273 + ch * 49999;
    let prev = 0;
    for (let i = 0; i < len; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const white = (seed / 0xffffffff) * 2 - 1;
      const env = Math.pow(1 - i / len, decay);
      // Slight darkening tail
      prev = prev * 0.45 + white * 0.55;
      data[i] = prev * env;
    }
    // Early palace reflections
    for (const ms of [18, 37, 64, 110]) {
      const idx = Math.floor((ms / 1000) * ctx.sampleRate);
      if (idx < len) data[idx] += (ch === 0 ? 0.35 : -0.30);
    }
  }
  return ir;
}

function makeSatCurve(amount = 18) {
  const n = 256;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

export async function renderPentatonicScore(durationSec = 32, sampleRate = 48000) {
  const OfflineCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const totalSamples = Math.round(durationSec * sampleRate);
  const ctx = new OfflineCtx(2, totalSamples, sampleRate);

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -11;
  comp.knee.value = 8;
  comp.ratio.value = 4.2;
  comp.attack.value = 0.004;
  comp.release.value = 0.16;

  const master = ctx.createGain();
  master.gain.value = 0.88;
  comp.connect(master).connect(ctx.destination);

  const dryBus = ctx.createGain();
  dryBus.gain.value = 0.82;
  dryBus.connect(comp);

  const conv = ctx.createConvolver();
  conv.buffer = createReverbImpulse(ctx, 2.4, 2.7);
  const wetBus = ctx.createGain();
  wetBus.gain.value = 0.34;
  wetBus.connect(conv).connect(comp);

  const noiseBuf = createNoiseBuffer(ctx, 3.0);
  const satCurve = makeSatCurve(16);

  function route(node, dryLevel = 1.0, wetLevel = 0.45) {
    const d = ctx.createGain();
    d.gain.value = dryLevel;
    node.connect(d).connect(dryBus);
    if (wetLevel > 0) {
      const w = ctx.createGain();
      w.gain.value = wetLevel;
      node.connect(w).connect(wetBus);
    }
  }

  function panConnect(node, panVal, dryLevel = 1.0, wetLevel = 0.45) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-0.9, Math.min(0.9, panVal));
    node.connect(p);
    route(p, dryLevel, wetLevel);
  }

  // 1. Sub-Bass Braam & Tectonic Impact
  function playBraam(t, dur = 1.8, freq = 73.42, gainAmt = 0.42) {
    if (t >= durationSec - 0.1) return;
    const sub = ctx.createOscillator();
    const saw1 = ctx.createOscillator();
    const saw2 = ctx.createOscillator();
    const shaper = ctx.createWaveShaper();
    shaper.curve = satCurve;
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();

    sub.type = "sine";
    sub.frequency.setValueAtTime(freq, t);
    sub.frequency.exponentialRampToValueAtTime(freq * 0.5, t + dur);

    saw1.type = "sawtooth";
    saw1.frequency.setValueAtTime(freq, t);
    saw1.detune.value = -9;

    saw2.type = "sawtooth";
    saw2.frequency.setValueAtTime(freq * 1.5, t);
    saw2.detune.value = 8;

    filt.type = "lowpass";
    filt.Q.value = 3.2;
    filt.frequency.setValueAtTime(920, t);
    filt.frequency.exponentialRampToValueAtTime(110, t + dur);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainAmt, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    saw1.connect(shaper);
    saw2.connect(shaper);
    shaper.connect(filt);
    sub.connect(filt);
    filt.connect(g);
    route(g, 1.0, 0.52);

    for (const o of [sub, saw1, saw2]) {
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  // 2. Taiko War Drum (sub body + tight skin transient + stick slap)
  function playTaiko(t, strength = 1.0, pitchHi = 148, pitchLo = 44) {
    if (t >= durationSec - 0.05) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(pitchHi, t);
    osc.frequency.exponentialRampToValueAtTime(pitchLo, t + 0.14);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.55 * strength, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
    osc.connect(g);
    route(g, 1.0, 0.36);
    osc.start(t);
    osc.stop(t + 0.46);

    const slap = ctx.createBufferSource();
    slap.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 950;
    bp.Q.value = 1.4;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.24 * strength, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    slap.connect(bp).connect(sg);
    route(sg, 0.9, 0.30);
    slap.start(t);
    slap.stop(t + 0.1);
  }

  // 3. Crispy Chinese Wooden Clapper / Rim Click
  function playRim(t, strength = 0.65, pan = 0.15) {
    if (t >= durationSec - 0.05) return;
    const n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 2350;
    bp.Q.value = 2.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.26 * strength, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    n.connect(bp).connect(g);
    panConnect(g, pan, 0.9, 0.25);
    n.start(t);
    n.stop(t + 0.09);
  }

  // 4. Guzheng Pluck
  function playGuzheng(t, freq, amp = 0.20, dur = 1.25, pan = 0, slide = false) {
    if (t >= durationSec - 0.05) return;
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const filt = ctx.createBiquadFilter();
    const g = ctx.createGain();

    o1.type = "sawtooth";
    o2.type = "triangle";
    if (slide) {
      o1.frequency.setValueAtTime(freq * 0.89, t);
      o1.frequency.exponentialRampToValueAtTime(freq, t + 0.07);
      o2.frequency.setValueAtTime(freq * 2 * 0.89, t);
      o2.frequency.exponentialRampToValueAtTime(freq * 2, t + 0.07);
    } else {
      o1.frequency.value = freq;
      o2.frequency.value = freq * 2.002;
    }

    filt.type = "lowpass";
    filt.frequency.setValueAtTime(Math.min(7200, freq * 6.5), t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(280, freq * 1.35), t + dur * 0.72);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(amp, t + 0.009);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    o1.connect(filt);
    o2.connect(filt);
    filt.connect(g);
    panConnect(g, pan, 0.88, 0.52);

    o1.start(t);
    o2.start(t);
    o1.stop(t + dur + 0.05);
    o2.stop(t + dur + 0.05);
  }

  // Rapid ascending/descending Guzheng glissando sweep
  function playGlissando(tStart, tEnd, idxStart = 0, idxEnd = D_PENT.length - 1, amp = 0.16) {
    const dir = idxEnd >= idxStart ? 1 : -1;
    const steps = Math.abs(idxEnd - idxStart) + 1;
    const dt = (tEnd - tStart) / Math.max(1, steps - 1);
    for (let k = 0; k < steps; k++) {
      const idx = idxStart + k * dir;
      const t = tStart + k * dt;
      const pan = -0.45 + (k / Math.max(1, steps - 1)) * 0.9;
      playGuzheng(t, D_PENT[idx], amp * (0.68 + 0.35 * (k / steps)), 0.78, pan, false);
    }
  }

  // 5. Bronze Bianzhong Chime
  function playBianzhong(t, freq, amp = 0.24, dur = 3.2, pan = 0) {
    if (t >= durationSec - 0.1) return;
    const ratios = [1.0, 2.0, 2.756, 4.02];
    const weights = [1.0, 0.55, 0.32, 0.18];
    const sum = ctx.createGain();
    sum.gain.setValueAtTime(0.0001, t);
    sum.gain.linearRampToValueAtTime(amp, t + 0.007);
    sum.gain.exponentialRampToValueAtTime(0.0007, t + dur);
    panConnect(sum, pan, 0.8, 0.78);

    ratios.forEach((r, idx) => {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = idx === 0 ? "triangle" : "sine";
      o.frequency.value = freq * r;
      og.gain.value = weights[idx] * 0.42;
      o.connect(og).connect(sum);
      o.start(t);
      o.stop(t + dur + 0.1);
    });
  }

  // 6. Warm Lush Bowed Pad Chord
  function playStringPad(t0, t1, freqs, amp = 0.12) {
    const dur = Math.max(0.4, t1 - t0);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(1150, t0);
    lp.frequency.linearRampToValueAtTime(1650, t0 + dur * 0.55);
    lp.frequency.linearRampToValueAtTime(850, t1);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(amp, t0 + Math.min(0.8, dur * 0.3));
    g.gain.setValueAtTime(amp, Math.max(t0 + 0.2, t1 - 0.45));
    g.gain.exponentialRampToValueAtTime(0.0008, t1);
    lp.connect(g);
    route(g, 0.72, 0.62);

    freqs.forEach((f, idx) => {
      for (const det of [-7, 7]) {
        const o = ctx.createOscillator();
        const og = ctx.createGain();
        o.type = idx % 2 === 0 ? "sawtooth" : "triangle";
        o.frequency.value = f;
        o.detune.value = det;
        og.gain.value = 0.22;
        o.connect(og).connect(lp);
        o.start(t0);
        o.stop(t1 + 0.08);
      }
    });
  }

  // 7. Noise Riser / Whip-Pan Whoosh / Blade Shing
  function playWhoosh(tEnd, span = 0.42, hi = 3200, lo = 260, amp = 0.28) {
    const t0 = Math.max(0, tEnd - span);
    const n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.Q.value = 2.1;
    bp.frequency.setValueAtTime(lo, t0);
    bp.frequency.exponentialRampToValueAtTime(hi, tEnd);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(amp, tEnd - 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, tEnd + 0.14);
    n.connect(bp).connect(g);
    route(g, 0.9, 0.55);
    n.start(t0);
    n.stop(tEnd + 0.16);
  }

  function playBladeShing(t, pitch = 2200) {
    playWhoosh(t + 0.22, 0.22, 5400, 900, 0.22);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(pitch * 1.4, t);
    o.frequency.exponentialRampToValueAtTime(pitch, t + 0.25);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.32);
    o.connect(g);
    route(g, 0.7, 0.6);
    o.start(t);
    o.stop(t + 0.35);
  }

  // ====== ARRANGEMENT ALONG 32.0s @ 120 BPM ======

  // ACT I (0.0 - 4.0): Imperial Astrolabe Cold Open + Riser
  playBraam(0.0, 2.2, 73.42, 0.30);
  playBianzhong(0.0, D_PENT[0], 0.24, 3.6, -0.2);
  playBianzhong(1.25, D_PENT[3], 0.24, 3.0, 0.2);
  playTaiko(0.5, 0.55);
  playTaiko(1.25, 0.65);
  playWhoosh(3.98, 1.35, 3800, 180, 0.34);
  playGlissando(3.42, 3.94, 0, 14, 0.19);

  // ACT II (4.0 - 12.0): Panorama Drop + 3 Hero Landmarks
  playBraam(4.0, 2.4, 73.42, 0.48);
  playTaiko(4.0, 1.15);
  playStringPad(4.0, 12.0, [146.83, 220.0, 293.66, 369.99], 0.15);

  const act2Melody = [
    5, 7, 8, 10, 8, 7, 5, 3,
    5, 8, 10, 12, 13, 12, 10, 8,
    7, 8, 10, 12, 10, 8, 7, 5,
    8, 10, 12, 14, 15, 13, 12, 10,
  ];
  for (let i = 0; i < 32; i++) {
    const t = 4.0 + i * 0.25;
    if (i % 2 === 0 || i % 8 === 7) {
      playGuzheng(t, D_PENT[act2Melody[i]], 0.22, 1.15, (i % 2 === 0 ? -0.28 : 0.28), i % 8 === 0);
    }
    if (i % 2 === 0) playTaiko(t, i % 4 === 0 ? 0.95 : 0.62);
    if (i % 4 === 2) playRim(t, 0.72);
    if (i % 4 === 3 && i >= 16) playTaiko(t, 0.42, 170, 58);
  }
  playWhoosh(6.0, 0.35, 2800, 320, 0.24);
  playTaiko(6.75, 1.05);
  playWhoosh(8.0, 0.32, 3600, 360, 0.30);
  playTaiko(8.0, 1.10);
  playWhoosh(10.0, 0.32, 3600, 360, 0.30);
  playBraam(10.0, 1.5, 92.5, 0.34);
  playTaiko(10.0, 1.05);

  // ACT III (12.0 - 16.0): Four Lens Blade Cuts
  playBraam(12.0, 1.8, 82.41, 0.42);
  playStringPad(12.0, 16.0, [164.81, 246.94, 329.63, 440.0], 0.13);
  for (let b = 0; b < 4; b++) {
    const tb = 12.0 + b;
    playTaiko(tb, 1.0);
    playBladeShing(tb, 1950 + b * 240);
    playRim(tb + 0.5, 0.85, b % 2 ? 0.3 : -0.3);
    playGuzheng(tb, D_PENT[6 + b], 0.21, 0.9, -0.3, false);
    playGuzheng(tb + 0.25, D_PENT[8 + b], 0.17, 0.8, 0.25, false);
    playGuzheng(tb + 0.5, D_PENT[10 + b], 0.19, 0.8, 0.0, false);
  }
  playWhoosh(15.96, 0.62, 4600, 260, 0.34);
  playGlissando(15.48, 15.95, 2, 15, 0.18);

  // ACT IV (16.0 - 22.0): Staccato 0.5s Rapid Cuts -> Triple Split -> UI Showcase
  playBraam(16.0, 1.8, 73.42, 0.46);
  for (const t of [16.0, 16.5, 17.0, 17.5]) {
    playTaiko(t, 1.15);
    playRim(t + 0.25, 0.80, -0.25);
    playBianzhong(t, D_PENT[10 + Math.round((t - 16) * 2)], 0.16, 1.2, 0.15);
  }
  // 18.0 - 20.0 3-Way Split Slams
  playTaiko(18.0, 1.15);
  playTaiko(18.25, 0.95);
  playTaiko(18.5, 1.10);
  playRim(19.0, 0.9);
  playTaiko(19.5, 0.9);
  playStringPad(16.0, 20.0, [146.83, 220.0, 293.66, 440.0], 0.16);
  for (let i = 0; i < 8; i++) {
    playGuzheng(18.0 + i * 0.25, D_PENT[act2Melody[i + 8]], 0.22, 0.9, (i % 2 ? 0.38 : -0.38));
  }
  // 20.0 - 22.0 UI Showcase shimmer
  playWhoosh(20.0, 0.30, 3400, 380, 0.26);
  playBianzhong(20.0, D_PENT[8], 0.22, 2.2, -0.2);
  playBianzhong(21.0, D_PENT[10], 0.22, 2.2, 0.2);
  playTaiko(20.0, 0.85);
  playTaiko(21.0, 0.85);
  playStringPad(20.0, 22.0, [185.0, 293.66, 369.99, 587.33], 0.14);

  // ACT V (22.0 - 28.0): 4 Stat Slams -> Grand Climax Pullback
  for (let i = 0; i < 4; i++) {
    const ts = 22.0 + i * 0.5;
    playTaiko(ts, 1.18, 162, 42);
    playRim(ts, 0.92);
    playBianzhong(ts, D_PENT[5 + i * 2], 0.20, 1.4, (i - 1.5) * 0.25);
  }
  playGlissando(23.55, 23.96, 3, 15, 0.21);
  playWhoosh(23.98, 0.45, 4800, 260, 0.34);

  // Climax 24.0 - 28.0
  playBraam(24.0, 3.4, 73.42, 0.52);
  playBianzhong(24.0, D_PENT[5], 0.28, 3.8, 0);
  playBianzhong(26.0, D_PENT[8], 0.26, 3.2, -0.25);
  playStringPad(24.0, 28.5, [146.83, 220.0, 293.66, 369.99, 587.33], 0.18);
  for (let i = 0; i < 16; i++) {
    const tc = 24.0 + i * 0.25;
    if (i % 2 === 0) playTaiko(tc, i % 4 === 0 ? 1.12 : 0.78);
    if (i % 4 === 2) playRim(tc, 0.88);
    playGuzheng(tc, D_PENT[act2Melody[(i + 16) % act2Melody.length]], 0.20, 1.1, (i % 2 ? -0.35 : 0.35));
  }

  // ACT VI (28.0 - 32.0): Imperial Seal Stamp Lockup
  playWhoosh(28.48, 0.48, 2200, 160, 0.28);
  playBraam(28.5, 2.8, 73.42, 0.46);
  playTaiko(28.5, 1.25, 140, 38); // Heavy seal slam
  playRim(28.5, 0.95, 0);         // Jade stamp click
  playBianzhong(28.5, D_PENT[5], 0.30, 3.4, -0.15);
  playBianzhong(28.5, D_PENT[8], 0.24, 3.4, 0.15);

  return await ctx.startRendering();
}

export function encodeWavPcm16(audioBuffer) {
  const numCh = audioBuffer.numberOfChannels;
  const sampleRate = audioBuffer.sampleRate;
  const frames = audioBuffer.length;
  const bytesPerSample = 2;
  const dataSize = frames * numCh * bytesPerSample;
  const buf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buf);

  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numCh, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numCh * bytesPerSample, true);
  view.setUint16(32, numCh * bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  const channels = [];
  for (let c = 0; c < numCh; c++) channels.push(audioBuffer.getChannelData(c));
  let pos = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(pos, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      pos += 2;
    }
  }
  return buf;
}
