// Instanced drawing. Pool = long-lived items with handles (stock, furniture). Stream = rewritten every frame (people, sprites).
import * as THREE from 'three';

const shell = (src) => {                                    // same GPU buffers, separate per-instance attributes
  const g = new THREE.BufferGeometry();
  for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
  g.setIndex(src.index); g.boundingSphere = src.boundingSphere; g.boundingBox = src.boundingBox;
  return g;
};
const NO_CELL = [0, 0, 1, 1];

class Base {
  constructor(parent, geometry, material, {cap = 16, order = 0, sphere = null, name = '', cast = false} = {}) {
    Object.assign(this, {parent, source: geometry, material, order, sphere, name, cast, n: 0, lo: Infinity, hi: -1});
    this.cell = 'CELL' in (material.defines || {});
    this._make(cap);
  }
  _make(cap) {
    const old = this.mesh, g = shell(this.source);
    const mesh = new THREE.InstancedMesh(g, this.material, cap);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
    this.extra = [];
    const attr = (name, size, fill) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * size).fill(fill), size); g.setAttribute(name, a); this.extra.push(a); return a; };
    this.aCell = this.cell ? attr('aCell', 4, 1) : null;
    if (old) {
      mesh.instanceMatrix.array.set(old.instanceMatrix.array); mesh.instanceColor.array.set(old.instanceColor.array);
      if (this.cell) this.aCell.array.set(old.geometry.attributes.aCell.array);
      this.parent.remove(old); old.geometry.dispose(); old.dispose();
    }
    for (const a of [mesh.instanceMatrix, mesh.instanceColor, ...this.extra]) a.setUsage(THREE.DynamicDrawUsage);
    mesh.boundingSphere = this.sphere; mesh.frustumCulled = !!this.sphere; mesh.renderOrder = this.order; mesh.name = this.name; if (this.cast) mesh.layers.enable(1);                    // seen by the shadow cameras, see light.js
    this.cap = cap; this.mesh = mesh; this._sync(); this.parent.add(mesh);
  }
  _touch(i) { if (i < this.lo) this.lo = i; if (i > this.hi) this.hi = i; }
  _sync() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; }
  _write(i, m, color, tintB, cell) {
    if (m) m.toArray(this.mesh.instanceMatrix.array, i * 16);
    if (color) this.mesh.instanceColor.array.set(color, i * 3);
    if (this.cell && cell) this.aCell.array.set(cell, i * 4);
    this._touch(i);
  }
  flush() {
    if (this.hi < 0) return;
    const a = this.lo, k = this.hi - this.lo + 1;
    for (const at of [this.mesh.instanceMatrix, this.mesh.instanceColor, ...this.extra]) { at.addUpdateRange(a * at.itemSize, k * at.itemSize); at.needsUpdate = true; }
    this.lo = Infinity; this.hi = -1; this._sync();
  }
  setSphere(s) { this.sphere = s; this.mesh.boundingSphere = s; this.mesh.frustumCulled = !!s; }
}

export class Pool extends Base {
  constructor(...a) { super(...a); this.items = []; }
  add(matrix, {color, tintB, cell} = {}) {
    if (this.n === this.cap) this._make(this.cap * 2);
    const h = {i: this.n, pool: this};
    this.items[this.n++] = h;
    this._write(h.i, matrix, color || [1, 1, 1], tintB, cell || NO_CELL);
    this._sync();
    return h;
  }
  set(h, matrix) { this._write(h.i, matrix); }
  free(h) {                                                 // last item moves into the hole
    const last = --this.n, i = h.i;
    if (i !== last) {
      const it = this.items[last];
      for (const at of [this.mesh.instanceMatrix, this.mesh.instanceColor, ...this.extra]) at.array.copyWithin(i * at.itemSize, last * at.itemSize, (last + 1) * at.itemSize);
      it.i = i; this.items[i] = it; this._touch(i);
    }
    this.items.length = last; h.i = -1; this._sync();
  }
}

export class Stream extends Base {
  begin() { this.n = 0; }
  push(matrix, color, tintB, cell) {
    if (this.n === this.cap) this._make(this.cap * 2);
    this._write(this.n++, matrix, color, tintB, cell || NO_CELL);
  }
  end() { this.flush(); this._sync(); }
}

export class Sprites {
  constructor(parent, material, {cap = 64, order = 5, name = 'sprites'} = {}) { Object.assign(this, {parent, material, order, name}); this._make(cap); this.n = 0; }
  _make(cap) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1), old = this.mesh;
    g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setIndex(q.index);
    this.attrs = [['aPos', 4], ['aCell', 4], ['aCol', 4], ['aMode', 3]].map(([k, s]) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * s), s);
      if (old) a.array.set(old.geometry.attributes[k].array);
      a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a);
      return a;
    });
    if (old) { this.parent.remove(old); old.geometry.dispose(); }
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = this.order; this.mesh.name = this.name;
    g.instanceCount = 0; this.cap = cap; this.parent.add(this.mesh);
  }
  begin() { this.n = 0; }
  push(x, y, z, size, cell, r, g, b, a, flat = 0, aspect = 1, turn = 0) {
    if (this.n === this.cap) this._make(this.cap * 2);
    const i = this.n++, [P, C, K, M] = this.attrs, j = i * 4;
    P.array[j] = x; P.array[j + 1] = y; P.array[j + 2] = z; P.array[j + 3] = size;
    C.array[j] = cell[0]; C.array[j + 1] = cell[1]; C.array[j + 2] = cell[2]; C.array[j + 3] = cell[3];
    K.array[j] = r; K.array[j + 1] = g; K.array[j + 2] = b; K.array[j + 3] = a;
    M.array[i * 3] = flat; M.array[i * 3 + 1] = aspect; M.array[i * 3 + 2] = turn;
  }
  end() {
    for (const a of this.attrs) { a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
    this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0;
  }
}
