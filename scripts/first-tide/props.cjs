// The rest of the world, as shapes with colours in their points: birds, crabs, plants, the coast, the reef.
// geo.cjs has the turtle, the egg, the sand and the tools used here.
const { G, Mesh, mix, clamp, smooth, lin, mixc, noise, fbm, rnd, sandAt } = require('./geo.cjs');
const TAU = Math.PI * 2;
/** a tube along points, `r(u)` thick */
const tube = (m, pts, r, col, sides = 8, uvs) => {
	const at = (u) => { const k = Math.min(pts.length - 2, Math.floor(u * (pts.length - 1))), f = u * (pts.length - 1) - k; return [0, 1, 2].map((i) => mix(pts[k][i], pts[k + 1][i], f)); };
	return m.grid(pts.length * 2, sides, (u, v) => {
		const p = at(u), q = at(Math.min(1, u + 0.02)), o = at(Math.max(0, u - 0.02)), d = q.map((x, i) => x - o[i]), l = Math.hypot(...d) || 1, t = d.map((x) => x / l);
		const s = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], a = [t[1] * s[2] - t[2] * s[1], t[2] * s[0] - t[0] * s[2], t[0] * s[1] - t[1] * s[0]], n = Math.hypot(...a), A = a.map((x) => x / n), B = [t[1] * A[2] - t[2] * A[1], t[2] * A[0] - t[0] * A[2], t[0] * A[1] - t[1] * A[0]];
		const g = -v * TAU, rr = r(u); // round the other way: faces look out
		return [...p.map((x, i) => x + (A[i] * Math.cos(g) + B[i] * Math.sin(g)) * rr), typeof col === 'function' ? col(u, v) : col];
	});
};
/** a flat leaf from the origin: `len` along +x, bending down, `w(u)` half as wide; two-sided by its material */
const leaf = (m, [x, y, z], turn, rise, len, w, bend, c0, c1, n = 7) => m.grid(n, 2, (u, v) => {
	const s = (v - 0.5) * 2, f = len * u, h = Math.sin(rise) * f - bend * u * u, d = Math.cos(rise) * f, W = w(u);
	return [x + Math.cos(turn) * d - Math.sin(turn) * s * W, y + h - Math.abs(s) * W * 0.35, z + Math.sin(turn) * d + Math.cos(turn) * s * W, mixc(c0, c1, u * 0.75 + Math.abs(s) * 0.25)];
});
const blob = (m, [x, y, z], [a, b, c], col, nu = 10, nv = 14) => m.grid(nu, nv, (u, v) => { const t = u * Math.PI, g = v * TAU; return [x + Math.sin(t) * Math.cos(g) * a, y + Math.cos(t) * b, z + Math.sin(t) * Math.sin(g) * c, typeof col === 'function' ? col(u, v) : col]; });

// ---- plants (what shows while the pack's own models load, and where they cannot)
const GREEN = lin(0x2e7d3a), LIME = lin(0x9ccc55), DARK = lin(0x12402c);
G.palm = () => {
	const m = new Mesh(), P = Array.from({ length: 8 }, (_, i) => [Math.sin(i / 7 * 1.1) * 1.1, i / 7 * 5.4, 0]);
	tube(m, P, (u) => 0.2 - u * 0.09 + 0.012 * Math.sin(u * 70), (u) => mixc(lin(0x6b4a35), lin(0xa98060), 0.5 + 0.5 * Math.sin(u * 70)));
	const top = P[7];
	for (let i = 0; i < 13; i++) { const a = i * 2.4, l = 2 + rnd() * 0.7, r = 0.55 - (i / 13) * 0.75; for (const s of [-1, 1]) m.grid(12, 1, (u, v) => { const d = l * u, w = (v ? 1 : 0) * 0.42 * Math.sin(Math.PI * Math.min(1, u + 0.08)) * (0.72 + 0.28 * Math.abs(Math.sin(u * 40))), y = Math.sin(r) * d - 1.15 * u * u - w * 0.55; return [top[0] + Math.cos(a) * d * Math.cos(r) - Math.sin(a) * w * s, top[1] + y, top[2] + Math.sin(a) * d * Math.cos(r) + Math.cos(a) * w * s, mixc(DARK, mixc(GREEN, LIME, u), 0.35 + v * 0.6)]; }); }
	return m;
};
G.fern = () => { const m = new Mesh(); for (let i = 0; i < 13; i++) leaf(m, [0, 0, 0], i * 2.4, 1.15 - (i % 4) * 0.2, 0.62 + rnd() * 0.3, (u) => 0.075 * Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.06)), 0.34, DARK, mixc(GREEN, LIME, 0.6)); return m; };
/** broad leaves and three pink flowers, for the corners of the picture */
G.hibiscus = () => {
	const m = new Mesh();
	for (let i = 0; i < 17; i++) leaf(m, [(rnd() - 0.5) * 0.3, rnd() * 0.25, (rnd() - 0.5) * 0.3], i * 2.4, 0.4 + rnd() * 0.8, 0.45 + rnd() * 0.35, (u) => 0.13 * Math.sin(Math.PI * Math.min(1, u * 0.95 + 0.05)) ** 0.8, 0.16, DARK, mixc(GREEN, LIME, rnd() * 0.8), 6);
	for (const [x, y, z, t] of [[0.26, 0.52, 0.2, 0], [-0.24, 0.42, 0.3, 1], [0.02, 0.7, -0.1, 2]]) {
		for (let p = 0; p < 5; p++) leaf(m, [x, y, z], p * 1.2566 + t, 0.62, 0.17, (u) => 0.075 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.12)), 0.05, lin(0xb3123f), lin(0xff7f8e), 5);
		tube(m, [[x, y, z], [x + 0.02, y + 0.08, z + 0.02], [x + 0.05, y + 0.14, z + 0.05]], () => 0.008, lin(0xffd75e), 5);
	}
	return m;
};
G.rock = () => new Mesh().grid(16, 24, (u, v) => { const t = u * Math.PI, a = v * TAU, d = [Math.sin(t) * Math.cos(a), Math.cos(t), Math.sin(t) * Math.sin(a)], k = 0.78 + Math.round(fbm(d[0] * 1.7 + 5, d[1] * 1.7 + d[2] * 1.3 + 5) * 6) / 6 * 0.42; return [d[0] * k, Math.max(-0.3, d[1] * k * 0.8), d[2] * k, mixc(lin(0x5b5560), lin(0xb09a8c), clamp(d[1] * 0.6 + fbm(d[0] * 5, d[2] * 5 + d[1] * 5) * 0.6))]; });

// ---- animals
/** a gull looking along +x; the wings hang on their shoulders so they can beat */
G.gull = () => {
	const m = new Mesh(), white = lin(0xf7f4ee), grey = lin(0x9aa6b4);
	blob(m, [0, 0, 0], [0.42, 0.13, 0.13], (u, v) => mixc(white, grey, smooth(0.2, 0.32, v) * smooth(0.8, 0.68, v) * 0)), blob(m, [0.4, 0.07, 0], [0.13, 0.1, 0.095], white);
	tube(m, [[0.5, 0.06, 0], [0.58, 0.05, 0], [0.65, 0.02, 0]], (u) => 0.026 * (1 - u * 0.75), lin(0xf0a92e), 6);
	for (const s of [-1, 1]) { blob(m, [0.45, 0.1, s * 0.08], [0.018, 0.018, 0.01], lin(0x101010), 5, 6); leaf(m, [-0.34, 0.01, s * 0.03], Math.PI + s * 0.18, 0.05, 0.28, (u) => 0.05 + u * 0.05, 0, white, white, 3); }
	return m;
};
G.wing = () => new Mesh().grid(12, 3, (u, v) => { const chord = 0.2 * (1 - u ** 2.2 * 0.85), y = 0.13 * Math.sin(u * 2.6) - 0.05 * u; return [0.1 - v * chord * 1.25 - u * u * 0.22, y - v * 0.015, u * 0.86, mixc(mixc(lin(0xaeb9c6), lin(0xe9edf0), v), lin(0x22242a), smooth(0.8, 0.88, u))]; });
G.feather = () => { const m = new Mesh(); leaf(m, [-0.12, 0, 0], 0, 0.05, 0.26, (u) => 0.032 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.1)), 0.03, lin(0xe8edf2), lin(0x9fb0c2), 6); return m; };
/** a dark soft disc; its shader fades the edge */
G.disc = () => new Mesh().grid(8, 32, (u, v) => [Math.cos(v * TAU) * u, 0, -Math.sin(v * TAU) * u, [1 - u, 1 - u, 1 - u]]);
G.crab = () => {
	const m = new Mesh(), red = lin(0xe8562f), pale = lin(0xf6b48a);
	blob(m, [0, 0.07, 0], [0.095, 0.05, 0.13], (u) => mixc(red, pale, smooth(0.5, 0.9, u)));
	for (const s of [-1, 1]) {
		for (let i = 0; i < 3; i++) { const x = -0.05 + i * 0.04; tube(m, [[x, 0.06, s * 0.1], [x + (i - 1) * 0.03, 0.115, s * 0.19], [x + (i - 1) * 0.06, 0, s * 0.27]], (u) => 0.013 * (1 - u * 0.6), red, 5); }
		tube(m, [[0.07, 0.07, s * 0.09], [0.15, 0.09, s * 0.15], [0.19, 0.12, s * 0.12]], () => 0.017, red, 6);
		blob(m, [0.22, 0.13, s * 0.1], [0.05, 0.03, 0.03], pale, 6, 8);
		tube(m, [[0.08, 0.1, s * 0.035], [0.1, 0.16, s * 0.045]], () => 0.007, pale, 5); blob(m, [0.1, 0.17, s * 0.045], [0.016, 0.018, 0.016], lin(0x140f10), 6, 8);
	}
	return m;
};
/** another hatchling, small in the picture: one simple shape */
G.sibling = () => {
	const m = new Mesh(), shell = lin(0x3f6f70), skin = lin(0x5f9a90), pale = lin(0xf0dfb2);
	m.grid(8, 18, (u, v) => { const a = v * TAU, r = u; return [r * 0.37 * Math.cos(a), 0.18 * Math.sqrt(Math.max(0, 1 - r ** 2.3)), r * 0.29 * Math.sin(a), mixc(mixc(shell, lin(0x22464c), 0.5 + 0.5 * Math.sin(a * 6 + r * 9)), pale, smooth(0.84, 0.95, r))]; });
	m.grid(3, 18, (u, v) => { const a = v * TAU, r = 1 - u; return [r * 0.37 * Math.cos(a), -0.06 * (1 - r), r * 0.29 * Math.sin(a), pale]; });
	blob(m, [0.48, 0.09, 0], [0.15, 0.12, 0.115], (u) => mixc(skin, pale, smooth(0.5, 0.75, u)), 10, 14);
	for (const s of [-1, 1]) {
		blob(m, [0.54, 0.12, s * 0.085], [0.032, 0.036, 0.026], lin(0x0c0a0a), 6, 8);
		leaf(m, [0.2, 0, s * 0.2], s * 1.15, -0.05, 0.42, (u) => 0.075 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.15)), 0.06, skin, pale, 5);
		leaf(m, [-0.26, 0, s * 0.14], s * 2.3, -0.05, 0.24, (u) => 0.06 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.15)), 0.03, skin, pale, 4);
	}
	return m;
};
/** the hunter in the sea: a big deep-bodied reef fish, looking along +z (Body Wave bends it) */
G.hunter = () => {
	const m = new Mesh(), back = lin(0x24404e), side_ = lin(0x5e8892), belly = lin(0xc8d3c4);
	const H = (t) => 0.52 * Math.sin(Math.PI * clamp(t * 0.9 + 0.06)) ** 0.62 * (1 - smooth(0.62, 1, t) * 0.72);
	m.grid(34, 28, (u, v) => { const a = (v - 0.5) * TAU, h = H(u), y = Math.cos(a), jaw = smooth(0.12, 0, u); const bar = 0.5 + 0.5 * Math.sin(u * 21 + Math.sin(y * 3)); return [Math.sin(a) * h * 0.42, y * h - jaw * 0.05, 1.35 - u * 2.7, mixc(mixc(side_, back, clamp(smooth(-0.1, 0.8, y) + bar * 0.3)), belly, smooth(-0.25, -0.75, y))]; });
	m.grid(8, 6, (u, v) => { const s = (v - 0.5) * 2, z = -1.25 - u * 0.62; return [0, s * (0.16 + u * 0.46), z - (1 - Math.abs(s)) * -0.18 * u, mixc(back, side_, Math.abs(s))]; });
	m.grid(12, 3, (u, v) => [0, H(0.24 + u * 0.55) - 0.03 + v * 0.22 * (0.55 + 0.45 * Math.abs(Math.sin(u * 26))) * (1 - u * 0.35), 1.35 - (0.24 + u * 0.55) * 2.7 - v * 0.12, mixc(back, lin(0x8fae9c), v)]);
	m.grid(6, 2, (u, v) => [0, -H(0.62 + u * 0.16) + 0.03 - v * 0.24, 1.35 - (0.62 + u * 0.16) * 2.7 - v * 0.18, mixc(side_, back, v)]);
	for (const s of [-1, 1]) {
		leaf(m, [s * 0.19, -0.1, 0.55], s > 0 ? -1.0 : Math.PI + 1.0, -0.35, 0.5, (u) => 0.13 * Math.sin(Math.PI * Math.min(1, u * 0.75 + 0.2)), 0.05, side_, back, 5);
		blob(m, [s * 0.135, 0.1, 1.02], [0.03, 0.068, 0.068], lin(0xe5d08a), 8, 12); blob(m, [s * 0.155, 0.1, 1.03], [0.02, 0.038, 0.038], lin(0x0a0b0c), 8, 10);
		tube(m, [[s * 0.02, -0.12, 1.35], [s * 0.13, -0.17, 1.14], [s * 0.16, -0.14, 0.96]], () => 0.014, lin(0x122027), 5);
	}
	return m;
};
/** a small reef fish, for while the pack fish load: along +z */
G.smallFish = () => {
	const m = new Mesh();
	m.grid(12, 14, (u, v) => { const a = (v - 0.5) * TAU, h = 0.11 * Math.sin(Math.PI * clamp(u * 0.92 + 0.05)) ** 0.7, stripe = smooth(0.35, 0.6, Math.sin(u * 13)); return [Math.sin(a) * h * 0.45, Math.cos(a) * h, 0.17 - u * 0.3, mixc(lin(0xff9a2e), lin(0xfff6e6), stripe)]; });
	m.grid(3, 2, (u, v) => [0, (v - 0.5) * (0.04 + u * 0.15), -0.12 - u * 0.08, lin(0xffb84a)]);
	for (const s of [-1, 1]) blob(m, [s * 0.032, 0.02, 0.11], [0.008, 0.015, 0.015], lin(0x101010), 5, 6);
	return m;
};

// ---- on the sand
G.starfish = () => new Mesh().grid(9, 60, (u, v) => { const a = v * TAU, arm = 0.5 + 0.5 * Math.cos(a * 5), r = u * (0.055 + 0.115 * arm ** 1.6); return [r * Math.cos(a), 0.034 * (1 - u ** 1.5) * (0.5 + arm * 0.6) + 0.004 * Math.sin(u * 40), -r * Math.sin(a), mixc(lin(0xf0713a), lin(0xffc27a), Math.abs(Math.sin(u * 20)) * 0.4 * arm)]; });
G.scallop = () => new Mesh().grid(10, 48, (u, v) => { const a = (v - 0.5) * 2.5, rib = Math.abs(Math.sin(a * 11)), r = u * 0.15 * (0.92 + rib * 0.1); return [Math.cos(a) * r, 0.055 * Math.sin(Math.PI * clamp(u * 0.86 + 0.02)) + rib * 0.008 * u, -Math.sin(a) * r, mixc(mixc(lin(0xffd9c4), lin(0xe88f86), Math.abs(Math.sin(u * 14)) * 0.6), lin(0xfff4ea), rib * 0.5)]; });

// ---- the coast
/** the island the lighthouse stands on */
G.headland = () => new Mesh().grid(26, 60, (u, v) => { const a = v * TAU, r = u, n = fbm(Math.cos(a) * 2 + r * 2 + 4, Math.sin(a) * 2 + 7); const y = (1 - r ** 1.6) * (3.2 + n * 3.4) - 0.6, rough = Math.round(n * 9) / 9; return [Math.cos(a) * r * 15 * (0.8 + n * 0.45), y, -Math.sin(a) * r * 7.5 * (0.8 + n * 0.4), mixc(mixc(lin(0x4a3f4c), lin(0x8d6f66), rough), lin(0x3f6a3c), smooth(1.4, 2.6, y) * smooth(0.35, 0.6, fbm(a * 5, r * 9)))]; });
G.lighthouse = () => {
	const m = new Mesh(), red = lin(0xd8372f), white = lin(0xf6efe4), dark = lin(0x2d2f3a);
	m.grid(40, 28, (u, v) => { const a = -v * TAU, y = u * 7.6, r = 1.05 - u * 0.38; return [Math.cos(a) * r, y, Math.sin(a) * r, Math.floor(u * 5) % 2 ? red : white]; });
	const ring = (y0, y1, r0, r1, c) => m.grid(1, 28, (u, v) => { const a = -v * TAU, r = mix(r0, r1, u); return [Math.cos(a) * r, mix(y0, y1, u), Math.sin(a) * r, c]; });
	ring(7.6, 7.62, 0.67, 1.05, dark); ring(7.62, 7.8, 1.05, 1.05, dark); ring(7.8, 7.81, 1.05, 0.55, dark); ring(8.75, 8.8, 0.8, 0.78, dark); ring(8.8, 9.6, 0.78, 0.02, red);
	for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; tube(m, [[Math.cos(a) * 0.56, 7.8, Math.sin(a) * 0.56], [Math.cos(a) * 0.56, 8.78, Math.sin(a) * 0.56]], () => 0.035, dark, 4); }
	return m;
};
/** a small beach house; its windows are a mesh of their own, so they can glow and go dark */
const HOUSE = (m, windows, x, z, turn, s, wall, roof) => {
	const ca = Math.cos(turn), sa = Math.sin(turn), at = (p) => [x + (p[0] * ca + p[2] * sa) * s, p[1] * s, z + (-p[0] * sa + p[2] * ca) * s];
	if (windows) { const w = new Mesh(); for (const [px, py, pz, W, H, D] of [[-0.8, 1.3, 1.52, 0.6, 0.7, 0.04], [0.8, 1.3, 1.52, 0.6, 0.7, 0.04], [2.02, 1.35, 0.2, 0.04, 0.7, 0.8]]) w.box(px, py, pz, W, H, D, [1, 1, 1]); m.flat = true; return m.add(w, at); }
	const h = new Mesh(); h.box(0, 1.1, 0, 4, 2.2, 3, wall).box(0, 0.05, 0, 4.6, 0.25, 3.7, lin(0x6d5a4e)).box(0, 0.95, 1.52, 0.7, 1.7, 0.06, lin(0x5a3a2c)).box(1.2, 3.1, -0.4, 0.5, 1.3, 0.5, lin(0x8a5a4a));
	const r = (sgn) => { const q = [[-2.35, 2.1, sgn * 1.85], [2.35, 2.1, sgn * 1.85], [2.35, 3.5, 0], [-2.35, 3.5, 0]].map((p) => h.v(...p, sgn > 0 ? roof : roof.map((c) => c * 0.7))); h.quad(...(sgn > 0 ? q : [...q].reverse())); };
	r(1); r(-1);
	for (const sx of [-1, 1]) { const q = [[sx * 2, 2.2, 1.5], [sx * 2, 2.2, -1.5], [sx * 2, 3.42, 0]].map((p) => h.v(...p, wall.map((c) => c * 0.92))); h.i.push(...(sx > 0 ? [q[0], q[1], q[2]] : [q[1], q[0], q[2]])); }
	m.flat = true;
	return m.add(h, at);
};
const STREET = [[0, 0, 0.15, 1, 0xf2dcc0, 0xb5523b], [7.2, -1.6, -0.2, 0.9, 0xbfd8d6, 0x5b5f7a], [-6.6, -0.8, 0.3, 1.05, 0xf4c9a8, 0x7a4a3a]];
const street = (w, houses = STREET) => () => { const m = new Mesh(); for (const [x, z, t, s, a, b] of houses) HOUSE(m, w, x, z, t, s, lin(a), lin(b)); return m; };
G.houses = street(false); G.windows = street(true);
const BAR = [[0, 0, 0, 1, 0xf4d2a4, 0x9c4a34]];
G.barHouse = street(false, BAR); G.barWindows = street(true, BAR);
G.lamp = () => { const m = new Mesh(); tube(m, [[0, 0, 0], [0, 2.9, 0], [0.12, 3.2, 0], [0.42, 3.3, 0]], (u) => 0.05 - u * 0.02, lin(0x2c2f38), 7); return m; };
/** a light cone lying along +x, wide at the far end; its shader fades it */
G.beam = () => new Mesh().grid(14, 14, (u, v) => { const a = v * TAU, r = 0.35 + u * 5.2; return [u * 60, Math.cos(a) * r * 0.55, Math.sin(a) * r, [1 - u, 1, 1]]; });
/** a strip from the turtle to the letter; colour r runs along it, g across */
G.trail = () => new Mesh().grid(24, 6, (u, v) => { const s = (v - 0.5) * 2; return [u, Math.sin(u * Math.PI * 0.5) ** 1.4, s * (0.03 + u * 0.1), [u, v, 1]]; });

// ---- the reef
G.fan = () => { const m = new Mesh(); m.grid(18, 26, (u, v) => { const a = (v - 0.5) * 2.5, r = 0.08 + u * (0.72 + 0.12 * Math.sin(v * 31)), hole = 0.5 + 0.5 * Math.sin(v * 80) * Math.sin(u * 46); return [Math.sin(a) * r, Math.cos(a) * r, Math.sin(u * 4 + v * 5) * 0.05, mixc(lin(0x7a2f9a), lin(0xff7fd0), u * 0.75 + hole * 0.25)]; }); tube(m, [[0, -0.1, 0], [0, 0.12, 0]], () => 0.045, lin(0x6a2a80), 7); return m; };
G.brain = () => new Mesh().grid(18, 40, (u, v) => { const t = u * 1.75, a = v * TAU, w = Math.sin(Math.cos(a) * 11 * Math.sin(t) + Math.sin(Math.sin(a) * 9 * Math.sin(t)) * 2.4), r = 0.46 + w * 0.018; return [Math.sin(t) * Math.cos(a) * r, Math.cos(t) * r * 0.75, -Math.sin(t) * Math.sin(a) * r, mixc(lin(0x3f8f5e), lin(0xd9ea7a), 0.5 + w * 0.5)]; });
G.tubes = () => { const m = new Mesh(); for (let i = 0; i < 9; i++) { const a = i * 2.4, d = 0.06 + i * 0.025, h = 0.35 + rnd() * 0.5, x = Math.cos(a) * d, z = Math.sin(a) * d; tube(m, [[x, 0, z], [x * 1.5, h * 0.6, z * 1.5], [x * 1.9, h, z * 1.9]], (u) => 0.05 + u * 0.03, (u) => mixc(lin(0x4b2f9c), lin(0xb98cff), u), 10); blob(m, [x * 1.9, h, z * 1.9], [0.07, 0.012, 0.07], lin(0x1b0f3a), 4, 10); } return m; };
G.anemone = () => { const m = new Mesh(); for (let i = 0; i < 46; i++) { const a = i * 2.4, r = Math.sqrt(i / 46) * 0.22, l = 0.22 + rnd() * 0.1, x = Math.cos(a) * r, z = Math.sin(a) * r; tube(m, [[x, 0, z], [x * 1.3, l * 0.6, z * 1.3], [x * 1.9 + (rnd() - 0.5) * 0.05, l, z * 1.9]], (u) => 0.016 - u * 0.004, (u) => mixc(lin(0xb84f7a), lin(0xffd0b0), u ** 2), 5); } return m; };
/** the same branching coral in the colours of the whole reef */
G.reef = () => {
	const m = new Mesh(), cols = [0xff6f61, 0xffa24a, 0xe05fb0, 0xff8fa0, 0xb06bff];
	const branch = (p, d, l, r, n, c) => {
		const q = p.map((x, i) => x + d[i] * l); tube(m, [p, q], (u) => r * (1 - u * 0.3), (u) => mixc(c, lin(0xfff0dc), n ? 0.05 : u * 0.75), 5);
		if (n) for (let k = 0; k < 3; k++) { const a = rnd() * TAU, t = 0.5 + rnd() * 0.4, e = [d[0] + Math.cos(a) * t, d[1] * 0.95, d[2] + Math.sin(a) * t], L = Math.hypot(...e); branch(q, e.map((x) => x / L), l * 0.74, r * 0.7, n - 1, c); }
	};
	for (let k = 0; k < 5; k++) branch([(rnd() - 0.5) * 1.1, -0.05, (rnd() - 0.5) * 0.7], [(rnd() - 0.5) * 0.5, 1, (rnd() - 0.5) * 0.3], 0.3 + rnd() * 0.12, 0.06, 2, lin(cols[k]));
	return m;
};
/** broken arches, far off */
G.ruins = () => {
	const m = new Mesh(), stone = (k) => mixc(lin(0x2f6f86), lin(0x5fa3aa), k);
	const column = (x, z, h) => { for (let y = 0; y < h; y += 0.62) m.box(x + (rnd() - 0.5) * 0.06, y + 0.3, z + (rnd() - 0.5) * 0.06, 0.82, 0.58, 0.82, stone(rnd()), (rnd() - 0.5) * 0.12); m.box(x, h + 0.1, z, 1.15, 0.3, 1.15, stone(0.7)); };
	const arch = (x0, x1, z, y, full) => { const n = 13, R = (x1 - x0) / 2, cx = (x0 + x1) / 2; for (let i = 0; i < n * full; i++) { const a = Math.PI * (1 - (i + 0.5) / n), b = new Mesh().box(0, 0, 0, 0.62, 0.72, 0.8, stone(rnd())), t = a - Math.PI / 2; m.add(b, (p) => [cx + Math.cos(a) * R + p[0] * Math.cos(t) - p[1] * Math.sin(t), y + Math.sin(a) * R + p[0] * Math.sin(t) + p[1] * Math.cos(t), z + p[2]]); } };
	column(-4, 0, 3.4); column(-0.6, 0, 3.4); column(2.8, 0, 3.4); column(6.2, -0.4, 1.9); arch(-4, -0.6, 0, 3.6, 1); arch(-0.6, 2.8, 0, 3.6, 0.62);
	column(-2.4, -3.4, 4.6); column(1.4, -3.4, 4.6); arch(-2.4, 1.4, -3.4, 4.8, 1);
	for (let i = 0; i < 16; i++) m.box((rnd() - 0.5) * 13, 0.2, 1.4 + rnd() * 2.4, 0.5 + rnd() * 0.6, 0.45, 0.6, stone(rnd()), rnd() * 3);
	m.flat = true;
	return m;
};
module.exports = { G };
