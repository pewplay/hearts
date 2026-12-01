// ================================================================
//  HEARTS — PewPlay
//  @bg #5a1f2b
//  @accent #ff5a6e
//  @files art.js cards.js
//  Il classico gioco di prese a quattro contro tre avversari del
//  computer: passaggio di tre carte, cuori "rotti", Donna di picche,
//  e il colpo grosso "shoot the moon".
// ================================================================
(function () {
  'use strict';
  const { clamp, sfx, store, lerp, easeInOut } = PP;
  const A = PP.art, C = window.Cards;

  const GAME_ID = 'hearts';
  const TARGETS = [{ label: 'Short', desc: 'Game ends at 50 points', v: 50 }, { label: 'Standard', desc: 'Game ends at 100 points', v: 100 }];
  const SPEEDS = ['Calm', 'Normal', 'Quick'];
  const DELAY = [0.75, 0.48, 0.28];
  const NAMES = ['You', 'Ava', 'Leo', 'Mia'];
  const PASS = ['left', 'right', 'across', 'none'];
  const FELT = '#6b2232', BACK = '#1d3f7a';
  const QS = c => c.s === 0 && c.r === 12;
  const val = c => (c.r === 1 ? 14 : c.r);                 // l'asso è la carta più alta
  const pts = c => (c.s === 1 ? 1 : QS(c) ? 13 : 0);

  let target = 1, speed = 1;
  let hands, scores, taken, handNo, phase, turn, leader, trick, broken, firstTrick, selected, wait, flying, collect, msg, passed;
  let geo = {}, btns = {};

  // ── PARTITA ─────────────────────────────────────
  function start() {
    scores = [0, 0, 0, 0]; handNo = 0;
    newHand();
    store.set('played', store.get('played', 0) + 1);
  }
  function sortHand(h) { h.sort((a, b) => (a.s === b.s ? val(a) - val(b) : [3, 2, 0, 1].indexOf(a.s) - [3, 2, 0, 1].indexOf(b.s))); }
  function newHand() {
    const deck = [];
    for (let s = 0; s < 4; s++) for (let k = 1; k <= 13; k++) deck.push({ r: k, s });
    PP.shuffle(deck);
    hands = [0, 1, 2, 3].map(p => deck.slice(p * 13, p * 13 + 13));
    hands.forEach(sortHand);
    taken = [[], [], [], []];
    trick = []; broken = false; firstTrick = true; selected = []; flying = []; collect = null; passed = null;
    const dir = PASS[handNo % 4];
    if (dir === 'none') beginPlay();
    else { phase = 'pass'; msg = `Choose 3 cards to pass ${dir}`; }
  }
  function passTarget(p) { const d = PASS[handNo % 4]; return d === 'left' ? (p + 1) % 4 : d === 'right' ? (p + 3) % 4 : (p + 2) % 4; }
  function doPass() {
    const out = [selected.map(i => hands[0][i])];
    for (let p = 1; p < 4; p++) out.push(aiPass(hands[p]));
    for (let p = 0; p < 4; p++) hands[p] = hands[p].filter(c => !out[p].includes(c));
    for (let p = 0; p < 4; p++) hands[passTarget(p)].push(...out[p]);
    passed = out[[0, 1, 2, 3].find(p => passTarget(p) === 0)];
    hands.forEach(sortHand);
    selected = [];
    sfx.noise(0.15, 0.06, 2500);
    beginPlay();
  }
  function beginPlay() {
    phase = 'play';
    leader = hands.findIndex(h => h.some(c => c.s === 3 && c.r === 2));
    turn = leader; wait = 0.6;
    msg = '';
  }

  // ── REGOLE ──────────────────────────────────────
  function legal(p) {
    const h = hands[p];
    if (!trick.length) {
      if (firstTrick) return h.filter(c => c.s === 3 && c.r === 2);
      const nonH = h.filter(c => c.s !== 1);
      return broken || !nonH.length ? h.slice() : nonH;
    }
    const suit = trick[0].c.s;
    const follow = h.filter(c => c.s === suit);
    if (follow.length) return follow;
    if (firstTrick) { const safe = h.filter(c => !pts(c)); if (safe.length) return safe; }
    return h.slice();
  }
  function winnerOf(t) { const s = t[0].c.s; let w = t[0]; for (const x of t) if (x.c.s === s && val(x.c) > val(w.c)) w = x; return w; }

  // ── COMPUTER ────────────────────────────────────
  function aiPass(h) {
    const score = c => (QS(c) ? 100 : c.s === 0 && val(c) > 12 ? 90 + val(c) : c.s === 1 ? 40 + val(c) : val(c) * 2);
    return h.slice().sort((a, b) => score(b) - score(a)).slice(0, 3);
  }
  function aiChoose(p) {
    const L = legal(p);
    if (L.length === 1) return L[0];
    const byVal = (a, b) => val(a) - val(b);
    const qsOut = taken.flat().some(QS) || trick.some(x => QS(x.c));
    if (!trick.length) {
      // apri basso; evita picche alte finché la Donna è in giro
      const pool = L.filter(c => !(c.s === 0 && val(c) >= 12 && !qsOut)).filter(c => !QS(c));
      return (pool.length ? pool : L).sort(byVal)[0];
    }
    const suit = trick[0].c.s, win = winnerOf(trick), last = trick.length === 3;
    const hasPoints = trick.some(x => pts(x.c)) ;
    if (L[0].s === suit) {
      const q = L.find(QS);
      if (q && suit === 0 && val(win.c) > 12) return q;           // regala la Donna a chi ha K o A
      const under = L.filter(c => val(c) < val(win.c)).sort(byVal);
      if (under.length) return under[under.length - 1];          // la più alta che non prende
      if (last && !hasPoints) { const nq = L.filter(c => !QS(c)).sort(byVal); return (nq.length ? nq : L)[nq.length ? nq.length - 1 : 0]; }
      const nq = L.filter(c => !QS(c)).sort(byVal);
      return (nq.length ? nq : L)[0];
    }
    // senza il seme: scarica le carte pericolose
    const q = L.find(QS); if (q) return q;
    const hs = L.filter(c => c.s === 1).sort(byVal); if (hs.length && !firstTrick) return hs[hs.length - 1];
    const sp = L.filter(c => c.s === 0 && val(c) > 12); if (sp.length) return sp[0];
    return L.slice().sort(byVal)[L.length - 1];
  }

  function play(p, card) {
    const from = seatPos(p, hands[p].indexOf(card));
    hands[p] = hands[p].filter(c => c !== card);
    if (card.s === 1 && !broken) { broken = true; if (trick.length) PP.floatText('Hearts broken!', PP.W / 2, geo.cy - geo.ch, '#ff8a9a', 18); }
    trick.push({ p, c: card });
    const to = trickPos(p);
    flying.push({ card, x: from.x, y: from.y, tx: to.x, ty: to.y, t: 0, back: p !== 0 });
    sfx.tone(p === 0 ? 520 : 440, 0.04, 'triangle', 0.07);
    turn = (p + 1) % 4;
    wait = trick.length === 4 ? 0.9 : DELAY[speed];
  }
  function endTrick() {
    const w = winnerOf(trick).p;
    taken[w].push(...trick.map(x => x.c));
    const gained = trick.reduce((s, x) => s + pts(x.c), 0);
    if (trick.some(x => QS(x.c))) { PP.shake = 6; sfx.tone(140, 0.25, 'sawtooth', 0.08, 90); }
    else if (gained) sfx.tone(300, 0.08, 'sine', 0.06, 200);
    collect = { cards: trick.map(x => ({ c: x.c, from: trickPos(x.p) })), to: seatPos(w, -1), t: 0 };
    if (gained && w === 0) PP.floatText(`+${gained}`, PP.W / 2, geo.cy + geo.ch * 0.2, '#ff8a9a', 20);
    trick = []; firstTrick = false; leader = w; turn = w; passed = null;
    wait = 0.55;
  }
  function endHand() {
    phase = 'done';
    const hp = taken.map(t => t.reduce((s, c) => s + pts(c), 0));
    const moon = hp.findIndex(v => v === 26);
    let note = '';
    if (moon >= 0) { for (let p = 0; p < 4; p++) hp[p] = p === moon ? 0 : 26; note = `${NAMES[moon]} shot the moon!`; }
    for (let p = 0; p < 4; p++) scores[p] += hp[p];
    handNo++;
    const end = Math.max(...scores) >= TARGETS[target].v;
    if (end) return finish(note);
    PP.state = 'over';
    const order = [0, 1, 2, 3].sort((a, b) => scores[a] - scores[b]);
    setTimeout(() => PP.menu({
      kind: 'over', title: `Hand ${handNo} done`, text: note || (hp[0] === 0 ? 'Clean hand: no points for you.' : `You took ${hp[0]} point${hp[0] === 1 ? '' : 's'}.`),
      stats: order.map(p => ({ label: `${NAMES[p]} +${hp[p]}`, value: scores[p], hi: p === 0 })),
      buttons: [{ label: 'Next hand', primary: true, onClick: () => { PP.hideMenu(); PP.state = 'playing'; newHand(); } }, { label: 'Menu', onClick: PP.showMain }],
    }), 600);
  }
  function finish(note) {
    const low = Math.min(...scores), won = scores[0] === low;
    const st = store.get('stats', { wins: 0, games: 0, best: null });
    st.games++; if (won) st.wins++;
    const rec = won && (st.best === null || scores[0] < st.best);
    if (rec) st.best = scores[0];
    store.set('stats', st);
    if (won) { sfx.win(); PP.burst(PP.W / 2, PP.H * 0.6, ['#ff5a6e', '#fff', '#ffd166'], 70, 440, 5, 1.5, 300); } else sfx.lose();
    const order = [0, 1, 2, 3].sort((a, b) => scores[a] - scores[b]);
    PP.game.overDelay = 900;
    PP.result({ title: won ? 'You win!' : `${NAMES[order[0]]} wins`, text: note, score: scores[0], label: 'your points — lowest wins', record: rec,
      stats: order.filter(p => p !== 0).map(p => ({ label: NAMES[p], value: scores[p] })) });
  }

  // ── GEOMETRIA ───────────────────────────────────
  function layout() {
    const W = PP.W, H = PP.H;
    const cw = clamp(Math.min(W / 7.6, H / 6.2), 44, 96), ch = cw * 1.4;
    const n = Math.max(1, hands ? hands[0].length : 13);
    const spread = Math.min(cw * 0.62, (W - 24 - cw) / Math.max(1, n - 1));
    const sw = cw * 0.55;                           // carte degli avversari
    geo = { W, H, cw, ch, spread, n, hx: W / 2 - ((n - 1) * spread + cw) / 2, hy: H - ch - Math.max(10, H * 0.02), cx: W / 2, sw, sh: sw * 1.4 };
    geo.cy = (58 + geo.sh + 24 + geo.hy - 22) / 2;
  }
  function seatPos(p, i) {
    const { W, H, cw, ch, sw, sh } = geo;
    if (p === 0) { const k = i < 0 ? hands[0].length / 2 : i; return { x: geo.hx + k * geo.spread, y: geo.hy - (selected.includes(i) ? ch * 0.22 : 0) }; }
    if (p === 1) return { x: 14, y: H * 0.42 - sh / 2 };
    if (p === 2) return { x: W / 2 - sw / 2, y: 58 };
    return { x: W - 14 - sw, y: H * 0.42 - sh / 2 };
  }
  function trickPos(p) {
    const { cx, cy, cw, ch } = geo, dx = cw * 0.62, dy = ch * 0.42;
    return [{ x: cx - cw / 2, y: cy - ch / 2 + dy }, { x: cx - cw / 2 - dx, y: cy - ch / 2 }, { x: cx - cw / 2, y: cy - ch / 2 - dy }, { x: cx - cw / 2 + dx, y: cy - ch / 2 }][p];
  }

  // ── DISEGNO ─────────────────────────────────────
  function draw(ctx, W, H) {
    layout();
    A.table(ctx, W, H, FELT);
    // anello centrale sul panno
    ctx.save(); ctx.strokeStyle = 'rgba(255,220,200,.12)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(geo.cx, geo.cy, geo.cw * 1.9, geo.ch * 1.15, 0, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    if (!hands) { A.grain(ctx, W, H, 0.05); return; }
    const { cw, ch, sw, sh } = geo;
    // avversari
    for (let p = 1; p < 4; p++) {
      const s = seatPos(p), n = hands[p].length;
      const horiz = p === 2;
      for (let k = 0; k < Math.min(n, 13); k++) {
        if (horiz) C.back(ctx, s.x + (k - (n - 1) / 2) * sw * 0.22, s.y, sw, sh, BACK);
        else C.back(ctx, s.x, s.y + (k - (n - 1) / 2) * sh * 0.11, sw, sh, BACK);
      }
      const pts = taken[p].reduce((a, c) => a + (c.s === 1 ? 1 : QS(c) ? 13 : 0), 0);
      const lx = horiz ? W / 2 : p === 1 ? s.x + sw / 2 : s.x + sw / 2;
      const ly = horiz ? s.y + sh + 14 : s.y + sh + sh * 0.8 + 6;
      seatLabel(ctx, lx, ly, NAMES[p], scores[p], pts, turn === p && phase === 'play' && trick.length < 4);
    }
    // presa sul tavolo
    const inFlight = new Set(flying.map(f => f.card));
    for (const x of trick) if (!inFlight.has(x.c)) { const q = trickPos(x.p); C.face(ctx, q.x, q.y, cw, ch, x.c, trick.length === 4 && winnerOf(trick) === x ? 'hint' : null); }
    if (collect) {
      const t = easeInOut(clamp(collect.t, 0, 1));
      ctx.save(); ctx.globalAlpha = 1 - t * 0.7;
      for (const k of collect.cards) C.face(ctx, lerp(k.from.x, collect.to.x, t), lerp(k.from.y, collect.to.y, t), cw * (1 - t * 0.4), ch * (1 - t * 0.4), k.c);
      ctx.restore();
    }
    // la tua mano
    const myTurn = phase === 'play' && turn === 0 && trick.length < 4 && !flying.length && !collect;
    const L = myTurn ? legal(0) : null;
    hands[0].forEach((c, i) => {
      if (inFlight.has(c)) return;
      const q = seatPos(0, i);
      const dim = L && !L.includes(c) ? 0.3 : 0;
      C.face(ctx, q.x, q.y - (L && !dim && hoverI === i ? 8 : 0), cw, ch, c, selected.includes(i) ? 'sel' : passed && passed.includes(c) ? 'drop' : null, dim);
    });
    for (const f of flying) {
      const t = easeInOut(clamp(f.t, 0, 1));
      const x = lerp(f.x, f.tx, t), y = lerp(f.y, f.ty, t);
      C.face(ctx, x, y, f.back ? lerp(sw, cw, t) : cw, f.back ? lerp(sh, ch, t) : ch, f.card);
    }
    seatLabel(ctx, W / 2, geo.hy - 14, 'You', scores[0], taken[0].reduce((a, c) => a + (c.s === 1 ? 1 : QS(c) ? 13 : 0), 0), myTurn);
    PP.drawFx();
    // intestazione
    PP.text(`Hand ${handNo + 1}`, 14, 22, 17, '#fff', 'left', 850);
    PP.text(`Pass ${PASS[handNo % 4]} · to ${TARGETS[target].v}${broken ? ' · ♥ broken' : ''}`, 14, 42, 11.5, 'rgba(255,255,255,.72)', 'left', 650);
    btns.pass = null;
    if (phase === 'pass') {
      PP.text(msg, W / 2, geo.cy, Math.min(20, W / 22), '#fff', 'center', 800);
      btns.pass = A.button(ctx, W / 2 - 80, geo.cy + 22, 160, 44, selected.length === 3 ? `Pass ${PASS[handNo % 4]}` : `${selected.length} / 3 selected`, { primary: true, color: '#ff5a6e', text: '#fff', disabled: selected.length !== 3 });
    } else if (myTurn && !trick.length && firstTrick) PP.text('Lead the 2 of clubs', W / 2, geo.cy, 15, 'rgba(255,255,255,.8)', 'center', 700);
    else if (passed && phase === 'play' && firstTrick && !trick.length && turn !== 0) PP.text('You received the highlighted cards', W / 2, geo.cy, 14, 'rgba(255,255,255,.75)', 'center', 650);
    A.grain(ctx, W, H, 0.045);
  }
  function seatLabel(ctx, x, y, name, total, hp, active) {
    ctx.font = `800 13px ${PP.FONT}`;
    const t = `${name}  ${total}${hp ? `  (+${hp})` : ''}`, w = ctx.measureText(t).width + 22;
    const bx = clamp(x - w / 2, 6, PP.W - w - 6);
    ctx.fillStyle = active ? 'rgba(255,214,102,.95)' : 'rgba(0,0,0,.35)';
    ctx.beginPath(); ctx.roundRect(bx, y - 12, w, 24, 12); ctx.fill();
    PP.text(t, bx + w / 2, y + 0.5, 13, active ? '#3a2200' : '#fff', 'center', 800);
  }

  // ── INPUT ───────────────────────────────────────
  let hoverI = -1;
  function handIndexAt(p) {
    for (let i = hands[0].length - 1; i >= 0; i--) { const q = seatPos(0, i); if (p.x >= q.x && p.x <= q.x + geo.cw && p.y >= q.y && p.y <= q.y + geo.ch) return i; }
    return -1;
  }
  function pointerDown(p) {
    if (!hands) return;
    if (phase === 'pass') {
      if (A.hit(p, btns.pass)) return doPass();
      const i = handIndexAt(p); if (i < 0) return;
      if (selected.includes(i)) selected = selected.filter(x => x !== i);
      else if (selected.length < 3) selected.push(i);
      else { selected.shift(); selected.push(i); }
      sfx.tone(600, 0.03, 'sine', 0.06);
      return;
    }
    if (phase !== 'play' || turn !== 0 || trick.length === 4 || flying.length || collect) return;
    const i = handIndexAt(p); if (i < 0) return;
    const c = hands[0][i];
    if (!legal(0).includes(c)) {
      const why = !trick.length && firstTrick ? 'Start with the 2 of clubs' : trick.length ? 'You must follow suit' : 'Hearts are not broken yet';
      PP.floatText(why, PP.W / 2, geo.hy - 34, '#ffd0d0', 14); sfx.tone(170, 0.06, 'square', 0.05); return;
    }
    passed = null;
    play(0, c);
  }
  function pointerMove(p) { hoverI = hands && phase === 'play' ? handIndexAt(p) : -1; }
  function keyDown(code) {
    if (phase === 'pass' && code === 'Enter' && selected.length === 3) doPass();
  }

  function update(dt) {
    if (!hands) return;
    for (const f of flying) f.t += dt * 5;
    flying = flying.filter(f => f.t < 1);
    if (collect) { collect.t += dt * 2.6; if (collect.t >= 1) collect = null; }
    if (phase !== 'play' || flying.length) return;
    wait -= dt;
    if (wait > 0) return;
    if (trick.length === 4) return endTrick();
    if (collect) return;
    if (!hands[0].length && !trick.length) return endHand();
    if (turn !== 0 && hands[turn].length) play(turn, aiChoose(turn));
  }

  function demo(n) {
    start();
    if (n === 1) { selected = [hands[0].length - 1, hands[0].length - 2, 0]; }
    if (n >= 2) {
      if (phase === 'pass') { selected = [0, 1, 2]; doPass(); }
      // gioca qualche presa in automatico
      const tricks = n === 2 ? 4 : 1;
      for (let t = 0; t < tricks; t++) { for (let k = 0; k < 4; k++) play(turn, aiChoose(turn)); endTrick(); }
      for (let k = 0; k < (n === 2 ? 2 : 1) && turn !== 0; k++) play(turn, aiChoose(turn));
      while (turn !== 0 && trick.length < 4) play(turn, aiChoose(turn));
      flying = []; collect = null; scores = n === 2 ? [7, 12, 3, 19] : [0, 0, 0, 0]; handNo = n === 2 ? 2 : 0; wait = 99;
    }
    PP.clearFx();
  }

  function icon(c, S) {
    A.table(c, S, S, FELT, { vignette: 0.6 });
    const w = S * 0.3, h = w * 1.4;
    const cards = [{ r: 12, s: 0 }, { r: 1, s: 1 }, { r: 13, s: 1 }];
    cards.forEach((card, i) => {
      c.save(); c.translate(S / 2, S * 0.88); c.rotate((i - 1) * 0.32);
      C.face(c, -w / 2, -h - S * 0.12, w, h, card); c.restore();
    });
  }

  PP.run({
    id: GAME_ID,
    title: 'Hearts',
    intro: 'Avoid hearts and the Queen of spades: each heart is 1 point, the Queen is 13.\nOr take them all and shoot the moon. Lowest score wins.',
    stats: () => { const st = store.get('stats', { wins: 0, games: 0, best: null }); return [{ label: 'Wins', value: st.wins, hi: true }, { label: 'Games', value: st.games }, { label: 'Best', value: st.best === null ? '–' : st.best }]; },
    choices: () => [
      { label: 'Game length', style: 'cards', value: target, options: TARGETS, onChange: i => { target = i; store.set('target', i); PP.showMain(); } },
      { label: 'Opponents speed', value: speed, options: SPEEDS, onChange: i => { speed = i; store.set('speed', i); } },
    ],
    pauseText: () => `Hand ${handNo + 1} · You ${scores[0]} · ${NAMES[1]} ${scores[1]} · ${NAMES[2]} ${scores[2]} · ${NAMES[3]} ${scores[3]}`,
    init() { target = store.get('target', 1); speed = store.get('speed', 1); },
    start, update, draw, pointerDown, pointerMove, keyDown, demo, icon,
  });
})();
