// A very small virtual DOM. Panels describe themselves from state and are patched in place, so focus, scroll and
// slider drags survive a redraw. Strings always become text nodes, which is what keeps player-typed names safe.
const NONE = {none: true};
const tags = new Map();
function parseTag(s) {
  let t = tags.get(s);
  if (!t) { const [name, ...cls] = s.split('.'); tags.set(s, t = {name: name || 'div', cls: cls.join(' ')}); }
  return t;
}
const norm = (k) => (k == null || k === false || k === true ? NONE : typeof k === 'object' ? k : {text: String(k)});
export function h(tag, props, ...kids) {
  return {tag, props: props || {}, key: props?.key, kids: kids.flat(Infinity).map(norm)};
}

const dispatch = function (e) { return this.__on[e.type]?.call(this, e); };
const LIVE = new Set(['checked', 'scrollTop']);                    // compared with the element, because the user changes them
const SKIP = new Set(['key', 'class', 'html', 'draw', 'use', 'value']);

function setProp(el, k, v, old) {
  if (k.startsWith('on')) {
    const type = k.slice(2);
    el.__on ||= {};
    if (!(type in el.__on)) el.addEventListener(type, dispatch);
    el.__on[type] = v || null;
  } else if (k === 'style') {
    for (const p in old || {}) if (!(p in (v || {}))) el.style.removeProperty(p);
    for (const p in v || {}) if (!old || old[p] !== v[p]) el.style.setProperty(p, v[p]);
  } else if (LIVE.has(k)) { if (el[k] !== v) el[k] = v; }
  else if (k === 'disabled') el.disabled = !!v;
  else if (v == null || v === false) el.removeAttribute(k);
  else el.setAttribute(k, v === true ? '' : v);
}
function patchEl(el, v, old) {
  const p = v.props, o = old?.props || {}, cls = [parseTag(v.tag).cls, p.class].filter(Boolean).join(' ');
  if (el.className !== cls) el.className = cls;
  for (const k in o) if (!(k in p) && !SKIP.has(k)) setProp(el, k, null, o[k]);
  for (const k in p) if (!SKIP.has(k) && (p[k] !== o[k] || LIVE.has(k))) setProp(el, k, p[k], o[k]);
  if ('html' in p) { if (el.__html !== p.html) { el.__html = p.html; el.innerHTML = p.html; } }
  else patchKids(el, v.kids);
  if ('value' in p && el.value !== String(p.value)) el.value = p.value;      // last: a range needs its min and max first
  if (p.draw && el.__draw !== p.draw[0]) { el.__draw = p.draw[0]; p.draw[1](el); }
  if (p.use) p.use(el, !old);
}
function patchKids(el, kids) {
  const old = el.__kids || [], keyed = new Map(), free = [], next = [];
  for (const o of old) (o.v.key != null ? keyed.set(o.v.key, o) : free.push(o));
  let i = 0;
  for (const v of kids) {
    let o = null;
    if (v.key != null) { o = keyed.get(v.key) || null; if (o && o.v.tag === v.tag) keyed.delete(v.key); else o = null; }
    else {
      o = free[i++] || null;
      if (o && (o.v.none || v.none || o.v.tag !== v.tag)) { if (o.node) o.node.remove(); o = null; }
    }
    if (v.none) { next.push({v, node: null}); continue; }
    if ('text' in v) {
      if (o) { if (o.v.text !== v.text) o.node.data = v.text; next.push({v, node: o.node}); }
      else next.push({v, node: document.createTextNode(v.text)});
      continue;
    }
    const node = o ? o.node : document.createElement(parseTag(v.tag).name);
    patchEl(node, v, o?.v);
    next.push({v, node});
  }
  for (const o of keyed.values()) o.node?.remove();
  for (; i < free.length; i++) free[i].node?.remove();
  let at = el.firstChild;
  for (const n of next) {
    if (!n.node) continue;
    if (n.node === at) at = at.nextSibling; else el.insertBefore(n.node, at);
  }
  el.__kids = next;
}
export const render = (el, ...kids) => patchKids(el, kids.flat(Infinity).map(norm));

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const pct = (v) => `${Math.round(v * 100)}%`;
export const signed = (v) => `${v > 0.5 ? '+' : v < -0.5 ? '-' : ''}${Math.abs(Math.round(v))}%`;
export const plural = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
export const clockText = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.floor(m) % 60).padStart(2, '0')}`;
// "12.5", "$1,204" and "12,50" all read as money. Returns cents, or null when it is not a number.
export function parseMoney(text) {
  let s = String(text).replace(/[^\d.,-]/g, '');
  if (/,\d{1,2}$/.test(s) && !s.includes('.')) s = s.replace(/,(\d{1,2})$/, '.$1');
  const n = parseFloat(s.replace(/,/g, ''));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}
// Copies a cached canvas (cards, product pictures) into one this page owns, because a cached one can only sit in one place.
export function blit(source, el, w, hgt) {
  el.width = w; el.height = hgt;
  if (!source) return;
  const g = el.getContext('2d'), k = Math.min(w / source.width, hgt / source.height), dw = source.width * k, dh = source.height * k;
  g.imageSmoothingQuality = 'high';
  g.drawImage(source, (w - dw) / 2, (hgt - dh) / 2, dw, dh);
}
