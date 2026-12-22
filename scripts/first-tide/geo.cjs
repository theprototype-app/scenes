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
	constructor() { this.p = []; this.c = []; this.i = []; }
	v(x, y, z, col) { this.p.push(x, y, z); this.c.push(...col); return this.p.length / 3 - 1; }
	quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
	/** rows x cols grid from fn(u, v) -> [x, y, z, colour] */
	grid(nu, nv, fn) {
		const s = this.p.length / 3;
		for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) { const [x, y, z, col] = fn(a / nu, b / nv); this.v(x, y, z, col); }
		for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) { const k = s + a * (nv + 1) + b; this.quad(k, k + 1, k + nv + 2, k + nv + 1); }
		return this;
	}
	json(uuid) {
		const n = new Float64Array(this.p.length);
		const P = (k) => [this.p[k * 3], this.p[k * 3 + 1], this.p[k * 3 + 2]];
		// normals are averaged over points that share a place, so a closed grid has no seam
		const key = (k) => P(k).map((v) => Math.round(v * 5e3)).join();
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
					color: { itemSize: 3, type: 'Float32Array', array: r(this.c, 3), normalized: false }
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
	y += -0.2 * Math.exp(-((nest / 0.62) ** 4)) + 0.07 * Math.exp(-(((nest - 0.95) / 0.28) ** 2));
	const wet = smooth(9.3, 11.6, x + (fbm(z * 0.35, 2) - 0.5) * 3.4);
	const grain = 0.9 + noise(x * 6, z * 6) * 0.2;
	return [x, y, z, mixc(mixc(lin(0xd9bf98), lin(0xc7a781), fbm(x * 0.5, z * 0.5)), lin(0x5f5a61), wet * 0.85).map((c) => c * grain)];
};
const side = (v) => { const zz = v * 2 - 1; return Math.sign(zz) * Math.abs(zz) ** 2 * 34; };
/** rows of sand from the dunes to under the sea, close together where the water meets it */
const ROWS = [...Array(38).keys()].map((k) => -16 + k * 0.52).concat([...Array(70).keys()].map((k) => 3.8 + k * 0.16), [...Array(16).keys()].map((k) => 15.2 + k * 0.6));
G.sand = () => new Mesh().grid(ROWS.length - 1, 130, (u, v) => sandAt(ROWS[Math.round(u * (ROWS.length - 1))], side(v)));
/** the same sand between the tide lines: the sheet each wave draws on */
G.swash = () => new Mesh().grid(38, 130, (u, v) => { const [x, y, z] = sandAt(ROWS[68 + Math.round(u * 38)], side(v)); return [x, y, z, [1, 1, 1]]; });
G.shafts = () => {
	const m = new Mesh();
	for (let k = 0; k < 13; k++) { const x = -6 + k * 3.1 + rnd() * 1.6, w = 0.35 + rnd() * 0.9, z = -2.4 - rnd() * 6; m.grid(1, 2, (u, v) => { const c = v === 0.5 ? 1 : 0; return [x + u * 2.6 + (v - 0.5) * w * 1.7 * (1.6 - u * 0.8), -0.5 + u * 6.9, z, [c, c, c]]; }); }
	return m;
};

// the shell: a teardrop dome; scutes are the cells of a few seed points, their edges drawn darker
G.shell = () => {
	const seeds = [[-0.27, 0], [-0.13, 0], [0.01, 0], [0.15, 0], [0.27, 0]];
	for (const s of [-1, 1]) seeds.push([-0.2, s * 0.13], [-0.06, s * 0.17], [0.09, s * 0.17], [0.22, s * 0.13]);
	const m = new Mesh();
	const place = (r, a) => {
		const c = Math.cos(a), s = Math.sin(a);
		return [r * 0.36 * c * (c > 0 ? 0.95 : 1.05), r * 0.28 * s * (1 - 0.2 * Math.max(0, -c) ** 2)];
	};
	m.grid(26, 64, (u, v) => {
		const r = u ** 0.9, a = v * Math.PI * 2, [x, z] = place(r, a);
		const d = seeds.map(([sx, sz]) => Math.hypot(x - sx, z - sz)).sort((p, q) => p - q);
		const edge = 1 - smooth(0.004, 0.024, d[1] - d[0]);
		const rim = smooth(0.86, 0.93, r);
		const y = 0.17 * Math.sqrt(Math.max(0, 1 - r ** 2.3)) + (1 - rim) * (0.012 - edge * 0.014) + 0.012 * Math.exp(-((z / 0.03) ** 2)) * (1 - rim);
		const col = mixc(mixc(lin(0x4d6b6d), lin(0x74938a), smooth(0.09, 0, d[0])), lin(0x243a42), edge * 0.85);
		return [x, y, z, mixc(col, lin(0xf0e6cf), rim)];
	});
	m.grid(8, 64, (u, v) => { const r = 1 - u, [x, z] = place(r, v * Math.PI * 2); return [x, -0.055 * Math.sqrt(1 - r * r), z, lin(0xf2e4c4)]; });
	return m;
};
/** a flipper reaching out along +z, swept back along -x; it hangs on its shoulder at the origin */
const flipper = (len, wide, sweep) => () => {
	const m = new Mesh();
	m.grid(14, 16, (u, v) => {
		const a = v * Math.PI * 2, w = wide * (0.55 + 0.75 * Math.sin(Math.PI * Math.min(1, u * 0.86 + 0.12))) * (1 - smooth(0.72, 1, u) * 0.92);
		const cx = -sweep * u * u, th = 0.034 * (1 - u * 0.7), droop = -0.055 * u * u;
		const e = Math.cos(a);
		const pale = smooth(0.62, 0.95, Math.abs(e));
		const spots = noise(u * 9 + 3, e * 2.4 + 8) > 0.5 ? 1 : 0;
		return [cx + e * w, Math.sin(a) * th + droop, u * len, mixc(mixc(lin(0x39545b), lin(0x5f8280), spots * 0.6), lin(0xf0e6cf), pale)];
	});
	return m;
};
G.flipperFront = flipper(0.35, 0.098, 0.15); // from the elbow out
G.flipperBack = flipper(0.23, 0.088, 0.09);
/** shoulder to elbow: short, thick and rounded */
G.arm = () => new Mesh().grid(12, 16, (u, v) => {
	const a = v * Math.PI * 2, r = Math.sqrt(Math.max(0, 1 - ((u - 0.5) * 2) ** 4)), e = Math.cos(a);
	return [e * 0.072 * r, Math.sin(a) * 0.046 * r, -0.05 + u * 0.24, mixc(mixc(lin(0x39545b), lin(0x5f8280), noise(u * 5, e * 2 + 4) > 0.5 ? 0.6 : 0), lin(0xf0e6cf), smooth(0.8, 1, Math.abs(e)) * 0.6)];
});
/** a strip over the crawl; its shader presses the marks into it */
G.tracks = () => new Mesh().grid(80, 12, (u, v) => { const [x, y, z] = sandAt(0.4 + u * 11.4, (v - 0.5) * 1.5); return [x, y, z, [1, 1, 1]]; });
G.head = () => new Mesh().grid(20, 24, (u, v) => {
	const t = u * Math.PI, a = v * Math.PI * 2;
	const x = -Math.cos(t), r = Math.sin(t);
	const y = r * Math.cos(a), z = r * Math.sin(a);
	const beak = smooth(0.55, 1, x);
	const plate = noise(x * 7 + 4, z * 7 + 4 + y * 3) > 0.52 ? 1 : 0;
	const col = mixc(mixc(lin(0x3f5c62), lin(0x6b8f8a), plate * 0.5), lin(0xf0e6cf), smooth(0.05, -0.35, y));
	return [x * 0.125 + beak * 0.012, y * 0.098 * (1 - beak * 0.22) - beak * 0.012, z * 0.1 * (1 - beak * 0.25), col];
});
/** half an egg with a torn edge; the two halves fit */
const egg = (top) => () => new Mesh().grid(16, 40, (u, v) => {
	const a = v * Math.PI * 2, k = v * 13;
	const zig = Math.abs((k % 1) - 0.5) * 2;
	const tear = 0.1 + (zig - 0.5) * (0.24 + 0.16 * hash(Math.floor(k) % 13, 3)) * 0.9;
	const edge = Math.PI / 2 - tear;
	const t = top ? u * edge : edge + u * (Math.PI - edge);
	const r = 0.27, y = Math.cos(t);
	const col = lin(0xf3e9d8).map((c) => c * (0.93 + noise(v * 30, t * 6) * 0.1));
	const x = Math.sin(t) * Math.cos(a) * r, z = Math.sin(t) * Math.sin(a) * r;
	return top ? [z, y * r * 1.1, x, col] : [z, y * r * 1.1, x, col];
});
G.eggTop = egg(true);
G.eggLow = egg(false);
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
G.stars = () => {
	const m = new Mesh();
	for (let k = 0; k < 520; k++) {
		const a = rnd() * 6.283, e = 0.09 + rnd() ** 0.8 * 1.35, R = 170;
		const d = [Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)];
		// fewer and fainter over the dawn (+x)
		const dawn = clamp(d[0] * 1.2 + 0.25) * (1 - smooth(0.12, 0.7, e));
		if (rnd() < dawn) continue;
		const s = (0.13 + rnd() ** 4 * 0.42) * (1 - dawn * 0.5), c = mixc(lin(0xffffff), lin(rnd() < 0.5 ? 0xbcd4ff : 0xffe2c0), rnd()).map((v) => v * mix(0.5, 1, rnd()));
		const p = d.map((v) => v * R), u = [-Math.sin(a), 0, Math.cos(a)], w = [d[1] * u[2], d[2] * u[0] - d[0] * u[2], -d[1] * u[0]];
		const q = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([i, j]) => m.v(...[0, 1, 2].map((n) => p[n] + (u[n] * i + w[n] * j) * s), c));
		m.quad(...q);
	}
	return m;
};
/** the sky's inside, coloured by its shader */
G.sky = () => new Mesh().grid(20, 40, (u, v) => { const e = -0.25 + u * (Math.PI / 2 + 0.25), a = v * 6.2832, R = 200; return [Math.cos(e) * Math.cos(a) * R, Math.sin(e) * R, Math.cos(e) * Math.sin(a) * R, [1, 1, 1]]; });
G.seabed = () => new Mesh().grid(90, 34, (u, v) => {
	const x = -14 + u * 62, z = -17 + v * 23;
	const y = (fbm(x * 0.25, z * 0.25) - 0.5) * 1.5 + Math.sin(x * 2.2 + fbm(x, z) * 5) * 0.035 - smooth(10, 46, x) * 5 + smooth(-6, -17, z) * 0.7;
	return [x, y, z, mixc(lin(0x4f9aa0), lin(0x2b6f86), fbm(x * 0.4, z * 0.4)).map((c) => c * (0.85 + noise(x * 4, z * 4) * 0.25))];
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
G.coral = () => {
	const m = new Mesh();
	const branch = (x, y, z, dx, dy, dz, l, r, n, col) => {
		m.grid(4, 7, (u, v) => { const a = v * 6.283, rr = r * (1 - u * 0.35); return [x + dx * l * u + Math.cos(a) * rr, y + dy * l * u, z + dz * l * u + Math.sin(a) * rr, mixc(col, lin(0xffe7d0), n === 0 ? u * 0.7 : 0.05)]; });
		if (!n) return;
		for (let k = 0; k < 3; k++) { const a = rnd() * 6.28, t = 0.45 + rnd() * 0.4, d = [dx + Math.cos(a) * t, dy * 0.9, dz + Math.sin(a) * t], q = Math.hypot(...d); branch(x + dx * l * 0.94, y + dy * l * 0.94, z + dz * l * 0.94, d[0] / q, d[1] / q, d[2] / q, l * 0.72, r * 0.66, n - 1, col); }
	};
	for (let k = 0; k < 4; k++) branch((rnd() - 0.5) * 0.9, 0, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.4, 1, 0, 0.32 + rnd() * 0.14, 0.055, 2, lin([0xe07a6b, 0xe6a15a, 0xb979b8, 0xe07a6b][k]));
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
	for (let k = 0; k < 230; k++) {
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
module.exports = { G, SEA_Y };
