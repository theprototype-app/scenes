// The shapes the app's primitives cannot make, as three.js BufferGeometry JSON with vertex colours.
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const lin = (h) => [16, 8, 0].map((s) => { const c = ((h >> s) & 255) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const mixc = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => {
	const xi = Math.floor(x), yi = Math.floor(y), u = smooth(0, 1, x - xi), v = smooth(0, 1, y - yi);
	return mix(mix(hash(xi, yi), hash(xi + 1, yi), u), mix(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
};
const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 5, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3 + 9) * 0.17;

class Mesh {
	constructor() { this.p = []; this.c = []; this.i = []; this.t = []; }
	v(x, y, z, col, uv) { this.p.push(x, y, z); this.c.push(...col); this.t.push(...(uv ?? [0, 0])); if (uv) this.uv = true; return this.p.length / 3 - 1; }
	quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
	/** an empty mesh turned and moved, added to this one @param {(p: number[]) => number[]} place */
	add(other, place) {
		const s = this.p.length / 3;
		for (let k = 0; k < other.p.length; k += 3) this.p.push(...place(other.p.slice(k, k + 3)));
		this.c.push(...other.c); this.t.push(...other.t); this.uv ||= other.uv;
		for (const i of other.i) this.i.push(i + s);
		return this;
	}
	/** a box from corner to corner, its top a little lighter */
	box(cx, cy, cz, w, h, d, col, turn = 0) {
		const ca = Math.cos(turn), sa = Math.sin(turn), P = (x, y, z) => [cx + x * ca + z * sa, cy + y, cz - x * sa + z * ca];
		for (const [o, a, b, k] of [[[1, 0, 0], [0, 1, 0], [0, 0, -1], 0.9], [[-1, 0, 0], [0, 1, 0], [0, 0, 1], 0.8], [[0, 1, 0], [0, 0, -1], [1, 0, 0], 1.12], [[0, -1, 0], [0, 0, 1], [1, 0, 0], 0.6], [[0, 0, 1], [0, 1, 0], [1, 0, 0], 1], [[0, 0, -1], [0, 1, 0], [-1, 0, 0], 0.75]]) {
			const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => { const p = [0, 1, 2].map((i) => (o[i] + a[i] * t + b[i] * s) * [w, h, d][i] * 0.5); return this.v(...P(...p), col.map((c) => c * k)); });
			this.quad(...q); this.flat = true;
		}
		return this;
	}
	/** rows x cols grid from fn(u, v) -> [x, y, z, colour, uv?] */
	grid(nu, nv, fn) {
		const s = this.p.length / 3;
		for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) { this.v(...fn(a / nu, b / nv)); }
		for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) { const k = s + a * (nv + 1) + b; this.quad(k, k + 1, k + nv + 2, k + nv + 1); }
		return this;
	}
	json(uuid) {
		const n = new Float64Array(this.p.length);
		const P = (k) => [this.p[k * 3], this.p[k * 3 + 1], this.p[k * 3 + 2]];
		// normals are averaged over points that share a place, so a closed grid has no seam
		// (a mesh with boxes in it keeps the hard edges: points then share only within one face)
		const key = (k) => (this.flat ? k : P(k).map((v) => Math.round(v * 5e3)).join());
		const sum = new Map();
		for (let t = 0; t < this.i.length; t += 3) {
			const [a, b, c] = [P(this.i[t]), P(this.i[t + 1]), P(this.i[t + 2])];
			const u = [0, 1, 2].map((k) => b[k] - a[k]), w = [0, 1, 2].map((k) => c[k] - a[k]);
			const f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
			for (const k of [this.i[t], this.i[t + 1], this.i[t + 2]]) { const id = key(k); const s = sum.get(id) ?? [0, 0, 0]; sum.set(id, s.map((v, j) => v + f[j])); }
		}
		for (let k = 0; k < this.p.length / 3; k++) { const s = sum.get(key(k)) ?? [0, 1, 0]; const l = Math.hypot(...s) || 1; for (let j = 0; j < 3; j++) n[k * 3 + j] = s[j] / l; }
		const r = (a, d) => Array.from(a, (v) => +v.toFixed(d));
		return {
			uuid, type: 'BufferGeometry',
			data: {
				attributes: {
					position: { itemSize: 3, type: 'Float32Array', array: r(this.p, 4), normalized: false },
					normal: { itemSize: 3, type: 'Float32Array', array: r(n, 3), normalized: false },
					color: { itemSize: 3, type: 'Float32Array', array: r(this.c, 3), normalized: false },
					...(this.uv ? { uv: { itemSize: 2, type: 'Float32Array', array: r(this.t, 4), normalized: false } } : {})
				},
				index: { type: 'Uint32Array', array: this.i }
			}
		};
	}
}

/** the height of the path the turtle crawls (the motion script holds the same line) */
const path = (x) => (x < 1 ? 0 : -0.088 * (x - 1));
const SEA_Y = -1.0;

const G = {};
const sandAt = (x, z) => {
	const off = smooth(0.7, 5, Math.abs(z));
	const back = smooth(-2.5, -11, x);
	let y = path(x) + (fbm(x * 0.9, z * 0.9) - 0.5) * 0.16 * (0.12 + off) * (1 - smooth(8, 12, x) * 0.7) + off * 0.12 * (1 - smooth(4, 12, x));
	y += back * (2.2 + fbm(x * 0.35, z * 0.3) * 1.9) + smooth(9, 26, Math.abs(z)) * (1 - smooth(2, 13, x)) * (0.5 + fbm(z * 0.2, x * 0.2) * 1.4);
	const nest = Math.hypot(x, z); // a shallow bowl with a soft rim
	y += -0.24 * Math.exp(-((nest / 0.72) ** 4)) + 0.08 * Math.exp(-(((nest - 1.05) / 0.28) ** 2));
	const wet = smooth(9.3, 11.6, x + (fbm(z * 0.35, 2) - 0.5) * 3.4);
	return [x, y, z, mixc([1, 1, 1], [0.6, 0.52, 0.56], wet * 0.8).map((c) => c * (0.92 + fbm(x * 0.5, z * 0.5) * 0.16)), [x / 2, z / 2]];
};
const side = (v) => { const zz = v * 2 - 1; return Math.sign(zz) * Math.abs(zz) ** 2 * 34; };
/** rows of sand from the dunes to under the sea, close together where the water meets it */
const ROWS = [...Array(30).keys()].map((k) => -16 + k * 0.66).concat([...Array(56).keys()].map((k) => 3.8 + k * 0.2), [...Array(16).keys()].map((k) => 15.2 + k * 0.6));
G.sand = () => new Mesh().grid(ROWS.length - 1, 92, (u, v) => sandAt(ROWS[Math.round(u * (ROWS.length - 1))], side(v)));
/** the same sand between the tide lines: the sheet each wave draws on */
G.swash = () => new Mesh().grid(30, 92, (u, v) => { const [x, y, z] = sandAt(ROWS[54 + Math.round(u * 30)], side(v)); return [x, y, z, [1, 1, 1]]; });
G.shafts = () => {
	const m = new Mesh();
	for (let k = 0; k < 13; k++) { const x = -6 + k * 3.1 + rnd() * 1.6, w = 0.35 + rnd() * 0.9, z = -2.4 - rnd() * 6; m.grid(1, 2, (u, v) => { const c = v === 0.5 ? 1 : 0; return [x + u * 2.6 + (v - 0.5) * w * 1.7 * (1.6 - u * 0.8), -0.5 + u * 6.9, z, [c, c, c]]; }); }
	return m;
};

// ---- the turtle. Its colours are pictures (bake.cjs); the shapes carry where on the picture each point lies
const WHITE = [1, 1, 1];
/** the outline of the shell seen from above: a drop, rounder in front */
const plan = (r, a) => { const c = Math.cos(a), s = Math.sin(a); return [r * 0.37 * c * (c > 0 ? 0.94 : 1.06), r * 0.3 * s * (1 - 0.22 * Math.max(0, -c) ** 2)]; };
G.shell = () => {
	const m = new Mesh();
	m.grid(30, 72, (u, v) => {
		const r = u ** 0.88, a = v * Math.PI * 2, [x, z] = plan(r, a), flare = smooth(0.8, 1, r);
		const y = 0.2 * Math.max(0, 1 - r ** 2.25) ** 0.62 + 0.016 * Math.exp(-((z / 0.035) ** 2)) * (1 - r) + flare * 0.012 * Math.sin(a * 11) - flare * 0.02;
		return [x, y, z, WHITE, [0.5 + r * Math.cos(a) * 0.49, 0.5 + r * Math.sin(a) * 0.49]];
	});
	m.grid(8, 72, (u, v) => { const r = 1 - u, [x, z] = plan(r, v * Math.PI * 2); return [x, -0.02 - 0.075 * Math.sqrt(Math.max(0, 1 - r ** 2.6)), z, WHITE, [0.02 + r * 0.03, 0.02 + v * 0.03]]; });
	return m;
};
/** the forearm-to-tip blade, reaching along +z from the elbow, swept back */
const flipper = (len, wide, sweep, cols = 22) => () => new Mesh().grid(20, cols, (u, v) => {
	const a = v * Math.PI * 2, e = Math.cos(a), w = wide * (0.62 + 0.62 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.1))) * Math.sqrt(Math.max(0, 1 - Math.max(0, (u - 0.62) / 0.38) ** 2.4));
	const th = 0.036 * (1 - u * 0.62), fold = Math.abs(e) ** 1.4;
	return [-sweep * u ** 1.7 + e * w, Math.sin(a) * th * (1 - fold * 0.55) - 0.05 * u * u, u * len, WHITE, [0.04 + u * 0.94, 0.5 + e * 0.5]];
});
G.flipperFront = flipper(0.4, 0.105, 0.17);
G.flipperBack = flipper(0.25, 0.092, 0.08);
/** shoulder to elbow: short, thick and rounded */
G.arm = () => new Mesh().grid(14, 18, (u, v) => {
	const a = v * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - ((u - 0.5) * 2) ** 4));
	return [Math.cos(a) * 0.082 * r, Math.sin(a) * 0.056 * r, -0.06 + u * 0.27, WHITE, [0.1 + u * 0.4, 0.5 + Math.cos(a) * 0.36]];
});
G.head = () => new Mesh().grid(36, 48, (u, v) => {
	const t = u * Math.PI, a = (v - 0.5) * 2 * Math.PI, X = -Math.cos(t), r = Math.sin(t), y = r * Math.cos(a), z = r * Math.sin(a);
	const snout = smooth(0.35, 1, X), cheek = Math.exp(-(((X + 0.1) / 0.55) ** 2)), low = Math.max(0, -y);
	return [X * 0.17 + snout * 0.028, y * (0.142 - snout * 0.03) + (1 - snout) * 0.012 - snout * 0.02 - low * 0.012, z * (0.135 + cheek * 0.012 - snout * 0.03), WHITE, [u, v]];
});
/** neck: from the shell to the head, along +x */
G.neck = () => new Mesh().grid(10, 24, (u, v) => { const a = (v - 0.5) * 2 * Math.PI, r = 0.098 - u * 0.012 + 0.008 * Math.sin(u * 14); return [-0.24 + u * 0.2, r * Math.cos(a) * 0.95 - 0.035 + u * 0.02, r * Math.sin(a) * 1.05, WHITE, [0.2 + u * 0.22, v]]; });
G.tail = () => new Mesh().grid(8, 12, (u, v) => { const a = (v - 0.5) * 2 * Math.PI, r = 0.036 * (1 - u) ** 0.8; return [-u * 0.14, r * Math.cos(a) - u * 0.02, r * Math.sin(a), WHITE, [0.1 + u * 0.6, v]]; });
/** an eye looking along +z, and the lid that sits over its upper third */
G.eye = () => new Mesh().grid(18, 28, (u, v) => { const t = u * Math.PI, a = -v * Math.PI * 2, s = Math.sin(t), q = Math.min(0.5, (t / Math.PI) * 1.02); return [s * Math.cos(a) * 0.056, s * Math.sin(a) * 0.058, Math.cos(t) * 0.044, WHITE, [0.5 + Math.cos(a) * q, 0.5 + Math.sin(a) * q]]; });
G.lid = () => new Mesh().grid(10, 28, (u, v) => { const lift = 0.62 + u * 1.0, a = v * Math.PI, y = Math.sin(lift * 1.0), k = Math.cos(lift * 1.0) * 1.0; return [Math.cos(a) * 0.064 * Math.max(0.05, k) * 1.0 * 1.12, y * 0.066, Math.sin(a) * 0.056 * Math.max(0.05, k) * 1.12, WHITE, [0.35 + u * 0.2, 0.4 + v * 0.2]]; });
/** the lid shut: a cap over the whole front */
G.lidShut = () => new Mesh().grid(10, 28, (u, v) => { const t = u * Math.PI * 0.62, a = v * Math.PI * 2, s = Math.sin(t); return [s * Math.cos(a) * 0.061, s * Math.sin(a) * 0.063, Math.cos(t) * 0.049, WHITE, [0.4 + u * 0.12, 0.42 + v * 0.16]]; });
/** a strip over the crawl; its shader presses the marks into it */
G.tracks = () => new Mesh().grid(80, 12, (u, v) => { const [x, y, z] = sandAt(0.4 + u * 11.4, (v - 0.5) * 1.5); return [x, y, z, [1, 1, 1]]; });
// ---- the egg that hatches: a bowl that stays and seven pieces that come off, all cut from one shape
const EGG = [0.4, 0.62], eggCol = (v, t) => lin(0xf6ead6).map((c, i) => c * (0.9 + noise(v * 40, t * 9) * 0.14) * (i === 2 ? 0.97 : 1));
const tear = (v) => { const k = (((v % 1) + 1) % 1) * 21; return 1.32 + (Math.abs((k % 1) - 0.5) * 2 - 0.5) * (0.16 + 0.14 * hash(Math.floor(k) % 21, 3)); };
const eggPart = (from, to, t0, t1, cols) => new Mesh().grid(12, cols, (u, v) => {
	const a = (from + (to - from) * v) * Math.PI * 2, A = t0(from + (to - from) * v), B = t1(from + (to - from) * v), t = A + (B - A) * u;
	return [Math.sin(t) * Math.cos(a) * EGG[0], Math.cos(t) * EGG[1], Math.sin(t) * Math.sin(a) * EGG[0], eggCol(v * (to - from) + from, t)];
});
const crown = (v) => { const k = (((v % 1) + 1) % 1) * 9; return 0.52 + (Math.abs((k % 1) - 0.5) * 2 - 0.5) * 0.2; };
G.eggBowl = () => eggPart(0, 1, tear, () => Math.PI, 84);
G.eggCrown = () => eggPart(0, 1, () => 0.001, crown, 54);
for (let i = 0; i < 6; i++) G['eggBit' + i] = () => eggPart(i / 6, (i + 1) / 6, crown, tear, 14);
/** a crack: a dark zigzag lying on the shell, from the tear up or down */
for (let i = 0; i < 4; i++) G['crack' + i] = () => new Mesh().grid(9, 1, (u, v) => {
	const a = (i * 0.27 + 0.02) * Math.PI * 2 + (Math.abs(((u * 4.5) % 1) - 0.5) - 0.25) * 0.42, t = (i % 2 ? 1.0 : 1.25) + (u - 0.5) * (0.75 + 0.2 * hash(i, 1)), w = (v - 0.5) * 0.03 * (1 - Math.abs(u - 0.5) * 1.7), k = 1.004;
	return [Math.sin(t) * Math.cos(a + w) * EGG[0] * k, Math.cos(t) * EGG[1] * k, Math.sin(t) * Math.sin(a + w) * EGG[0] * k, lin(0x3a2a22)];
});
G.grass = () => {
	const m = new Mesh();
	for (let k = 0; k < 420; k++) {
		const x = -3.6 - rnd() * 8, z = (rnd() * 2 - 1) * 17;
		if (noise(x * 0.5, z * 0.5) < 0.42 || Math.hypot(x, z) < 4) continue;
		const back = smooth(-2.5, -11, x);
		const y = back * (2.2 + fbm(x * 0.35, z * 0.3) * 1.9) + smooth(9, 26, Math.abs(z)) * (0.5 + fbm(z * 0.2, x * 0.2) * 1.4) + 0.1;
		for (let b = 0; b < 5; b++) {
			const a = rnd() * 6.28, h = 0.45 + rnd() * 0.6, l = 0.1 + rnd() * 0.35, w = 0.018, ca = Math.cos(a), sa = Math.sin(a);
			const c0 = lin(0x40513f), c1 = lin(0x9aa676);
			m.grid(3, 1, (u, v) => [x + ca * l * u * u + sa * w * (v - 0.5) * 2 * (1 - u * 0.9), y - 0.08 + h * u, z + sa * l * u * u - ca * w * (v - 0.5) * 2 * (1 - u * 0.9), mixc(c0, c1, u)]);
		}
	}
	return m;
};
/** the sky's inside: its picture runs once round, the sun at the middle (see SUN in world.cjs) */
G.sky = () => new Mesh().grid(24, 64, (u, v) => { const e = -0.12 + u * (Math.PI / 2 + 0.12), a = (v - 0.5) * 2 * Math.PI + Math.atan2(0.795, 0.6), R = 200; return [Math.cos(e) * Math.cos(a) * R, Math.sin(e) * R, -Math.cos(e) * Math.sin(a) * R, [1, 1, 1], [1 - v, u]]; });
/** the sea all round, so no camera angle finds an edge */
G.dome = () => new Mesh().grid(14, 40, (u, v) => { const a = v * Math.PI * 2, R = 27; return [Math.cos(a) * R, -13 + u * 30, Math.sin(a) * R, [1, 1, 1]]; });
G.seabed = () => new Mesh().grid(110, 50, (u, v) => {
	const x = -26 + u * 90, z = -27 + v * 40;
	const y = (fbm(x * 0.25, z * 0.25) - 0.5) * 1.5 + Math.sin(x * 2.2 + fbm(x, z) * 5) * 0.035 - Math.max(0, x - 10) * 0.12 - Math.max(0, x - 34) * 0.1 + smooth(-6, -17, z) * 0.5 - smooth(3, 13, z) * 1.5;
	return [x, y, z, mixc(lin(0x74b9b4), lin(0x2f7fa0), fbm(x * 0.4, z * 0.4)).map((c) => c * (0.85 + noise(x * 4, z * 4) * 0.25))];
});
/** ribbons of kelp around the origin */
G.kelp = () => {
	const m = new Mesh();
	for (let k = 0; k < 7; k++) {
		const x0 = (rnd() - 0.5) * 1.3, z0 = (rnd() - 0.5) * 0.9, h = 1.8 + rnd() * 2.2, ph = rnd() * 6, w = 0.07 + rnd() * 0.05;
		m.grid(18, 1, (u, v) => {
			const a = u * 2.4 + ph, s = (v - 0.5) * 2 * w * (1 - u ** 3) * (0.6 + 0.4 * Math.abs(Math.sin(u * 16)));
			return [x0 + Math.sin(u * 3.4 + ph) * 0.22 * u + Math.cos(a) * s, u * h, z0 + Math.cos(u * 2.7 + ph) * 0.16 * u + Math.sin(a) * s, mixc(lin(0x1f5b4c), lin(0x8fae4e), u * 0.9)];
		});
	}
	return m;
};
/** nine small fish, all looking along +x */
G.fish = () => {
	const m = new Mesh();
	for (let k = 0; k < 11; k++) {
		const ox = (rnd() - 0.5) * 3.4, oy = (rnd() - 0.5) * 1.2, oz = (rnd() - 0.5) * 1.6, s = 0.7 + rnd() * 0.5;
		m.grid(10, 10, (u, v) => {
			const a = v * 6.283, r = Math.sin(Math.PI * Math.min(1, u * 0.93 + 0.05)) ** 0.8;
			const y = Math.cos(a) * r * 0.055;
			return [ox + (u - 0.5) * 0.3 * s, oy + y * s, oz + Math.sin(a) * r * 0.022 * s, mixc(lin(0xdff3f0), lin(0x3f7f9f), smooth(-0.02, 0.03, y))];
		});
		const t = [[-0.13, 0], [-0.23, 0.06], [-0.2, 0], [-0.23, -0.06]].map(([x, y]) => m.v(ox + x * s, oy + y * s, oz, lin(0x79b3c4)));
		m.quad(...t); m.quad(t[3], t[2], t[1], t[0]);
	}
	return m;
};
/** a raft of drifting golden seaweed hanging from the surface */
G.weed = () => {
	const m = new Mesh();
	for (let k = 0; k < 130; k++) {
		const a = rnd() * 6.28, q = Math.sqrt(rnd()), x = Math.cos(a) * q * 2.1, z = Math.sin(a) * q * 1.3, y = -rnd() * 0.75 * (1 - q * 0.7);
		const b = rnd() * 6.28, t = (rnd() - 0.5) * 2, l = 0.2 + rnd() * 0.22, w = 0.035 + rnd() * 0.03, c = mixc(lin(0x8a6a1f), lin(0xe0b450), rnd());
		m.grid(3, 1, (u, v) => [x + Math.cos(b) * l * u, y + t * l * u * 0.8, z + Math.sin(b) * l * u + (v - 0.5) * 2 * w * Math.sin(Math.PI * (u * 0.9 + 0.08)), c]);
		if (k % 3 === 0) m.grid(6, 8, (u, v) => { const p = u * Math.PI, r = 0.034; return [x + Math.sin(p) * Math.cos(v * 6.283) * r, y + 0.03 + Math.cos(p) * r, z + Math.sin(p) * Math.sin(v * 6.283) * r, lin(0xf0c867)]; });
	}
	return m;
};
G.bubbles = () => {
	const m = new Mesh();
	for (let k = 0; k < 46; k++) {
		const x = (rnd() - 0.5) * 16, y = rnd() * 7, z = -5 + rnd() * 6.5, r = 0.012 + rnd() ** 2 * 0.05;
		m.grid(6, 8, (u, v) => { const p = u * Math.PI; return [x + Math.sin(p) * Math.cos(v * 6.283) * r, y + Math.cos(p) * r, z + Math.sin(p) * Math.sin(v * 6.283) * r, [0.8, 0.95, 1]]; });
	}
	return m;
};
G.pebbles = () => {
	const m = new Mesh();
	for (let k = 0; k < 70; k++) {
		const x = -1.5 + rnd() * 13, z = (0.75 + rnd() ** 1.6 * 7) * (rnd() < 0.5 ? -1 : 1), r = 0.03 + rnd() ** 3 * 0.14, a = rnd() * 6;
		const c = mixc(lin(0x8c8580), lin(0xe8dccb), rnd());
		if (x < 4 && z < 0) continue; // nothing right behind the nest, where it would sit on the egg's outline
		const y = path(x) + smooth(0.7, 5, Math.abs(z)) * 0.12 * (1 - smooth(4, 12, x));
		m.grid(7, 10, (u, v) => { const p = u * Math.PI, q = v * 6.283 + a, l = 1 + 0.25 * Math.sin(q * 2 + k); return [x + Math.sin(p) * Math.cos(q) * r * l, y + Math.cos(p) * r * 0.55, z + Math.sin(p) * Math.sin(q) * r * 0.85, c]; });
	}
	return m;
};
module.exports = { G, SEA_Y, Mesh, mix, clamp, smooth, lin, mixc, noise, fbm, rnd, sandAt, path };
