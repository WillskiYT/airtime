// Plays the built game in a real browser with real key and mouse input.
// Usage: node test/e2e/play.cjs OUTDIR [shop|cards|duel|day]   the parts are independent, so they can run side by side
// PICS=0 skips the screenshots, which are very slow without a graphics card.
const {chromium} = require('playwright'), path = require('path');
const http = require('http'), fs = require('fs');
const out = process.argv[2], part = process.argv[3] || 'all', base = path.resolve(__dirname, '../..');
const TYPES = {'.html': 'text/html', '.json': 'application/json', '.webp': 'image/webp', '.bin': 'application/octet-stream'};
const server = http.createServer((q, r) => {                        // assets load by URL, so the page needs a web server
  const f = path.join(base, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(base) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': TYPES[path.extname(f)] || 'text/plain'}); fs.createReadStream(f).pipe(r);
});
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const file = `http://127.0.0.1:${server.address().port}/?dev`;
  const b = await chromium.launch(), p = await b.newPage({viewport: {width: 1280, height: 720}}), errs = [];
  p.on('pageerror', (e) => errs.push(e.stack.slice(0, 400)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 400)); });
  let n = 0;
  // Drawing is off between pictures: without a graphics card it would starve the game of time.
  const draw = (v) => p.evaluate((v) => { if (window.harbor) harbor.tools.draw = v; }, v).catch(() => {});
  const shot = async (name) => { n++; if (process.env.PICS === '0') return; await draw(true); await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await p.screenshot({path: `${out}/${String(n).padStart(2, '0')}-${name}.png`}); await draw(false); };
  const ok = (name, v, extra = '') => { console.log(v ? 'ok  ' : 'FAIL', name, extra); if (!v) process.exitCode = 1; };
  const st = (fn, a) => p.evaluate(fn, a), nap = (ms) => p.waitForTimeout(ms);
  // Stand somewhere and look at a point; everything after that is real input.
  const look = async (x, z, tx, ty, tz) => { await st(([x, z, tx, ty, tz]) => { const m = harbor.player.me, dx = tx - x, dz = tz - z; Object.assign(m, {x, z, vx: 0, vz: 0, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(ty - 1.62, Math.hypot(dx, dz))}); }, [x, z, tx, ty, tz]); await nap(350); };
  const fast = (s) => st((s) => { for (let i = 0; i < s * 20; i++) harbor.sim.tick(0.05); }, s);
  try {
    await p.goto(file); await nap(1500); await shot('title');
    await p.locator('button:has-text("new shop")').first().click(); await p.keyboard.press('Enter');
    await p.waitForFunction(() => window.harbor, null, {timeout: 40000}); await draw(false); await nap(1500);
    await p.mouse.click(640, 300); await nap(400);
    console.log('pointer lock', await st(() => !!document.pointerLockElement));
    if (part === 'all' || part === 'shop') {
    const z0 = await st(() => harbor.player.me.z); await p.keyboard.down('KeyW'); await nap(700); await p.keyboard.up('KeyW');
    ok('walks forward', await st((z) => harbor.player.me.z < z - 0.3, z0));

    const box = await st(() => harbor.state.cartons[0]);
    await look(box.x - 1.1, box.z + 0.9, box.x, 0.25, box.z); await shot('delivery');
    await p.keyboard.press('KeyE'); await nap(300);
    ok('picks up a carton', await st(() => harbor.player.me.hand?.type === 'carton'));
    const f = await st(() => harbor.state.furniture.find((x) => x.type === 'shelf_wall'));
    await look(f.x + 1.6, f.z + 0.4, f.x + 0.2, 1.2, f.z + 0.4);
    await p.mouse.down(); await nap(2600); await p.mouse.up();
    const stocked = await st((u) => harbor.state.furniture.find((x) => x.uid === u).slots.map((s) => s?.qty || 0), f.uid);
    ok('stocks a shelf by holding click', stocked.some((q) => q > 2), JSON.stringify(stocked)); await shot('stocking');
    await p.keyboard.press('KeyQ'); await nap(300); ok('puts the carton down', await st(() => !harbor.player.me.hand));
    const cents = () => st(() => harbor.state.prices.pack_dawn);
    await p.keyboard.press('KeyE'); await nap(300); const plain = await cents();
    await p.keyboard.press('KeyC'); await nap(300); const plus = await cents();
    await p.mouse.wheel(0, 100); await nap(300); const less = await cents(); await shot('price');
    ok('sets a price at the shelf', plain > 0 && plus > plain && less < plus, JSON.stringify([plain, plus, less]));

    await st(() => harbor.sim.setOpen(true)); ok('opens the shop', await st(() => harbor.state.open));
    for (let i = 0; i < 60 && !(await st(() => Object.values(harbor.sim.runtime.counters).some((c) => c.customerId))); i++) await fast(3);
    await look(0, -1.2, -1.2, 1.1, -5); await shot('customers');
    const c = await st(() => harbor.state.furniture.find((x) => x.type === 'counter'));
    await look(c.x - 1.3, c.z + 0.9, c.x, 0.7, c.z); await p.keyboard.press('KeyE'); await nap(900); await shot('checkout');
    ok('works the counter', await st(() => harbor.player.me.mode === 'counter'));
    const before = await st(() => harbor.state.totals.sales);
    for (let i = 0; i < 24; i++) { await p.keyboard.press('Space'); await nap(120); if (await st(() => Object.values(harbor.sim.runtime.counters)[0].phase !== 'scan')) break; }
    await nap(500); await shot('payment');
    for (let i = 0; i < 40 && await st((v) => harbor.state.totals.sales === v, before); i++) { await p.keyboard.press('Space'); await nap(120); if (i === 2) await shot('paying'); }
    await nap(500); ok('completes a sale', await st((v) => harbor.state.totals.sales > v, before));
    await p.keyboard.press('Escape'); await nap(500); ok('leaves the counter', await st(() => harbor.player.me.mode === 'walk'));

    }
    if (part === 'all' || part === 'cards') {
    const held = await st(() => { const c = harbor.state.cartons.find((c) => c.product === 'pack_dawn' && c.qty > 3); return {uid: c.uid}; });
    st((u) => { harbor.actions.rip({carton: u}); }, held.uid); await nap(1800); await shot('pack');
    ok('pack opening starts', await st(() => harbor.opening.active));
    await p.mouse.move(440, 200); await p.mouse.down(); for (let i = 0; i <= 20; i++) { await p.mouse.move(440 + i * 22, 200); await nap(30); } await p.mouse.up(); await nap(1800); await shot('cards-out');
    for (let i = 0; i < 20 && (await st(() => harbor.opening.stage)) !== 'done'; i++) { await p.keyboard.press('Space'); await nap(500); if (i === 3) await shot('flip'); }
    await nap(900); await shot('pack-total'); ok('pack opens to the end', (await st(() => harbor.opening.stage)) === 'done');
    await p.keyboard.press('Escape'); await nap(600); ok('back in the shop', await st(() => !harbor.opening.active));
    ok('cards land in the binder', await st(() => Object.values(harbor.state.cards).reduce((a, x) => a + x, 0) >= 7));

    await st(() => { const s = harbor.state; harbor.cards.allKeys().forEach((k, i) => { if (i % 4 === 0) { s.cards[k] = 1; s.seen[k] = 1; } }); });
    await st(() => harbor.ui.openBinder({})); await nap(1500); await shot('binder'); await st(() => harbor.ui.close()); await nap(300);
    await p.mouse.click(640, 300); await p.keyboard.press('Tab'); await nap(900); await shot('handheld'); await p.keyboard.press('Tab'); await nap(400);
    for (const id of ['console', 'board', 'gradebox']) { await st((id) => harbor.player.enterStation(id), id); await nap(1300); await shot(id); await p.keyboard.press('Escape'); await nap(500); }
    ok('steps back from every station', await st(() => harbor.player.me.mode === 'walk'));

    }
    if (part === 'all' || part === 'duel') {
    st(() => { harbor.actions.practiceDuel(); }); await nap(1500); await shot('duel-lobby');
    await p.locator('.duel button.go').click(); await nap(700);
    for (let r = 0; r < 16 && !(await p.locator('.duel .end').count()); r++) {
      for (let i = 0; i < 3; i++) { const h = p.locator('.duel .handcard:not(:disabled)'); if (!(await h.count())) break; await h.first().click(); await p.locator('.duel .spot.mine').nth((r + i) % 3).click(); }
      await p.locator('.duel button.go').first().click(); await nap(300); if (r === 2) await shot('duel');
      await p.waitForFunction(() => document.querySelector('.duel .end') || !document.querySelector('.duel .foot button.go').disabled, null, {timeout: 25000});
    }
    ok('duel reaches a result', await p.locator('.duel .end').count() === 1); await shot('duel-end');
    await p.locator('.duel .end button').click(); await nap(400);

    }
    if (part === 'all' || part === 'day') {
    if (!(await st(() => harbor.state.open))) await st(() => harbor.sim.setOpen(true));
    await fast(900); await fast(60);
    const r = await st(() => { if (harbor.state.open) harbor.sim.setOpen(false); for (let i = 0; i < 4000 && harbor.state.phase === 'closing'; i++) harbor.sim.tick(0.05); const r = harbor.sim.finishDay(); if (r.ok) harbor.ui.openReport(r.report); return {ok: r.ok, reason: r.reason, phase: harbor.state.phase, sales: harbor.state.totals.sales}; });
    await nap(1000); await shot('report'); ok('day ends with a report', r.ok, JSON.stringify(r));
    const saved = await st(() => { harbor.save(1); return {m: harbor.state.money, c: Object.keys(harbor.state.cards).length}; });
    await p.reload(); await nap(1500); await p.locator('button.slot:not(.new)').last().click();
    await p.waitForFunction(() => window.harbor, null, {timeout: 40000}); await draw(false); await nap(1000);
    ok('save loads after a refresh', JSON.stringify(await st(() => ({m: harbor.state.money, c: Object.keys(harbor.state.cards).length}))) === JSON.stringify(saved));
    }
  } catch (e) { console.log('FAIL stopped:', e.message.slice(0, 500)); process.exitCode = 1; await shot('stopped').catch(() => {}); }
  ok('no console errors', !errs.length, errs.slice(0, 4).join('\n'));
  await b.close(); server.close();
})();
