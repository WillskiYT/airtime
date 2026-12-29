// Plays the built game in a real browser with real key and mouse input.
// Usage: node test/e2e/play.cjs OUTDIR [hands|lot|shop|cards|duel|day]   the parts are independent, so they can run side by side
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
    if (part === 'all' || part === 'hands') {
    const me = () => st(() => { const m = harbor.player.me; return {x: m.x, z: m.z, y: m.y, eye: m.eye, mode: m.mode, hand: m.hand?.type}; }), press = async (k, ms = 300) => { await p.keyboard.press(k); await nap(ms); };
    const right = async (ms) => { await p.mouse.down({button: 'right'}); await nap(ms); await p.mouse.up({button: 'right'}); await nap(200); };
    const inHand = () => st(() => { const c = harbor.state.cartons.find((c) => c.where === 'held'); return c ? {uid: c.uid, qty: c.qty, open: !!c.open, loose: !!c.loose, kind: c.kind} : null; });
    // Legs
    let top = 0; await p.keyboard.press('Space'); for (let i = 0; i < 12; i++) { top = Math.max(top, (await me()).y); await nap(40); } await nap(400);
    ok('space jumps and lands again', top > 0.2 && (await me()).y === 0, top.toFixed(2));
    for (const k of ['ControlLeft', 'KeyC']) { await p.keyboard.down(k); await nap(600); const low = (await me()).eye; await p.keyboard.up(k); await nap(600); const up = (await me()).eye; ok(`${k} crouches while held`, low < 1.2 && up > 1.5, `${low.toFixed(2)} ${up.toFixed(2)}`); }
    // Boxes
    const box = await st(() => harbor.state.cartons[0]); await look(box.x - 1.1, box.z + 0.9, box.x, 0.25, box.z);
    await p.mouse.click(640, 360); await nap(300); ok('left click picks a box up, still closed', (await inHand())?.open === false); await shot('box-closed');
    await press('KeyR'); ok('R opens it', (await inHand()).open); await shot('box-open'); await press('KeyR'); ok('R closes it', !(await inHand()).open);
    await look(0, 4, 0, 1.2, 0); await right(60); ok('right click opens it too', (await inHand()).open);
    await look(0.5, 5.5, 4, 1.4, 5.5); const was = await me(); await p.keyboard.press('KeyF'); await nap(160); await shot('throw'); await nap(2600);
    const flew = await st((u) => { const c = harbor.state.cartons.find((c) => c.uid === u); return {x: c.x, z: c.z, where: c.where}; }, box.uid);
    ok('F throws the box a few steps', flew.where === 'floor' && Math.hypot(flew.x - was.x, flew.z - was.z) > 1.8, Math.hypot(flew.x - was.x, flew.z - was.z).toFixed(2));
    await look(flew.x - 1.1, flew.z + 0.5, flew.x, 0.2, flew.z); await shot('thrown'); await p.mouse.click(640, 360); await nap(300); ok('it can be picked up again', (await inHand())?.uid === box.uid);
    await look(0.5, 5.5, 4, 1.7, 5.5); await p.keyboard.down('KeyF'); await nap(500); ok('holding F draws it back and shows how hard', await p.locator('.hh-power').count() === 1); await shot('wind-up'); await nap(600); await p.keyboard.up('KeyF'); await nap(250); await shot('hard-throw'); for (let i = 0; i < 24 && await st(() => harbor.sim._test.boxesMoving()); i++) await nap(500);
    const far = await st((u) => { const c = harbor.state.cartons.find((c) => c.uid === u); return {x: c.x, y: c.y, z: c.z, q: c.q, still: harbor.sim._test.boxesMoving()}; }, box.uid);
    ok('a long hold throws it further, and it comes to rest', far.x - 0.5 > flew.x - 0.5 + 1 && !far.still && far.y < 1.2, JSON.stringify([flew.x, far])); await look(far.x - 1.1, far.z + 0.5, far.x, far.y + 0.2, far.z); await shot('landed'); await p.mouse.click(640, 360); await nap(300); ok('and picked up where it lies', (await inHand())?.uid === box.uid);
    await press('KeyQ'); const set = await st((u) => { const m = harbor.player.me, c = harbor.state.cartons.find((c) => c.uid === u); return Math.hypot(c.x - m.x, c.z - m.z); }, box.uid);
    ok('Q puts it down at your feet', !(await inHand()) && set < 1.6, set.toFixed(2)); await p.mouse.click(640, 360); await nap(300);
    if (!(await inHand())) { await st((u) => { harbor.sim.pickUp(u); harbor.player.me.hand = {type: 'carton', uid: u}; harbor.world.hold(harbor.player.me.hand); }, box.uid); }
    // Shelves
    const f = await st(() => harbor.state.furniture.find((x) => x.type === 'shelf_wall')), qty = () => st((u) => harbor.state.furniture.find((x) => x.uid === u).slots.reduce((n, s) => n + (s?.qty || 0), 0), f.uid);
    await look(f.x + 1.6, f.z + 0.4, f.x + 0.2, 1.2, f.z + 0.4); await p.mouse.down(); await nap(2600); await p.mouse.up(); const full = await qty(); ok('holding left stocks', full > 8, String(full));
    await right(500); const less = await qty(); ok('holding right with a box takes stock back', less < full, String(less)); await press('KeyQ');
    await right(1400); const loose = await inHand(); ok('holding right with empty hands takes 8 packs', loose?.loose && loose.qty === 8, JSON.stringify(loose)); await shot('eight-packs');
    await p.mouse.click(640, 360); await nap(200); ok('left click puts one back', (await inHand()).qty === 7);
    await p.keyboard.press('KeyE'); await nap(1500); ok('E rips a pack from the hand', await st(() => harbor.opening.active) && (await inHand()).qty === 6);
    for (let i = 0; i < 30 && await st(() => harbor.opening.active); i++) { await p.keyboard.press('Escape'); await nap(300); } await nap(300);
    await press('KeyQ'); ok('Q puts the rest back on the shelf', !(await inHand()) && await qty() === less - 1, String(await qty()));
    // Furniture
    await p.mouse.click(640, 700); await nap(300); if ((await st(() => harbor.ui.phoneUp()))) await press('Tab');
    const t = await st(() => { const f = harbor.state.furniture.find((x) => x.type === 'card_table') || harbor.state.furniture.find((x) => !['counter', 'shelf_wall'].includes(x.type)); return f && {uid: f.uid, x: f.x, z: f.z, rot: f.rot, type: f.type}; });
    const at = () => st((u) => { const f = harbor.state.furniture.find((x) => x.uid === u); return f && {x: f.x, z: f.z, rot: f.rot}; }, t.uid);
    await st((t) => { const f = harbor.state.furniture.find((x) => x.uid === t.uid); f.cards = f.cards.map(() => null); }, t); await look(t.x + 0.9, t.z + 1.5, t.x, 0.5, t.z); await press('KeyQ');
    ok('Q picks up the furniture you look at', (await me()).mode === 'place', t.type); await press('KeyR'); await look(0.2, -2, 0.4, 0, -3.8); await shot('moving'); await p.mouse.click(640, 360); await nap(300);
    const now = await at(); ok('R turns it and left click places it', now.rot !== t.rot && Math.hypot(now.x - t.x, now.z - t.z) > 0.2 && (await me()).mode === 'walk', JSON.stringify([t, now]));
    await look(now.x + 0.9, now.z + 1.5, now.x, 0.5, now.z); await press('KeyC'); ok('C boxes it up into your hands', !(await at()) && (await inHand())?.kind === 'furniture'); await press('KeyC', 100); ok('a second tap too soon does not sell', !!(await inHand())); await shot('kit'); await nap(700);
    const cash = await st(() => harbor.state.money); await press('KeyC'); ok('C again sells it', !(await inHand()) && await st(() => harbor.state.money) > cash);
    // Dust vac, album, phone, menu
    await press('KeyV'); await p.keyboard.down('KeyR'); await nap(250); ok('R cleans with the vac', await st(() => harbor.player.me.cleaning)); await p.keyboard.up('KeyR'); await nap(100); ok('and stops', !(await st(() => harbor.player.me.cleaning))); await press('KeyQ');
    const page = async () => { await nap(120); return +(await p.locator('.bbot').innerText()).match(/Page (\d+) of/)[1]; };
    await look(0, 3, 0, 1.5, 9); await press('KeyR', 900); const p0 = await page(); await press('KeyD', 100); const p1 = await page(); await press('KeyA', 100); const p2 = await page(); await press('KeyE', 100); const p3 = await page(); await press('KeyQ', 100); const p4 = await page();
    ok('R opens the album; A, D, Q and E turn it', p0 === 1 && p1 === 2 && p2 === 1 && p3 > 5 && p4 < p3, JSON.stringify([p0, p1, p2, p3, p4])); await press('KeyC', 500); ok('C closes it', !(await p.locator('.hh-binder').count()));
    ok('the pointer is back', await st(() => !!document.pointerLockElement));
    await press('Tab', 1000); ok('Tab takes the phone out and frees the pointer', await p.locator('.hh-phone.at-home').count() === 1 && await st(() => !document.pointerLockElement)); await shot('phone-home');
    await p.locator('.hh-phone .app', {hasText: 'Hiring'}).click(); await nap(400); ok('apps open with a tap', (await p.locator('.hh-phone header').innerText()).includes('Hire')); const a = await me(); await p.keyboard.down('KeyW'); await nap(500); await p.keyboard.up('KeyW'); const c = await me();
    ok('you can walk with it', Math.hypot(a.x - c.x, a.z - c.z) > 0.3); await press('Escape'); ok('Esc goes to its home screen', await p.locator('.hh-phone.at-home').count() === 1); await p.mouse.click(120, 600); await nap(400);
    ok('a click beside it puts it away', !(await p.locator('.hh-phone').count()) && await st(() => !!document.pointerLockElement));
    await press('Tab', 500); await p.locator('.hh-phone .app', {hasText: 'Album'}).click(); await nap(800); ok('the album opens from the phone, pointer free', await p.locator('.hh-binder').count() === 1 && await st(() => !document.pointerLockElement)); await press('Escape', 400);
    await st(() => document.exitPointerLock()); await nap(400); ok('losing the pointer to Esc opens the menu', await p.locator('.hh-panel .menu').count() === 1); await shot('menu'); await p.locator('.hh-panel button:has-text("Controls")').click(); await nap(200); await shot('controls'); await press('Escape'); await press('Escape');
    await look(0, 3, 0, 1.5, 9); await p.mouse.click(640, 200); await nap(400); if (await st(() => harbor.ui.phoneUp())) await press('Tab');
    const leaving = () => st(() => { const e = new Event('beforeunload', {cancelable: true}); window.dispatchEvent(e); return e.defaultPrevented; });
    await p.keyboard.down('ControlLeft'); await nap(100); const low = await leaving(); await p.keyboard.up('ControlLeft'); await nap(100); ok('closing the tab asks first, only while crouching with Ctrl', low && !(await leaving()));
    // The phone keeps its narrow layout on every screen, small or huge.
    for (const [width, height] of [[1024, 640], [1920, 1080], [2560, 1440], [3440, 1440]]) {
      await p.setViewportSize({width, height}); await nap(500); await st(() => harbor.ui.openTablet('crew')); await nap(1300);
      const m = await st(() => { const x = document.querySelector('.hh-phone'), r = x.getBoundingClientRect(), j = [...x.querySelectorAll('.job')]; return {rem: x.offsetWidth / parseFloat(document.documentElement.style.fontSize), stacked: j.length > 3 && j.every((n) => n.scrollHeight <= n.clientHeight + 1), spill: [...x.querySelectorAll('button,input,select')].some((n) => { const q = n.getBoundingClientRect(); return q.width && (q.right > r.right + 1 || q.left < r.left - 1); })}; });
      ok(`phone layout at ${width}x${height}`, m.rem < 22 && m.stacked && !m.spill, JSON.stringify(m)); await st(() => harbor.ui.close()); await nap(200);
      // The websites fill the screen: nothing sticks out sideways, no text is cut off its button and nothing is squashed.
      for (const id of ['orders', 'furniture', 'shop', 'market']) {
        await st((id) => harbor.ui.openTablet(id), id); await nap(600);
        const w = await st(() => { const x = document.querySelector('.hh-web'), g = x.querySelector('.w-page'), all = [...x.querySelectorAll('button,.w-card')].filter((n) => n.getClientRects().length); return {wide: x.offsetWidth === innerWidth && x.offsetHeight === innerHeight, cards: x.querySelectorAll('.w-card').length, side: g.scrollWidth - g.clientWidth, bad: all.filter((n) => { const r = n.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1 || n.scrollWidth > n.clientWidth + 3; }).map((n) => n.textContent.slice(0, 30)).slice(0, 4)}; });
        ok(`${id} website at ${width}x${height}`, w.wide && w.cards > 3 && w.side <= 0 && !w.bad.length, JSON.stringify(w)); await st(() => harbor.ui.close()); await nap(150);
      }
    }
    await p.setViewportSize({width: 1280, height: 720}); await nap(300);
    await press('Alt+Enter', 700); const big = await st(() => !!document.fullscreenElement); await press('Alt+Enter', 700); ok('Alt+Enter goes full screen and back', big && !(await st(() => !!document.fullscreenElement)));
    }
    if (part === 'all' || part === 'lot') {
    const at = () => st(() => ({x: harbor.player.me.x, z: harbor.player.me.z})), walk = async (ms) => { await p.keyboard.down('KeyW'); await nap(ms); await p.keyboard.up('KeyW'); await nap(200); };
    const mine = () => st(() => harbor.state.modules.filter((m) => m.b).length), prompt = () => p.locator('.hh-prompt').innerText().catch(() => '');
    await look(5, 2.4, 5, 1.3, 0); ok('the empty unit says what it is, and is locked at first', /Building B/i.test(await prompt()) && /level/i.test(await prompt())); await shot('b-to-let');
    await p.mouse.click(640, 360); await nap(200); await walk(900); ok('its door stays shut', !(await mine()) && (await at()).z > 0, JSON.stringify(await at()));
    await st(() => { harbor.state.level = 5; harbor.state.money = 8e5; }); await look(5, 2.4, 5, 1.3, 0); await p.mouse.click(640, 360); await nap(300); ok('one click only asks', !(await mine()) && /again/i.test(await prompt()));
    await p.mouse.click(640, 360); await nap(500); ok('a second click rents it', await mine() === 2 && await st(() => harbor.state.money) === 1e5); await shot('b-rented');
    await walk(2600); ok('walks in from the concourse', (await at()).z < -1.5, JSON.stringify(await at())); await look(7.5, -2, 3.5, 1.3, -10.5); await shot('b-inside');
    await look(4.6, -4, 3, 1.4, -4); await walk(1500); ok('the wall between them is solid', (await at()).x > 3.2, JSON.stringify(await at()));
    await look(5, -10.675, 3, 1.4, -10.675); await walk(2400); ok('walks through the inner door into the shop', (await at()).x < 2.4, JSON.stringify(await at()));
    await look(0.5, -9.4, 3, 1.3, -10.675); await shot('b-inner-door'); await look(1.6, -10.675, 3, 1.4, -10.675); await walk(1800); ok('and back again', (await at()).x > 3.6, JSON.stringify(await at()));
    await look(5, 4.4, 5, 1.4, 0); await shot('b-front');
    }
    if (part === 'all' || part === 'shop') {
    const z0 = await st(() => harbor.player.me.z); await p.keyboard.down('KeyW'); await nap(700); await p.keyboard.up('KeyW');
    ok('walks forward', await st((z) => harbor.player.me.z < z - 0.3, z0));

    const box = await st(() => harbor.state.cartons[0]);
    await look(box.x - 1.1, box.z + 0.9, box.x, 0.25, box.z); await shot('delivery');
    await p.mouse.click(640, 360); await nap(300);
    ok('picks up a carton', await st(() => harbor.player.me.hand?.type === 'carton'));
    const f = await st(() => harbor.state.furniture.find((x) => x.type === 'shelf_wall'));
    await look(f.x + 1.6, f.z + 0.4, f.x + 0.2, 1.2, f.z + 0.4);
    await p.mouse.down(); await nap(2600); await p.mouse.up();
    const stocked = await st((u) => harbor.state.furniture.find((x) => x.uid === u).slots.map((s) => s?.qty || 0), f.uid);
    ok('stocks a shelf by holding click', stocked.some((q) => q > 2), JSON.stringify(stocked)); await shot('stocking');
    await p.keyboard.press('KeyQ'); await nap(300); ok('puts the carton down', await st(() => !harbor.player.me.hand));
    const cents = () => st(() => harbor.state.prices.pack_dawn);
    const plain = await cents(); await p.mouse.wheel(0, -100); await nap(300); const plus = await cents();
    await p.mouse.wheel(0, 100); await p.mouse.wheel(0, 100); await nap(300); const less = await cents(); await shot('price');
    ok('sets a price at the shelf', plain > 0 && plus > plain && less < plus, JSON.stringify([plain, plus, less]));
    await p.mouse.click(640, 360); await nap(1200); ok('clicking stock opens its price on the phone', await p.locator('.hh-phone .pricebox').count() === 1); await shot('price-pad');
    await p.locator('.hh-phone .quick button').nth(2).click(); await p.locator('.hh-phone .pricing .btn.go').click(); await nap(300);
    ok('the price pad sets the price', await cents() > plain, String(await cents())); await p.keyboard.press('Tab'); await nap(400);
    // The websites on the phone: buy goods and a kit, look at a price, pay one bill.
    const app = async (name) => { await p.keyboard.press('Tab'); await nap(700); await p.locator('.hh-phone .app', {hasText: name}).click(); await nap(900); };
    await st(() => { harbor.state.money = 9e5; harbor.state.bills = {rent: 4000, power: 900, wages: 0, due: harbor.state.day + 1}; });
    await app('Products'); ok('Products opens the wholesaler', await p.locator('.site-supply').count() === 1); await p.locator('.goods .cart:not(.less)').first().click(); await p.locator('.goods .cart:not(.less)').first().click();
    ok('two clicks put two cartons in the cart', (await p.locator('.w-cart em').innerText()) === '2'); await shot('web-products'); await p.locator('.w-cart .cart').click(); await nap(300);
    ok('no paid delivery to the racks', !/rack/i.test(await p.locator('.basket').innerText())); const had = await st(() => harbor.state.money); await p.locator('.basket .btn.go').click(); await nap(400);
    ok('checking out pays and orders', await st(() => harbor.state.money) < had && await st(() => harbor.state.orders.at(-1).lines[0].cartons) === 2);
    await p.locator('.hh-web .w-url input').fill('starter'); await nap(300); ok('the address bar searches', (await p.locator('.w-card').allInnerTexts()).every((x) => /starter/i.test(x))); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await nap(600);
    ok('Esc leaves the site for the home screen', await p.locator('.hh-phone.at-home').count() === 1); await p.locator('.hh-phone .app', {hasText: 'Furniture'}).click(); await nap(700); await p.locator('.piece button.cart').first().click(); await nap(300);
    ok('furniture is ordered with one click', await st(() => !!harbor.state.orders.at(-1).lines[0].furn)); await shot('web-furniture'); await p.locator('.w-close').click(); await nap(600);
    ok('Close leads back to the phone', await p.locator('.hh-phone.at-home').count() === 1); await p.locator('.hh-phone .app', {hasText: 'Renovate'}).click(); await nap(700); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowRight'); ok('arrow keys walk the page', await st(() => !!document.activeElement.closest('.w-card, .w-nav-row'))); await shot('web-renovate');
    const rooms = await st(() => harbor.state.modules.length); await st(() => { harbor.state.level = 5; harbor.ui.refresh(); }); await p.locator('button[aria-label^="Buy Shop Expansion"]').click(); await nap(300); await shot('web-plan'); await p.locator('.w-dialog .btn.go').click(); await nap(500); ok('an expansion can be bought', await st(() => harbor.state.modules.length) === rooms + 1); await p.locator('.w-close').click(); await nap(600);
    await p.locator('.hh-phone .app', {hasText: 'Price Guide'}).click(); await nap(700); await p.locator('.quote button.cart').first().click(); await nap(400); ok('the price history opens', await p.locator('.w-chart svg').count() === 1); await shot('web-history'); await p.keyboard.press('Tab'); await nap(500); ok('Tab puts everything away', await st(() => !harbor.ui.phoneUp()) && !(await p.locator('.hh-web').count()));
    await app('Bills'); await p.locator('.bill .btn.go').nth(1).click(); await nap(300); ok('one bill can be paid by itself', await st(() => harbor.state.bills.power === 0 && harbor.state.bills.rent === 4000)); await shot('phone-bills'); await p.locator('.hh-phone > footer .btn.go').click(); await nap(300); ok('Pay All pays the rest', await st(() => harbor.state.bills.rent === 0)); await p.keyboard.press('Tab'); await nap(400);

    await st(() => harbor.sim.setOpen(true)); ok('opens the shop', await st(() => harbor.state.open));
    for (let i = 0; i < 60 && !(await st(() => Object.values(harbor.sim.runtime.counters).some((c) => c.customerId))); i++) await fast(3);
    await look(0, -1.2, -1.2, 1.1, -5); await shot('customers');
    const c = await st(() => harbor.state.furniture.find((x) => x.type === 'counter'));
    await look(c.x - 1.3, c.z + 0.9, c.x, 0.7, c.z); await p.mouse.click(640, 360); await nap(900); await shot('checkout');
    ok('works the counter', await st(() => harbor.player.me.mode === 'counter'));
    const before = await st(() => harbor.state.totals.sales), rung = () => st(() => { const c = harbor.sim.runtime.counters[harbor.player.counter]; return c.items.filter((it) => it.scanned).length; });
    await nap(1200); await shot('goods-stand'); search: for (let y = 240; y <= 460; y += 20) for (let x = 440; x <= 840; x += 40) { await p.mouse.move(x, y); await nap(40); await p.mouse.click(x, y); await nap(40); if (await rung()) break search; } ok('a click on something on the counter scans it', await rung() === 1);
    for (let i = 0; i < 24; i++) { if (await st(() => Object.values(harbor.sim.runtime.counters)[0].phase !== 'scan')) break; await p.keyboard.press('Space'); await nap(120); }
    await nap(900); await shot('payment'); const drawn = () => st(() => harbor.player.register.view().taken);
    const spot = await st(() => { const f = harbor.state.furniture.find((x) => x.uid === harbor.player.counter), a = f.rot * Math.PI / 2, v = harbor.world.camera.position.clone().set(f.x + Math.sin(a) * 0.46, 1.16, f.z + Math.cos(a) * 0.46).project(harbor.world.camera); return [(v.x + 1) * 640, (1 - v.y) * 360]; });
    ok('the payment waits in their hand', !(await drawn())); await p.mouse.click(...spot); await nap(700); ok('a click on the hand takes it', await drawn()); await shot('taken');
    const due = () => st(() => { const v = harbor.player.register.view(), c = harbor.sim.runtime.counters[v.uid]; return {method: c.method, v: c.method === 'tap' ? v.entry : (v.given || []).reduce((n, x) => n + x, 0)}; });
    if (await st(() => { const c = harbor.sim.runtime.counters[harbor.player.counter]; return c.method === 'tap' || c.changeDue > 0; })) {
      if ((await due()).method === 'tap') { await p.keyboard.press('Digit7'); await p.keyboard.press('Digit3'); } else await p.keyboard.press('Space');
      await nap(200); const more = await due(); await p.mouse.click(640, 200, {button: 'right'}); await nap(200); const less = await due(); ok('right click takes change or a digit back', less.v < more.v, JSON.stringify([more, less]));
    } else console.log('     (paid exactly, no change to take back)');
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
    ok('cards land in the album', await st(() => Object.values(harbor.state.cards).reduce((a, x) => a + x, 0) >= 7));

    await st(() => { const s = harbor.state; harbor.cards.allKeys().forEach((k, i) => { if (i % 4 === 0) { s.cards[k] = 1; s.seen[k] = 1; } }); });
    await st(() => harbor.ui.openBinder({})); await nap(1500); await shot('binder'); await st(() => harbor.ui.close()); await nap(300);
    await p.mouse.click(640, 300); await p.keyboard.press('Tab'); await nap(900); await shot('phone'); await p.keyboard.press('Tab'); await nap(400);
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
