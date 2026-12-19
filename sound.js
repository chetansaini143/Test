// Sab awaaz browser ke WebAudio se banti hai, koi audio file nahi chahiye.
const Snd = (() => {
  let ctx, master, nb, mt, st = 0, music = false, sfx = true;
  const init = () => {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC(); master = ctx.createGain(); master.gain.value = .5; master.connect(ctx.destination);
      nb = ctx.createBuffer(1, ctx.sampleRate * .4, ctx.sampleRate);
      const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
  };
  const tone = (f, t, d, type = 'square', v = .15, f2) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + d);
  };
  const noise = (t, d, v, f1, f2) => {
    const s = ctx.createBufferSource(); s.buffer = nb;
    const fl = ctx.createBiquadFilter(); fl.type = 'bandpass';
    fl.frequency.setValueAtTime(f1, t); fl.frequency.exponentialRampToValueAtTime(f2, t + d);
    const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    s.connect(fl); fl.connect(g); g.connect(master); s.start(t); s.stop(t + d);
  };
  const fx = {
    throw: t => { noise(t, .35, .35, 400, 2500); tone(300, t, .3, 'triangle', .08, 800); },
    fire: t => { noise(t, .6, .5, 300, 1800); tone(120, t, .6, 'sawtooth', .15, 500); },
    hit: t => { tone(160, t, .2, 'sawtooth', .3, 40); noise(t, .15, .4, 900, 200); },
    dodge: t => tone(500, t, .25, 'sine', .15, 1200),
    ko: t => [440, 330, 247, 165].forEach((f, i) => tone(f, t + i * .14, .25, 'square', .18)),
    win: t => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, t + i * .13, .2, 'square', .16)),
    fight: t => { tone(220, t, .15, 'square', .2); tone(330, t + .15, .3, 'square', .2); }
  };
  const bass = [110, 0, 110, 165, 0, 147, 131, 0, 110, 0, 110, 165, 0, 196, 175, 147];
  const tick = () => { if (!ctx || !music) return; const f = bass[st++ % bass.length]; if (f) tone(f, ctx.currentTime, .18, 'triangle', .12); };
  return {
    init,
    play(n) { if (sfx && ctx && fx[n]) fx[n](ctx.currentTime); },
    set(o) {
      if ('sfx' in o) sfx = o.sfx;
      if ('music' in o) { music = o.music; clearInterval(mt); if (music && ctx) mt = setInterval(tick, 230); }
    }
  };
})();
