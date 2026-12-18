window.AudioEngine = (() => {
  let ctx = null;
  let noiseBuffer = null;
  let droneOsc = null;
  let droneGain = null;

  function init() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      const len = ctx.sampleRate * 2;
      noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === "suspended") ctx.resume();
  }

  function startAmbient(ushimitsu) {
    init();
    stopAmbient();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = ushimitsu ? 46 : 58;
    gain.gain.value = ushimitsu ? 0.055 : 0.025;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    droneOsc = osc;
    droneGain = gain;
  }

  function stopAmbient() {
    if (droneOsc) {
      try { droneOsc.stop(); } catch (_) {}
      droneOsc = null;
      droneGain = null;
    }
  }

  function updateListener(x, y, angle) {
    if (!ctx) return;
    const l = ctx.listener;
    const fx = Math.cos(angle);
    const fz = Math.sin(angle);
    if (l.positionX) {
      l.positionX.value = x; l.positionY.value = 0; l.positionZ.value = y;
      l.forwardX.value = fx; l.forwardY.value = 0; l.forwardZ.value = fz;
      l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
    } else {
      l.setPosition(x, 0, y);
      l.setOrientation(fx, 0, fz, 0, 1, 0);
    }
  }

  function createPanner(x, y, maxDist = 14) {
    const p = ctx.createPanner();
    p.panningModel = "HRTF";
    p.distanceModel = "inverse";
    p.refDistance = 1.0;
    p.maxDistance = maxDist;
    p.rolloffFactor = 1.45;
    if (p.positionX) {
      p.positionX.value = x; p.positionY.value = 0; p.positionZ.value = y;
    } else {
      p.setPosition(x, 0, y);
    }
    p.connect(ctx.destination);
    return p;
  }

  // 1. 鈴鳴
  function playSuzunari(x, y, maxD) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const pan = createPanner(x, y, maxD);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.exponentialRampToValueAtTime(0.42, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 1.1);
    [2480, 3710, 5120].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = i === 0 ? "sine" : "triangle";
      o.frequency.value = f;
      o.connect(g); o.start(now); o.stop(now + 1.15);
    });
    g.connect(pan);
  }

  // 2. 這い摺り
  function playHaizuri(x, y, maxD) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const pan = createPanner(x, y, maxD);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = "bandpass";
    flt.frequency.setValueAtTime(420, now);
    flt.frequency.linearRampToValueAtTime(180, now + 0.45);
    flt.Q.value = 2.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.55, now + 0.12);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    src.connect(flt); flt.connect(g); g.connect(pan);
    src.start(now); src.stop(now + 0.6);
  }

  // 3. 息継ぎ
  function playIkitsugi(x, y, maxD) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const pan = createPanner(x, y, maxD);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const flt = ctx.createBiquadFilter();
    flt.type = "bandpass";
    flt.frequency.setValueAtTime(1150, now);
    flt.frequency.exponentialRampToValueAtTime(620, now + 0.85);
    flt.Q.value = 4.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.45, now + 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    src.connect(flt); flt.connect(g); g.connect(pan);
    src.start(now); src.stop(now + 1.0);
  }

  // 4. 鼓打ち（ポン…と響く和鼓）
  function playTsuzumi(x, y, maxD) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const pan = createPanner(x, y, maxD);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(290, now);
    o.frequency.exponentialRampToValueAtTime(118, now + 0.22);
    o.frequency.exponentialRampToValueAtTime(155, now + 0.42);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.65, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    o.connect(g); g.connect(pan);
    o.start(now); o.stop(now + 0.6);
  }

  // 5. 童唄（不気味な和音階フレーズ）
  function playWarabeuta(x, y, maxD) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const pan = createPanner(x, y, maxD);
    const notes = [440, 466.16, 587.33, 440]; // 陰旋法風
    notes.forEach((f, idx) => {
      const t = now + idx * 0.28;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.24, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
      o.connect(g); g.connect(pan);
      o.start(t); o.stop(t + 0.28);
    });
  }

  // 6. 鏡写し（ガラスが軋む高周波）
  function playKagami(x, y, maxD) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const pan = createPanner(x, y, maxD);
    const o1 = ctx.createOscillator();
    const o2 = ctx.createOscillator();
    const g = ctx.createGain();
    o1.type = "sine"; o2.type = "sine";
    o1.frequency.setValueAtTime(1680, now);
    o2.frequency.setValueAtTime(1715, now); // うなりを生む
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.26, now + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
    o1.connect(g); o2.connect(g); g.connect(pan);
    o1.start(now); o2.start(now);
    o1.stop(now + 0.9); o2.stop(now + 0.9);
  }

  function playClap() {
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.14, 0.30].forEach((d, i) => {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuffer;
      const flt = ctx.createBiquadFilter();
      flt.type = "bandpass";
      flt.frequency.value = 1450 - i * 240;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.55 / (i + 1), now + d);
      g.gain.exponentialRampToValueAtTime(0.001, now + d + 0.12);
      src.connect(flt); flt.connect(g); g.connect(ctx.destination);
      src.start(now + d); src.stop(now + d + 0.14);
    });
  }

  function playFlash() {
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(920, now);
    o.frequency.exponentialRampToValueAtTime(210, now + 0.8);
    g.gain.setValueAtTime(0.36, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    o.connect(g); g.connect(ctx.destination);
    o.start(now); o.stop(now + 0.95);
  }

  function playSealBell() {
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 783.99, 1046.5].forEach((f, idx) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine"; o.frequency.value = f;
      g.gain.setValueAtTime(0.22 / (idx + 1), now);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 2.0);
      o.connect(g); g.connect(ctx.destination);
      o.start(now); o.stop(now + 2.1);
    });
  }

  function playFootstep(loud) {
    if (!ctx) return;
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(loud ? 132 : 95, now);
    o.frequency.exponentialRampToValueAtTime(42, now + 0.09);
    g.gain.setValueAtTime(loud ? 0.32 : 0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    o.connect(g); g.connect(ctx.destination);
    o.start(now); o.stop(now + 0.12);
  }

  function playJumpscare() {
    if (!ctx) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    src.connect(g); g.connect(ctx.destination);
    src.start(now); src.stop(now + 0.72);
  }

  return {
    init, startAmbient, stopAmbient, updateListener,
    playSuzunari, playHaizuri, playIkitsugi, playTsuzumi, playWarabeuta, playKagami,
    playClap, playFlash, playSealBell, playFootstep, playJumpscare
  };
})();
