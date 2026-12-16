// Automated multiplayer test (two simulated remote users, relay path).
// Run: node tests/multiplayer.test.cjs [--delay ms] [--jitter ms] [--duplicate 0..1] [--seed n]
// See tests/README.md.
// hearts online relay, finto Firebase semantica RTDB vera, diretto off.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), http = require('http');
const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(root, p), (e, d) => { if (e) { res.writeHead(404); res.end(); } else { res.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'text/plain' }); res.end(d); } });
});
const sleep = ms => new Promise(r => setTimeout(r, ms));
const logs = [];
(async () => {
  await new Promise(r => server.listen(0, r));
  const url = 'http://127.0.0.1:' + server.address().port + '/index.html';
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 800 }, reducedMotion: 'reduce' });
  const fake = fs.readFileSync(path.join(__dirname, 'fake-firebase.js'), 'utf8');
  await ctx.addInitScript(() => { delete window.RTCPeerConnection; try { localStorage.setItem('hearts:target', '0'); localStorage.setItem('hearts:speed', '2'); } catch (e) {} });
  const __arg=(n,d)=>{const i=process.argv.indexOf('--'+n);return i>=0?+process.argv[i+1]:d;};
  await ctx.addInitScript(o=>{window.__FAKE_FB__=o;},{delay:__arg('delay',0),jitter:__arg('jitter',0),duplicate:__arg('duplicate',0),seed:__arg('seed',12345)});
  await ctx.route('https://www.gstatic.com/firebasejs/**', r => r.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: fake }));
  async function mkPage(name) {
    const p = await ctx.newPage();
    p.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/AudioContext/.test(m.text())) logs.push(name + ' console.' + m.type() + ': ' + m.text()); });
    p.on('pageerror', e => logs.push(name + ' PAGEERROR: ' + e.message + (e.stack ? ' | ' + e.stack.split('\n').slice(0, 3).join(' ') : '')));
    await p.goto(url);
    return p;
  }
  const host = await mkPage('HOST'), guest = await mkPage('GUEST');
  const pages = [host, guest];
  await sleep(500);
  await host.click('#btn-online');
  await host.waitForSelector('.ppl-btn.primary', { timeout: 20000 });
  await host.click('.ppl-btn.primary');
  await host.waitForSelector('.ppl-code', { timeout: 30000 });
  const code = (await host.$eval('.ppl-code', e => e.textContent)).trim();
  console.log('CODE', code);
  await guest.click('#btn-online');
  await guest.waitForSelector('.ppl-box .ppl-btn', { timeout: 20000 });
  const btns = await guest.$$('.ppl-box .ppl-btn');
  await btns[1].click();
  await guest.fill('.ppl-input', code);
  await guest.keyboard.press('Enter');
  await sleep(3500);
  const info = async p => p.evaluate(() => ({
    result: document.getElementById('result').textContent,
    turn: document.getElementById('hud-turn').textContent,
    score: document.getElementById('hud-score').textContent,
    hand: document.getElementById('hud-hand').textContent,
    cards: document.querySelectorAll('#hand .card').length,
    playable: document.querySelectorAll('#hand .card.playable').length,
    passVisible: !document.getElementById('btn-pass').classList.contains('hidden'),
    overlay: !document.getElementById('overlay').classList.contains('hidden'),
    ovName: document.getElementById('ov-name').textContent,
    ovText: document.getElementById('ov-text').textContent.replace(/\n/g, ' | '),
    primary: document.getElementById('ov-primary').textContent,
  }));
  const show = async label => console.log(label, 'HOST', JSON.stringify(await info(host)), 'GUEST', JSON.stringify(await info(guest)));
  await show('join');

  async function playMatch(label) {
    let plays = 0, passes = 0, hands = 0, lastProgress = Date.now();
    for (let step = 0; step < 3000; step++) {
      const h = await info(host), g = await info(guest);
      if (h.overlay && g.overlay && /Play again/.test(h.primary) && /Play again/.test(g.primary)) {
        await show(label + ' over');
        console.log(label, 'plays', plays, 'passes', passes, 'hands', hands + 1);
        return true;
      }
      if (h.overlay && /Next hand/.test(h.primary)) {
        hands++; console.log(label, 'hand', hands, 'done:', h.ovText);
        await host.click('#ov-primary'); await sleep(1200); lastProgress = Date.now(); continue;
      }
      let acted = false;
      for (let i = 0; i < 2; i++) {
        const inf = i === 0 ? h : g;
        if (inf.overlay) continue;
        if (inf.passVisible) {
          // seleziona 3 carte e passa
          const ok = await pages[i].evaluate(() => {
            const cards = document.querySelectorAll('#hand .card');
            if (cards.length < 3) return false;
            cards[0].click(); cards[1].click(); cards[2].click();
            return true;
          });
          await sleep(300);
          const dis = await pages[i].$eval('#btn-pass', e => e.disabled);
          if (ok && !dis) { await pages[i].click('#btn-pass'); passes++; acted = true; }
        } else if (inf.playable > 0) {
          await pages[i].evaluate(() => document.querySelector('#hand .card.playable').click());
          plays++; acted = true;
        }
        if (acted) break;
      }
      if (acted) { lastProgress = Date.now(); await sleep(450); continue; }
      if (Date.now() - lastProgress > 25000) { await show(label + ' STUCK'); console.log(label, 'plays', plays, 'passes', passes); return false; }
      await sleep(400);
    }
    await show(label + ' end-loop');
    return false;
  }
  const ok1 = await playMatch('match1');
  console.log('match1 complete:', ok1);
  if (ok1) {
    await host.click('#ov-primary'); await sleep(800);
    await guest.click('#ov-primary'); await sleep(2500);
    await show('rematch');
    const ok2 = await playMatch('match2');
    console.log('match2 complete:', ok2);
  }
  console.log('--- ERROR LOGS (' + logs.length + ') ---');
  logs.slice(0, 20).forEach(l => console.log(l));
  await browser.close(); server.close();
  process.exit(logs.length ? 2 : 0);
})().catch(e => { console.error('SCRIPT FAIL', e.message); logs.slice(0, 20).forEach(l => console.log(l)); process.exit(1); });
