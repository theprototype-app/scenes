// Pictures for the scene, painted by functions: no photograph and no image editor. Each one is written as webp
// into textures/ (ffmpeg) and travels inside the scene file.
//   node scripts/first-tide/bake.cjs [name ...]
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const OUT = path.join(__dirname, 'textures');
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hex = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255], mixc = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
/** value noise that repeats every `per` cells */
const noise = (x, y, per = 1e9) => {
	const xi = Math.floor(x), yi = Math.floor(y), u = smooth(0, 1, x - xi), v = smooth(0, 1, y - yi), w = (a) => ((a % per) + per) % per;
	return mix(mix(hash(w(xi), w(yi)), hash(w(xi + 1), w(yi)), u), mix(hash(w(xi), w(yi + 1)), hash(w(xi + 1), w(yi + 1)), u), v);
};
const fbm = (x, y, per = 1e9, n = 5) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < n; i++) { s += a * noise(x, y, per); t += a; a *= 0.5; x *= 2; y *= 2; per *= 2; } return s / t; };
/** distances to the nearest and second nearest seed, and which one */
const cells = (p, seeds) => { let a = 9, b = 9, k = 0; seeds.forEach((s, i) => { const d = Math.hypot(...s.map((v, j) => v - p[j])); if (d < a) { b = a; a = d; k = i; } else if (d < b) b = d; }); return [a, b, k]; };
let seed = 11;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** paint(u, v) -> { c: [r, g, b], h: height } ; u to the right, v up. Writes <name>.webp and <name>-n.webp */
function bake(name, w, h, paint, { normal = 0, quality = 82, wrap = false } = {}) {
	const rgb = Buffer.alloc(w * h * 3), height = new Float32Array(w * h);
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
		const r = paint((x + 0.5) / w, 1 - (y + 0.5) / h), i = y * w + x;
		for (let k = 0; k < 3; k++) rgb[i * 3 + k] = clamp(Math.round(r.c[k]), 0, 255);
		height[i] = r.h ?? 0;
	}
	const save = (file, buf, q) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', w + 'x' + h, '-i', '-', '-c:v', 'libwebp', '-quality', String(q), path.join(OUT, file + '.webp')], { input: buf });
	save(name, rgb, quality);
	if (!normal) return;
	const n = Buffer.alloc(w * h * 3), at = (x, y) => height[(wrap ? (y + h) % h : clamp(y, 0, h - 1)) * w + (wrap ? (x + w) % w : clamp(x, 0, w - 1))];
	for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
		const dx = (at(x - 1, y) - at(x + 1, y)) * normal, dy = (at(x, y + 1) - at(x, y - 1)) * normal, l = Math.hypot(dx, dy, 1), i = (y * w + x) * 3;
		n[i] = Math.round((dx / l) * 127.5 + 127.5); n[i + 1] = Math.round((dy / l) * 127.5 + 127.5); n[i + 2] = Math.round((1 / l) * 127.5 + 127.5);
	}
	save(name + '-n', n, 78);
}

const TEAL = hex(0x237a86), DEEP = hex(0x103f52), SEA = hex(0x4aa79a), CREAM = hex(0xf2d596), GOLD = hex(0xe0a240);
// scute centres, seen from above (x forward, z right), in shell units: -1 to 1
const SCUTES = [[-0.8, 0], [-0.42, 0], [0, 0], [0.42, 0], [0.8, 0]];
for (const s of [-1, 1]) { SCUTES.push([-0.62, s * 0.46], [-0.2, s * 0.56], [0.24, s * 0.56], [0.64, s * 0.42]); for (let i = 0; i < 11; i++) { const a = (i + 0.5) / 11 * Math.PI; SCUTES.push([Math.cos(a) * 1.0, s * Math.sin(a) * 0.98]); } }
const plates3 = (n, r) => Array.from({ length: n }, () => { const y = rnd() * 2 - 1, a = rnd() * 6.283, q = Math.sqrt(1 - y * y); return [Math.cos(a) * q * r, y * r, Math.sin(a) * q * r]; });
const HEAD = plates3(95, 1), LIMB = Array.from({ length: 130 }, () => [rnd() * 1.6, rnd() * 2 - 1]);

const PICTURES = {
	// the top of the shell, straight down: u = x, v = z
	shell: () => bake('shell', 768, 768, (u, v) => {
		const x = u * 2 - 1, z = v * 2 - 1, wob = [x + (fbm(x * 6 + 3, z * 6) - 0.5) * 0.07, z + (fbm(x * 6, z * 6 + 7) - 0.5) * 0.07];
		const [a, b, k] = cells(wob, SCUTES), r = Math.hypot(x, z), rim = smooth(0.84, 0.9, r), edge = smooth(0.055, 0.0, b - a), s = SCUTES[k];
		const ang = Math.atan2(wob[1] - s[1], wob[0] - s[0]), ray = smooth(0.42, 0.66, fbm(Math.cos(ang) * 5 + k * 3.7, Math.sin(ang) * 5 + a * 1.5)), t = clamp(a / 0.3);
		let c = mixc(mixc(SEA, TEAL, t), DEEP, smooth(0.3, 1, t) * 0.75 + (1 - ray) * 0.22);
		c = mixc(c, GOLD, ray * smooth(0.05, 0.5, t) * 0.5 * (0.5 + fbm(x * 9, z * 9)));
		c = mixc(c, mixc(TEAL, GOLD, 0.55), rim * 0.5);
		c = mixc(c, mixc(CREAM, GOLD, 0.35), edge * (0.62 + rim * 0.3));
		if (r > 1.06) c = CREAM; // the corners colour the underside
		return { c: c.map((q) => 6 + q * 1.1 * (0.86 + fbm(x * 26, z * 26) * 0.28)), h: smooth(0, 0.09, b - a) * 0.8 + Math.sin(t * 22) * 0.035 + fbm(x * 30, z * 30) * 0.08 };
	}, { normal: 5 }),
	// the head, round its long axis: u = from the neck (0) to the nose (1), v = round, 0.5 = the top
	head: () => bake('head', 512, 512, (u, v) => {
		const t = u * Math.PI, a = (v - 0.5) * 2 * Math.PI, p = [-Math.cos(t), Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a)];
		const [d, e, k] = cells(p, HEAD), low = smooth(0.12, -0.32, p[1] + p[0] * 0.12), gap = smooth(0.075, 0.015, e - d), beak = smooth(0.8, 0.95, p[0]);
		let c = mixc(mixc(TEAL, DEEP, hash(k, 3) * 0.75), SEA, hash(k, 9) * 0.45);
		c = mixc(c, mixc(CREAM, SEA, 0.12), gap * 0.88);
		c = mixc(c, CREAM, low * 0.94);
		c = mixc(c, mixc(GOLD, TEAL, 0.35), beak * (1 - low) * 0.7);
		const side = Math.abs(p[2]), mouth = smooth(0.022, 0.006, Math.abs(p[1] + 0.27 - Math.max(0, 0.9 - p[0]) * 0.32)) * smooth(0.3, 0.42, p[0]) * smooth(0.02, 0.06, side + smooth(0.9, 0.97, p[0]));
		const nose = smooth(0.05, 0.03, Math.hypot(p[1] - 0.12, side - 0.12)) * smooth(0.9, 0.95, p[0]);
		c = mixc(c, hex(0x4a3324), Math.max(mouth, nose) * 0.85);
		return { c: c.map((q) => q * (0.9 + fbm(p[0] * 9 + 20, p[1] * 9 + p[2] * 4) * 0.22)), h: (1 - gap) * (1 - low) * 0.8 - mouth * 0.9 };
	}, { normal: 3 }),
	// a flipper laid flat: u along it, v across; both faces share it
	limb: () => bake('limb', 512, 256, (u, v) => {
		const p = [u * 1.6, v * 2 - 1], [d, e, k] = cells(p, LIMB), gap = smooth(0.05, 0.01, e - d), rim = smooth(0.74, 0.96, Math.abs(p[1])), tip = smooth(0.86, 1, u);
		let c = mixc(mixc(TEAL, DEEP, hash(k, 5) * 0.8), SEA, hash(k, 8) * 0.4);
		c = mixc(c, mixc(CREAM, SEA, 0.2), gap * 0.8);
		c = mixc(c, mixc(CREAM, GOLD, 0.3), Math.max(rim, tip * 0.6) * 0.85);
		return { c: c.map((q) => q * (0.9 + fbm(u * 24, v * 12) * 0.2)), h: (1 - gap) * (1 - rim) * 0.8 };
	}, { normal: 3 }),
	// an eye, face on
	eye: () => bake('eye', 256, 256, (u, v) => {
		const x = u * 2 - 1, y = v * 2 - 1, r = Math.hypot(x, y), a = Math.atan2(y, x), fib = fbm(a * 9 + 40, r * 5);
		let c = mixc(hex(0xb8662a), hex(0x4a2413), clamp(smooth(0.42, 0.62, r) * 0.55 + fib * 0.5));
		c = mixc(c, hex(0xf0a850), smooth(0.35, -0.5, y) * smooth(0.36, 0.5, r) * 0.6);
		c = mixc(c, hex(0x0a0606), smooth(0.44, 0.39, r));
		c = mixc(c, hex(0x170d0a), smooth(0.6, 0.67, r));
		c = mixc(c, hex(0xf3ead8), smooth(0.7, 0.75, r));
		return { c };
	}, { quality: 88 }),
	// two metres of sand that repeats: ripples, grains, a few broken shells
	sand: () => {
		const bits = Array.from({ length: 90 }, () => [rnd(), rnd(), 0.002 + rnd() ** 3 * 0.008, rnd()]);
		bake('sand', 768, 768, (u, v) => {
			const n = fbm(u * 6, v * 6, 6), grain = hash(Math.floor(u * 768), Math.floor(v * 768)), g2 = noise(u * 256, v * 256, 256);
			let c = mixc(hex(0xf2d29c), hex(0xd9ab74), n), h = n * 1.4 + g2 * 0.35 + grain * 0.12;
			c = c.map((q) => q * (0.86 + grain * 0.17 + g2 * 0.1));
			if (grain > 0.985) c = mixc(c, hex(0x7a5a44), 0.6); else if (grain < 0.012) c = hex(0xfff6e2);
			for (const [x, y, r, k] of bits) { const d = Math.hypot(((u - x + 1.5) % 1) - 0.5, ((v - y + 1.5) % 1) - 0.5); if (d < r) { c = mixc(hex(0xfff0dc), hex(0xd98f74), k); h += 1.2 * (1 - d / r); } }
			return { c, h };
		}, { normal: 1.6, wrap: true, quality: 74 });
	},
	// the evening sky all round: u = heading (0.5 = the sun), v = from below the horizon (0) to straight up (1)
	sky: () => bake('sky', 2048, 768, (u, v) => {
		const e = -0.12 + v * (Math.PI / 2 + 0.12), a = (u - 0.5) * 2 * Math.PI, near = Math.exp(-((a / 0.95) ** 2)), up = Math.max(0, e);
		let c = mixc(mixc(hex(0xff9d4d), hex(0xf8715f), smooth(0, 0.16, up)), mixc(hex(0xb65b96), hex(0x35346f), smooth(0.32, 0.75, up)), smooth(0.1, 0.42, up));
		c = mixc(c, mixc(hex(0xc67a86), hex(0x23265c), smooth(0.02, 0.5, up)), (1 - near) * 0.62);
		c = mixc(c, hex(0x111540), smooth(0.7, 1.4, up));
		// clouds: long, low, lit from under by the sun
		const X = u * 34, Y = 3.2 / (up + 0.09), body = fbm(X + Y * 0.12, Y * 2.1, 34), low = smooth(0.015, 0.07, up) * smooth(0.85, 0.3, up);
		const den = smooth(0.5, 0.68, body) * low, lit = smooth(0.02, -0.075, fbm(X + Y * 0.12, (3.2 / (up + 0.115)) * 2.1, 34) - body);
		c = mixc(c, mixc(mixc(hex(0x8a4a82), hex(0x4b3a78), 1 - near), mixc(hex(0xffb27a), hex(0xff8f8a), smooth(0.05, 0.4, up)), clamp(lit * (0.35 + near * 0.9))), den * 0.86);
		// the sun, half a hand over the sea
		const d = Math.hypot(a, e - 0.055);
		c = mixc(c, hex(0xffcf7a), Math.exp(-d * 5.5) * 0.85);
		c = mixc(c, hex(0xfff4cf), smooth(0.047, 0.038, d));
		if (e > 0.35 && hash(Math.floor(u * 2048), Math.floor(v * 768)) > 0.9988) c = mixc(c, [255, 250, 240], smooth(0.35, 0.8, e) * (1 - den) * 0.9);
		return { c };
	}, { quality: 80 })
};
module.exports = { OUT, SCUTES };
if (require.main === module) {
	fs.mkdirSync(OUT, { recursive: true });
	for (const name of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PICTURES)) { PICTURES[name](); console.log(name); }
}
