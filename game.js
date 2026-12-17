/* Hearts by PewPlay — zero-bar burgundy-table HUD (mode top-left,
   big four-seat scoreboard top-centre, red fullscreen top-right also
   in the menu, mini ping bottom-left online only). Original game, revised.
   Rules, card art (cards.js), opponents (Ava, Leo, Mia), game
   lengths (Short 50 / Standard 100), opponents speed (Calm /
   Normal / Quick) and the computer player are kept from the
   original: thirteen cards each, pass three cards left / right /
   across / keep, the Two of clubs leads the first trick and no
   points may fall on it if a safe card exists, follow suit if you
   can, hearts cannot be led until broken (or only hearts remain),
   each heart is 1 point and the Queen of spades is 13, taking all
   26 points shoots the moon (everyone else scores 26), and the
   game ends when someone reaches the target — lowest score wins.
   The original computer logic is the Normal level; Easy makes
   mistakes and Sharp also tracks void suits, creates voids and
   leads low spades to flush out the Queen.
   Shell rebuilt on the common PewPlay UI: vs Computer (you + three
   computer players), 2 players on one device (you sit across from
   each other, Ava and Leo fill the table, pass-the-device with
   hidden hands) and Online (common lobby, host arbitrates, Ava and
   Leo fill the table). Hearts is turn-based, so there is no
   pewplay-net.js / latency rule 4a and no lag-test: the host holds
   all four hands, the guest sends only intentions (these three
   cards to pass / play this card) and the host broadcasts the table
   with the guest's own hand and the other players' card counts
   only — no other hand is ever sent to the guest. */
(function () {
  'use strict';
  var C = window.Cards;
  var GAME_ID = 'hearts';
  var SUITS = ['Spades', 'Hearts', 'Diamonds', 'Clubs'];
  var RANKS = ['', 'Ace', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'Jack', 'Queen', 'King'];
  var TARGETS = [50, 100];
  var LEVELS = ['Easy', 'Normal', 'Sharp'];
  var SPEEDS = ['Calm', 'Normal', 'Quick'];
  var DELAY = [0.75, 0.48, 0.28];           // original opponents speed
  var PASS = ['left', 'right', 'across', 'none'];
  var MARKS = ['●', '■', '▲', '◆'];          // shape per seat, besides colour
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function cardName(c) { return RANKS[c.r] + ' of ' + SUITS[c.s]; }
  function sameCard(a, b) { return a && b && a.r === b.r && a.s === b.s; }
  function isQS(c) { return c.s === 0 && c.r === 12; }
  function val(c) { return c.r === 1 ? 14 : c.r; }        // ace is high
  function pts(c) { return c.s === 1 ? 1 : isQS(c) ? 13 : 0; }
  /* old save keys/formats kept: hearts:target, :speed, :played,
     :stats {wins,games,best}, :muted (JSON). :level is new. */
  function store(k, v) {
    try {
      if (v === undefined) {
        var raw = localStorage.getItem(GAME_ID + ':' + k);
        return raw === null ? null : JSON.parse(raw);
      }
      localStorage.setItem(GAME_ID + ':' + k, JSON.stringify(v));
    } catch (e) { return null; }
  }
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- sound (WebAudio, from code) ---------- */
  var muted = store('muted') === true;
  var AC = null;
  function audio() {
    if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
    if (AC && AC.state === 'suspended') AC.resume();
    return AC;
  }
  function tone(freq, dur, type, vol, slide) {
    if (muted) return;
    var ac = audio(); if (!ac) return;
    var o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + dur);
    g.gain.setValueAtTime(vol || 0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur);
  }
  function noise(dur, vol, freq) {
    if (muted) return;
    var ac = audio(); if (!ac) return;
    var n = Math.floor(ac.sampleRate * dur), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    var src = ac.createBufferSource(); src.buffer = buf;
    var f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 2000;
    var g = ac.createGain(); g.gain.value = vol || 0.05;
    src.connect(f); f.connect(g); g.connect(ac.destination); src.start();
  }
  function sClick() { tone(660, 0.07, 'triangle', 0.04); }
  function sCard() { noise(0.08, 0.05, 2000); tone(520, 0.07, 'triangle', 0.07); }
  function sPass() { noise(0.15, 0.06, 2500); }
  function sBad() { tone(170, 0.08, 'square', 0.04); }
  function sQueen() { tone(140, 0.25, 'sawtooth', 0.08, 90); }
  function sPoints() { tone(300, 0.08, 'sine', 0.06, 200); }
  function sWin() { [392, 523, 659, 784, 1046].forEach(function (f, i) { setTimeout(function () { tone(f, 0.2, 'triangle', 0.07); }, i * 110); }); }
  function sLose() { tone(330, 0.28, 'triangle', 0.06, 196); }

  /* ---------- rules (original) ---------- */
  function sortHand(h) {
    h.sort(function (a, b) {
      return a.s === b.s ? val(a) - val(b)
        : [3, 2, 0, 1].indexOf(a.s) - [3, 2, 0, 1].indexOf(b.s);
    });
  }
  function legalCards(hand, trick, broken, firstTrick) {
    if (!trick.length) {
      if (firstTrick) return hand.filter(function (c) { return c.s === 3 && c.r === 2; });
      var nonH = hand.filter(function (c) { return c.s !== 1; });
      return broken || !nonH.length ? hand.slice() : nonH;
    }
    var suit = trick[0].c.s;
    var follow = hand.filter(function (c) { return c.s === suit; });
    if (follow.length) return follow;
    if (firstTrick) {
      var safe = hand.filter(function (c) { return !pts(c); });
      if (safe.length) return safe;
    }
    return hand.slice();
  }
  function winnerOf(t) {
    var s = t[0].c.s, w = t[0];
    t.forEach(function (x) { if (x.c.s === s && val(x.c) > val(w.c)) w = x; });
    return w;
  }
  function passTarget(p, handNo) {
    var d = PASS[handNo % 4];
    return d === 'left' ? (p + 1) % 4 : d === 'right' ? (p + 3) % 4 : (p + 2) % 4;
  }

  /* ---------- computer player (original = Normal) ---------- */
  function aiPass(hand, lvl) {
    if (lvl === 0 && Math.random() < 0.5) {
      return hand.slice().sort(function () { return Math.random() - 0.5; }).slice(0, 3);
    }
    var counts = [0, 0, 0, 0];
    hand.forEach(function (c) { counts[c.s]++; });
    function score(c) {
      var base = isQS(c) ? 100 : c.s === 0 && val(c) > 12 ? 90 + val(c)
        : c.s === 1 ? 40 + val(c) : val(c) * 2;
      /* Sharp: also pass to create a void in a short suit */
      if (lvl === 2 && c.s !== 0 && counts[c.s] <= 3) base += (4 - counts[c.s]) * 9;
      return base;
    }
    return hand.slice().sort(function (a, b) { return score(b) - score(a); }).slice(0, 3);
  }
  /* state S is read for taken/trick/voids; p is the seat to move */
  function aiChoose(p) {
    var L = legalCards(S.hands[p], S.trick, S.broken, S.firstTrick);
    if (L.length === 1) return L[0];
    if (level === 0 && Math.random() < 0.35)
      return L[(Math.random() * L.length) | 0];
    var byVal = function (a, b) { return val(a) - val(b); };
    var qsOut = S.taken.some(function (t) { return t.some(isQS); }) ||
      S.trick.some(function (x) { return isQS(x.c); });
    if (!S.trick.length) {
      /* lead low; avoid high spades while the Queen is out (original) */
      var pool = L.filter(function (c) { return !(c.s === 0 && val(c) >= 12 && !qsOut); })
        .filter(function (c) { return !isQS(c); });
      if (level === 2) {
        /* Sharp: flush the Queen — lead a low spade when somebody
           else holds her (calibrated by simulation) */
        if (!qsOut && !S.hands[p].some(isQS)) {
          var sp = pool.filter(function (c) { return c.s === 0 && val(c) < 12; }).sort(byVal);
          if (sp.length && Math.random() < 0.7) return sp[sp.length - 1];
        }
        /* Sharp: prefer a suit nobody is known void in, so points
           cannot be dumped on this trick so easily */
        var safe = pool.filter(function (c) {
          return ![0, 1, 2, 3].some(function (q) { return q !== p && S.voids[q][c.s]; });
        });
        if (safe.length) pool = safe;
      }
      return (pool.length ? pool : L).sort(byVal)[0];
    }
    var suit = S.trick[0].c.s, win = winnerOf(S.trick), last = S.trick.length === 3;
    var hasPoints = S.trick.some(function (x) { return pts(x.c); });
    if (L[0].s === suit) {
      var q = L.find(isQS);
      if (q && suit === 0 && val(win.c) > 12) return q;      /* give the Queen to K/A */
      var under = L.filter(function (c) { return val(c) < val(win.c); }).sort(byVal);
      if (under.length) return under[under.length - 1];     /* highest that does not take it */
      if (last && !hasPoints) {
        var nq = L.filter(function (c) { return !isQS(c); }).sort(byVal);
        return (nq.length ? nq : L)[nq.length ? nq.length - 1 : 0];
      }
      var nq2 = L.filter(function (c) { return !isQS(c); }).sort(byVal);
      return (nq2.length ? nq2 : L)[0];
    }
    /* void in the led suit: dump the dangerous cards (original) */
    var q2 = L.find(isQS); if (q2) return q2;
    var hs = L.filter(function (c) { return c.s === 1; }).sort(byVal);
    if (hs.length && !S.firstTrick) return hs[hs.length - 1];
    var sp = L.filter(function (c) { return c.s === 0 && val(c) > 12; });
    if (sp.length) return sp[0];
    if (level === 2) {
      /* Sharp: dump the highest card of the shortest suit (make a void) */
      var counts = [0, 0, 0, 0];
      S.hands[p].forEach(function (c) { counts[c.s]++; });
      return L.slice().sort(function (a, b) {
        return counts[a.s] - counts[b.s] || val(b) - val(a);
      })[0];
    }
    return L.slice().sort(byVal)[L.length - 1];
  }

  /* ---------- DOM ---------- */
  function $(id) { return document.getElementById(id); }
  var startEl = $('start'), stageEl = $('stage'), hudEl = $('hud-mode');
  var scoreEl = $('scoreboard'), hudModeName = $('hud-mode-name');
  var overlayEl = $('overlay'), passEl = $('pass');
  var resultEl = $('result'), hintEl = $('hint'), recordEl = $('record');
  var hudTurn = $('hud-turn'), hudScore = $('hud-score'), hudHand = $('hud-hand');
  var opponentsEl = $('opponents'), handEl = $('hand'), handLabel = $('hand-label');
  var passBtn = $('btn-pass');
  var slotEls = { top: $('slot-top'), left: $('slot-left'), mid: $('slot-mid'),
                  right: $('slot-right'), bottom: $('slot-bottom') };

  /* ---------- state ---------- */
  var mode = 'cpu';                 // cpu | duo | online
  var targetIdx = clamp(store('target') === null ? 1 : store('target'), 0, 1);
  var speed = clamp(store('speed') === null ? 1 : store('speed'), 0, 2);
  var level = clamp(store('level') === null ? 1 : store('level'), 0, 2);
  var playing = false, paused = false, panelOpen = false, passOpen = false, counted = false;
  var viewer = 0;                   // seat whose hand is on screen (local modes)
  var selected = [];                // cards picked to pass (viewer / guest)
  var room = null, mySeat = 0, hostSeat = 0;
  var stateSeq = 0, appliedSeq = 0, localLock = false;
  var againMe = false, againPeer = false;
  var lastPeerSeen = 0, lastPeerBeat = 0, beatTimer = 0, waitingShown = false, hiddenSince = 0;
  var timers = [];
  function after(sec, fn) { timers.push({ t: sec, fn: fn }); }

  var S = null;   // authoritative state (cpu / duo / online host)
  var G = null;   // guest snapshot view (online guest)

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = (Math.random() * (i + 1)) | 0, t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function humanSeats() {
    if (mode === 'cpu') return [0];
    if (mode === 'duo') return [0, 2];
    return [hostSeat, 2 - hostSeat];       // host + guest, across
  }
  function isHuman(p) { return humanSeats().indexOf(p) >= 0; }
  function names() {
    if (mode === 'cpu') return ['You', 'Ava', 'Leo', 'Mia'];
    if (mode === 'duo') return ['Player 1', 'Ava', 'Player 2', 'Leo'];
    var n = ['Ava', 'Ava', 'Leo', 'Leo'];
    n[1] = 'Ava'; n[3] = 'Leo';
    n[hostSeat] = mySeat === hostSeat ? 'You' : 'Rival';
    n[2 - hostSeat] = mySeat === hostSeat ? 'Rival' : 'You';
    return n;
  }
  function isYou(p) { return mode !== 'duo' && p === (mode === 'cpu' ? 0 : mySeat); }
  function verb(p, third, second) { return isYou(p) ? second : third; }

  function resetMatch() {
    S = {
      hands: [[], [], [], []], taken: [[], [], [], []],
      scores: [0, 0, 0, 0], handNo: 0, phase: 'pass', turn: 0, leader: 0,
      trick: [], broken: false, firstTrick: true,
      passSel: [null, null, null, null], received: [[], [], [], []],
      voids: [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]],
      target: TARGETS[targetIdx], last: null, end: null,
      matchOver: false, winners: []
    };
    dealHand();
  }
  function dealHand() {
    var deck = [], s, r;
    for (s = 0; s < 4; s++) for (r = 1; r <= 13; r++) deck.push({ r: r, s: s });
    shuffle(deck);
    S.hands = [0, 1, 2, 3].map(function (p) { return deck.slice(p * 13, p * 13 + 13); });
    S.hands.forEach(sortHand);
    S.taken = [[], [], [], []];
    S.trick = []; S.broken = false; S.firstTrick = true;
    S.passSel = [null, null, null, null];
    S.received = [[], [], [], []];
    S.voids = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
    S.last = null; S.end = null; S.matchOver = false; S.winners = [];
    selected = [];
    if (PASS[S.handNo % 4] === 'none') beginPlay();
    else {
      S.phase = 'pass';
      /* computer players pick their three cards straight away */
      [0, 1, 2, 3].forEach(function (p) {
        if (!isHuman(p)) S.passSel[p] = aiPass(S.hands[p], level);
      });
    }
  }
  function beginPlay() {
    S.phase = 'play';
    S.leader = S.hands.findIndex(function (h) {
      return h.some(function (c) { return c.s === 3 && c.r === 2; });
    });
    S.turn = S.leader;
  }
  function takenPts(p) {
    return S.taken[p].reduce(function (a, c) { return a + pts(c); }, 0);
  }

  /* view model for drawing/HUD, whatever the mode */
  function view() {
    if (mode === 'online' && mySeat !== hostSeat) {
      if (!G) return null;
      return {
        viewer: mySeat, hand: G.guestHand, counts: G.counts,
        scores: G.scores, takenPts: G.takenPts, trick: G.trick,
        turn: G.turn, phase: G.phase, broken: G.broken,
        firstTrick: G.firstTrick, handNo: G.handNo, passDir: G.passDir,
        myPassDone: G.myPassDone, received: G.received,
        target: G.target, last: G.last, end: G.end,
        matchOver: G.matchOver, winners: G.winners
      };
    }
    if (!S) return null;
    return {
      viewer: viewer, hand: S.hands[viewer],
      counts: S.hands.map(function (h) { return h.length; }),
      scores: S.scores, takenPts: [0, 1, 2, 3].map(takenPts),
      trick: S.trick, turn: S.turn, phase: S.phase, broken: S.broken,
      firstTrick: S.firstTrick, handNo: S.handNo,
      passDir: PASS[S.handNo % 4],
      myPassDone: !!S.passSel[viewer], received: S.received[viewer],
      target: S.target, last: S.last, end: S.end,
      matchOver: S.matchOver, winners: S.winners
    };
  }
  function myTurn() {
    var v = view();
    if (!playing || !v || panelOpen || passOpen || localLock) return false;
    if (v.phase === 'pass') return !v.myPassDone && isHuman(v.viewer);
    if (v.phase !== 'play' || v.trick.length === 4) return false;
    return v.turn === v.viewer && isHuman(v.viewer);
  }

  /* ---------- authoritative actions ---------- */
  function applyPass(p, cards) {
    if (!S || S.phase !== 'pass' || S.passSel[p] || !cards || cards.length !== 3) return false;
    var picked = [];
    for (var i = 0; i < 3; i++) {
      var c = S.hands[p].find(function (x) { return sameCard(x, cards[i]); });
      if (!c || picked.indexOf(c) >= 0) return false;
      picked.push(c);
    }
    S.passSel[p] = picked;
    S.last = { kind: 'pass-wait', p: p };
    if (S.passSel.every(Boolean)) {
      var out = S.passSel;
      [0, 1, 2, 3].forEach(function (q) {
        S.hands[q] = S.hands[q].filter(function (c) { return out[q].indexOf(c) < 0; });
      });
      [0, 1, 2, 3].forEach(function (q) {
        var to = passTarget(q, S.handNo);
        S.hands[to].push.apply(S.hands[to], out[q]);
        S.received[to] = out[q].slice();
      });
      S.hands.forEach(sortHand);
      sPass();
      beginPlay();
      S.last = { kind: 'passed', dir: PASS[S.handNo % 4], leader: S.leader };
    }
    afterAction();
    return true;
  }
  function applyPlay(p, card) {
    if (!S || S.phase !== 'play' || S.turn !== p || S.trick.length === 4 || !card) return false;
    var c = S.hands[p].find(function (x) { return sameCard(x, card); });
    if (!c) return false;
    var legal = legalCards(S.hands[p], S.trick, S.broken, S.firstTrick);
    if (legal.indexOf(c) < 0) return false;
    if (S.trick.length && c.s !== S.trick[0].c.s) S.voids[p][S.trick[0].c.s] = 1;
    S.hands[p] = S.hands[p].filter(function (x) { return x !== c; });
    var brokeNow = c.s === 1 && !S.broken;
    if (brokeNow) S.broken = true;
    S.trick.push({ p: p, c: c });
    S.last = { kind: 'play', p: p, card: c, broke: brokeNow && S.trick.length > 1 };
    sCard();
    S.turn = (p + 1) % 4;
    afterAction();
    return true;
  }
  function endTrick() {
    var w = winnerOf(S.trick).p;
    var gained = S.trick.reduce(function (a, x) { return a + pts(x.c); }, 0);
    var queen = S.trick.some(function (x) { return isQS(x.c); });
    S.taken[w].push.apply(S.taken[w], S.trick.map(function (x) { return x.c; }));
    if (queen) sQueen(); else if (gained) sPoints();
    S.last = { kind: 'trick', p: w, gained: gained, queen: queen };
    S.trick = []; S.firstTrick = false; S.leader = w; S.turn = w;
    S.received = [[], [], [], []];
    if (!S.hands[0].length) return endHand();
    afterAction();
  }
  function endHand() {
    S.phase = 'end';
    var hp = [0, 1, 2, 3].map(takenPts);
    var moon = hp.indexOf(26);
    if (moon >= 0) hp = hp.map(function (_, p) { return p === moon ? 0 : 26; });
    [0, 1, 2, 3].forEach(function (p) { S.scores[p] += hp[p]; });
    S.end = { handPts: hp, moon: moon };
    S.matchOver = Math.max.apply(null, S.scores) >= S.target;
    if (S.matchOver) {
      var low = Math.min.apply(null, S.scores);
      S.winners = [0, 1, 2, 3].filter(function (p) { return S.scores[p] === low; });
    }
    S.handNo++;
    if (mode === 'online') broadcast();
    render();
    after(reduced ? 0.4 : 1.05, handOverPanel);
  }
  function nextHand() {
    if (!S || S.phase !== 'end' || S.matchOver) return;
    dealHand();
    hidePanel();
    selected = [];
    if (mode === 'online') broadcast();
    render();
    announceHand();
    advance();
  }
  function announceHand() {
    var v = view(); if (!v) return;
    var n = names();
    if (v.phase === 'pass')
      resultEl.textContent = 'Hand ' + (v.handNo + 1) + ' — choose 3 cards to pass ' + v.passDir + '.';
    else
      resultEl.textContent = 'Hand ' + (v.handNo + 1) + ' — no passing. ' +
        n[v.turn] + verb(v.turn, ' leads', ' lead') + ' the 2 of clubs.';
  }

  /* drive the game forward: computer moves, trick collection,
     pass-the-device prompts (authoritative side only) */
  function advance() {
    if (!playing || !S || mode === 'online' && mySeat !== hostSeat) return;
    if (S.phase === 'pass') {
      if (mode === 'duo') {
        var pending = humanSeats().filter(function (p) { return !S.passSel[p]; });
        if (pending.length && pending.indexOf(viewer) < 0 && !passOpen) {
          var p = pending[0];
          after(reduced ? 0.15 : 0.55, function () {
            if (playing && mode === 'duo' && S && S.phase === 'pass' &&
                !S.passSel[p] && viewer !== p)
              passTo(p, 'Choose 3 cards to pass ' + PASS[S.handNo % 4] + '.');
          });
        }
      }
      return;
    }
    if (S.phase !== 'play') return;
    if (S.trick.length === 4) {
      after(reduced ? 0.35 : 0.95, function () {
        if (playing && S && S.phase === 'play' && S.trick.length === 4) endTrick();
      });
      return;
    }
    if (!isHuman(S.turn)) {
      var seat = S.turn;
      after(reduced ? 0.2 : DELAY[speed], function () {
        if (playing && S && S.phase === 'play' && S.turn === seat &&
            S.trick.length < 4 && !isHuman(seat))
          applyPlay(seat, aiChoose(seat));
      });
    } else if (mode === 'duo' && S.turn !== viewer && !passOpen) {
      var hp = S.turn;
      after(reduced ? 0.15 : 0.55, function () {
        if (playing && mode === 'duo' && S && S.phase === 'play' &&
            S.turn === hp && hp !== viewer && S.trick.length < 4)
          passTo(hp, lastText() + ' ' + names()[hp] + ', your turn.');
      });
    }
  }
  function afterAction() {
    if (mode === 'online') broadcast();
    render();
    if (S && S.phase !== 'end') advance();
  }

  /* ---------- text for the last action ---------- */
  function lastText() {
    var v = view(); if (!v || !v.last) return '';
    var n = names(), L = v.last;
    if (L.kind === 'play')
      return n[L.p] + verb(L.p, ' plays the ', ' play the ') + cardName(L.card) + '.' +
        (L.broke ? ' Hearts are broken!' : '');
    if (L.kind === 'trick')
      return n[L.p] + verb(L.p, ' takes', ' take') + ' the trick' +
        (L.gained ? ' (+' + L.gained + (L.queen ? ', Queen of spades!' : '') + ').' : '.');
    if (L.kind === 'passed')
      return 'Cards passed ' + L.dir + '. ' + n[L.leader] +
        verb(L.leader, ' leads', ' lead') + ' the 2 of clubs.';
    if (L.kind === 'pass-wait')
      return n[L.p] + verb(L.p, ' has', ' have') + ' chosen the cards to pass.';
    return '';
  }

  /* ---------- drawing the table (DOM cards, art from cards.js) ---------- */
  function cardCanvas(card, back) {
    var cv = document.createElement('canvas');
    cv.width = 200; cv.height = 280;
    var ctx = cv.getContext('2d');
    if (back) C.back(ctx, 4, 4, 192, 272, '#1d3f7a');
    else C.face(ctx, 4, 4, 192, 272, card);
    return cv;
  }
  function relSeat(v, offset) { return (v.viewer + offset) % 4; }
  function render() {
    var v = view(); if (!v) return;
    var n = names(), ended = v.phase === 'end';
    /* other seats: left, across, right of the viewer */
    opponentsEl.innerHTML = '';
    [1, 2, 3].forEach(function (off) {
      var p = relSeat(v, off);
      var seat = document.createElement('div');
      seat.className = 'seat' + (v.turn === p && v.phase === 'play' && v.trick.length < 4 ? ' on' : '');
      var who = MARKS[p] + ' ' + n[p] + ' · ' + v.scores[p] + ' pts';
      seat.innerHTML = '<span class="who"></span><span class="backs"></span>' +
        '<span class="taken"></span>';
      seat.querySelector('.who').textContent = who;
      var backsEl = seat.querySelector('.backs');
      var shown = Math.min(v.counts[p], 13);
      for (var k = 0; k < shown; k++) backsEl.appendChild(cardCanvas(null, true));
      seat.querySelector('.taken').textContent =
        v.counts[p] + (v.counts[p] === 1 ? ' card' : ' cards') +
        (v.takenPts[p] ? ' · +' + v.takenPts[p] + ' this hand' : '');
      seat.setAttribute('aria-label', n[p] + ', ' + v.scores[p] + ' points, ' +
        v.counts[p] + ' cards, ' + v.takenPts[p] + ' points this hand');
      opponentsEl.appendChild(seat);
    });
    /* current trick, cross around the viewer */
    var slotOf = {};
    slotOf[v.viewer] = 'bottom';
    slotOf[relSeat(v, 1)] = 'left';
    slotOf[relSeat(v, 2)] = 'top';
    slotOf[relSeat(v, 3)] = 'right';
    var winSeat = v.trick.length === 4 ? winnerOf(v.trick).p : -1;
    ['top', 'left', 'right', 'bottom'].forEach(function (key) {
      var el = slotEls[key];
      el.innerHTML = ''; el.classList.remove('win');
      var p = [0, 1, 2, 3].find(function (q) { return slotOf[q] === key; });
      var played = v.trick.find(function (x) { return x.p === p; });
      if (played) {
        var cv = cardCanvas(played.c, false);
        cv.setAttribute('role', 'img');
        cv.setAttribute('aria-label', n[p] + ' played the ' + cardName(played.c));
        el.appendChild(cv);
        if (p === winSeat) el.classList.add('win');
      }
      var lab = document.createElement('span');
      lab.className = 'slot-name';
      lab.textContent = MARKS[p] + ' ' + n[p] + (p === winSeat ? ' ★' : '');
      el.appendChild(lab);
    });
    slotEls.mid.textContent = v.phase === 'pass' ? 'Pass ' + v.passDir
      : v.broken ? '♥ broken' : '♥ not broken';
    /* viewer's hand */
    handEl.innerHTML = '';
    var turn = myTurn();
    var legal = turn && v.phase === 'play'
      ? legalCards(v.hand, v.trick, v.broken, v.firstTrick) : null;
    var count = passOpen ? v.counts[v.viewer] : v.hand.length;
    for (var i = 0; i < count; i++) {
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'card'; btn.style.zIndex = i + 1;
      if (passOpen) {
        btn.appendChild(cardCanvas(null, true));
        btn.disabled = true;
        btn.setAttribute('aria-label', 'Hidden card');
      } else {
        var c = v.hand[i];
        btn.appendChild(cardCanvas(c, false));
        btn.dataset.r = c.r; btn.dataset.s = c.s;
        var isSel = selected.some(function (x) { return sameCard(x, c); });
        var isRecv = (v.received || []).some(function (x) { return sameCard(x, c); });
        if (isSel) btn.classList.add('selected');
        if (isRecv) {
          btn.classList.add('received');
          var badge = document.createElement('span');
          badge.className = 'badge'; badge.textContent = 'new';
          btn.appendChild(badge);
        }
        var playable = legal && legal.indexOf(c) >= 0;
        if (turn && v.phase === 'play') btn.classList.add(playable ? 'playable' : 'dim');
        btn.setAttribute('aria-label', cardName(c) +
          (isRecv ? ', just received' : '') +
          (turn && v.phase === 'pass'
            ? (isSel ? ', selected to pass' : ', tap to select for passing')
            : turn && v.phase === 'play'
              ? (playable ? ', tap to play' : ', cannot play now') : ''));
        btn.setAttribute('aria-pressed', String(isSel));
        btn.addEventListener('click', (function (card) {
          return function (e) { e.currentTarget.blur(); humanCard(card); };
        })(c));
      }
      handEl.appendChild(btn);
    }
    requestAnimationFrame(function () {
      var w = handEl.clientWidth, cw = handEl.firstChild ? handEl.firstChild.offsetWidth : 80;
      if (count > 1 && w) {
        var step = Math.min(cw - 6, Math.max(14, (w - cw - 4) / (count - 1)));
        handEl.style.setProperty('--overlap', (step - cw) + 'px');
      } else handEl.style.setProperty('--overlap', '0px');
    });
    handLabel.textContent = passOpen ? '' :
      MARKS[v.viewer] + ' ' + n[v.viewer] + ' · ' + v.scores[v.viewer] + ' points' +
      (v.takenPts[v.viewer] ? ' · +' + v.takenPts[v.viewer] + ' this hand' : '');
    /* HUD, pass button, hint */
    hudTurn.textContent = ended ? (v.matchOver ? 'Game over' : 'Hand over')
      : v.phase === 'pass' ? 'Pass ' + v.passDir
      : MARKS[v.turn] + ' ' + n[v.turn] + (turn ? ' — your turn' : ' to play');
    hudScore.textContent = [0, 1, 2, 3].map(function (p) {
      return MARKS[p] + ' ' + n[p] + ' ' + v.scores[p];
    }).join(' · ') + ' · to ' + v.target;
    hudHand.textContent = 'Hand ' + (v.handNo + 1) +
      (v.phase === 'pass' ? ' · pass ' + v.passDir
        : ' · hearts ' + (v.broken ? 'broken' : 'not broken'));
    hudModeName.textContent = mode === 'cpu' ? 'vs Computer · ' + LEVELS[level]
      : mode === 'duo' ? '2 players' : 'Online';
    [0, 1, 2, 3].forEach(function (q) {
      $('sb-name-' + q).textContent = MARKS[q] + ' ' + n[q];
      $('sb-score-' + q).textContent = v.scores[q];
      $('sb-side-' + q).classList.toggle('turn',
        !ended && v.phase === 'play' && v.trick.length < 4 && v.turn === q);
    });
    $('sb-mid-label').textContent = 'TO ' + v.target + ' · LOWEST WINS';
    syncPing();
    var showPass = turn && v.phase === 'pass';
    passBtn.classList.toggle('hidden', !showPass);
    passBtn.disabled = selected.length !== 3;
    passBtn.textContent = selected.length === 3
      ? 'Pass ' + v.passDir : selected.length + ' / 3 selected';
    passBtn.setAttribute('aria-label', selected.length === 3
      ? 'Pass the three selected cards ' + v.passDir
      : 'Select three cards to pass; ' + selected.length + ' selected');
    hintEl.textContent = ended ? ''
      : passOpen ? 'Hands stay hidden until the next player is ready'
      : turn && v.phase === 'pass'
        ? 'Tap three cards, then press Pass ' + v.passDir
      : turn && v.phase === 'play'
        ? (v.firstTrick && !v.trick.length ? 'Lead the 2 of clubs'
          : v.trick.length ? 'Follow ' + SUITS[v.trick[0].c.s].toLowerCase() + ' if you can'
          : v.broken ? 'Lead any card — hearts are broken'
          : 'Lead a card — hearts are not broken yet')
      : v.phase === 'pass' ? 'Waiting for the other players to pass…'
      : mode === 'online' && v.turn === (2 - hostSeat) && mySeat === hostSeat
        ? 'Waiting for your rival…'
      : mode === 'online' ? 'Waiting…'
      : 'Ava, Leo and Mia are playing…';
    if (v.last && !ended) resultEl.textContent = lastText();
  }

  /* ---------- human input ---------- */
  function humanCard(card) {
    if (!myTurn()) return;
    var v = view();
    if (v.phase === 'pass') {
      var i = selected.findIndex(function (x) { return sameCard(x, card); });
      if (i >= 0) selected.splice(i, 1);
      else if (selected.length < 3) selected.push({ r: card.r, s: card.s });
      else { selected.shift(); selected.push({ r: card.r, s: card.s }); }
      sClick(); render();
      return;
    }
    var legal = legalCards(v.hand, v.trick, v.broken, v.firstTrick);
    if (!legal.some(function (x) { return sameCard(x, card); })) {
      resultEl.textContent = !v.trick.length && v.firstTrick
        ? 'Start with the 2 of clubs.'
        : v.trick.length && v.hand.some(function (x) { return x.s === v.trick[0].c.s; })
          ? 'You must follow ' + SUITS[v.trick[0].c.s].toLowerCase() + '.'
          : v.trick.length && v.firstTrick
            ? 'No points on the first trick if you have a safe card.'
            : 'Hearts are not broken yet.';
      sBad(); return;
    }
    sendAction({ k: 'play', card: { r: card.r, s: card.s } });
  }
  function humanPass() {
    if (!myTurn() || selected.length !== 3) return;
    var cards = selected.slice();
    selected = [];
    sendAction({ k: 'pass', cards: cards });
  }
  function sendAction(m) {
    if (mode === 'online' && mySeat !== hostSeat) {
      localLock = true; render();
      if (!room.sendDirect(m, { reliable: true })) room.send(m.k, m);
      return;
    }
    var p = mode === 'duo' ? viewer : mySeat;
    if (m.k === 'pass') applyPass(p, m.cards);
    else if (m.k === 'play') applyPlay(p, m.card);
  }
  passBtn.addEventListener('click', function (e) { e.currentTarget.blur(); humanPass(); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
      if (e.key === 'Escape' && fsElement()) return;   // Esc leaves fullscreen, no pause
      if (panelOpen && paused) { hidePanel(); e.preventDefault(); return; }
      if (playing && !panelOpen && !passOpen) { pauseGame(); e.preventDefault(); }
      return;
    }
    if (e.key === 'Enter' && myTurn() && view().phase === 'pass' &&
        selected.length === 3 && document.activeElement === document.body) {
      e.preventDefault(); humanPass(); return;
    }
    if (!myTurn()) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      var cards = Array.prototype.slice.call(handEl.querySelectorAll('.card:not([disabled])'));
      if (!cards.length) return;
      var idx = cards.indexOf(document.activeElement);
      idx = idx < 0 ? 0 : clamp(idx + (e.key === 'ArrowRight' ? 1 : -1), 0, cards.length - 1);
      cards[idx].focus(); e.preventDefault();
    }
  });

  /* ---------- panels / hand over ---------- */
  var primaryFn = null, secondaryFn = null;
  function showPanel(eyebrow, title, text, primary, pf, secondary, sf) {
    $('ov-title').textContent = eyebrow;
    $('ov-name').textContent = title;
    $('ov-text').textContent = text;
    var p = $('ov-primary'), s = $('ov-secondary');
    p.textContent = primary; s.textContent = secondary;
    primaryFn = pf; secondaryFn = sf;
    /* pp-sec-dup: niente secondo pulsante uguale al primo */
    document.getElementById('ov-secondary').style.display = (!secondary || secondary === primary) ? 'none' : '';
    overlayEl.classList.remove('hidden'); panelOpen = true;
    p.focus();
  }
  function hidePanel() { overlayEl.classList.add('hidden'); panelOpen = false; paused = false; }
  $('ov-primary').addEventListener('click', function (e) { e.currentTarget.blur(); sClick(); if (primaryFn) primaryFn(); });
  $('ov-secondary').addEventListener('click', function (e) { e.currentTarget.blur(); sClick(); if (secondaryFn) secondaryFn(); });

  function scoreLines(v, withHand) {
    var n = names();
    return [0, 1, 2, 3].slice().sort(function (a, b) { return v.scores[a] - v.scores[b]; })
      .map(function (p) {
        return MARKS[p] + ' ' + n[p] + ' ' + v.scores[p] +
          (withHand && v.end ? ' (+' + v.end.handPts[p] + ')' : '');
      }).join('\n');
  }
  function handOverPanel() {
    var v = view();
    if (!v || v.phase !== 'end' || !v.end || panelOpen) return;
    var n = names(), e = v.end;
    var moonText = e.moon >= 0
      ? n[e.moon] + verb(e.moon, ' shot', ' shot') + ' the moon! Everyone else scores 26.\n' : '';
    if (!v.matchOver) {
      if (e.moon === v.viewer && mode !== 'duo') sWin();
      showPanel('Hand ' + v.handNo + ' over',
        e.moon >= 0 ? 'Shoot the moon!' : 'Hand over',
        moonText + scoreLines(v, true) + '\nFirst to ' + v.target + ' ends the game; lowest wins.',
        'Next hand', nextHandIntent, 'Main menu', openMenu);
      return;
    }
    var winners = v.winners;
    var youWon = mode === 'duo' ? null : winners.indexOf(mySeat === undefined ? 0 : (mode === 'cpu' ? 0 : mySeat)) >= 0;
    if (mode === 'cpu' && !counted) {
      counted = true;
      var st = store('stats') || { wins: 0, games: 0, best: null };
      st.games++;
      if (youWon) {
        st.wins++;
        if (st.best === null || v.scores[0] < st.best) st.best = v.scores[0];
      }
      store('stats', st);
      updateRecord();
    }
    if (youWon) sWin(); else if (youWon === false) sLose();
    var title = winners.length > 1
      ? 'Shared win: ' + winners.map(function (p) { return n[p]; }).join(' and ')
      : mode === 'duo' ? n[winners[0]] + ' wins!'
      : youWon ? 'You win the game!' : n[winners[0]] + ' wins the game';
    showPanel('Game over', title,
      moonText + scoreLines(v, true) +
      (mode === 'online' ? '\nPlay again if your rival agrees too — you swap seats.' : ''),
      'Play again', function () {
        hidePanel();
        if (mode === 'online') requestRematch();
        else startLocal(mode);
      },
      'Main menu', openMenu);
  }
  function nextHandIntent() {
    hidePanel();
    if (mode === 'online' && mySeat !== hostSeat) {
      if (!room.sendDirect({ k: 'next' }, { reliable: true })) room.send('next', { k: 'next' });
      showPanel('Hearts', 'Next hand…', 'Waiting for the next deal.',
        'Waiting…', function () {}, 'Leave game', openMenu);
    } else nextHand();
  }

  /* ---------- pass the device (duo) ---------- */
  var passPlayer = 0;
  function passTo(p, text) {
    passPlayer = p; passOpen = true; viewer = p; selected = [];
    $('pass-name').textContent = names()[p];
    $('pass-text').textContent = text;
    passEl.classList.remove('hidden');
    render();
    $('pass-ready').focus();
  }
  $('pass-ready').addEventListener('click', function (e) {
    e.currentTarget.blur(); sClick();
    passOpen = false; viewer = passPlayer;
    passEl.classList.add('hidden');
    render();
    advance();
  });
  $('pass-menu').addEventListener('click', function (e) {
    e.currentTarget.blur(); sClick(); openMenu();
  });

  /* ---------- online: host arbitrates (turn-based) ---------- */
  /* Firebase RTDB deletes null and empty arrays/objects and stores
     arrays as numeric-key objects: normalize everything received in
     relay before use (indices preserved, position matters). */
  function asArray(v) {
    if (Array.isArray(v)) return v;
    if (v && typeof v === 'object') {
      var out = [];
      Object.keys(v).forEach(function (k) { out[+k] = v[k]; });
      for (var i = 0; i < out.length; i++) if (!(i in out)) out[i] = null;
      return out;
    }
    return [];
  }
  function asNums(v) {
    var a = asArray(v), out = [0, 0, 0, 0];
    for (var i = 0; i < 4; i++) out[i] = typeof a[i] === 'number' ? a[i] : 0;
    return out;
  }
  function normalizeSnapshot(snap) {
    snap.guestHand = asArray(snap.guestHand).filter(Boolean);
    snap.counts = asNums(snap.counts);
    snap.scores = asNums(snap.scores);
    snap.takenPts = asNums(snap.takenPts);
    snap.trick = asArray(snap.trick).filter(Boolean);
    snap.received = asArray(snap.received).filter(Boolean);
    snap.winners = snap.winners ? asArray(snap.winners).filter(function (w) {
      return typeof w === 'number';
    }) : null;
    if (snap.end) snap.end.handPts = asNums(snap.end.handPts);
    else snap.end = null;
    snap.last = snap.last || null;
    snap.turn = typeof snap.turn === 'number' ? snap.turn : 0;
    snap.handNo = typeof snap.handNo === 'number' ? snap.handNo : 0;
    snap.target = typeof snap.target === 'number' ? snap.target : 50;
    snap.phase = snap.phase || 'pass';
    snap.passDir = snap.passDir || 'left';
    snap.broken = !!snap.broken;
    snap.firstTrick = !!snap.firstTrick;
    snap.myPassDone = !!snap.myPassDone;
    snap.matchOver = !!snap.matchOver;
    return snap;
  }
  function snapshot() {
    var guest = 2 - hostSeat;
    return {
      seq: ++stateSeq, hostSeat: hostSeat, guestSeat: guest, guestHand: S.hands[guest],
      counts: S.hands.map(function (h) { return h.length; }),
      scores: S.scores, takenPts: [0, 1, 2, 3].map(takenPts),
      trick: S.trick, turn: S.turn, phase: S.phase, broken: S.broken,
      firstTrick: S.firstTrick, handNo: S.handNo,
      passDir: PASS[S.handNo % 4], myPassDone: !!S.passSel[guest],
      received: S.received[guest], target: S.target,
      last: S.last, end: S.end,
      matchOver: S.matchOver, winners: S.winners
    };
  }
  function broadcast() { if (room) room.replaceState(snapshot()); }
  function hostReceive(m) {
    if (!room || !room.isHost || !S) return;
    var guest = 2 - hostSeat;
    if (m.k === 'pass') applyPass(guest, asArray(m.cards)); // validates cards
    else if (m.k === 'play') applyPlay(guest, m.card);   // validates turn/legal
    else if (m.k === 'next') { hidePanel(); nextHand(); }
    else if (m.k === 'again') { againPeer = true; checkRematch(); }
  }
  function applySnapshot(snap) {
    if (!snap || snap.seq <= appliedSeq) return;
    if (room && room.isHost) { appliedSeq = snap.seq; return; }  // host is authoritative
    var wasEnd = G && G.phase === 'end', wasMatch = G && G.matchOver;
    var prevLast = G && G.last ? JSON.stringify(G.last) : '';
    appliedSeq = snap.seq; G = normalizeSnapshot(snap); localLock = false;
    hostSeat = snap.hostSeat; mySeat = snap.guestSeat; viewer = mySeat;
    if (snap.last && JSON.stringify(snap.last) !== prevLast) {
      if (snap.last.kind === 'play') sCard();
      else if (snap.last.kind === 'trick' && snap.last.queen) sQueen();
      else if (snap.last.kind === 'passed') sPass();
    }
    if (snap.phase !== 'end' && panelOpen) hidePanel();   // next hand / rematch started
    if (!snap.matchOver) { againMe = false; againPeer = false; }
    render();
    if (snap.phase === 'end' && (!wasEnd || (snap.matchOver && !wasMatch)))
      after(reduced ? 0.4 : 1.05, handOverPanel);
  }
  function requestRematch() {
    againMe = true;
    if (room) { if (!room.sendDirect({ k: 'again' }, { reliable: true })) room.send('again', { k: 'again' }); }
    showPanel('Game over', 'Rematch?', 'Waiting for your rival to accept the rematch…',
      'Waiting…', function () {}, 'Leave game', openMenu);
    checkRematch();
  }
  function checkRematch() {
    if (!room || !room.isHost || !againMe || !againPeer) return;
    againMe = false; againPeer = false;
    hidePanel(); counted = false; timers = []; selected = [];
    hostSeat = 2 - hostSeat;               // swap seats for the rematch
    mySeat = hostSeat; viewer = mySeat;
    resetMatch();
    broadcast(); render();
    announceHand();
    advance();
  }
  function sendProbe(k, t) {
    if (!room) return;
    var m = { k: k, t: t };
    try {
      if (!room.sendDirect(m, { reliable: true })) {
        var pr = room.send(k, m);
        if (pr && pr.catch) pr.catch(function () {});
      }
    } catch (e) { /* ping is best-effort */ }
  }
  function startOnline(r) {
    room = r; mode = 'online'; hostSeat = 0;
    mySeat = r.isHost ? 0 : 2; viewer = mySeat;
    playing = true; paused = false; counted = false; passOpen = false;
    localLock = false; selected = [];
    againMe = false; againPeer = false; timers = [];
    stateSeq = 0; appliedSeq = 0; G = null; waitingShown = false;
    lastPeerSeen = performance.now(); lastPeerBeat = 0; beatTimer = 0;
    store('played', (store('played') || 0) + 1);
    startEl.classList.add('hidden'); passEl.classList.add('hidden');
    stageEl.classList.remove('hidden'); hudEl.classList.remove('hidden'); scoreEl.classList.remove('hidden');
    netRtt = null; syncPing();
    hidePanel();
    sendProbe('ping', performance.now());
    if (r.isHost) {
      resetMatch();
      broadcast(); render();
      announceHand();
      advance();
    } else {
      resultEl.textContent = 'Dealing…';
    }
    r.on('state', function (s) { lastPeerSeen = performance.now(); if (s) applySnapshot(s); });
    function onMsg(m) {
      if (!m || m.mine) return;
      lastPeerSeen = performance.now();
      var d = m.d || m;
      if (!d.k && m.type) d = { k: m.type, card: d.card, cards: d.cards };
      if (d.k === 'ping') { sendProbe('pong', d.t); return; }
      if (d.k === 'pong') {
        if (d.t) { var rtt = performance.now() - d.t; netRtt = netRtt == null ? rtt : netRtt + (rtt - netRtt) * 0.4; syncPing(); }
        return;
      }
      hostReceive(d);
    }
    r.on('event', onMsg);
    r.on('direct-message', onMsg);
    r.on('players-data', function (all) {
      Object.keys(all || {}).forEach(function (uid) {
        if (uid !== r.uid && all[uid] && all[uid].t && all[uid].t !== lastPeerBeat) {
          lastPeerBeat = all[uid].t; lastPeerSeen = performance.now();
        }
      });
    });
    r.on('player-left', function () { leftAlone('Your rival left the game.'); });
    r.on('closed', function (ev) { if (ev && ev.reason !== 'left') leftAlone('The game was closed.'); });
  }
  function leftAlone(text) {
    if (!playing || mode !== 'online') return;
    showPanel('Online', 'Game over', text, 'Main menu', openMenu, 'Main menu', openMenu);
  }
  function leaveOnline() {
    if (room) { var r = room; room = null; try { r.leave(); } catch (e) {} }
  }

  /* ---------- screens ---------- */
  function startLocal(m) {
    leaveOnline();
    mode = m; playing = true; paused = false; counted = false; timers = [];
    passOpen = false; selected = []; hostSeat = 0; mySeat = 0; viewer = 0;
    store('played', (store('played') || 0) + 1);
    startEl.classList.add('hidden'); passEl.classList.add('hidden');
    stageEl.classList.remove('hidden'); hudEl.classList.remove('hidden'); scoreEl.classList.remove('hidden');
    hidePanel();
    resetMatch();
    render();
    announceHand();
    if (m === 'duo') {
      if (S.phase === 'pass') passTo(0, 'Choose 3 cards to pass ' + PASS[0] + '.');
      else if (S.turn === 2) passTo(2, resultEl.textContent);
      else advance();
    } else advance();
  }
  function openMenu() {
    leaveOnline();
    playing = false; paused = false; passOpen = false; selected = []; timers = [];
    hidePanel(); passEl.classList.add('hidden');
    stageEl.classList.add('hidden'); hudEl.classList.add('hidden'); scoreEl.classList.add('hidden'); netRtt = null; syncPing();
    startEl.classList.remove('hidden');
    updateRecord();
  }
  function pauseGame() {
    if (!playing || panelOpen || passOpen) return;
    var v = view(); if (!v || v.phase === 'end') return;
    if (mode === 'online') {
      showPanel('Paused', 'Hearts', 'Online games keep going — the table can still play.',
        'Resume', hidePanel, 'Leave game', openMenu);
    } else {
      paused = true;
      showPanel('Paused', 'Hearts', hudScore.textContent + '.',
        'Resume', hidePanel, 'Main menu', openMenu);
    }
  }
  function updateRecord() {
    var st = store('stats') || { wins: 0, games: 0, best: null };
    var played = store('played') || 0;
    recordEl.textContent = played
      ? 'Games won vs Computer: ' + st.wins + ' of ' + st.games +
        (st.best !== null ? ' · best score ' + st.best : '') +
        ' · games started: ' + played : '';
  }

  function segGroup(selector, attr, current, apply) {
    document.querySelectorAll(selector).forEach(function (b) {
      var val = +b.dataset[attr];
      b.setAttribute('aria-pressed', String(val === current));
      b.classList.toggle('on', val === current);
      b.addEventListener('click', function () {
        apply(val); sClick();
        document.querySelectorAll(selector).forEach(function (x) {
          var xv = +x.dataset[attr];
          x.classList.toggle('on', xv === val);
          x.setAttribute('aria-pressed', String(xv === val));
        });
        b.blur();
      });
    });
  }
  segGroup('.seg-btn.lvl', 'level', level, function (v) { level = v; store('level', v); });
  segGroup('.seg-btn.tgt', 'target', targetIdx, function (v) { targetIdx = v; store('target', v); });
  segGroup('.seg-btn.spd', 'speed', speed, function (v) { speed = v; store('speed', v); });
  $('btn-cpu').addEventListener('click', function (e) { e.currentTarget.blur(); sClick(); startLocal('cpu'); });
  $('btn-duo').addEventListener('click', function (e) { e.currentTarget.blur(); sClick(); startLocal('duo'); });
  $('btn-online').addEventListener('click', function (e) {
    e.currentTarget.blur(); sClick();
    if (!window.PewPlayLobby) return;
    window.PewPlayLobby.open({ game: GAME_ID, max: 2, title: 'Play online', gameTitle: 'Hearts', onReady: startOnline, onCancel: openMenu });
  });
  $('btn-pause').addEventListener('click', function (e) { e.currentTarget.blur(); pauseGame(); });
  /* fullscreen: red button inside the game, also in the menu.
     Safari iPhone has no element fullscreen: button hidden.
     If the request is refused (iframe without allowfullscreen) it hides. */
  var btnFs = document.getElementById('btn-fullscreen');
  function fsElement() { return document.fullscreenElement || document.webkitFullscreenElement || null; }
  function fsSupported() {
    var el = document.documentElement;
    return !!((document.fullscreenEnabled || document.webkitFullscreenEnabled) &&
              (el.requestFullscreen || el.webkitRequestFullscreen));
  }
  function syncFs() { btnFs.setAttribute('aria-label', fsElement() ? 'Exit fullscreen' : 'Enter fullscreen'); }
  if (!fsSupported()) btnFs.classList.add('hidden');
  document.addEventListener('fullscreenchange', syncFs);
  document.addEventListener('webkitfullscreenchange', syncFs);
  btnFs.addEventListener('click', function (e) {
    e.currentTarget.blur(); sClick();
    try {
      var pr;
      if (fsElement()) pr = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen();
      else {
        var el = document.documentElement;
        pr = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen();
      }
      if (pr && pr.catch) pr.catch(function () { btnFs.classList.add('hidden'); });
    } catch (err) { btnFs.classList.add('hidden'); }
  });
  /* mini ping, bottom-left, online only */
  var pingEl = document.getElementById('ping'), pingMs = document.getElementById('ping-ms');
  var netRtt = null;
  function syncPing() {
    var show = playing && mode === 'online' && netRtt != null;
    pingEl.classList.toggle('hidden', !show);
    if (show) {
      var ms = Math.round(netRtt);
      pingMs.textContent = ms + ' ms';
      pingEl.className = ms <= 150 ? '' : ms <= 400 ? 'warn' : 'bad';
    }
  }

  var soundBtn = $('btn-sound');
  function syncSound() {
    soundBtn.setAttribute('aria-pressed', String(!muted));
    soundBtn.setAttribute('aria-label', muted ? 'Sound off' : 'Sound on');
  }
  soundBtn.addEventListener('click', function (e) {
    e.currentTarget.blur(); muted = !muted; store('muted', muted); syncSound();
    if (!muted) sClick();
  });
  syncSound(); updateRecord();
  window.addEventListener('resize', function () { if (playing) render(); });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      hiddenSince = performance.now();
      if (playing && mode !== 'online' && !panelOpen && !passOpen) pauseGame();
    } else hiddenSince = 0;
  });
  window.addEventListener('pagehide', leaveOnline);

  /* ---------- main loop: timers + online heartbeat ---------- */
  var last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (playing && (!paused || mode === 'online')) {
      for (var i = timers.length - 1; i >= 0; i--) {
        timers[i].t -= dt;
        if (timers[i].t <= 0) { var fn = timers[i].fn; timers.splice(i, 1); fn(); }
      }
    }
    if (mode === 'online' && room && playing) {
      beatTimer -= dt;
      if (beatTimer <= 0) { beatTimer = 2; try { room.setMine({ t: Date.now() }); } catch (e) {} sendProbe('ping', performance.now()); }
      var v = view();
      var silent = (now - lastPeerSeen) / 1000;
      if (silent > 30 && v && v.phase !== 'end') { leftAlone('Your rival lost the connection or closed the game.'); lastPeerSeen = now; }
      else if (silent > 9 && !panelOpen && v && v.phase !== 'end' && !waitingShown) {
        waitingShown = true;
        showPanel('Online', 'Waiting…', 'Waiting for your rival…', 'Keep waiting', hidePanel, 'Leave game', openMenu);
      }
      if (silent <= 9) waitingShown = false;
      if (hiddenSince && now - hiddenSince > 15000) openMenu();
    }
  }
  resetMatch();
  playing = false;
  requestAnimationFrame(frame);
})();
