// Two real browsers in one shop, joined by an invite link. Usage: node test/e2e/coop.cjs OUTDIR [work|rest|kick|relay]   the parts can run side by side
// The introduction service runs on this computer, so no outside network is needed. PICS=0 skips the screenshots.
const {chromium} = require('playwright'), path = require('path'), http = require('http'), fs = require('fs'), {PeerServer} = require('peer'), {createBroker} = require('../broker.cjs');
const out = process.argv[2], part = process.argv[3] || 'all', base = path.resolve(__dirname, '../..'), SIGNAL = 9400 + process.pid % 500;
const TYPES = {'.html': 'text/html', '.json': 'application/json', '.webp': 'image/webp', '.bin': 'application/octet-stream'};
const server = http.createServer((q, r) => {
  const f = path.join(base, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(base) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': TYPES[path.extname(f)] || 'text/plain'}); fs.createReadStream(f).pipe(r);
});
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  await new Promise((r) => PeerServer({port: SIGNAL, host: '127.0.0.1', path: '/'}, r));
  // The relay part has a broker too, and a friend whose browser never finds a direct way.
  const relay = part === 'relay' ? await createBroker() : null, url = `http://127.0.0.1:${server.address().port}/?dev&signal=${SIGNAL}${relay ? `&relay=${relay.port}` : ''}`, b = await chromium.launch(), errs = [];
  const ok = (name, v, extra = '') => { console.log(v ? 'ok  ' : 'FAIL', name, extra); if (!v) process.exitCode = 1; };
  async function person(who) {
    const p = await (await b.newContext({viewport: {width: 1280, height: 720}})).newPage();
    p.setDefaultTimeout(9000);
    p.on('pageerror', (e) => errs.push(`${who}: ${e.stack.slice(0, 400)}`));
    p.on('console', (m) => { if (m.type() === 'error') errs.push(`${who}: ${m.text().slice(0, 400)}`); });
    p.ready = async () => { await p.waitForFunction(() => window.harbor, null, {timeout: 60000}); await p.evaluate(() => { harbor.tools.draw = false; }); };
    p.shot = async (name) => { if (process.env.PICS === '0') return; await p.evaluate(() => { if (window.harbor) harbor.tools.draw = true; return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }); await p.screenshot({path: `${out}/coop-${name}.png`}); await p.evaluate(() => { if (window.harbor) harbor.tools.draw = false; }); };
    p.until = async (fn, a, ms = 8000) => { try { await p.waitForFunction(fn, a, {timeout: ms, polling: 60}); return true; } catch { return false; } };
    p.look = async (x, z, tx, ty, tz) => { await p.evaluate(([x, z, tx, ty, tz]) => { const dx = tx - x, dz = tz - z; Object.assign(harbor.player.me, {x, z, vx: 0, vz: 0, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(ty - 1.62, Math.hypot(dx, dz))}); }, [x, z, tx, ty, tz]); await nap(350); };
    return p;
  }
  try {
    const host = await person('host'), friend = await person('friend');
    if (relay) await friend.addInitScript(() => { const Real = RTCPeerConnection; window.RTCPeerConnection = class extends Real { constructor(c) { super({...c, iceTransportPolicy: 'relay'}); } }; });
    await Promise.all([host.goto(url), friend.goto('about:blank')]); await nap(1000);
    await host.locator('button:has-text("new shop")').first().click(); await host.keyboard.press('Enter'); await host.ready(); await nap(800);
    await host.evaluate(() => harbor.ui.openMenu());
    await host.locator('button:has-text("Play with friends")').click(); await host.shot('invite-off');
    await host.getByLabel('Your name').fill('Captain'); await host.getByLabel('Your name').press('Tab');
    await host.locator('button:has-text("Make an invite link")').click();
    ok('the host gets a link', await host.until(() => /#join=[a-z0-9]{12}$/.test(document.querySelector('input.link')?.value)));
    const code = (await host.locator('input.link').inputValue()).split('#')[1];
    await friend.goto(`${url}#${code}`); await nap(800); await friend.shot('join');
    await friend.getByLabel('Your name').fill('Sam'); await friend.locator('button:has-text("Join the shop")').click(); if (relay) await friend.waitForFunction(() => window.harbor, null, {timeout: 60000}); await friend.ready();
    ok('a friend joins with the link', await host.until(() => harbor.actions.coop.net.friends().some((f) => f.here && f.name === 'Sam')));
    const [hx, fx] = await Promise.all([host, friend].map((p) => p.evaluate(() => harbor.player.me.x))); ok('they do not stand inside each other', Math.abs(hx - fx) > 0.9, `${hx} ${fx}`);
    await nap(500); if (part !== 'rest') await host.shot('invite-on'); await host.keyboard.press('Escape'); await nap(200); await host.keyboard.press('Escape'); await nap(300);
    await friend.mouse.click(640, 300); await nap(300);
    if (relay) {
      ok('it went the long way round', relay.passed() > 3, `${relay.passed()} messages`); ok('the broker saw nothing readable', !/hello|Sam|Captain|money/.test(relay.seen()));
      // The same link opens in a tab that already shows the game, and still works after the host refreshes.
      await host.reload(); await host.locator('.slot:has-text("Continue")').click(); await host.ready(); ok('the shop is open again after a refresh, with the same link', await host.until((c) => harbor.actions.coop.link.endsWith(c), code, 15000));
      await friend.goto(url); await nap(700); await friend.evaluate((c) => { location.hash = c; }, code); ok('the link opens in a tab that already shows the game', await friend.until(() => [...document.querySelectorAll('button')].some((b) => b.textContent.includes('Join the shop'))));
      await friend.locator('button:has-text("Join the shop")').click(); await friend.ready(); ok('and lets them back in', await host.until(() => harbor.actions.coop.net.friends().some((f) => f.here && f.name === 'Sam')));
      await friend.evaluate(() => harbor.sim.setOpen(true)); await friend.look(-6, 5, -10, 1.4, 5); ok('the host sees them walk', await host.until(() => harbor.sim.runtime.mates.some((m) => Math.abs(m.x + 6) < 0.3)));
      await friend.close(); ok('and notices when they leave', await host.until(() => !harbor.actions.coop.net.live, null, 30000));
      console.log(errs.filter((e) => !/WebSocket|peer/i.test(e)).join('\n') || 'no console errors'); await b.close(); process.exit(process.exitCode || 0);
    }
    if (part === 'all' || part === 'kick') {
      // Removing someone locks them out and ends the old link, under any name.
      await host.evaluate(() => harbor.ui.openMenu()); await host.locator('button:has-text("Play with friends")').click();
      await host.locator('button:has-text("Remove")').click(); await host.locator('.bad:has-text("Remove")').click();
      ok('a removed friend is told', await friend.until(() => /removed you/.test(document.querySelector('.hh-ended')?.textContent)));
      ok('the host gets a new link', await host.until((c) => /#join=[a-z0-9]{12}$/.test(document.querySelector('input.link')?.value) && !document.querySelector('input.link').value.includes(c), code));
      const next = (await host.locator('input.link').inputValue()).split('#')[1], tryIn = async (hash) => { await friend.goto('about:blank'); await friend.goto(`${url}#${hash}`); await nap(700); await friend.locator('button:has-text("Join the shop")').click(); await friend.waitForSelector('.loss', {timeout: 25000}); return friend.locator('.loss').textContent(); };
      ok('the new link knows them', /removed you/.test(await tryIn(next)));
      await friend.evaluate(() => localStorage.clear()); ok('the old link is dead even for a stranger', /not open/.test(await tryIn(code)));
      await host.locator('button:has-text("Let back in")').click(); await friend.goto('about:blank'); await friend.goto(`${url}#${next}`); await nap(700); await friend.locator('button:has-text("Join the shop")').click(); await friend.ready();
      ok('a new guest can use the new link', await host.until(() => harbor.actions.coop.net.live));
      if (part === 'kick') { console.log(errs.filter((e) => !/WebSocket|peer/i.test(e)).join('\n') || 'no console errors'); await b.close(); process.exit(process.exitCode || 0); }
      await host.keyboard.press('Escape'); await host.keyboard.press('Escape'); await friend.mouse.click(640, 300);
    }
    let held = null;
    if (part !== 'rest') {
    ok('time runs on with the menu open', await (async () => { await host.evaluate(() => { harbor.sim.setOpen(true); harbor.ui.openMenu(); }); const t = await host.evaluate(() => harbor.state.minute); await nap(1500); const v = await host.evaluate((t) => harbor.state.minute > t, t); await host.evaluate(() => harbor.ui.close()); return v; })());

    const box = await friend.evaluate(() => harbor.state.cartons[0]);
    await friend.look(box.x - 1.1, box.z + 0.9, box.x, 0.25, box.z); await friend.mouse.click(640, 360);
    ok('the friend picks up a carton', await friend.until(() => harbor.player.me.hand?.type === 'carton'));
    held = await friend.evaluate(() => harbor.player.me.hand?.uid);
    ok('the host sees it in their hands', await host.until((u) => { const c = harbor.state.cartons.find((x) => x.uid === u); return c.where === 'held' && c.who && harbor.sim.runtime.mates[0].hauls[0] === u; }, held));
    // With a menu open on the host's screen the friend must still be seen walking.
    const drawn = () => host.evaluate(() => { const b = document.querySelector('.hh-names b'); return b.textContent; });
    ok('the name label is there', (await drawn()) === 'Sam');
    const frozen = await host.evaluate(async () => { harbor.ui.openMenu(); const seen = [], update = harbor.world.update; harbor.world.update = (dt) => { seen.push(dt); update(dt); }; await new Promise((r) => setTimeout(r, 400)); harbor.world.update = update; harbor.ui.close(); return seen.length && seen.every((v) => v === 0); });
    ok('people keep moving behind an open menu', frozen === false);
    const f = await friend.evaluate(() => harbor.state.furniture.find((x) => x.type === 'shelf_wall'));
    await friend.look(f.x + 1.6, f.z + 0.4, f.x + 0.2, 1.2, f.z + 0.4);
    await host.look(f.x + 3.4, f.z + 2.2, f.x + 1.6, 1.2, f.z + 0.4); await nap(400); await host.shot('host-sees-friend');
    await friend.mouse.down(); await nap(2600); await friend.mouse.up(); await nap(700);
    const slots = (p) => p.evaluate((u) => JSON.stringify(harbor.state.furniture.find((x) => x.uid === u).slots.map((s) => s?.qty || 0)), f.uid), a = await slots(friend), c = await slots(host);
    ok('both see the same stocked shelf', a === c && /[3-9]|\d\d/.test(a), a);
    await friend.shot('friend-stocks');
    // A friend throws the box they hold: the host works out the flight and both end up with it in the same place.
    const tossed = await friend.evaluate(() => harbor.player.held()?.uid); await friend.look(-6, 5, -10, 1.4, 5); await friend.keyboard.down('KeyF'); await nap(500); await friend.keyboard.up('KeyF'); await nap(3800);
    const lies = (p) => p.evaluate((u) => { const c = harbor.state.cartons.find((c) => c.uid === u); return c && [c.where, c.x, c.y, c.z, ...(c.q || [])]; }, tossed), here = await lies(host), there = await lies(friend);
    ok('a thrown box lands in the same place for both', here?.[0] === 'floor' && here[1] < -7 && JSON.stringify(here) === JSON.stringify(there), JSON.stringify([here, there]));
    await friend.look(f.x + 1.6, f.z + 0.4, f.x + 3.4, 1.2, f.z + 2.2); await friend.shot('friend-sees-host');

    }
    // Ripping in the friend's hands, cards into the friend's binder.
    const uid = part === 'rest' ? await friend.evaluate(() => { const u = harbor.state.cartons[0].uid; harbor.sim.pickUp(u); return u; }) : held;
    if (part === 'rest') await friend.until(() => harbor.player.me.hand);
    const mine = await host.evaluate(() => JSON.stringify(harbor.state.cards));
    friend.evaluate((u) => { harbor.actions.rip({carton: u}); }, uid);
    ok('the friend opens a pack', await friend.until(() => harbor.opening.active)); await nap(1500);
    await friend.mouse.move(440, 200); await friend.mouse.down(); for (let i = 0; i <= 20; i++) { await friend.mouse.move(440 + i * 22, 200); await nap(30); } await friend.mouse.up(); await nap(1500);
    for (let i = 0; i < 24 && (await friend.evaluate(() => harbor.opening.stage)) !== 'done'; i++) { await friend.keyboard.press('Space'); await nap(400); }
    await friend.keyboard.press('Escape');
    ok('the pull is in their binder and not in the host\'s', await friend.until(() => Object.values(harbor.state.cards).reduce((x, y) => x + y, 0) >= 7) && mine === await host.evaluate(() => JSON.stringify(harbor.state.cards)));
    await nap(600); await friend.keyboard.press('KeyQ');
    ok('the carton comes back down', await host.until((u) => harbor.state.cartons.find((x) => x.uid === u).where === 'floor', uid));

    if (part !== 'rest') {
    // Packs by hand: the host counts them, the friend sees them, and back on the shelf they go.
    const shelf = await friend.evaluate(() => harbor.state.furniture.find((x) => x.type === 'shelf_wall')), on = () => host.evaluate((u) => harbor.state.furniture.find((x) => x.uid === u).slots.reduce((n, s) => n + (s?.qty || 0), 0), shelf.uid), full = await on();
    await friend.look(shelf.x + 1.6, shelf.z + 0.4, shelf.x + 0.2, 1.2, shelf.z + 0.4); await friend.mouse.down({button: 'right'}); await nap(2600); await friend.mouse.up({button: 'right'}); await nap(400);
    ok('the friend takes 8 packs off the shelf', await friend.until(() => harbor.player.held()?.loose && harbor.player.held().qty === 8) && await on() === full - 8, `${full} to ${await on()}`);
    await friend.keyboard.press('KeyQ'); await nap(500); ok('and puts them back', await on() === full && !(await friend.evaluate(() => harbor.player.held())) && await host.evaluate(() => !harbor.state.cartons.some((c) => c.loose)));
    // Switches.
    const was = await friend.evaluate(() => harbor.state.prices.pack_dawn); await friend.evaluate(() => harbor.sim.setPrice('pack_dawn', 555)); await nap(400);
    ok('prices are locked at first', was === await host.evaluate(() => harbor.state.prices.pack_dawn));
    await host.evaluate(() => harbor.ui.openMenu()); await host.locator('button:has-text("Play with friends")').click();
    await host.locator('.switch:has-text("Change prices")').click(); ok('the host lets them change prices', await friend.until(() => harbor.actions.coop.net.can.prices));
    await host.keyboard.press('Escape'); await host.keyboard.press('Escape');
    await friend.evaluate(() => harbor.sim.setPrice('pack_dawn', harbor.sim.marketPrice('pack_dawn'))); ok('and the new price counts for both', await host.until(() => harbor.state.prices.pack_dawn === harbor.sim.marketPrice('pack_dawn')));

    // A whole sale by the friend.
    const till = await friend.evaluate(() => harbor.state.furniture.find((x) => x.type === 'counter'));
    await friend.look(till.x - 1.3, till.z + 0.9, till.x, 0.7, till.z); await friend.mouse.click(640, 360);
    ok('the friend works the till', await host.until((u) => harbor.sim.runtime.counters[u].operator?.startsWith('player:'), till.uid));
    for (let i = 0; i < 80 && !(await host.evaluate((u) => harbor.sim.runtime.counters[u].customerId, till.uid)); i++) { await host.evaluate(() => { for (let i = 0; i < 40; i++) harbor.sim.tick(0.05); }); await nap(60); }
    await nap(500); await host.look(till.x + 0.4, till.z + 3, till.x, 1.2, till.z); await host.shot('friend-at-till'); await friend.shot('till');
    const sales = await host.evaluate(() => harbor.state.totals.sales);
    for (let i = 0; i < 90 && sales === await host.evaluate(() => harbor.state.totals.sales); i++) { await friend.keyboard.press('Space'); await nap(160); }
    ok('and completes a sale', sales < await host.evaluate(() => harbor.state.totals.sales));
    ok('both see the same money', await friend.until((m) => harbor.state.money >= m, await host.evaluate(() => harbor.state.money - 1)));
    await friend.keyboard.press('Escape'); await nap(500);

    }
    if (part !== 'work') {
    // A gift from the binder.
    await friend.evaluate(() => harbor.ui.openBinder()); await friend.getByPlaceholder('Name or number').fill(await friend.evaluate(() => harbor.cards.cardInfo(Object.keys(harbor.state.cards)[0]).name)); await nap(500); await friend.locator('.pocket:not(.gone):has(canvas),.pocket:not(.gone):has(img)').first().click(); await nap(300); await friend.shot('gift');
    const cards = () => host.evaluate(() => Object.values(harbor.state.cards).reduce((x, y) => x + y, 0)), n = await cards();
    await friend.locator('button:has-text("Captain")').first().click(); await nap(700); ok('a card can be given away', n + 1 === await cards()); await friend.keyboard.press('Escape');

    // A tab in the background gets no more frames, but the shop keeps going. This browser never hides a tab by itself, so it is told to.
    await host.evaluate(() => { Object.defineProperty(document, 'hidden', {configurable: true, get: () => true}); window.frames_ = window.requestAnimationFrame; window.requestAnimationFrame = (fn) => { window.waiting_ = fn; return 0; }; harbor.sim.setOpen(true); }); await nap(300);
    const m0 = await host.evaluate(() => harbor.state.minute), t0 = Date.now(); await nap(3000); const m1 = await host.evaluate(() => harbor.state.minute);
    ok('time passes in a background tab', m1 - m0 > 2, `${(m1 - m0).toFixed(1)} minutes in ${((Date.now() - t0) / 1000).toFixed(1)} s`); ok('and the friend sees it', await friend.until((m) => harbor.state.minute >= m, m1));
    await host.evaluate(() => { delete document.hidden; window.requestAnimationFrame = window.frames_; window.requestAnimationFrame(window.waiting_); });

    // The day ends for everyone at once, and only the host starts the next one.
    await host.evaluate(() => { harbor.sim.setOpen(false); for (let i = 0; i < 6000 && !harbor.sim.finishDay().ok; i++) harbor.sim.tick(0.05); });
    ok('the friend gets the closing receipt', await friend.until(() => harbor.state.phase === 'report' && document.querySelector('.hh-receipt')));
    await friend.keyboard.press('Enter'); await nap(500); ok('but cannot start the next day', await host.evaluate(() => harbor.state.phase === 'report'));
    await friend.shot('friend-report'); await host.evaluate(() => { harbor.ui.close(); harbor.sim.startNextDay(); });
    ok('the next day starts for both', await friend.until(() => harbor.state.day === 2 && !document.querySelector('.hh-receipt')));

    // Refresh and come back, then the host leaves.
    const kept = await friend.evaluate(() => JSON.stringify(harbor.state.cards)); await friend.reload(); await nap(800); await friend.locator('button:has-text("Join the shop")').click(); await friend.ready();
    ok('a refresh brings the friend back to the same binder', kept === await friend.evaluate(() => JSON.stringify(harbor.state.cards)));
    ok('and never counts them twice', (await host.evaluate(() => harbor.sim.runtime.mates.length)) === 1);
    const saves = await friend.evaluate(() => { harbor.save('auto'); harbor.save(1); return Object.keys(localStorage).filter((k) => /save/.test(k)).length; }); ok('the friend\'s browser saves nothing of the shop', saves === 0);
    await host.evaluate(() => harbor.actions.coop.stop());
    ok('the friend is told when the shop closes', await friend.until(() => /closed the shop/.test(document.querySelector('.hh-ended')?.textContent))); await friend.shot('ended');
    await friend.locator('.hh-ended button:has-text("Title screen")').click(); await nap(1500); ok('and gets back to the title', await friend.locator('button:has-text("new shop")').first().isVisible());
    const lost = await friend.evaluate(() => location.hash); ok('with a clean address', lost === '');
    }
  } catch (e) { console.log('STOPPED', e.stack.slice(0, 700)); if (process.env.STUCK) for (const [i, c] of b.contexts().entries()) await c.pages()[0].screenshot({path: `${out}/stuck-${i}.png`}).catch(() => {}); process.exitCode = 1; }
  console.log(errs.length ? `ERRORS\n${errs.join('\n')}` : 'no console errors');
  await b.close(); process.exit(process.exitCode || 0);
})();
