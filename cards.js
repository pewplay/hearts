// ================================================================
//  Carte francesi disegnate da codice (semi tracciati, niente font).
//  card = { r: 1..13, s: 0..3 }  semi: 0 picche, 1 cuori, 2 quadri, 3 fiori
// ================================================================
(function () {
  'use strict';
  const RANKS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const RED = '#d2273f', BLACK = '#1c1f2b';
  const isRed = s => s === 1 || s === 2;

  function suit(c, s, x, y, size, color) {
    c.save();
    c.translate(x, y);
    c.scale(size / 100, size / 100);
    c.fillStyle = color || (isRed(s) ? RED : BLACK);
    c.beginPath();
    if (s === 1) { // cuori
      c.moveTo(0, 38);
      c.bezierCurveTo(-60, -5, -48, -55, 0, -22);
      c.bezierCurveTo(48, -55, 60, -5, 0, 38);
    } else if (s === 2) { // quadri
      c.moveTo(0, -48); c.quadraticCurveTo(14, -14, 38, 0); c.quadraticCurveTo(14, 14, 0, 48);
      c.quadraticCurveTo(-14, 14, -38, 0); c.quadraticCurveTo(-14, -14, 0, -48);
    } else if (s === 0) { // picche
      c.moveTo(0, -46);
      c.bezierCurveTo(52, -4, 50, 38, 6, 22);
      c.lineTo(14, 46); c.lineTo(-14, 46); c.lineTo(-6, 22);
      c.bezierCurveTo(-50, 38, -52, -4, 0, -46);
    } else { // fiori
      c.arc(0, -20, 19, 0, Math.PI * 2);
      c.moveTo(-20, 8); c.arc(-20, 8, 19, 0, Math.PI * 2);
      c.moveTo(20, 8); c.arc(20, 8, 19, 0, Math.PI * 2);
      c.moveTo(-6, 10); c.lineTo(6, 10); c.lineTo(14, 46); c.lineTo(-14, 46); c.closePath();
    }
    c.fill();
    c.restore();
  }

  const PIPS = {
    1: [[0.5, 0.5]],
    2: [[0.5, 0.2], [0.5, 0.8]],
    3: [[0.5, 0.2], [0.5, 0.5], [0.5, 0.8]],
    4: [[0.3, 0.2], [0.7, 0.2], [0.3, 0.8], [0.7, 0.8]],
    5: [[0.3, 0.2], [0.7, 0.2], [0.5, 0.5], [0.3, 0.8], [0.7, 0.8]],
    6: [[0.3, 0.2], [0.7, 0.2], [0.3, 0.5], [0.7, 0.5], [0.3, 0.8], [0.7, 0.8]],
    7: [[0.3, 0.2], [0.7, 0.2], [0.5, 0.35], [0.3, 0.5], [0.7, 0.5], [0.3, 0.8], [0.7, 0.8]],
    8: [[0.3, 0.2], [0.7, 0.2], [0.5, 0.35], [0.3, 0.5], [0.7, 0.5], [0.5, 0.65], [0.3, 0.8], [0.7, 0.8]],
    9: [[0.3, 0.18], [0.7, 0.18], [0.3, 0.39], [0.7, 0.39], [0.5, 0.5], [0.3, 0.61], [0.7, 0.61], [0.3, 0.82], [0.7, 0.82]],
    10: [[0.3, 0.18], [0.7, 0.18], [0.5, 0.29], [0.3, 0.39], [0.7, 0.39], [0.3, 0.61], [0.7, 0.61], [0.5, 0.71], [0.3, 0.82], [0.7, 0.82]],
  };

  function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }

  const SKIN = '#f4d3b2', GOLD = '#e2b13c', ROBE = [['#2b4c9c', '#c8302b'], ['#c8302b', '#2b4c9c'], ['#2b4c9c', '#d9a52c'], ['#1f2a44', '#c8302b']];
  // mezza figura (re, regina, fante) in un box w×h, testa in alto
  function courtHalf(c, w, h, rank, s) {
    const [r1, r2] = ROBE[s];
    const cx = w * 0.5, hy = h * 0.36, hr = w * 0.15;
    c.lineJoin = 'round'; c.lineCap = 'round';
    const ink = '#1d1b22';
    c.lineWidth = Math.max(0.8, w * 0.018); c.strokeStyle = ink;
    // spalle e veste
    c.beginPath();
    c.moveTo(w * 0.06, h); c.lineTo(w * 0.1, h * 0.72); c.quadraticCurveTo(cx, h * 0.5, w * 0.9, h * 0.72); c.lineTo(w * 0.94, h); c.closePath();
    c.fillStyle = r1; c.fill(); c.stroke();
    // pettorina a bande
    c.beginPath(); c.moveTo(cx - w * 0.16, h); c.lineTo(cx - w * 0.1, h * 0.62); c.lineTo(cx + w * 0.1, h * 0.62); c.lineTo(cx + w * 0.16, h); c.closePath();
    c.fillStyle = r2; c.fill(); c.stroke();
    c.save(); c.clip();
    c.strokeStyle = GOLD; c.lineWidth = Math.max(0.8, w * 0.025);
    for (let k = 0; k < 4; k++) { const y = h * (0.68 + k * 0.09); c.beginPath(); c.moveTo(cx - w * 0.2, y); c.lineTo(cx + w * 0.2, y); c.stroke(); }
    c.restore();
    // colletto
    c.strokeStyle = ink; c.lineWidth = Math.max(0.8, w * 0.018);
    c.beginPath(); c.ellipse(cx, h * 0.6, w * 0.17, h * 0.05, 0, 0, Math.PI * 2); c.fillStyle = rank === 12 ? '#f6f1e6' : GOLD; c.fill(); c.stroke();
    // attributo
    c.save();
    if (rank === 13) { // spada
      c.strokeStyle = ink; c.fillStyle = '#d8dde6';
      c.beginPath(); c.moveTo(w * 0.8, h * 0.98); c.lineTo(w * 0.86, h * 0.2); c.lineTo(w * 0.9, h * 0.98); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = GOLD; c.beginPath(); c.rect(w * 0.76, h * 0.9, w * 0.18, h * 0.04); c.fill(); c.stroke();
    } else if (rank === 12) { // fiore
      c.strokeStyle = '#2f6a3a'; c.beginPath(); c.moveTo(w * 0.2, h * 0.95); c.quadraticCurveTo(w * 0.12, h * 0.6, w * 0.2, h * 0.42); c.stroke();
      c.strokeStyle = ink;
      for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; c.beginPath(); c.arc(w * 0.2 + Math.cos(a) * w * 0.05, h * 0.4 + Math.sin(a) * w * 0.05, w * 0.045, 0, Math.PI * 2); c.fillStyle = '#c8302b'; c.fill(); c.stroke(); }
      c.beginPath(); c.arc(w * 0.2, h * 0.4, w * 0.03, 0, Math.PI * 2); c.fillStyle = GOLD; c.fill();
    } else { // alabarda
      c.strokeStyle = '#6b4a2a'; c.lineWidth = Math.max(1, w * 0.03); c.beginPath(); c.moveTo(w * 0.82, h); c.lineTo(w * 0.82, h * 0.16); c.stroke();
      c.strokeStyle = ink; c.lineWidth = Math.max(0.8, w * 0.018); c.fillStyle = '#d8dde6';
      c.beginPath(); c.moveTo(w * 0.82, h * 0.06); c.lineTo(w * 0.9, h * 0.22); c.lineTo(w * 0.82, h * 0.3); c.lineTo(w * 0.74, h * 0.22); c.closePath(); c.fill(); c.stroke();
    }
    c.restore();
    // capelli dietro
    c.strokeStyle = ink;
    if (rank === 12) { c.beginPath(); c.moveTo(cx - hr * 1.15, hy - hr * 0.2); c.quadraticCurveTo(cx - hr * 1.6, hy + hr * 1.6, cx - hr * 0.7, hy + hr * 1.9); c.lineTo(cx + hr * 0.7, hy + hr * 1.9); c.quadraticCurveTo(cx + hr * 1.6, hy + hr * 1.6, cx + hr * 1.15, hy - hr * 0.2); c.closePath(); c.fillStyle = GOLD; c.fill(); c.stroke(); }
    else { c.beginPath(); c.ellipse(cx, hy + hr * 0.25, hr * 1.18, hr * 1.05, 0, 0, Math.PI * 2); c.fillStyle = rank === 13 ? '#e9e3d6' : '#8a5a2b'; c.fill(); c.stroke(); }
    // viso
    c.beginPath(); c.ellipse(cx, hy, hr * 0.86, hr, 0, 0, Math.PI * 2); c.fillStyle = SKIN; c.fill(); c.stroke();
    c.fillStyle = ink;
    c.beginPath(); c.arc(cx - hr * 0.32, hy - hr * 0.05, Math.max(0.6, hr * 0.09), 0, Math.PI * 2); c.arc(cx + hr * 0.32, hy - hr * 0.05, Math.max(0.6, hr * 0.09), 0, Math.PI * 2); c.fill();
    c.lineWidth = Math.max(0.6, w * 0.012);
    c.beginPath(); c.moveTo(cx, hy); c.lineTo(cx - hr * 0.08, hy + hr * 0.3); c.lineTo(cx + hr * 0.04, hy + hr * 0.32); c.stroke();
    if (rank === 13) { // barba e baffi
      c.lineWidth = Math.max(0.8, w * 0.018);
      c.beginPath(); c.moveTo(cx - hr * 0.8, hy + hr * 0.2); c.quadraticCurveTo(cx - hr * 0.5, hy + hr * 1.6, cx, hy + hr * 1.7); c.quadraticCurveTo(cx + hr * 0.5, hy + hr * 1.6, cx + hr * 0.8, hy + hr * 0.2); c.quadraticCurveTo(cx, hy + hr * 0.75, cx - hr * 0.8, hy + hr * 0.2); c.fillStyle = '#e9e3d6'; c.fill(); c.stroke();
    } else { c.strokeStyle = '#a3433a'; c.beginPath(); c.moveTo(cx - hr * 0.22, hy + hr * 0.55); c.quadraticCurveTo(cx, hy + hr * 0.68, cx + hr * 0.22, hy + hr * 0.55); c.stroke(); c.strokeStyle = ink; }
    // copricapo
    c.lineWidth = Math.max(0.8, w * 0.018);
    if (rank === 11) { // berretto con piuma
      c.beginPath(); c.moveTo(cx - hr * 1.1, hy - hr * 0.55); c.quadraticCurveTo(cx, hy - hr * 1.9, cx + hr * 1.15, hy - hr * 0.55); c.closePath(); c.fillStyle = r2; c.fill(); c.stroke();
      c.beginPath(); c.moveTo(cx + hr * 0.6, hy - hr * 1.0); c.quadraticCurveTo(cx + hr * 1.9, hy - hr * 2.2, cx + hr * 2.0, hy - hr * 0.9); c.quadraticCurveTo(cx + hr * 1.3, hy - hr * 1.3, cx + hr * 0.6, hy - hr * 1.0); c.fillStyle = '#f6f1e6'; c.fill(); c.stroke();
    } else { // corona
      const cw = hr * (rank === 13 ? 1.9 : 1.6), top = hy - hr * (rank === 13 ? 2.0 : 1.75), base = hy - hr * 0.75;
      c.beginPath(); c.moveTo(cx - cw / 2, base);
      const pts = 5;
      for (let k = 0; k <= pts * 2; k++) { const x = cx - cw / 2 + cw * k / (pts * 2); c.lineTo(x, k % 2 ? top + (base - top) * 0.45 : top); }
      c.lineTo(cx + cw / 2, base); c.closePath(); c.fillStyle = GOLD; c.fill(); c.stroke();
      c.fillStyle = '#c8302b'; c.beginPath(); c.arc(cx, base - (base - top) * 0.35, Math.max(0.8, hr * 0.14), 0, Math.PI * 2); c.fill();
    }
  }

  function court(c, x, y, w, h, card) {
    const pad = w * 0.2, fx = x + pad, fy = y + h * 0.08, fw = w - pad * 2, fh = h * 0.84;
    c.save();
    c.beginPath(); c.rect(fx, fy, fw, fh); c.clip();
    c.fillStyle = '#fbf3df'; c.fillRect(fx, fy, fw, fh);
    for (const flip of [0, 1]) {
      c.save();
      if (flip) { c.translate(fx + fw, fy + fh); c.rotate(Math.PI); } else c.translate(fx, fy);
      c.beginPath(); c.rect(0, 0, fw, fh / 2); c.clip();
      courtHalf(c, fw, fh / 2, card.r, card.s);
      c.restore();
    }
    c.restore();
    c.strokeStyle = isRed(card.s) ? RED : BLACK; c.lineWidth = Math.max(0.8, w * 0.015);
    c.strokeRect(fx, fy, fw, fh);
    c.beginPath(); c.moveTo(fx, fy + fh / 2); c.lineTo(fx + fw, fy + fh / 2); c.stroke();
    suit(c, card.s, fx + fw * 0.14, fy + fh * 0.09, fw * 0.16);
    c.save(); c.translate(fx + fw * 0.86, fy + fh * 0.91); c.rotate(Math.PI); suit(c, card.s, 0, 0, fw * 0.16); c.restore();
  }

  function corner(c, x, y, w, card, col) {
    const fs = Math.max(9, w * 0.2);
    const label = RANKS[card.r];
    c.fillStyle = col;
    c.font = `800 ${fs}px ${label === '10' ? '"Arial Narrow", ' : ''}system-ui, -apple-system, "Segoe UI", sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'top';
    const cx = x + w * 0.11;
    c.save();
    if (label === '10') { c.translate(cx, y + w * 0.06); c.scale(0.78, 1); c.fillText(label, 0, 0); }
    else c.fillText(label, cx, y + w * 0.06);
    c.restore();
    suit(c, card.s, cx, y + w * 0.06 + fs * 1.42, fs * 0.72);
  }

  // carta scoperta; hl: 'sel' | 'hint' | 'drop' | null
  function face(c, x, y, w, h, card, hl, dim) {
    const r = w * 0.08;
    const art = window.PP && PP.art;
    c.save();
    c.shadowColor = 'rgba(0,0,0,.3)'; c.shadowBlur = w * 0.09; c.shadowOffsetY = w * 0.035;
    rr(c, x, y, w, h, r); c.fillStyle = '#fbf8f0'; c.fill();
    c.restore();
    if (art) { c.save(); rr(c, x, y, w, h, r); c.clip(); c.translate(x, y); c.fillStyle = art.pat(c, 'paper', { color: '#fcf9f1', scale: 0.5 }); c.fillRect(0, 0, w, h); c.restore(); }
    // bordo leggermente scuro + luce in alto
    rr(c, x + 0.5, y + 0.5, w - 1, h - 1, r); c.strokeStyle = 'rgba(60,50,30,.28)'; c.lineWidth = 1; c.stroke();
    const col = isRed(card.s) ? RED : BLACK;
    const big = h > 56;
    if (big) {
      corner(c, x, y, w, card, col);
      c.save(); c.translate(x + w, y + h); c.rotate(Math.PI); corner(c, 0, 0, w, card, col); c.restore();
    } else {
      const fs = Math.max(10, w * 0.26);
      c.fillStyle = col; c.font = `800 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`; c.textAlign = 'left'; c.textBaseline = 'top';
      const label = RANKS[card.r];
      c.fillText(label, x + w * 0.08, y + w * 0.07);
      suit(c, card.s, x + w * 0.08 + c.measureText(label).width + fs * 0.42, y + w * 0.07 + fs * 0.45, fs * 0.82);
    }
    if (card.r <= 10) {
      if (big && card.r > 1) {
        const top = y + h * 0.1, ih = h * 0.8, ix = x + w * 0.29, iw = w * 0.42;
        for (const [px, py] of PIPS[card.r]) {
          const sx = ix + (px - 0.3) / 0.4 * iw, sy = top + py * ih, size = Math.min(w * 0.19, h * 0.115);
          if (py > 0.5) { c.save(); c.translate(sx, sy); c.rotate(Math.PI); suit(c, card.s, 0, 0, size); c.restore(); }
          else suit(c, card.s, card.r < 4 || px === 0.5 ? x + w / 2 : sx, sy, size);
        }
      } else if (big) {
        // asso: seme grande con un filo d'ombra
        c.save(); c.shadowColor = 'rgba(0,0,0,.18)'; c.shadowBlur = w * 0.04; c.shadowOffsetY = w * 0.015;
        suit(c, card.s, x + w / 2, y + h / 2, w * (card.s === 0 ? 0.56 : 0.44)); c.restore();
      } else suit(c, card.s, x + w / 2, y + h * 0.62, w * (card.r === 1 ? 0.5 : 0.38));
    } else if (big) court(c, x, y, w, h, card);
    else {
      c.fillStyle = col; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = `900 ${h * 0.3}px Georgia, "Times New Roman", serif`;
      c.fillText(RANKS[card.r], x + w / 2, y + h * 0.66);
    }
    if (dim) { rr(c, x, y, w, h, r); c.fillStyle = `rgba(0,0,0,${typeof dim === 'number' ? dim : 0.25})`; c.fill(); }
    if (hl) {
      rr(c, x - 1, y - 1, w + 2, h + 2, r);
      c.lineWidth = Math.max(2.5, w * 0.05);
      c.strokeStyle = hl === 'sel' ? '#ffb400' : hl === 'hint' ? '#2fd47a' : '#5ab8ff';
      c.stroke();
    }
  }

  // dorso: bordo bianco, reticolo fine, medaglione centrale
  function back(c, x, y, w, h, color) {
    const r = w * 0.08, col = color || '#a3243b';
    c.save();
    c.shadowColor = 'rgba(0,0,0,.3)'; c.shadowBlur = w * 0.09; c.shadowOffsetY = w * 0.035;
    rr(c, x, y, w, h, r); c.fillStyle = '#fbf8f0'; c.fill();
    c.restore();
    rr(c, x + 0.5, y + 0.5, w - 1, h - 1, r); c.strokeStyle = 'rgba(60,50,30,.28)'; c.lineWidth = 1; c.stroke();
    const m = w * 0.07, ix = x + m, iy = y + m, iw = w - m * 2, ih = h - m * 2;
    c.save();
    rr(c, ix, iy, iw, ih, r * 0.5); c.clip();
    c.fillStyle = col; c.fillRect(ix, iy, iw, ih);
    // reticolo a rombi
    const step = Math.max(4, w * 0.09);
    c.strokeStyle = 'rgba(255,255,255,.28)'; c.lineWidth = Math.max(0.6, w * 0.012);
    c.beginPath();
    for (let k = -ih; k < iw + ih; k += step) { c.moveTo(ix + k, iy); c.lineTo(ix + k - ih, iy + ih); c.moveTo(ix + k - ih, iy); c.lineTo(ix + k, iy + ih); }
    c.stroke();
    // puntini negli incroci
    c.fillStyle = 'rgba(255,255,255,.35)';
    // cornice interna
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = Math.max(1, w * 0.02);
    rr(c, ix + w * 0.05, iy + w * 0.05, iw - w * 0.1, ih - w * 0.1, r * 0.4); c.stroke();
    // medaglione
    if (h > 50) {
      const cx = x + w / 2, cy = y + h / 2, mr = w * 0.22;
      c.fillStyle = col; c.beginPath(); c.ellipse(cx, cy, mr, mr * 1.25, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.ellipse(cx, cy, mr, mr * 1.25, 0, 0, Math.PI * 2); c.stroke();
      c.beginPath(); c.ellipse(cx, cy, mr * 0.72, mr * 0.95, 0, 0, Math.PI * 2); c.stroke();
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2; c.beginPath(); c.arc(cx + Math.cos(a) * mr * 0.36, cy + Math.sin(a) * mr * 0.48, Math.max(0.8, mr * 0.09), 0, Math.PI * 2); c.fillStyle = 'rgba(255,255,255,.8)'; c.fill(); }
    }
    // lucentezza
    const g = c.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, 'rgba(255,255,255,.16)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(0,0,0,.15)');
    c.fillStyle = g; c.fillRect(ix, iy, iw, ih);
    c.restore();
  }
  function shade(hex) {
    const n = parseInt(hex.slice(1), 16);
    const f = v => Math.max(0, Math.round(v * 0.62));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  }
  function slot(c, x, y, w, h, label) {
    rr(c, x, y, w, h, w * 0.09);
    c.fillStyle = 'rgba(0,0,0,.12)'; c.fill();
    c.strokeStyle = 'rgba(255,255,255,.22)'; c.lineWidth = 1.5; c.setLineDash([5, 5]); c.stroke(); c.setLineDash([]);
    if (label !== undefined && label !== null) {
      if (typeof label === 'number') suit(c, label, x + w / 2, y + h / 2, w * 0.4, 'rgba(255,255,255,.22)');
      else { c.fillStyle = 'rgba(255,255,255,.3)'; c.font = `800 ${w * 0.22}px system-ui, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(label, x + w / 2, y + h / 2); }
    }
  }

  window.Cards = { face, back, slot, suit, isRed, RANKS };
})();
