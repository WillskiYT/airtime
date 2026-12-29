// Lays a flat page onto an object in the shop. The world says where the object's four corners are on screen; this turns that
// into a CSS transform, and hides the join: the page is laid out close to its real size on screen, so its text stays sharp.
const SMALLEST = 0.62;                                                 // below this the text is too small to read, so the page is shown flat
const cross = (a, b, c) => (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Maps the rectangle 0,0 to w,h onto q: four corners, clockwise from the top left.
export function quadMatrix(w, h, q) {
  const [p0, p1, p2, p3] = q, ax = p1.x - p2.x, ay = p1.y - p2.y, bx = p3.x - p2.x, by = p3.y - p2.y, sx = p0.x - p1.x + p2.x - p3.x, sy = p0.y - p1.y + p2.y - p3.y;
  const den = ax * by - bx * ay, g = (sx * by - bx * sy) / den, k = (ax * sy - sx * ay) / den;
  return [(p1.x - p0.x + g * p1.x) / w, (p1.y - p0.y + g * p1.y) / w, 0, g / w, (p3.x - p0.x + k * p3.x) / h, (p3.y - p0.y + k * p3.y) / h, 0, k / h, 0, 0, 1, 0, p0.x, p0.y, 0, 1];
}
// grow: the page keeps its smallest size and is drawn larger on a big screen, instead of getting more room.
export function readable(q, min, vw, vh, grow = false) {
  if (!Array.isArray(q) || q.length !== 4 || !q.every((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y))) return 0;
  for (let i = 0; i < 4; i++) if (cross(q[i], q[(i + 1) % 4], q[(i + 2) % 4]) <= 0) return 0;      // seen from behind, or folded
  if (q.some((p) => p.x < -vw * 0.05 || p.x > vw * 1.05 || p.y < -vh * 0.05 || p.y > vh * 1.05)) return 0;
  const w = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2, h = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2, s = Math.min(grow ? Infinity : 1, w / min[0], h / min[1]);
  return s < SMALLEST ? 0 : s;
}

// p: an open panel with on (the object's name) and min (smallest page in rem). Called every frame.
export function fitPanel(p, world, dt) {
  const box = p.wrap.firstElementChild, f = (p.fit ||= {t: 0, on: false, w: 0, h: 0, last: null});
  if (!box) return;
  f.t += dt;
  let q = null;
  try { q = world.screenQuad?.(p.on) || null; } catch (err) { if (!f.told) { f.told = true; console.warn('No place for', p.on, err.message); } }
  const rem = parseFloat(document.documentElement.style.fontSize) || 16, s = q ? readable(q, [p.min[0] * rem, p.min[1] * rem], innerWidth, innerHeight, p.grow) : 0;
  if (!s) {
    // The camera is still leaning in or the hands are still coming up, so wait a moment before showing the page flat.
    const waiting = !f.on && f.t < 0.7 && typeof world.screenQuad === 'function' && !p.flat;
    p.wrap.style.opacity = waiting ? '0' : '';
    if (f.on || f.styled) { f.on = f.styled = false; f.last = null; p.wrap.classList.remove('fit'); box.style.cssText = p.css || ''; }
    return;
  }
  if (!f.on) { f.on = f.styled = true; p.css = box.style.cssText; p.wrap.classList.add('fit'); p.wrap.style.opacity = ''; }
  const still = f.last && q.every((c, i) => Math.abs(c.x - f.last[i].x) + Math.abs(c.y - f.last[i].y) < 0.4), w = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2 / s, h = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2 / s;
  if (still && f.done && f.scale === s && f.vw === innerWidth) return;
  f.last = q.map((c) => ({x: c.x, y: c.y})); f.scale = s; f.vw = innerWidth; f.done = !!still;
  // The page is only laid out again once the object holds still, because that is the slow part.
  if (!f.w || still && (Math.abs(f.w - w) > 1 || Math.abs(f.h - h) > 1)) { f.w = Math.round(w); f.h = Math.round(h); box.style.width = `${f.w}px`; box.style.height = `${f.h}px`; }
  const flat = Math.abs(q[0].y - q[1].y) + Math.abs(q[3].y - q[2].y) + Math.abs(q[0].x - q[3].x) + Math.abs(q[1].x - q[2].x) < 3;
  box.style.transform = flat ? `translate(${Math.round(q[0].x)}px,${Math.round(q[0].y)}px)${Math.abs(w * s / f.w - 1) > 0.004 ? ` scale(${(w * s / f.w).toFixed(4)},${(h * s / f.h).toFixed(4)})` : ''}`
    : `matrix3d(${quadMatrix(f.w, f.h, q).map((n) => +n.toFixed(9)).join(',')})`;
}

// Where a point in the shop is on screen, or null when it is behind the player.
export function toScreen(cam, x, y, z) {
  const v = cam?.matrixWorldInverse?.elements, p = cam?.projectionMatrix?.elements;
  if (!v || !p) return null;
  const mul = (m, a) => [0, 1, 2, 3].map((r) => m[r] * a[0] + m[r + 4] * a[1] + m[r + 8] * a[2] + m[r + 12] * a[3]), c = mul(p, mul(v, [x, y, z, 1]));
  return c[3] > 0.05 ? {x: (c[0] / c[3] + 1) / 2 * innerWidth, y: (1 - c[1] / c[3]) / 2 * innerHeight} : null;
}
