(() => {
  const $ = (s) => document.querySelector(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const other = (p) => (p === 'X' ? 'O' : 'X');
  const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const vib = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
  const rnd = (a) => a[Math.floor(Math.random() * a.length)];

  /* ---------- settings + saved stats (localStorage) ---------- */
  const DEF = {
    mode: '2p', diff: 'medium', best: 1, size: 3, music: false, sfx: true,
    names: { X: 'Player X', O: 'Player O' },
    look: { X: { color: '#ff4a36', hat: 'none', bandana: false, sword: false },
            O: { color: '#38d2ff', hat: 'none', bandana: false, sword: false } }
  };
  const DEFST = { rounds: { X: 0, O: 0 }, matches: { X: 0, O: 0 }, draws: 0, hits: { X: 0, O: 0 }, fireballs: 0 };
  let S = JSON.parse(JSON.stringify(DEF)), ST = JSON.parse(JSON.stringify(DEFST));
  try {
    Object.assign(S, JSON.parse(localStorage.getItem('sftt-s') || '{}'));
    Object.assign(ST, JSON.parse(localStorage.getItem('sftt-st') || '{}'));
  } catch (e) {}
  const save = () => { try { localStorage.setItem('sftt-s', JSON.stringify(S)); localStorage.setItem('sftt-st', JSON.stringify(ST)); } catch (e) {} };
  const nm = (p) => S.names[p].trim() || 'Player ' + p;
  const col = (p) => S.look[p].color;
  const tag = (p) => `<b style="color:${col(p)}">${esc(nm(p))}</b>`;

  /* ---------- elements + state ---------- */
  const E = { board: $('#board'), arena: $('#arena'), world: $('#world'), status: $('#status'), bg: $('#bg'),
              score: $('#score'), again: $('#again'), fxl: $('#fxl'), flash: $('#flash'), storm: $('#storm') };
  const fighters = { X: $('#fX'), O: $('#fO') };
  const hpBars = { X: $('#hpX'), O: $('#hpO') };
  let n, k, lines, cells = [], board, turn, over, busy, matchOver, streak, hp, rw, starter, level = 0, dmgBase;
  let split = 50, splitRaf;

  /* ---------- board logic ---------- */
  function buildLines(n, k) {
    const L = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++)
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const er = r + dr * (k - 1), ec = c + dc * (k - 1);
        if (er < 0 || er >= n || ec < 0 || ec >= n) continue;
        L.push([...Array(k)].map((_, i) => (r + dr * i) * n + c + dc * i));
      }
    return L;
  }
  const findWin = (b) => lines.find((l) => b[l[0]] && l.every((i) => b[i] === b[l[0]]));

  /* ---------- computer opponent ---------- */
  function mm(b, p, d) {
    const w = findWin(b);
    if (w) return b[w[0]] === 'O' ? 10 - d : d - 10;
    if (b.every(Boolean)) return 0;
    let best = p === 'O' ? -99 : 99;
    for (let i = 0; i < b.length; i++) if (!b[i]) {
      b[i] = p; const s = mm(b, other(p), d + 1); b[i] = null;
      best = p === 'O' ? Math.max(best, s) : Math.min(best, s);
    }
    return best;
  }
  function aiPick() {
    const empty = board.map((v, i) => (v ? null : i)).filter((i) => i !== null);
    if (S.diff === 'easy') return rnd(empty);
    const wins = (p) => empty.find((i) => { board[i] = p; const w = findWin(board); board[i] = null; return w; });
    let m = wins('O'); if (m !== undefined) return m;
    m = wins('X'); if (m !== undefined && (S.diff === 'hard' || Math.random() < .7)) return m;
    if (S.diff === 'medium') {
      const mid = Math.floor(n * n / 2);
      return !board[mid] && Math.random() < .6 ? mid : rnd(empty);
    }
    if (n === 3) { // hard: minimax
      let best = -99, picks = [];
      for (const i of empty) { board[i] = 'O'; const s = mm(board, 'X', 1); board[i] = null; if (s > best) { best = s; picks = [i]; } else if (s === best) picks.push(i); }
      return rnd(picks);
    }
    const sc = (i) => lines.reduce((s, l) => {
      if (!l.includes(i)) return s;
      const o = l.filter((j) => board[j] === 'O').length, x = l.filter((j) => board[j] === 'X').length;
      return s + (x === 0 ? (o + 1) ** 2 : 0) + (o === 0 ? (x + 1) ** 2 * 1.1 : 0);
    }, 0);
    const mx = Math.max(...empty.map(sc));
    return rnd(empty.filter((i) => sc(i) === mx));
  }
  const cpuTurn = () => S.mode === 'cpu' && turn === 'O' && !over;
  const schedAI = () => setTimeout(() => { if (cpuTurn() && !busy) play(aiPick()); }, 700);

  /* ---------- stickman art ---------- */
  function manSVG(p) {
    const L = S.look[p];
    const hat = L.hat === 'cap' ? '<path class="hat" d="M37 14Q50 -2 63 14ZM60 14h12"/>'
              : L.hat === 'top' ? '<path class="hat" d="M36 9h28M41 9V-10h18V9"/>' : '';
    const band = L.bandana ? '<path class="band" d="M38 14h24"/><path class="band" d="M38 14l-10 5M38 14l-9-6"/>' : '';
    const sword = L.sword ? '<line class="sword" x1="78" y1="58" x2="98" y2="34"/>' : '';
    return `<svg viewBox="0 0 100 140" class="man" style="--c:${L.color}"><g>
      <line class="leg" x1="50" y1="80" x2="34" y2="128"/><line class="leg" x1="50" y1="80" x2="68" y2="128"/>
      <line x1="50" y1="32" x2="50" y2="80"/>
      <line class="arm-b" x1="50" y1="42" x2="28" y2="62"/>
      <g class="arm"><line x1="50" y1="42" x2="78" y2="58"/>${sword}</g>
      <circle cx="50" cy="20" r="13"/><path class="face" d="M52 17h8M52 23h8"/>${hat}${band}</g></svg>`;
  }

  /* ---------- visual helpers ---------- */
  function setSplit(target) {
    cancelAnimationFrame(splitRaf);
    const step = () => {
      split += (target - split) * .12;
      E.bg.style.setProperty('--split', split.toFixed(2) + '%');
      if (Math.abs(target - split) > .1) splitRaf = requestAnimationFrame(step);
    };
    step();
  }
  function retrigger(el, cls, ms) {
    el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
    setTimeout(() => el.classList.remove(cls), ms);
  }
  const say = (h) => { E.status.innerHTML = h; };
  const turnText = () => `${tag(turn)} ki baari: ${esc(nm(other(turn)))} par attack karo!`;
  function updateScore() {
    E.score.innerHTML = `${'🏆'.repeat(rw.X)} ${rw.X} – ${rw.O} ${'🏆'.repeat(rw.O)}<small>${S.best === 1 ? 'Single round' : 'Best of ' + S.best}</small>`;
  }
  function banner(t, c = '#fff', ms = 900) {
    const b = $('#banner'); b.textContent = t; b.style.color = c;
    const f = (s, r, o) => ({ transform: `translate(-50%,-50%) scale(${s}) rotate(${r}deg)`, opacity: o });
    b.animate([f(.2, -12, 0), { ...f(1.15, -4, 1), offset: .25 }, { ...f(1, -4, 1), offset: .75 }, f(1.6, -4, 0)], { duration: ms });
  }
  function shake(big) {
    const d = big ? 14 : 6;
    E.arena.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${-d}px,${d / 2}px)` }, { transform: `translate(${d}px,${-d / 2}px)` }, { transform: 'translate(0,0)' }], { duration: big ? 400 : 250 });
  }
  function burst(x, y, color, big) {
    const ring = document.createElement('div'); ring.className = 'ring'; ring.style.borderColor = color;
    E.world.appendChild(ring);
    ring.animate([{ transform: `translate(${x}px,${y}px) translate(-50%,-50%) scale(.3)`, opacity: 1 },
                  { transform: `translate(${x}px,${y}px) translate(-50%,-50%) scale(${big ? 5 : 3.2})`, opacity: 0 }], { duration: 420, easing: 'ease-out' }).onfinish = () => ring.remove();
    for (let i = 0; i < (big ? 18 : 10); i++) {
      const s = document.createElement('div'); s.className = 'spark';
      s.style.background = i % 2 ? color : big ? '#ffb02e' : '#fff'; E.world.appendChild(s);
      const a = Math.random() * 6.28, d = 30 + Math.random() * (big ? 70 : 40);
      s.animate([{ transform: `translate(${x}px,${y}px)`, opacity: 1 }, { transform: `translate(${x + Math.cos(a) * d}px,${y + Math.sin(a) * d}px) scale(.2)`, opacity: 0 }], { duration: 450 + Math.random() * 250, easing: 'ease-out' }).onfinish = () => s.remove();
    }
  }

  /* ---------- background effects (grow with every hit) ---------- */
  const intensify = () => { E.storm.style.opacity = Math.min(.6, level * .07); };
  function lightning() {
    let x = 10 + Math.random() * 80, y = 0, d = `M${x} 0`;
    while (y < 100) { y += 8 + Math.random() * 10; x += (Math.random() - .5) * 14; d += ` L${x} ${y}`; }
    E.fxl.insertAdjacentHTML('beforeend', `<svg class="bolt" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${d}"/></svg>`);
    const b = E.fxl.lastElementChild;
    b.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: .2 }, { opacity: 1 }, { opacity: 0 }], { duration: 420 }).onfinish = () => b.remove();
    E.flash.animate([{ opacity: 0 }, { opacity: .5 }, { opacity: 0 }], { duration: 420 });
  }
  function drift(cls, css, frames, dur) {
    const e = document.createElement('div'); e.className = cls; e.style.cssText = css; E.fxl.appendChild(e);
    e.animate(frames, { duration: dur, easing: 'ease-in' }).onfinish = () => e.remove();
  }
  setInterval(() => {
    if (document.hidden || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    if (level >= 2) drift('ember', `left:${Math.random() * 100}vw`, [{ transform: 'translateY(0)', opacity: .9 }, { transform: `translateY(-${50 + Math.random() * 50}vh)`, opacity: 0 }], 3000 + Math.random() * 2000);
    if (level >= 3 && Math.random() < .04 * Math.min(level, 8)) lightning();
    if (level >= 4 && Math.random() < .5) { const s = 14 + Math.random() * 26; drift('rock', `left:${Math.random() * 100}vw;width:${s}px;height:${s}px`, [{ transform: 'translateY(0) rotate(0)' }, { transform: `translateY(110vh) rotate(${Math.random() * 900}deg)` }], 1600 + Math.random() * 900); }
  }, 600);

  /* ---------- attacks ---------- */
  const LABEL = { throw: 'symbol phenka', boomerang: 'boomerang phenka', punch: 'punch maara', kick: 'flying kick maari', fire: 'FIREBALL chala diya' };
  const pickStyle = (fire) => { if (fire) return 'fire'; const r = Math.random(); return r < .4 ? 'throw' : r < .6 ? 'boomerang' : r < .8 ? 'punch' : 'kick'; };

  function impact(p, v, tx, ty, big) {
    burst(tx, ty, col(p), big); shake(big); retrigger(fighters[v], 'hit', 500);
    Snd.play('hit'); vib(big ? [60, 30, 120] : 50);
  }
  function dodgeFx(V, T) {
    V.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-80px)', offset: .45 }, { transform: 'translateY(0)' }], { duration: 600 * T, delay: 120 * T });
    Snd.play('dodge'); banner('DODGE!', '#8dff9a', 700);
  }

  async function attack(p, style, dodge, slow, onHit) {
    const v = other(p), A = fighters[p], V = fighters[v], T = slow ? 2.2 : 1, dir = p === 'X' ? 1 : -1;
    const big = style === 'fire';
    const ar = E.arena.getBoundingClientRect(), a = A.getBoundingClientRect(), vb = V.getBoundingClientRect();
    const tx = vb.left - ar.left + vb.width / 2, ty = vb.top - ar.top + vb.height * .38;

    if (slow) { // zoom camera on the finishing blow
      E.world.style.transformOrigin = `${tx}px ${ty}px`;
      E.world.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.45)' }], { duration: 900, fill: 'forwards', easing: 'ease-out' });
    }

    if (style === 'punch' || style === 'kick') {
      const dist = (tx - (a.left - ar.left + a.width / 2)) - dir * 62;
      Snd.play('throw');
      await A.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${dist}px)` }], { duration: 320 * T, easing: 'ease-in', fill: 'forwards' }).finished;
      retrigger(A, style === 'punch' ? 'punching' : 'kicking', 450);
      await sleep(170 * T);
      if (dodge) dodgeFx(V, 1); else { impact(p, v, tx, ty, false); onHit(); }
      await sleep(250 * T);
      await A.animate([{ transform: `translateX(${dist}px)` }, { transform: 'translateX(0)' }], { duration: 300, easing: 'ease-out' }).finished;
      A.getAnimations().forEach((x) => x.cancel());
      return;
    }

    retrigger(A, 'throwing', 650);
    await sleep(230);
    const sx = (dir > 0 ? a.right : a.left) - ar.left - dir * 14, sy = a.top - ar.top + a.height * .36;
    const el = document.createElement('div');
    el.className = 'proj ' + p + (big ? ' fire' : ''); el.textContent = p; E.world.appendChild(el);
    const pos = (x, y, r, s) => `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${r}deg) scale(${s})`;
    const sc = style === 'boomerang' ? 1.7 : big ? 2.2 : 1;
    const ex = dodge ? tx + dir * 170 : tx;
    Snd.play(big ? 'fire' : 'throw');
    if (dodge) dodgeFx(V, T);
    await el.animate([{ transform: pos(sx, sy, 0, sc) }, { transform: pos((sx + ex) / 2, Math.min(sy, ty) - 46, 360 * dir, sc), offset: .5 }, { transform: pos(ex, ty, 720 * dir, sc) }],
      { duration: 520 * T, easing: 'ease-in', fill: 'forwards' }).finished;
    if (!dodge) { impact(p, v, tx, ty, big); onHit(); }
    if (style === 'boomerang' && !dodge) {
      await el.animate([{ transform: pos(tx, ty, 720 * dir, sc) }, { transform: pos((sx + tx) / 2, Math.min(sy, ty) - 60, 360 * dir, sc), offset: .5 }, { transform: pos(sx, sy, 0, sc) }], { duration: 450, easing: 'ease-out', fill: 'forwards' }).finished;
    }
    el.remove();
  }

  /* ---------- game flow ---------- */
  function setHp(v) { hpBars[v].style.width = Math.max(hp[v], 8) + '%'; }

  async function play(i) {
    if (busy || over || board[i]) return;
    busy = true;
    const p = turn, v = other(p);
    const test = board.slice(); test[i] = p;
    const win = findWin(test), full = test.every(Boolean);
    const fire = streak[p] >= 2;
    const dodge = !win && !fire && Math.random() < .18;
    const style = pickStyle(fire);
    say(`${tag(p)} ne ${LABEL[style]}!`);

    await attack(p, style, dodge, !!win, () => {
      streak[p]++;
      if (fire) { streak[p] = 0; ST.fireballs++; banner('FIREBALL!', '#ffb02e'); }
      else if (streak[p] === 2) banner('COMBO x2!', col(p), 700);
      hp[v] -= Math.round(dmgBase * (fire ? 2.2 : 1));
      setHp(v); ST.hits[p]++; level++; intensify();
      setSplit(Math.max(18, Math.min(82, split + (p === 'X' ? 5 : -5))));
    });
    if (dodge) streak[p] = 0;

    board[i] = p;
    cells[i].classList.add(p);
    cells[i].innerHTML = `<span>${p}</span>`;
    cells[i].disabled = true;

    if (win) return finish(p, win);
    if (full) return finish(null);
    turn = v; say(turnText()); busy = false;
    if (cpuTurn()) schedAI();
  }

  async function finish(w, line) {
    over = true;
    if (w) {
      const l = other(w), need = Math.ceil(S.best / 2);
      line.forEach((c) => cells[c].classList.add('win'));
      hp[l] = 0; hpBars[l].style.width = '0%';
      setSplit(w === 'X' ? 112 : -12);
      banner('K.O.!', col(w), 1300); Snd.play('ko'); vib([80, 40, 220]);
      await sleep(700);
      E.world.animate([{ transform: 'scale(1.45)' }, { transform: 'scale(1)' }], { duration: 400 }).onfinish = () => E.world.getAnimations().forEach((x) => x.cancel());
      fighters[l].classList.add('fall'); fighters[w].classList.add('cheer');
      rw[w]++; ST.rounds[w]++;
      if (rw[w] >= need && S.best > 1 || S.best === 1) {
        matchOver = true; ST.matches[w]++;
        await sleep(600); banner(S.best > 1 ? 'FINAL K.O.!' : 'WINNER!', '#ffd23a', 1600); Snd.play('win');
        say(`🏆 ${tag(w)} ne ${S.best > 1 ? 'match' : 'ladai'} jeet li!`);
        E.again.textContent = 'Naya match';
      } else say(`${tag(w)} ne round jeeta! Agla round shuru karo.`);
    } else {
      fighters.X.classList.add('dizzy'); fighters.O.classList.add('dizzy');
      ST.draws++; banner('DRAW', '#fff'); say('Draw! Dono thak gaye.');
    }
    updateScore(); save(); busy = false;
  }

  function newRound() {
    if (matchOver) { rw = { X: 0, O: 0 }; matchOver = false; }
    board = Array(n * n).fill(null);
    over = false; busy = false; streak = { X: 0, O: 0 }; hp = { X: 100, O: 100 }; level = 0;
    starter = other(starter); turn = starter;
    cells.forEach((c) => { c.className = 'cell'; c.innerHTML = ''; c.disabled = false; });
    ['X', 'O'].forEach((p) => {
      fighters[p].className = 'fighter ' + (p === 'X' ? 'left' : 'right');
      fighters[p].getAnimations().forEach((a) => a.cancel());
      hpBars[p].style.width = '100%';
    });
    E.world.getAnimations().forEach((a) => a.cancel());
    setSplit(50); intensify(); updateScore();
    E.again.textContent = 'Agla round';
    say(turnText()); banner('FIGHT!', '#ffd23a'); Snd.play('fight');
    if (cpuTurn()) schedAI();
  }

  function setup() {
    n = +S.size; k = n; lines = buildLines(n, k);
    dmgBase = Math.max(3, Math.round(70 / Math.ceil(n * n / 2)));
    const r = document.documentElement.style;
    r.setProperty('--x', col('X')); r.setProperty('--o', col('O'));
    E.board.style.gridTemplateColumns = `repeat(${n},1fr)`;
    E.board.style.setProperty('--fs', n === 3 ? 'clamp(52px,17vw,76px)' : n === 4 ? 'clamp(36px,12vw,56px)' : 'clamp(28px,9vw,44px)');
    E.board.style.gap = n === 3 ? '8px' : '5px';
    E.board.innerHTML = '';
    cells = [...Array(n * n)].map((_, i) => {
      const b = document.createElement('button');
      b.className = 'cell'; b.setAttribute('aria-label', 'Cell ' + (i + 1));
      b.addEventListener('click', () => { if (!cpuTurn()) play(i); });
      E.board.appendChild(b); return b;
    });
    ['X', 'O'].forEach((p) => {
      fighters[p].firstElementChild.innerHTML = manSVG(p);
      $('#name' + p).textContent = nm(p);
      hpBars[p].style.background = col(p);
    });
    rw = { X: 0, O: 0 }; matchOver = false; starter = 'O';
    newRound();
  }

  /* ---------- settings dialog ---------- */
  const dlg = $('#dlg'), COLS = ['#ff4a36', '#38d2ff', '#ffd23a', '#7dff6a', '#c07bff', '#ff7ad9'];
  ['X', 'O'].forEach((p) => {
    const box = $('#look' + p);
    box.innerHTML = `<div class="sw">${COLS.map((c) => `<button type="button" data-c="${c}" style="background:${c}" aria-label="Colour ${c}"></button>`).join('')}</div>
      <select data-k="hat"><option value="none">No hat</option><option value="cap">Cap</option><option value="top">Top hat</option></select>
      <label class="chk"><input type="checkbox" data-k="bandana"> Bandana</label>
      <label class="chk"><input type="checkbox" data-k="sword"> Sword</label>`;
    box.querySelectorAll('.sw button').forEach((b) => b.addEventListener('click', () => {
      box.dataset.color = b.dataset.c;
      box.querySelectorAll('.sw button').forEach((x) => x.classList.toggle('sel', x === b));
    }));
  });
  function renderStats() {
    $('#stats').innerHTML = `Rounds jeete: X ${ST.rounds.X} – O ${ST.rounds.O} (draw ${ST.draws})<br>Match jeete: X ${ST.matches.X} – O ${ST.matches.O}<br>Total hits: X ${ST.hits.X} – O ${ST.hits.O} · Fireballs: ${ST.fireballs}`;
  }
  function openSettings() {
    $('#mode').value = S.mode; $('#diff').value = S.diff; $('#best').value = S.best; $('#size').value = S.size;
    $('#music').checked = S.music; $('#sfx').checked = S.sfx;
    ['X', 'O'].forEach((p) => {
      $('#n' + p).value = S.names[p];
      const box = $('#look' + p), L = S.look[p];
      box.dataset.color = L.color;
      box.querySelectorAll('.sw button').forEach((b) => b.classList.toggle('sel', b.dataset.c === L.color));
      box.querySelector('[data-k=hat]').value = L.hat;
      box.querySelector('[data-k=bandana]').checked = L.bandana;
      box.querySelector('[data-k=sword]').checked = L.sword;
    });
    renderStats(); dlg.showModal();
  }
  const gameCfg = () => JSON.stringify([S.mode, S.diff, S.best, S.size, S.names, S.look]);
  dlg.addEventListener('close', () => {
    const before = gameCfg();
    S.mode = $('#mode').value; S.diff = $('#diff').value; S.best = +$('#best').value; S.size = +$('#size').value;
    S.music = $('#music').checked; S.sfx = $('#sfx').checked;
    ['X', 'O'].forEach((p) => {
      S.names[p] = $('#n' + p).value;
      const box = $('#look' + p);
      S.look[p] = { color: box.dataset.color, hat: box.querySelector('[data-k=hat]').value,
                    bandana: box.querySelector('[data-k=bandana]').checked, sword: box.querySelector('[data-k=sword]').checked };
    });
    Snd.set({ sfx: S.sfx, music: S.music }); syncMute(); save();
    if (gameCfg() !== before) setup();
  });
  function syncMute() { $('#mute').textContent = S.sfx || S.music ? '🔊' : '🔇'; }

  $('#openSet').addEventListener('click', openSettings);
  $('#resetStats').addEventListener('click', () => { ST = JSON.parse(JSON.stringify(DEFST)); save(); renderStats(); });
  $('#mute').addEventListener('click', () => {
    const on = !(S.sfx || S.music); S.sfx = on; S.music = on;
    Snd.init(); Snd.set({ sfx: on, music: on }); syncMute(); save();
  });
  E.again.addEventListener('click', () => { Snd.init(); newRound(); });
  addEventListener('pointerdown', () => { Snd.init(); Snd.set({ sfx: S.sfx, music: S.music }); }, { once: true });

  syncMute(); Snd.set({ sfx: S.sfx, music: S.music });
  setup();
})();
